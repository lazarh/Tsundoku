import { prisma } from "@/lib/db";

const DEFAULT_GROUP_NAMES = {
  en: { sell: "To sell", exchange: "To exchange" },
  bg: { sell: "За продажба", exchange: "За размяна" },
} as const;

export async function ensureBookInSellGroup(
  familyId: string,
  locale: string,
  bookId: string,
): Promise<string | null> {
  await ensureDefaultSellGroups(familyId, locale);

  const existing = await prisma.sellGroupItem.findFirst({
    where: { bookId },
    select: { bookId: true },
  });
  if (existing) return null;

  const group = await prisma.sellGroup.findFirst({
    where: { familyId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  if (!group) return null;

  await prisma.sellGroupItem.upsert({
    where: { groupId_bookId: { groupId: group.id, bookId } },
    create: { groupId: group.id, bookId },
    update: {},
  });

  return group.name;
}

/**
 * Ensures every family has the two default sell/exchange groups. Existing
 * FOR_SALE books that were created before groups existed are attached to the
 * "To sell" group.
 */
export async function ensureDefaultSellGroups(
  familyId: string,
  locale: string,
): Promise<void> {
  const existing = await prisma.sellGroup.count({ where: { familyId } });
  if (existing > 0) return;

  const names = locale.toLowerCase().startsWith("bg")
    ? DEFAULT_GROUP_NAMES.bg
    : DEFAULT_GROUP_NAMES.en;

  try {
    await prisma.$transaction(async (tx) => {
      if ((await tx.sellGroup.count({ where: { familyId } })) > 0) return;

      const sellGroup = await tx.sellGroup.create({
        data: { familyId, name: names.sell },
      });
      await tx.sellGroup.create({
        data: { familyId, name: names.exchange },
      });

      const ungrouped = await tx.book.findMany({
        where: {
          familyId,
          status: "FOR_SALE",
          sellGroupItems: { none: {} },
        },
        select: { id: true },
      });

      if (ungrouped.length > 0) {
        await tx.sellGroupItem.createMany({
          data: ungrouped.map((book) => ({
            groupId: sellGroup.id,
            bookId: book.id,
          })),
          skipDuplicates: true,
        });
      }
    });
  } catch {
    // A concurrent request created the defaults first; unique constraints win.
  }
}
