"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath } from "@/lib/format";
import { logBookChanges } from "@/lib/book-changes";

const MAX_TOTAL_BOOKS = 1000;

function parseName(value: FormDataEntryValue | null): string | null {
  const name = String(value ?? "").trim();
  if (!name || name.length > 200) return null;
  return name;
}

function parseTotal(value: FormDataEntryValue | null): number | null {
  const total = Number.parseInt(String(value ?? "").trim(), 10);
  if (!Number.isInteger(total) || total < 1 || total > MAX_TOTAL_BOOKS) {
    return null;
  }
  return total;
}

export async function createSeries(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const name = parseName(formData.get("name"));
  const total = parseTotal(formData.get("totalBooks"));
  if (!name || !total) return;

  const series = await prisma.series.create({
    data: {
      familyId,
      name,
      totalBooks: total,
      slots: {
        create: Array.from({ length: total }, (_, index) => ({
          position: index + 1,
        })),
      },
    },
  });

  revalidatePath("/", "layout");
  redirect(localePath(String(formData.get("locale") ?? "en"), `/series/${series.id}`));
}

export async function renameSeries(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const id = String(formData.get("id") ?? "");
  const name = parseName(formData.get("name"));
  if (!id || !name) return;

  const series = await prisma.series.findFirst({
    where: { id, familyId },
    select: { id: true },
  });

  if (!series) return;

  await prisma.series.update({ where: { id: series.id }, data: { name } });
  revalidatePath("/", "layout");
}

function slotLabel(seriesName: string, position: number): string {
  return `${seriesName} #${position}`;
}

export async function deleteSeries(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const series = await prisma.series.findFirst({
    where: { id, familyId },
    include: {
      slots: {
        where: { bookId: { not: null } },
        select: { bookId: true, position: true },
      },
    },
  });

  if (!series) return;

  await prisma.$transaction(async (tx) => {
    await tx.series.delete({ where: { id: series.id } });
    if (series.slots.length > 0) {
      await tx.bookChange.createMany({
        data: series.slots
          .filter(
            (slot): slot is { bookId: string; position: number } =>
              slot.bookId !== null,
          )
          .map((slot) => ({
            bookId: slot.bookId,
            userId: session.user.id,
            action: "removed",
            field: "series",
            before: slotLabel(series.name, slot.position),
          })),
      });
    }
  });

  revalidatePath("/", "layout");
  redirect(localePath(String(formData.get("locale") ?? "en"), "/series"));
}

export async function updateSeriesTotal(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const id = String(formData.get("id") ?? "");
  const total = parseTotal(formData.get("totalBooks"));
  if (!id || !total) return;

  const series = await prisma.series.findFirst({
    where: { id, familyId },
    include: {
      slots: {
        where: { bookId: { not: null } },
        orderBy: { position: "desc" },
        take: 1,
        select: { position: true },
      },
    },
  });

  if (!series) return;

  const current = await prisma.seriesSlot.count({ where: { seriesId: id } });

  if (total < current) {
    const highestOccupied = series.slots[0]?.position ?? 0;
    // Refuse to truncate occupied slots.
    if (highestOccupied > total) return;

    await prisma.$transaction([
      prisma.seriesSlot.deleteMany({
        where: { seriesId: id, position: { gt: total } },
      }),
      prisma.series.update({ where: { id }, data: { totalBooks: total } }),
    ]);
  } else if (total > current) {
    await prisma.$transaction([
      prisma.seriesSlot.createMany({
        data: Array.from({ length: total - current }, (_, index) => ({
          seriesId: id,
          position: current + index + 1,
        })),
        skipDuplicates: true,
      }),
      prisma.series.update({ where: { id }, data: { totalBooks: total } }),
    ]);
  }

  revalidatePath("/", "layout");
}

async function getOwnedSeries(familyId: string, seriesId: string) {
  return prisma.series.findFirst({
    where: { id: seriesId, familyId },
    select: { id: true },
  });
}

export async function assignBookToSlot(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const seriesId = String(formData.get("seriesId") ?? "");
  const slotId = String(formData.get("slotId") ?? "");
  const bookId = String(formData.get("bookId") ?? "");
  if (!seriesId || !slotId || !bookId) return;

  const [series, slot, book] = await Promise.all([
    prisma.series.findFirst({
      where: { id: seriesId, familyId },
      select: { id: true, name: true },
    }),
    prisma.seriesSlot.findFirst({
      where: { id: slotId, seriesId },
      select: { id: true, bookId: true, position: true },
    }),
    prisma.book.findFirst({
      where: { id: bookId, familyId },
      select: { id: true },
    }),
  ]);

  if (!series || !slot || !book || slot.bookId) return;

  // A book may occupy at most one slot per series.
  const existing = await prisma.seriesSlot.findFirst({
    where: { seriesId, bookId },
    select: { id: true },
  });

  if (existing) return;

  await prisma.$transaction(async (tx) => {
    await tx.seriesSlot.update({
      where: { id: slot.id },
      data: { bookId },
    });
    await logBookChanges(tx, {
      bookId,
      userId: session.user.id,
      changes: [
        {
          action: "added",
          field: "series",
          before: null,
          after: slotLabel(series.name, slot.position),
        },
      ],
    });
  });

  revalidatePath("/", "layout");
}

export async function removeBookFromSlot(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const seriesId = String(formData.get("seriesId") ?? "");
  const slotId = String(formData.get("slotId") ?? "");
  if (!seriesId || !slotId) return;

  const series = await prisma.series.findFirst({
    where: { id: seriesId, familyId },
    select: { id: true, name: true },
  });
  if (!series) return;

  const slot = await prisma.seriesSlot.findFirst({
    where: { id: slotId, seriesId },
    select: { id: true, bookId: true, position: true },
  });
  if (!slot?.bookId) return;

  await prisma.$transaction(async (tx) => {
    const updated = await tx.seriesSlot.updateMany({
      where: { id: slotId, seriesId },
      data: { bookId: null },
    });
    if (updated.count > 0 && slot.bookId) {
      await logBookChanges(tx, {
        bookId: slot.bookId,
        userId: session.user.id,
        changes: [
          {
            action: "removed",
            field: "series",
            before: slotLabel(series.name, slot.position),
            after: null,
          },
        ],
      });
    }
  });

  revalidatePath("/", "layout");
}

export async function reorderSlots(input: {
  seriesId: string;
  slotIds: string[];
}): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const series = await getOwnedSeries(familyId, input.seriesId);
  if (!series) return;

  const slots = await prisma.seriesSlot.findMany({
    where: { seriesId: series.id },
    select: { id: true },
  });

  const existingIds = new Set(slots.map((slot) => slot.id));
  if (
    input.slotIds.length !== slots.length ||
    !input.slotIds.every((id) => existingIds.has(id))
  ) {
    return;
  }

  await prisma.$transaction([
    // Move every position out of the way first, then assign the final order,
    // so the (seriesId, position) uniqueness constraint never conflicts.
    ...input.slotIds.map((slotId, index) =>
      prisma.seriesSlot.update({
        where: { id: slotId },
        data: { position: -(index + 1) },
      }),
    ),
    ...input.slotIds.map((slotId, index) =>
      prisma.seriesSlot.update({
        where: { id: slotId },
        data: { position: index + 1 },
      }),
    ),
  ]);

  revalidatePath("/", "layout");
}
