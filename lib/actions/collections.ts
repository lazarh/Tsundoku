"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath } from "@/lib/format";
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
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const collection = await prisma.collection.findFirst({
    where: { id, familyId },
    select: { id: true },
  });

  if (!collection) return;

  await prisma.collection.delete({ where: { id: collection.id } });

  revalidatePath("/", "layout");
  redirect(localePath(String(formData.get("locale") ?? "en"), "/collections"));
}

export async function addBookToCollection(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const collectionId = String(formData.get("collectionId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!collectionId || !bookId) return;

  const [collection, book] = await Promise.all([
    prisma.collection.findFirst({
      where: { id: collectionId, familyId },
      select: { id: true },
    }),
    prisma.book.findFirst({
      where: { id: bookId, familyId },
      select: { id: true },
    }),
  ]);

  if (!collection || !book) return;

  await prisma.bookCollection.upsert({
    where: { bookId_collectionId: { bookId: book.id, collectionId: collection.id } },
    create: { bookId: book.id, collectionId: collection.id },
    update: {},
  });

  revalidatePath("/", "layout");
}

export async function removeBookFromCollection(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const collectionId = String(formData.get("collectionId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!collectionId || !bookId) return;

  const collection = await prisma.collection.findFirst({
    where: { id: collectionId, familyId },
    select: { id: true },
  });

  if (!collection) return;

  await prisma.bookCollection.deleteMany({
    where: { collectionId: collection.id, bookId },
  });

  revalidatePath("/", "layout");
}

export async function moveBookToCollection(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const fromId = String(formData.get("fromCollectionId") ?? "");
  const toId = String(formData.get("toCollectionId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!fromId || !toId || !bookId || fromId === toId) return;

  const collections = await prisma.collection.findMany({
    where: { familyId, id: { in: [fromId, toId] } },
    select: { id: true },
  });

  if (collections.length !== 2) return;

  await prisma.$transaction([
    prisma.bookCollection.deleteMany({
      where: { collectionId: fromId, bookId },
    }),
    prisma.bookCollection.upsert({
      where: { bookId_collectionId: { bookId, collectionId: toId } },
      create: { bookId, collectionId: toId },
      update: {},
    }),
  ]);

  revalidatePath("/", "layout");
}
