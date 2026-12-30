import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export async function GET() {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) {
    return new Response("Unauthorized", { status: 401 });
  }

  const membership = await prisma.member.findFirst({
    where: { organizationId: familyId, userId: session.user.id },
    select: { role: true },
  });

  if (membership?.role !== "owner") {
    return new Response("Forbidden", { status: 403 });
  }

  const [family, authors, collections, books, series, wishlists, archived, sellGroups] =
    await Promise.all([
      prisma.organization.findUnique({
        where: { id: familyId },
        select: { name: true },
      }),
      prisma.author.findMany({
        where: { familyId },
        select: { id: true, name: true, aliases: { select: { alias: true } } },
      }),
      prisma.collection.findMany({
        where: { familyId },
        select: { id: true, name: true, createdAt: true },
      }),
      prisma.book.findMany({
        where: { familyId },
        include: {
          authors: { select: { authorId: true } },
          collections: { select: { collectionId: true } },
          images: { select: { path: true, createdAt: true } },
          changes: {
            orderBy: { createdAt: "asc" },
            select: {
              action: true,
              field: true,
              before: true,
              after: true,
              userId: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.series.findMany({
        where: { familyId },
        include: {
          slots: { select: { id: true, position: true, bookId: true } },
        },
      }),
      prisma.wishlistList.findMany({
        where: { familyId },
        include: {
          items: { select: { bookId: true, fromCatalogue: true } },
        },
      }),
      prisma.archivedBook.findMany({ where: { familyId } }),
      prisma.sellGroup.findMany({
        where: { familyId },
        include: { items: { select: { bookId: true } } },
      }),
    ]);

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    familyName: family?.name ?? "",
    authors,
    collections,
    books,
    series,
    wishlists,
    archived,
    sellGroups,
  };

  const stamp = new Date().toISOString().slice(0, 10);

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="tsundoku-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
