"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath } from "@/lib/format";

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
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const list = await prisma.wishlistList.findFirst({
    where: { id, familyId },
    include: {
      items: { where: { fromCatalogue: true }, select: { bookId: true } },
    },
  });

  if (!list) return;

  const restoreIds = list.items.map((item) => item.bookId);

  await prisma.$transaction(async (tx) => {
    await tx.wishlistList.delete({ where: { id: list.id } });

    if (restoreIds.length > 0) {
      const remaining = await tx.wishlistItem.findMany({
        where: { bookId: { in: restoreIds } },
        select: { bookId: true },
      });
      const stillListed = new Set(remaining.map((item) => item.bookId));
      const toRestore = restoreIds.filter((bookId) => !stillListed.has(bookId));

      if (toRestore.length > 0) {
        await tx.book.updateMany({
          where: { id: { in: toRestore }, familyId, status: "WISHLIST" },
          data: { status: "CATALOGUE" },
        });
      }
    }
  });

  revalidatePath("/", "layout");
  redirect(
    localePath(String(formData.get("locale") ?? "en"), "/to-acquire"),
  );
}

export async function addBookToWishlist(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const listId = String(formData.get("listId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!listId || !bookId) return;

  const [list, book] = await Promise.all([
    prisma.wishlistList.findFirst({
      where: { id: listId, familyId },
      select: { id: true },
    }),
    prisma.book.findFirst({
      where: {
        id: bookId,
        familyId,
        status: { in: ["CATALOGUE", "WISHLIST"] },
      },
      select: { id: true, status: true },
    }),
  ]);

  if (!list || !book) return;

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
  });

  revalidatePath("/", "layout");
}

export async function removeBookFromWishlist(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const listId = String(formData.get("listId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!listId || !bookId) return;

  const list = await prisma.wishlistList.findFirst({
    where: { id: listId, familyId },
    select: { id: true },
  });

  if (!list) return;

  const item = await prisma.wishlistItem.findFirst({
    where: { listId: list.id, bookId },
    select: { fromCatalogue: true },
  });

  await prisma.$transaction(async (tx) => {
    await tx.wishlistItem.deleteMany({
      where: { listId: list.id, bookId },
    });

    if (item?.fromCatalogue) {
      const remaining = await tx.wishlistItem.count({ where: { bookId } });
      if (remaining === 0) {
        await tx.book.updateMany({
          where: { id: bookId, familyId, status: "WISHLIST" },
          data: { status: "CATALOGUE" },
        });
      }
    }
  });

  revalidatePath("/", "layout");
}

export async function promoteBook(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const bookId = String(formData.get("bookId") ?? "");
  const collectionIds = formData.getAll("collectionIds").map(String);
  if (!bookId) return;

  const book = await prisma.book.findFirst({
    where: { id: bookId, familyId, status: "WISHLIST" },
    select: { id: true },
  });

  if (!book) return;

  const collections = await prisma.collection.findMany({
    where: { familyId, id: { in: collectionIds } },
    select: { id: true },
  });

  await prisma.$transaction([
    prisma.book.update({
      where: { id: book.id },
      data: { status: "CATALOGUE" },
    }),
    prisma.wishlistItem.deleteMany({ where: { bookId: book.id } }),
    prisma.bookCollection.createMany({
      data: collections.map((collection) => ({
        bookId: book.id,
        collectionId: collection.id,
      })),
      skipDuplicates: true,
    }),
  ]);

  revalidatePath("/", "layout");
}
