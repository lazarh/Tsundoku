import { Plus, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { BookPicker } from "@/components/books/book-picker";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { archiveBook } from "@/lib/actions/books";
import {
  addBookToCollection,
  deleteCollection,
  moveBookToCollection,
  removeBookFromCollection,
  renameCollection,
} from "@/lib/actions/collections";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { ARCHIVE_REASON_OPTIONS } from "@/lib/options";

export default async function CollectionDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const collection = await prisma.collection.findFirst({
    where: { id, familyId },
    include: {
      books: {
        include: {
          book: {
            include: {
              authors: { include: { author: { select: { name: true } } } },
            },
          },
        },
        orderBy: { book: { title: "asc" } },
      },
    },
  });

  const t = await getTranslations("collections");
  const enums = await getTranslations("enums");
  const common = await getTranslations("common");

  if (!collection) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-muted-foreground">{t("notFound")}</p>
        <Link href="/collections" className="text-sm text-primary hover:underline">
          {t("backToCollections")}
        </Link>
      </div>
    );
  }

  const [otherCollections, availableBooks] = await Promise.all([
    prisma.collection.findMany({
      where: { familyId, id: { not: collection.id } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.book.findMany({
      where: {
        familyId,
        collections: { none: { collectionId: collection.id } },
      },
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        isbn: true,
        authors: { select: { author: { select: { name: true } } } },
      },
    }),
  ]);

  const bookOptions = availableBooks.map((book) => ({
    id: book.id,
    title: book.title,
    authors: book.authors.map((entry) => entry.author.name).join(", "),
    isbn: book.isbn,
  }));

  const smallSelect =
    "rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/collections"
            className="text-sm text-muted-foreground hover:underline"
          >
            ← {t("backToCollections")}
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {collection.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("bookCount", { count: collection.books.length })}
          </p>
        </div>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t("detailBooks")}</h2>
        {collection.books.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("noBooks")}
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {collection.books.map((entry) => (
              <li
                key={entry.bookId}
                className="flex flex-wrap items-center gap-2 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/catalogue/${entry.book.id}`}
                    className="truncate text-sm font-medium hover:underline"
                  >
                    {entry.book.title}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {entry.book.authors
                      .map((authorLink) => authorLink.author.name)
                      .join(", ")}
                    {entry.book.publicationYear
                      ? ` · ${entry.book.publicationYear}`
                      : ""}
                  </p>
                </div>

                <form action={removeBookFromCollection}>
                  <input type="hidden" name="collectionId" value={collection.id} />
                  <input type="hidden" name="bookId" value={entry.bookId} />
                  <button
                    type="submit"
                    className="rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted"
                  >
                    {t("remove")}
                  </button>
                </form>

                {otherCollections.length > 0 && (
                  <form
                    action={moveBookToCollection}
                    className="flex items-center gap-1"
                  >
                    <input type="hidden" name="fromCollectionId" value={collection.id} />
                    <input type="hidden" name="bookId" value={entry.bookId} />
                    <select
                      name="toCollectionId"
                      required
                      defaultValue=""
                      aria-label={t("moveTo")}
                      className={smallSelect}
                    >
                      <option value="" disabled>
                        {t("moveTo")}
                      </option>
                      {otherCollections.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted"
                    >
                      {t("move")}
                    </button>
                  </form>
                )}

                <form action={archiveBook} className="flex items-center gap-1">
                  <input type="hidden" name="id" value={entry.bookId} />
                  <input type="hidden" name="locale" value={locale} />
                  <select
                    name="reason"
                    defaultValue="ARCHIVED"
                    aria-label={t("remove")}
                    className={smallSelect}
                  >
                    {ARCHIVE_REASON_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {enums(`archiveReason.${option.key}`)}
                      </option>
                    ))}
                  </select>
                  <ConfirmSubmitButton
                    message={t("remove")}
                    className="rounded-md border border-red-300 px-2 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    {common("archive")}
                  </ConfirmSubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">{t("addExisting")}</h2>
        {availableBooks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noBooks")}</p>
        ) : (
          <form
            action={addBookToCollection}
            className="flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="collectionId" value={collection.id} />
            <BookPicker
              key={bookOptions.length}
              name="bookId"
              books={bookOptions}
              label={t("selectBook")}
              className="min-w-64 flex-1"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
            >
              <Plus className="h-4 w-4" />
              {t("add")}
            </button>
          </form>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-4 text-sm font-semibold">{t("renameTitle")}</h2>
        <form action={renameCollection} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={collection.id} />
          <div className="min-w-56 flex-1">
            <label
              htmlFor="collection-rename"
              className="mb-1 block text-sm font-medium"
            >
              {t("namePlaceholder")}
            </label>
            <input
              id="collection-rename"
              name="name"
              required
              maxLength={120}
              defaultValue={collection.name}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            {t("saveName")}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-red-200 bg-card p-5 dark:border-red-900/40">
        <h2 className="mb-2 text-sm font-semibold">{t("deleteCollection")}</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {t("deleteDescription")}
        </p>
        <form action={deleteCollection}>
          <input type="hidden" name="id" value={collection.id} />
          <input type="hidden" name="locale" value={locale} />
          <ConfirmSubmitButton
            message={t("deleteConfirm")}
            className="inline-flex items-center gap-2 rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <Trash2 className="h-4 w-4" />
            {t("deleteCollection")}
          </ConfirmSubmitButton>
        </form>
      </section>
    </div>
  );
}
