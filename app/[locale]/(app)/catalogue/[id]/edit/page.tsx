import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { BookForm, type BookFormInitial } from "@/components/books/book-form";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { formatDate } from "@/lib/format";

export default async function EditBookPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const book = await prisma.book.findFirst({
    where: { id, familyId },
    include: {
      authors: { include: { author: { select: { name: true } } } },
      collections: { select: { collectionId: true } },
    },
  });

  const t = await getTranslations("book");

  if (!book) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-muted-foreground">{t("notFound")}</p>
        <Link href="/catalogue" className="text-sm text-primary hover:underline">
          {t("backToCatalogue")}
        </Link>
      </div>
    );
  }

  const collections = await prisma.collection.findMany({
    where: { familyId },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const initial: BookFormInitial = {
    id: book.id,
    title: book.title,
    subtitle: book.subtitle ?? undefined,
    mediaType: book.mediaType,
    edition: book.edition ?? undefined,
    isbn: book.isbn ?? undefined,
    issn: book.issn ?? undefined,
    publicationYear: book.publicationYear,
    numPages: book.numPages,
    dimensions: book.dimensions ?? undefined,
    format: book.format,
    publisher: book.publisher ?? undefined,
    placeOfPublication: book.placeOfPublication ?? undefined,
    genre: book.genre ?? undefined,
    languageCode: book.languageCode,
    languageOther: book.languageOther ?? undefined,
    notes: book.notes ?? undefined,
    acquisitionDate: book.acquisitionDate
      ? formatDate(book.acquisitionDate)
      : null,
    acquisitionPriceMinor: book.acquisitionPriceMinor,
    listPriceMinor: book.listPriceMinor,
    readStatus: book.readStatus,
    signed: book.signed,
    condition: book.condition,
    conditionNotes: book.conditionNotes ?? undefined,
    shelfLocation: book.shelfLocation ?? undefined,
    status: book.status,
    authorsText: book.authors
      .map((entry) => entry.author.name)
      .join(", "),
    collectionIds: book.collections.map((entry) => entry.collectionId),
    coverPath: book.coverPath,
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("editTitle")}
      </h1>
      <BookForm locale={locale} initial={initial} collections={collections} />
    </div>
  );
}
