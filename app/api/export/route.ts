import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { toCsv } from "@/lib/csv";
import { formatDate, formatPriceMinor } from "@/lib/format";

const HEADERS = [
  "id",
  "title",
  "subtitle",
  "mediaType",
  "edition",
  "isbn",
  "issn",
  "publicationYear",
  "numPages",
  "dimensions",
  "format",
  "publisher",
  "placeOfPublication",
  "genre",
  "languageCode",
  "languageOther",
  "notes",
  "acquisitionDate",
  "acquisitionPrice",
  "listPrice",
  "readStatus",
  "signed",
  "condition",
  "conditionNotes",
  "shelfLocation",
  "coverPath",
  "status",
  "createdAt",
  "authors",
  "collections",
  "series",
];

export async function GET() {
  const { familyId } = await getFamilyContext();
  if (!familyId) {
    return new Response("Unauthorized", { status: 401 });
  }

  const books = await prisma.book.findMany({
    where: { familyId },
    orderBy: { title: "asc" },
    include: {
      authors: { include: { author: { select: { name: true } } } },
      collections: { include: { collection: { select: { name: true } } } },
      seriesSlots: { include: { series: { select: { name: true } } } },
    },
  });

  const rows = books.map((book) => [
    book.id,
    book.title,
    book.subtitle ?? "",
    book.mediaType,
    book.edition ?? "",
    book.isbn ?? "",
    book.issn ?? "",
    book.publicationYear ?? "",
    book.numPages ?? "",
    book.dimensions ?? "",
    book.format ?? "",
    book.publisher ?? "",
    book.placeOfPublication ?? "",
    book.genre ?? "",
    book.languageCode,
    book.languageOther ?? "",
    book.notes ?? "",
    formatDate(book.acquisitionDate),
    book.acquisitionPriceMinor !== null
      ? formatPriceMinor(book.acquisitionPriceMinor)
      : "",
    book.listPriceMinor !== null
      ? formatPriceMinor(book.listPriceMinor)
      : "",
    book.readStatus === null ? "" : book.readStatus ? "true" : "false",
    book.signed === null ? "" : book.signed ? "true" : "false",
    book.condition ?? "",
    book.conditionNotes ?? "",
    book.shelfLocation ?? "",
    book.coverPath ?? "",
    book.status,
    book.createdAt.toISOString(),
    book.authors.map((entry) => entry.author.name).join(", "),
    book.collections.map((entry) => entry.collection.name).join(", "),
    book.seriesSlots.map((entry) => entry.series.name).join(", "),
  ]);

  const csv = toCsv([HEADERS, ...rows]);
  const stamp = new Date().toISOString().slice(0, 10);

  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tsundoku-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
