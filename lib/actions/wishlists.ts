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
    select: { id: true },
  });

  if (!list) return;

  await prisma.wishlistList.delete({ where: { id: list.id } });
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
      where: { id: bookId, familyId, status: "WISHLIST" },
      select: { id: true },
    }),
  ]);

  if (!list || !book) return;

  await prisma.wishlistItem.upsert({
    where: { listId_bookId: { listId: list.id, bookId: book.id } },
    create: { listId: list.id, bookId: book.id },
    update: {},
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

  await prisma.wishlistItem.deleteMany({
    where: { listId: list.id, bookId },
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
