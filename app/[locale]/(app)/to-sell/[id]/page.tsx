import { Plus, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { BookPicker } from "@/components/books/book-picker";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { archiveBook } from "@/lib/actions/books";
import {
  addBookToSellGroup,
  deleteSellGroup,
  moveBookToSellGroup,
  removeBookFromSellGroup,
  renameSellGroup,
} from "@/lib/actions/sell-groups";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { formatPriceMinor } from "@/lib/format";
import { ARCHIVE_REASON_OPTIONS, CONDITION_OPTIONS } from "@/lib/options";

export default async function SellGroupPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const group = await prisma.sellGroup.findFirst({
    where: { id, familyId },
    include: {
      items: {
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

  const t = await getTranslations("sell");
  const enums = await getTranslations("enums");
  const common = await getTranslations("common");

  if (!group) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-muted-foreground">{t("notFound")}</p>
        <Link href="/to-sell" className="text-sm text-primary hover:underline">
          {t("backToGroups")}
        </Link>
      </div>
    );
  }

  const [otherGroups, availableBooks] = await Promise.all([
    prisma.sellGroup.findMany({
      where: { familyId, id: { not: group.id } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.book.findMany({
      where: {
        familyId,
        status: "CATALOGUE",
        sellGroupItems: { none: {} },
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

  const conditionLabel = (value: string | null) => {
    if (!value) return null;
    const option = CONDITION_OPTIONS.find((entry) => entry.value === value);
    return option ? enums(`condition.${option.key}`) : value;
  };

  const smallSelect =
    "rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-primary";
  const inputClass =
    "w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link
          href="/to-sell"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← {t("backToGroups")}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {group.name}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("bookCount", { count: group.items.length })}
        </p>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t("detailBooks")}</h2>
        {group.items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("noBooks")}
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {group.items.map((entry) => (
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
                    {entry.book.condition
                      ? ` · ${conditionLabel(entry.book.condition)}`
                      : ""}
                  </p>
                </div>

                {entry.book.acquisitionPriceMinor !== null && (
                  <span className="shrink-0 text-sm font-medium">
                    {formatPriceMinor(entry.book.acquisitionPriceMinor)} лв.
                  </span>
                )}

                <form action={removeBookFromSellGroup}>
                  <input type="hidden" name="groupId" value={group.id} />
                  <input type="hidden" name="bookId" value={entry.bookId} />
                  <button
                    type="submit"
                    className="rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted"
                  >
                    {t("remove")}
                  </button>
                </form>

                {otherGroups.length > 0 && (
                  <form
                    action={moveBookToSellGroup}
                    className="flex items-center gap-1"
                  >
                    <input type="hidden" name="fromGroupId" value={group.id} />
                    <input type="hidden" name="bookId" value={entry.bookId} />
                    <select
                      name="toGroupId"
                      required
                      defaultValue=""
                      aria-label={t("moveTo")}
                      className={smallSelect}
                    >
                      <option value="" disabled>
                        {t("moveTo")}
                      </option>
                      {otherGroups.map((option) => (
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
                  <input
                    type="hidden"
                    name="redirectTo"
                    value={`/to-sell/${group.id}`}
                  />
                  <select
                    name="reason"
                    defaultValue="SOLD"
                    aria-label={t("archiveReason")}
                    className={smallSelect}
                  >
                    {ARCHIVE_REASON_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {enums(`archiveReason.${option.key}`)}
                      </option>
                    ))}
                  </select>
                  <ConfirmSubmitButton
                    message={t("archiveConfirm")}
                    className="rounded-md border border-red-300 px-2 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    {t("archiveAction")}
                  </ConfirmSubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">{t("addExisting")}</h2>
        {bookOptions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{common("none")}</p>
        ) : (
          <form
            action={addBookToSellGroup}
            className="flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="groupId" value={group.id} />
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
        <form action={renameSellGroup} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={group.id} />
          <div className="min-w-56 flex-1">
            <label
              htmlFor="sell-group-rename"
              className="mb-1 block text-sm font-medium"
            >
              {t("namePlaceholder")}
            </label>
            <input
              id="sell-group-rename"
              name="name"
              required
              maxLength={120}
              defaultValue={group.name}
              className={inputClass}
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
        <h2 className="mb-2 text-sm font-semibold">{t("deleteGroup")}</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {t("deleteConfirm")}
        </p>
        <form action={deleteSellGroup}>
          <input type="hidden" name="id" value={group.id} />
          <input type="hidden" name="locale" value={locale} />
          <ConfirmSubmitButton
            message={t("deleteConfirm")}
            className="inline-flex items-center gap-2 rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <Trash2 className="h-4 w-4" />
            {t("deleteGroup")}
          </ConfirmSubmitButton>
        </form>
      </section>
    </div>
  );
}
