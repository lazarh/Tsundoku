"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath } from "@/lib/format";
import { logBookChanges, type BookChangeDraft } from "@/lib/book-changes";

function parseName(value: FormDataEntryValue | null): string | null {
  const name = String(value ?? "").trim();
  if (!name || name.length > 200) return null;
  return name;
}

export async function createWishlist(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const name = parseName(formData.get("name"));
  if (!name) return;

  await prisma.wishlistList.create({ data: { familyId, name } });
  revalidatePath("/", "layout");
}

export async function renameWishlist(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const id = String(formData.get("id") ?? "");
  const name = parseName(formData.get("name"));
  if (!id || !name) return;

  const list = await prisma.wishlistList.findFirst({
    where: { id, familyId },
    select: { id: true },
  });

  if (!list) return;

  await prisma.wishlistList.update({ where: { id: list.id }, data: { name } });
  revalidatePath("/", "layout");
}

export async function deleteWishlist(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const list = await prisma.wishlistList.findFirst({
    where: { id, familyId },
    include: {
      items: {
        include: { book: { select: { id: true, status: true } } },
      },
    },
  });

  if (!list) return;

  const restoreIds = list.items
    .filter((item) => item.fromCatalogue)
    .map((item) => item.bookId);
  const statusById = new Map(
    list.items.map((item) => [item.bookId, item.book.status]),
  );

  await prisma.$transaction(async (tx) => {
    await tx.wishlistList.delete({ where: { id: list.id } });

    if (list.items.length > 0) {
      await tx.bookChange.createMany({
        data: list.items.map((item) => ({
          bookId: item.bookId,
          userId: session.user.id,
          action: "removed",
          field: "wishlist",
          before: list.name,
        })),
      });
    }

    if (restoreIds.length > 0) {
      const remaining = await tx.wishlistItem.findMany({
        where: { bookId: { in: restoreIds } },
        select: { bookId: true },
      });
      const stillListed = new Set(remaining.map((item) => item.bookId));
      const toRestore = restoreIds.filter((bookId) => !stillListed.has(bookId));

      if (toRestore.length > 0) {
        const updated = await tx.book.updateMany({
          where: { id: { in: toRestore }, familyId, status: "WISHLIST" },
          data: { status: "CATALOGUE" },
        });
        const resetIds = toRestore.filter(
          (bookId) => statusById.get(bookId) === "WISHLIST",
        );
        if (updated.count > 0 && resetIds.length > 0) {
          await tx.bookChange.createMany({
            data: resetIds.map((bookId) => ({
              bookId,
              userId: session.user.id,
              action: "updated",
              field: "status",
              before: "WISHLIST",
              after: "CATALOGUE",
            })),
          });
        }
      }
    }
  });

  revalidatePath("/", "layout");
  redirect(
    localePath(String(formData.get("locale") ?? "en"), "/to-acquire"),
  );
}

export async function addBookToWishlist(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const listId = String(formData.get("listId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!listId || !bookId) return;

  const [list, book, existing] = await Promise.all([
    prisma.wishlistList.findFirst({
      where: { id: listId, familyId },
      select: { id: true, name: true },
    }),
    prisma.book.findFirst({
      where: {
        id: bookId,
        familyId,
        status: { in: ["CATALOGUE", "WISHLIST"] },
      },
      select: { id: true, status: true },
    }),
    prisma.wishlistItem.findUnique({
      where: { listId_bookId: { listId, bookId } },
      select: { bookId: true },
    }),
  ]);

  if (!list || !book || existing) return;

  let fromCatalogue = book.status === "CATALOGUE";
  if (!fromCatalogue) {
    const origin = await prisma.wishlistItem.findFirst({
      where: { bookId: book.id, fromCatalogue: true },
      select: { bookId: true },
    });
    fromCatalogue = Boolean(origin);
  }

  await prisma.$transaction(async (tx) => {
    if (book.status === "CATALOGUE") {
      await tx.book.update({
        where: { id: book.id },
        data: { status: "WISHLIST" },
      });
    }

    await tx.wishlistItem.upsert({
      where: { listId_bookId: { listId: list.id, bookId: book.id } },
      create: { listId: list.id, bookId: book.id, fromCatalogue },
      update: fromCatalogue ? { fromCatalogue: true } : {},
    });

    await logBookChanges(tx, {
      bookId: book.id,
      userId: session.user.id,
      changes: [
        ...(book.status === "CATALOGUE"
          ? [
              {
                action: "updated" as const,
                field: "status",
                before: "CATALOGUE",
                after: "WISHLIST",
              },
            ]
          : []),
        {
          action: "added",
          field: "wishlist",
          before: null,
          after: list.name,
        },
      ],
    });
  });

  revalidatePath("/", "layout");
}

export async function removeBookFromWishlist(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const listId = String(formData.get("listId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!listId || !bookId) return;

  const [list, item] = await Promise.all([
    prisma.wishlistList.findFirst({
      where: { id: listId, familyId },
      select: { id: true, name: true },
    }),
    prisma.wishlistItem.findUnique({
      where: { listId_bookId: { listId, bookId } },
      select: { fromCatalogue: true },
    }),
  ]);

  if (!list || !item) return;

  await prisma.$transaction(async (tx) => {
    const removed = await tx.wishlistItem.deleteMany({
      where: { listId: list.id, bookId },
    });
    if (removed.count === 0) return;

    const changes: BookChangeDraft[] = [
      {
        action: "removed",
        field: "wishlist",
        before: list.name,
        after: null,
      },
    ];

    if (item.fromCatalogue) {
      const remaining = await tx.wishlistItem.count({ where: { bookId } });
      if (remaining === 0) {
        const updated = await tx.book.updateMany({
          where: { id: bookId, familyId, status: "WISHLIST" },
          data: { status: "CATALOGUE" },
        });
        if (updated.count > 0) {
          changes.push({
            action: "updated",
            field: "status",
            before: "WISHLIST",
            after: "CATALOGUE",
          });
        }
      }
    }

    await logBookChanges(tx, {
      bookId,
      userId: session.user.id,
      changes,
    });
  });

  revalidatePath("/", "layout");
}

export async function promoteBook(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const bookId = String(formData.get("bookId") ?? "");
  const collectionIds = formData.getAll("collectionIds").map(String);
  if (!bookId) return;

  const [book, collections, wishlists] = await Promise.all([
    prisma.book.findFirst({
      where: { id: bookId, familyId, status: "WISHLIST" },
      select: {
        id: true,
        collections: { select: { collectionId: true } },
      },
    }),
    prisma.collection.findMany({
      where: { familyId, id: { in: collectionIds } },
      select: { id: true, name: true },
    }),
    prisma.wishlistList.findMany({
      where: { familyId, items: { some: { bookId } } },
      select: { name: true },
    }),
  ]);

  if (!book) return;

  const existingCollectionIds = new Set(
    book.collections.map((entry) => entry.collectionId),
  );
  const addedCollections = collections.filter(
    (collection) => !existingCollectionIds.has(collection.id),
  );

  await prisma.$transaction(async (tx) => {
    await tx.book.update({
      where: { id: book.id },
      data: { status: "CATALOGUE" },
    });
    await tx.wishlistItem.deleteMany({ where: { bookId: book.id } });
    await tx.bookCollection.createMany({
      data: collections.map((collection) => ({
        bookId: book.id,
        collectionId: collection.id,
      })),
      skipDuplicates: true,
    });
    await logBookChanges(tx, {
      bookId: book.id,
      userId: session.user.id,
      changes: [
        {
          action: "updated",
          field: "status",
          before: "WISHLIST",
          after: "CATALOGUE",
        },
        ...wishlists.map((wishlist) => ({
          action: "removed" as const,
          field: "wishlist",
          before: wishlist.name,
          after: null,
        })),
        ...addedCollections.map((collection) => ({
          action: "added" as const,
          field: "collection",
          before: null,
          after: collection.name,
        })),
      ],
    });
  });

  revalidatePath("/", "layout");
}
