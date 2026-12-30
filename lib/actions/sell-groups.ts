"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath } from "@/lib/format";
import { logBookChanges, type BookChangeDraft } from "@/lib/book-changes";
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
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const group = await prisma.sellGroup.findFirst({
    where: { id, familyId },
    include: {
      items: { include: { book: { select: { id: true, status: true } } } },
    },
  });
  if (!group) return;

  const bookIds = group.items.map((item) => item.bookId);
  const statusById = new Map(
    group.items.map((item) => [item.bookId, item.book.status]),
  );

  await prisma.$transaction(async (tx) => {
    await tx.sellGroup.delete({ where: { id: group.id } });

    if (group.items.length > 0) {
      await tx.bookChange.createMany({
        data: group.items.map((item) => ({
          bookId: item.bookId,
          userId: session.user.id,
          action: "removed",
          field: "sellGroup",
          before: group.name,
        })),
      });
    }

    if (bookIds.length > 0) {
      const remaining = await tx.sellGroupItem.findMany({
        where: { bookId: { in: bookIds } },
        select: { bookId: true },
      });
      const stillGrouped = new Set(remaining.map((item) => item.bookId));
      const toReset = bookIds.filter((bookId) => !stillGrouped.has(bookId));

      if (toReset.length > 0) {
        const updated = await tx.book.updateMany({
          where: { id: { in: toReset }, familyId, status: "FOR_SALE" },
          data: { status: "CATALOGUE" },
        });
        const resetIds = toReset.filter(
          (bookId) => statusById.get(bookId) === "FOR_SALE",
        );
        if (updated.count > 0 && resetIds.length > 0) {
          await tx.bookChange.createMany({
            data: resetIds.map((bookId) => ({
              bookId,
              userId: session.user.id,
              action: "updated",
              field: "status",
              before: "FOR_SALE",
              after: "CATALOGUE",
            })),
          });
        }
      }
    }
  });

  revalidatePath("/", "layout");
  redirect(localePath(String(formData.get("locale") ?? "en"), "/to-sell"));
}

export async function addBookToSellGroup(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const groupId = String(formData.get("groupId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!groupId || !bookId) return;

  const [group, book, existing] = await Promise.all([
    prisma.sellGroup.findFirst({
      where: { id: groupId, familyId },
      select: { id: true, name: true },
    }),
    prisma.book.findFirst({
      where: { id: bookId, familyId, status: "CATALOGUE" },
      select: { id: true },
    }),
    prisma.sellGroupItem.findUnique({
      where: { groupId_bookId: { groupId, bookId } },
      select: { bookId: true },
    }),
  ]);
  if (!group || !book) return;

  await prisma.$transaction(async (tx) => {
    await tx.sellGroupItem.upsert({
      where: { groupId_bookId: { groupId: group.id, bookId: book.id } },
      create: { groupId: group.id, bookId: book.id },
      update: {},
    });
    await tx.book.update({
      where: { id: book.id },
      data: { status: "FOR_SALE" },
    });
    await logBookChanges(tx, {
      bookId: book.id,
      userId: session.user.id,
      changes: [
        ...(!existing
          ? [
              {
                action: "added" as const,
                field: "sellGroup",
                before: null,
                after: group.name,
              },
            ]
          : []),
        {
          action: "updated",
          field: "status",
          before: "CATALOGUE",
          after: "FOR_SALE",
        },
      ],
    });
  });

  revalidatePath("/", "layout");
}

export async function removeBookFromSellGroup(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const groupId = String(formData.get("groupId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!groupId || !bookId) return;

  const group = await prisma.sellGroup.findFirst({
    where: { id: groupId, familyId },
    select: { id: true, name: true },
  });
  if (!group) return;

  await prisma.$transaction(async (tx) => {
    const removed = await tx.sellGroupItem.deleteMany({
      where: { groupId: group.id, bookId },
    });
    if (removed.count === 0) return;

    const changes: BookChangeDraft[] = [
      {
        action: "removed",
        field: "sellGroup",
        before: group.name,
        after: null,
      },
    ];

    const remaining = await tx.sellGroupItem.count({ where: { bookId } });
    if (remaining === 0) {
      const updated = await tx.book.updateMany({
        where: { id: bookId, familyId, status: "FOR_SALE" },
        data: { status: "CATALOGUE" },
      });
      if (updated.count > 0) {
        changes.push({
          action: "updated",
          field: "status",
          before: "FOR_SALE",
          after: "CATALOGUE",
        });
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

export async function moveBookToSellGroup(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const fromId = String(formData.get("fromGroupId") ?? "");
  const toId = String(formData.get("toGroupId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!fromId || !toId || !bookId || fromId === toId) return;

  const [groups, source, existingTarget] = await Promise.all([
    prisma.sellGroup.findMany({
      where: { familyId, id: { in: [fromId, toId] } },
      select: { id: true, name: true },
    }),
    prisma.sellGroupItem.findFirst({
      where: { groupId: fromId, bookId, group: { familyId } },
      select: { bookId: true },
    }),
    prisma.sellGroupItem.findUnique({
      where: { groupId_bookId: { groupId: toId, bookId } },
      select: { bookId: true },
    }),
  ]);
  const from = groups.find((group) => group.id === fromId);
  const to = groups.find((group) => group.id === toId);
  if (!from || !to || !source) return;

  await prisma.$transaction(async (tx) => {
    await tx.sellGroupItem.deleteMany({
      where: { groupId: from.id, bookId },
    });
    await tx.sellGroupItem.upsert({
      where: { groupId_bookId: { groupId: to.id, bookId } },
      create: { groupId: to.id, bookId },
      update: {},
    });
    await logBookChanges(tx, {
      bookId,
      userId: session.user.id,
      changes: [
        {
          action: "removed",
          field: "sellGroup",
          before: from.name,
          after: null,
        },
        ...(!existingTarget
          ? [
              {
                action: "added" as const,
                field: "sellGroup",
                before: null,
                after: to.name,
              },
            ]
          : []),
      ],
    });
  });

  revalidatePath("/", "layout");
}
