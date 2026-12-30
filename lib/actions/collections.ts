"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath } from "@/lib/format";
import { logBookChanges } from "@/lib/book-changes";
import { collectionNameSchema } from "@/lib/validation";

export async function createCollection(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const parsed = collectionNameSchema.safeParse(formData.get("name"));
  if (!parsed.success) return;

  await prisma.collection.create({
    data: { familyId, name: parsed.data },
  });

  revalidatePath("/", "layout");
}

export async function renameCollection(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const id = String(formData.get("id") ?? "");
  const parsed = collectionNameSchema.safeParse(formData.get("name"));
  if (!id || !parsed.success) return;

  const collection = await prisma.collection.findFirst({
    where: { id, familyId },
    select: { id: true },
  });

  if (!collection) return;

  await prisma.collection.update({
    where: { id: collection.id },
    data: { name: parsed.data },
  });
  revalidatePath("/", "layout");
}

export async function deleteCollection(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const collection = await prisma.collection.findFirst({
    where: { id, familyId },
    include: { books: { select: { bookId: true } } },
  });

  if (!collection) return;

  await prisma.$transaction(async (tx) => {
    await tx.collection.delete({ where: { id: collection.id } });
    if (collection.books.length > 0) {
      await tx.bookChange.createMany({
        data: collection.books.map((entry) => ({
          bookId: entry.bookId,
          userId: session.user.id,
          action: "removed",
          field: "collection",
          before: collection.name,
        })),
      });
    }
  });

  revalidatePath("/", "layout");
  redirect(localePath(String(formData.get("locale") ?? "en"), "/collections"));
}

export async function addBookToCollection(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const collectionId = String(formData.get("collectionId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!collectionId || !bookId) return;

  const [collection, book, existing] = await Promise.all([
    prisma.collection.findFirst({
      where: { id: collectionId, familyId },
      select: { id: true, name: true },
    }),
    prisma.book.findFirst({
      where: { id: bookId, familyId },
      select: { id: true },
    }),
    prisma.bookCollection.findUnique({
      where: { bookId_collectionId: { bookId, collectionId } },
      select: { bookId: true },
    }),
  ]);

  if (!collection || !book || existing) return;

  await prisma.$transaction(async (tx) => {
    await tx.bookCollection.upsert({
      where: {
        bookId_collectionId: { bookId: book.id, collectionId: collection.id },
      },
      create: { bookId: book.id, collectionId: collection.id },
      update: {},
    });
    await logBookChanges(tx, {
      bookId: book.id,
      userId: session.user.id,
      changes: [
        {
          action: "added",
          field: "collection",
          before: null,
          after: collection.name,
        },
      ],
    });
  });

  revalidatePath("/", "layout");
}

export async function removeBookFromCollection(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const collectionId = String(formData.get("collectionId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!collectionId || !bookId) return;

  const [collection, book] = await Promise.all([
    prisma.collection.findFirst({
      where: { id: collectionId, familyId },
      select: { id: true, name: true },
    }),
    prisma.book.findFirst({
      where: { id: bookId, familyId },
      select: { id: true },
    }),
  ]);

  if (!collection || !book) return;

  await prisma.$transaction(async (tx) => {
    const removed = await tx.bookCollection.deleteMany({
      where: { collectionId: collection.id, bookId: book.id },
    });
    if (removed.count > 0) {
      await logBookChanges(tx, {
        bookId: book.id,
        userId: session.user.id,
        changes: [
          {
            action: "removed",
            field: "collection",
            before: collection.name,
            after: null,
          },
        ],
      });
    }
  });

  revalidatePath("/", "layout");
}

export async function moveBookToCollection(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const fromId = String(formData.get("fromCollectionId") ?? "");
  const toId = String(formData.get("toCollectionId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!fromId || !toId || !bookId || fromId === toId) return;

  const [collections, book] = await Promise.all([
    prisma.collection.findMany({
      where: { familyId, id: { in: [fromId, toId] } },
      select: { id: true, name: true },
    }),
    prisma.book.findFirst({
      where: { id: bookId, familyId },
      select: { id: true },
    }),
  ]);

  const from = collections.find((collection) => collection.id === fromId);
  const to = collections.find((collection) => collection.id === toId);
  if (!from || !to || !book) return;

  const [existingSource, existingTarget] = await Promise.all([
    prisma.bookCollection.findUnique({
      where: { bookId_collectionId: { bookId: book.id, collectionId: from.id } },
      select: { bookId: true },
    }),
    prisma.bookCollection.findUnique({
      where: { bookId_collectionId: { bookId: book.id, collectionId: to.id } },
      select: { bookId: true },
    }),
  ]);

  const changes = [
    ...(existingSource
      ? [
          {
            action: "removed" as const,
            field: "collection",
            before: from.name,
            after: null,
          },
        ]
      : []),
    ...(!existingTarget
      ? [
          {
            action: "added" as const,
            field: "collection",
            before: null,
            after: to.name,
          },
        ]
      : []),
  ];

  await prisma.$transaction(async (tx) => {
    await tx.bookCollection.deleteMany({
      where: { collectionId: from.id, bookId: book.id },
    });
    await tx.bookCollection.upsert({
      where: {
        bookId_collectionId: { bookId: book.id, collectionId: to.id },
      },
      create: { bookId: book.id, collectionId: to.id },
      update: {},
    });
    await logBookChanges(tx, {
      bookId: book.id,
      userId: session.user.id,
      changes,
    });
  });

  revalidatePath("/", "layout");
}
