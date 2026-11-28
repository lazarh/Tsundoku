import { Tag } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { archiveBook } from "@/lib/actions/books";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { formatPriceMinor } from "@/lib/format";
import { ARCHIVE_REASON_OPTIONS, CONDITION_OPTIONS } from "@/lib/options";

export default async function ToSellPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const books = await prisma.book.findMany({
    where: { familyId, status: "FOR_SALE" },
    orderBy: { createdAt: "desc" },
    include: {
      authors: { include: { author: { select: { name: true } } } },
    },
  });

  const t = await getTranslations("sell");
  const enums = await getTranslations("enums");

  const conditionLabel = (value: string | null) => {
    if (!value) return null;
    const option = CONDITION_OPTIONS.find((entry) => entry.value === value);
    return option ? enums(`condition.${option.key}`) : value;
  };

  const smallSelect =
    "rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("listingCount", { count: books.length })}
          </p>
        </div>
        <Link
          href="/to-sell/new"
          className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
        >
          {t("addListing")}
        </Link>
      </div>

      {books.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center">
          <Tag className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {books.map((book) => (
            <li key={book.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <Link
                  href={`/catalogue/${book.id}`}
                  className="truncate text-sm font-medium hover:underline"
                >
                  {book.title}
                </Link>
                <p className="truncate text-xs text-muted-foreground">
                  {book.authors
                    .map((entry) => entry.author.name)
                    .join(", ")}
                  {book.publicationYear ? ` · ${book.publicationYear}` : ""}
                  {book.condition
                    ? ` · ${conditionLabel(book.condition)}`
                    : ""}
                </p>
              </div>
              {book.acquisitionPriceMinor !== null && (
                <span className="shrink-0 text-sm font-medium">
                  {formatPriceMinor(book.acquisitionPriceMinor)} лв.
                </span>
              )}
              <form action={archiveBook} className="flex items-center gap-1">
                <input type="hidden" name="id" value={book.id} />
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="redirectTo" value="/to-sell" />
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
    </div>
  );
}
