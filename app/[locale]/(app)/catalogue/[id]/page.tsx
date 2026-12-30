import { Archive, Pencil } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { BookCoverPicker } from "@/components/catalogue/book-cover-picker";
import { archiveBook } from "@/lib/actions/books";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { formatDate, formatPriceMinor } from "@/lib/format";
import { languageLabel } from "@/lib/languages";
import {
  ARCHIVE_REASON_OPTIONS,
  CONDITION_OPTIONS,
  FORMAT_OPTIONS,
  MEDIA_TYPE_OPTIONS,
  STATUS_OPTIONS,
} from "@/lib/options";

function Field({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm">{value}</dd>
    </div>
  );
}

export default async function BookDetailPage({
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
      authors: { include: { author: { select: { id: true, name: true } } } },
      collections: {
        include: { collection: { select: { id: true, name: true } } },
      },
      createdBy: { select: { name: true, displayName: true } },
      changes: {
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { name: true, displayName: true } },
        },
      },
    },
  });

  const t = await getTranslations("book");
  const logT = await getTranslations("bookLog");
  const enums = await getTranslations("enums");
  const common = await getTranslations("common");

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

  const enumLabel = (
    options: readonly { value: string; key: string }[],
    namespace: string,
    value: string,
  ) => {
    const option = options.find((entry) => entry.value === value);
    return option ? enums(`${namespace}.${option.key}`) : value;
  };

  const fieldLabels: Record<string, string> = {
    title: "fields.title",
    subtitle: "fields.subtitle",
    mediaType: "fields.mediaType",
    edition: "fields.edition",
    isbn: "fields.isbn",
    issn: "fields.issn",
    publicationYear: "fields.publicationYear",
    numPages: "fields.numPages",
    dimensions: "fields.dimensions",
    format: "fields.format",
    publisher: "fields.publisher",
    placeOfPublication: "fields.placeOfPublication",
    genre: "fields.genre",
    language: "fields.language",
    languageOther: "fields.languageOther",
    notes: "fields.notes",
    acquisitionDate: "fields.acquisitionDate",
    acquisitionPrice: "fields.acquisitionPrice",
    listPrice: "fields.listPrice",
    readStatus: "fields.readStatus",
    signed: "fields.signed",
    condition: "fields.condition",
    conditionNotes: "fields.conditionNotes",
    shelfLocation: "fields.shelfLocation",
    status: "fields.status",
    authors: "fields.authors",
    collections: "fields.collections",
    cover: "fields.cover",
  };

  const relationFields = new Set(["collection", "wishlist", "series", "sellGroup"]);

  const changeFieldLabel = (field: string) =>
    relationFields.has(field)
      ? logT(`fields.${field}`)
      : fieldLabels[field]
        ? t(fieldLabels[field])
        : field;

  const changeValue = (field: string, raw: string | null) => {
    if (raw === null || raw === "") return "—";
    switch (field) {
      case "condition":
        return enumLabel(CONDITION_OPTIONS, "condition", raw);
      case "format":
        return enumLabel(FORMAT_OPTIONS, "format", raw);
      case "mediaType":
        return enumLabel(MEDIA_TYPE_OPTIONS, "mediaType", raw);
      case "status":
        return enumLabel(STATUS_OPTIONS, "status", raw);
      case "language":
        return languageLabel(raw);
      case "readStatus":
        return raw === "true"
          ? enums("readState.read")
          : enums("readState.unread");
      case "signed":
        return raw === "true" ? logT("yes") : logT("no");
      case "acquisitionPrice":
      case "listPrice":
        return formatPriceMinor(Number(raw));
      default:
        return raw;
    }
  };

  const describeChange = (change: (typeof book.changes)[number]) => {
    switch (change.action) {
      case "created":
        return logT("created");
      case "archived":
        return logT("archived", {
          reason:
            change.after && change.field === "reason"
              ? enumLabel(ARCHIVE_REASON_OPTIONS, "archiveReason", change.after)
              : change.after ?? "",
        });
      case "restored":
        return logT("restored");
      case "cover_added":
        return logT("coverAdded");
      case "cover_changed":
        return logT("coverChanged");
      case "cover_removed":
        return logT("coverRemoved");
      case "added":
      case "removed":
      case "updated": {
        const field = change.field ?? "";
        const label = changeFieldLabel(field);
        if (change.action === "added") {
          return relationFields.has(field)
            ? logT("addedTo", {
                field: label,
                value: changeValue(field, change.after),
              })
            : logT("added", {
                field: label,
                value: changeValue(field, change.after),
              });
        }
        if (change.action === "removed") {
          return relationFields.has(field)
            ? logT("removedFrom", {
                field: label,
                value: changeValue(field, change.before),
              })
            : logT("removed", {
                field: label,
                value: changeValue(field, change.before),
              });
        }
        return logT("updated", {
          field: label,
          before: changeValue(field, change.before),
          after: changeValue(field, change.after),
        });
      }
      default:
        return change.field
          ? `${change.action} ${change.field}`
          : change.action;
    }
  };

  const changeDateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const changeUserName = (change: (typeof book.changes)[number]) =>
    change.user
      ? change.user.displayName || change.user.name
      : logT("unknownUser");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-start gap-4">
          {book.coverPath && (
            <img
              src={`/api/images/${book.coverPath}`}
              alt={book.title}
              className="h-40 w-auto rounded-lg border border-border object-cover"
            />
          )}
          <div className="min-w-0">
            <Link href="/catalogue" className="text-sm text-muted-foreground hover:underline">
              ← {t("backToCatalogue")}
            </Link>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              {book.title}
            </h1>
            {book.subtitle && (
              <p className="mt-0.5 text-lg font-medium text-muted-foreground">
                {book.subtitle}
              </p>
            )}
            <p className="mt-1 text-sm text-muted-foreground">
              {book.authors
                .map((entry) => entry.author.name)
                .join(", ") || t("noAuthors")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BookCoverPicker
            bookId={book.id}
            locale={locale}
            currentCoverPath={book.coverPath}
          />
          <Link
            href={`/catalogue/${book.id}/edit`}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            <Pencil className="h-4 w-4" />
            {common("edit")}
          </Link>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-4 text-sm font-semibold">{t("details")}</h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            label={t("fields.mediaType")}
            value={enumLabel(MEDIA_TYPE_OPTIONS, "mediaType", book.mediaType)}
          />
          <Field
            label={t("fields.status")}
            value={enumLabel(STATUS_OPTIONS, "status", book.status)}
          />
          <Field label={t("fields.edition")} value={book.edition} />
          <Field label={t("fields.isbn")} value={book.isbn} />
          <Field label={t("fields.issn")} value={book.issn} />
          <Field
            label={t("fields.publicationYear")}
            value={book.publicationYear}
          />
          <Field label={t("fields.numPages")} value={book.numPages} />
          <Field label={t("fields.dimensions")} value={book.dimensions} />
          <Field
            label={t("fields.format")}
            value={
              book.format
                ? enumLabel(FORMAT_OPTIONS, "format", book.format)
                : null
            }
          />
          <Field
            label={t("fields.genre")}
            value={book.genre}
          />
          <Field label={t("fields.publisher")} value={book.publisher} />
          <Field
            label={t("fields.placeOfPublication")}
            value={book.placeOfPublication}
          />
          <Field
            label={t("fields.language")}
            value={
              book.languageCode === "other"
                ? book.languageOther
                : languageLabel(book.languageCode)
            }
          />
          <Field
            label={t("fields.acquisitionDate")}
            value={formatDate(book.acquisitionDate)}
          />
          <Field
            label={t("fields.acquisitionPrice")}
            value={
              book.acquisitionPriceMinor !== null
                ? formatPriceMinor(book.acquisitionPriceMinor)
                : null
            }
          />
          <Field
            label={t("fields.listPrice")}
            value={
              book.listPriceMinor !== null
                ? formatPriceMinor(book.listPriceMinor)
                : null
            }
          />
          <Field
            label={t("fields.readStatus")}
            value={
              book.readStatus === null
                ? null
                : enums(
                    book.readStatus ? "readState.read" : "readState.unread",
                  )
            }
          />
          <Field
            label={t("fields.signed")}
            value={book.signed ? "✓" : null}
          />
          <Field
            label={t("fields.condition")}
            value={
              book.condition
                ? enumLabel(CONDITION_OPTIONS, "condition", book.condition)
                : null
            }
          />
          <Field
            label={t("fields.shelfLocation")}
            value={book.shelfLocation}
          />
          <Field
            label={t("fields.conditionNotes")}
            value={book.conditionNotes}
          />
          <Field
            label={t("fields.notes")}
            value={book.notes}
          />
          <Field
            label={t("createdAt")}
            value={formatDate(book.createdAt)}
          />
          <Field
            label={t("createdBy")}
            value={book.createdBy.displayName || book.createdBy.name}
          />
        </dl>

        {book.authors.length > 0 && (
          <div className="mt-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("fields.authors")}
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              {book.authors.map((entry) => (
                <Link
                  key={entry.authorId}
                  href={`/authors/${entry.authorId}`}
                  className="rounded-full bg-muted px-2.5 py-1 text-xs hover:underline"
                >
                  {entry.author.name}
                </Link>
              ))}
            </div>
          </div>
        )}

        {book.collections.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("fields.collections")}
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              {book.collections.map((entry) => (
                <Link
                  key={entry.collectionId}
                  href={`/collections/${entry.collectionId}`}
                  className="rounded-full bg-muted px-2.5 py-1 text-xs hover:underline"
                >
                  {entry.collection.name}
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Archive className="h-4 w-4" />
          {t("archiveTitle")}
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("archiveDescription")}
        </p>
        <form action={archiveBook} className="mt-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={book.id} />
          <input type="hidden" name="locale" value={locale} />
          <div>
            <label
              htmlFor="archive-reason"
              className="mb-1 block text-sm font-medium"
            >
              {t("archiveReason")}
            </label>
            <select
              id="archive-reason"
              name="reason"
              defaultValue="ARCHIVED"
              className="rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            >
              {ARCHIVE_REASON_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {enums(`archiveReason.${option.key}`)}
                </option>
              ))}
            </select>
          </div>
          <ConfirmSubmitButton
            message={t("archiveConfirm")}
            className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            {t("archiveAction")}
          </ConfirmSubmitButton>
        </form>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-4 text-sm font-semibold">{logT("title")}</h2>
        {book.changes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{logT("empty")}</p>
        ) : (
          <ol className="space-y-3">
            {book.changes.map((change) => (
              <li
                key={change.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-3 last:border-b-0 last:pb-0"
              >
                <p className="text-sm">{describeChange(change)}</p>
                <p className="shrink-0 text-xs text-muted-foreground">
                  {changeUserName(change)} ·{" "}
                  <time dateTime={change.createdAt.toISOString()}>
                    {changeDateFormat.format(change.createdAt)}
                  </time>
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
