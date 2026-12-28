import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { BookPicker } from "@/components/books/book-picker";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import {
  addBookToWishlist,
  deleteWishlist,
  promoteBook,
  removeBookFromWishlist,
  renameWishlist,
} from "@/lib/actions/wishlists";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function WishlistDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const list = await prisma.wishlistList.findFirst({
    where: { id, familyId },
    include: {
      items: {
        include: {
          book: {
            include: {
              authors: {
                include: { author: { select: { name: true } } },
              },
            },
          },
        },
        orderBy: { book: { title: "asc" } },
      },
    },
  });

  const t = await getTranslations("wishlists");
  const common = await getTranslations("common");

  if (!list) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-muted-foreground">{t("notFound")}</p>
        <Link href="/to-acquire" className="text-sm text-primary hover:underline">
          {t("backToWishlists")}
        </Link>
      </div>
    );
  }

  const [availableBooks, collections] = await Promise.all([
    prisma.book.findMany({
      where: {
        familyId,
        status: { in: ["CATALOGUE", "WISHLIST"] },
        wishlistItems: { none: { listId: list.id } },
      },
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        isbn: true,
        authors: { select: { author: { select: { name: true } } } },
      },
    }),
    prisma.collection.findMany({
      where: { familyId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const bookOptions = availableBooks.map((book) => ({
    id: book.id,
    title: book.title,
    authors: book.authors.map((entry) => entry.author.name).join(", "),
    isbn: book.isbn,
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/to-acquire"
            className="text-sm text-muted-foreground hover:underline"
          >
            ← {t("backToWishlists")}
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {list.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("bookCount", { count: list.items.length })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/to-acquire/${list.id}/new`}
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            {t("newBook")}
          </Link>
          <form action={deleteWishlist}>
            <input type="hidden" name="id" value={list.id} />
            <input type="hidden" name="locale" value={locale} />
            <ConfirmSubmitButton
              message={t("deleteConfirm")}
              className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              {t("deleteWishlist")}
            </ConfirmSubmitButton>
          </form>
        </div>
      </div>

      {list.items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {t("noBooks")}
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {list.items.map((entry) => (
            <li key={entry.bookId} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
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
                <form action={removeBookFromWishlist}>
                  <input type="hidden" name="listId" value={list.id} />
                  <input type="hidden" name="bookId" value={entry.bookId} />
                  <button
                    type="submit"
                    className="rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted"
                  >
                    {t("remove")}
                  </button>
                </form>
              </div>

              <details className="rounded-lg border border-border px-3 py-2">
                <summary className="cursor-pointer text-xs font-medium text-primary">
                  {t("promote")}
                </summary>
                <form action={promoteBook} className="mt-3 space-y-3">
                  <input type="hidden" name="bookId" value={entry.bookId} />
                  <p className="text-xs text-muted-foreground">
                    {t("promoteDescription")}
                  </p>
                  {collections.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {collections.map((collection) => (
                        <label
                          key={collection.id}
                          className="flex items-center gap-1.5 rounded border border-border px-2 py-1 text-xs"
                        >
                          <input
                            type="checkbox"
                            name="collectionIds"
                            value={collection.id}
                          />
                          {collection.name}
                        </label>
                      ))}
                    </div>
                  )}
                  <button
                    type="submit"
                    className="rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    {t("promoteAction")}
                  </button>
                </form>
              </details>
            </li>
          ))}
        </ul>
      )}

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">{t("addExisting")}</h2>
        {availableBooks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{common("none")}</p>
        ) : (
          <form action={addBookToWishlist} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="listId" value={list.id} />
            <BookPicker
              key={bookOptions.length}
              name="bookId"
              books={bookOptions}
              label={t("selectBook")}
              className="min-w-64 flex-1"
            />
            <button
              type="submit"
              className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
            >
              {t("add")}
            </button>
          </form>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">{t("renameTitle")}</h2>
        <form action={renameWishlist} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={list.id} />
          <input
            name="name"
            required
            maxLength={200}
            defaultValue={list.name}
            className="min-w-56 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            {t("saveName")}
          </button>
        </form>
      </section>
    </div>
  );
}
