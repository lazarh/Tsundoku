"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath } from "@/lib/format";
import { collectionNameSchema } from "@/lib/validation";

export async function createSellGroup(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const parsed = collectionNameSchema.safeParse(formData.get("name"));
  if (!parsed.success) return;

  const exists = await prisma.sellGroup.findFirst({
    where: { familyId, name: parsed.data },
    select: { id: true },
  });
  if (exists) return;

  await prisma.sellGroup.create({
    data: { familyId, name: parsed.data },
  });
  revalidatePath("/", "layout");
}

export async function renameSellGroup(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const id = String(formData.get("id") ?? "");
  const parsed = collectionNameSchema.safeParse(formData.get("name"));
  if (!id || !parsed.success) return;

  const group = await prisma.sellGroup.findFirst({
    where: { id, familyId },
    select: { id: true, name: true },
  });
  if (!group) return;

  const duplicate = await prisma.sellGroup.findFirst({
    where: { familyId, name: parsed.data, id: { not: group.id } },
    select: { id: true },
  });
  if (duplicate) return;

  await prisma.sellGroup.update({
    where: { id: group.id },
    data: { name: parsed.data },
  });
  revalidatePath("/", "layout");
}

export async function deleteSellGroup(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const group = await prisma.sellGroup.findFirst({
    where: { id, familyId },
    include: { items: { select: { bookId: true } } },
  });
  if (!group) return;

  const bookIds = group.items.map((item) => item.bookId);

  await prisma.$transaction(async (tx) => {
    await tx.sellGroup.delete({ where: { id: group.id } });

    if (bookIds.length > 0) {
      const remaining = await tx.sellGroupItem.findMany({
        where: { bookId: { in: bookIds } },
        select: { bookId: true },
      });
      const stillGrouped = new Set(remaining.map((item) => item.bookId));
      const toReset = bookIds.filter((bookId) => !stillGrouped.has(bookId));

      if (toReset.length > 0) {
        await tx.book.updateMany({
          where: { id: { in: toReset }, familyId, status: "FOR_SALE" },
          data: { status: "CATALOGUE" },
        });
      }
    }
  });

  revalidatePath("/", "layout");
  redirect(localePath(String(formData.get("locale") ?? "en"), "/to-sell"));
}

export async function addBookToSellGroup(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const groupId = String(formData.get("groupId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!groupId || !bookId) return;

  const [group, book] = await Promise.all([
    prisma.sellGroup.findFirst({
      where: { id: groupId, familyId },
      select: { id: true },
    }),
    prisma.book.findFirst({
      where: { id: bookId, familyId, status: "CATALOGUE" },
      select: { id: true },
    }),
  ]);
  if (!group || !book) return;

  await prisma.$transaction([
    prisma.sellGroupItem.upsert({
      where: { groupId_bookId: { groupId: group.id, bookId: book.id } },
      create: { groupId: group.id, bookId: book.id },
      update: {},
    }),
    prisma.book.update({
      where: { id: book.id },
      data: { status: "FOR_SALE" },
    }),
  ]);

  revalidatePath("/", "layout");
}

export async function removeBookFromSellGroup(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const groupId = String(formData.get("groupId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!groupId || !bookId) return;

  const group = await prisma.sellGroup.findFirst({
    where: { id: groupId, familyId },
    select: { id: true },
  });
  if (!group) return;

  await prisma.$transaction(async (tx) => {
    await tx.sellGroupItem.deleteMany({
      where: { groupId: group.id, bookId },
    });

    const remaining = await tx.sellGroupItem.count({ where: { bookId } });
    if (remaining === 0) {
      await tx.book.updateMany({
        where: { id: bookId, familyId, status: "FOR_SALE" },
        data: { status: "CATALOGUE" },
      });
    }
  });

  revalidatePath("/", "layout");
}

export async function moveBookToSellGroup(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const fromId = String(formData.get("fromGroupId") ?? "");
  const toId = String(formData.get("toGroupId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!fromId || !toId || !bookId || fromId === toId) return;

  const [groups, source] = await Promise.all([
    prisma.sellGroup.findMany({
      where: { familyId, id: { in: [fromId, toId] } },
      select: { id: true },
    }),
    prisma.sellGroupItem.findFirst({
      where: { groupId: fromId, bookId, group: { familyId } },
      select: { bookId: true },
    }),
  ]);
  if (groups.length !== 2 || !source) return;

  await prisma.$transaction([
    prisma.sellGroupItem.deleteMany({
      where: { groupId: fromId, bookId },
    }),
    prisma.sellGroupItem.upsert({
      where: { groupId_bookId: { groupId: toId, bookId } },
      create: { groupId: toId, bookId },
      update: {},
    }),
  ]);

  revalidatePath("/", "layout");
}
