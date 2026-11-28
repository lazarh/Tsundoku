import type { BookCondition, BookFormat, BookStatus, MediaType, Prisma } from "@prisma/client";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { LANGUAGES } from "@/lib/languages";
import {
  CONDITION_OPTIONS,
  CONDITION_VALUES,
  FORMAT_OPTIONS,
  FORMAT_VALUES,
  MEDIA_TYPE_OPTIONS,
  MEDIA_TYPE_VALUES,
  STATUS_OPTIONS,
  STATUS_VALUES,
} from "@/lib/options";

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

function Bars({
  title,
  entries,
  emptyLabel,
  formatKey,
}: {
  title: string;
  entries: [string, number][];
  emptyLabel: string;
  formatKey?: (value: string) => string;
}) {
  if (entries.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-2 text-sm font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      </section>
    );
  }

  const max = Math.max(...entries.map(([, value]) => value), 1);

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      <ul className="space-y-2">
        {entries.map(([key, value]) => (
          <li key={key}>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate">
                {formatKey ? formatKey(key) : key}
              </span>
              <span className="shrink-0 text-muted-foreground">{value}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded bg-muted">
              <div
                className="h-full rounded bg-primary"
                style={{ width: `${Math.max(4, (value / max) * 100)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function StatisticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const status = single(sp.status);
  const language = single(sp.language);
  const format = single(sp.format);
  const mediaType = single(sp.mediaType);
  const condition = single(sp.condition);
  const yearFrom = Number.parseInt(single(sp.yearFrom), 10);
  const yearTo = Number.parseInt(single(sp.yearTo), 10);

  const where: Prisma.BookWhereInput = { familyId };
  if ((STATUS_VALUES as readonly string[]).includes(status)) {
    where.status = status as BookStatus;
  }
  if (language) where.languageCode = language;
  if ((FORMAT_VALUES as readonly string[]).includes(format)) {
    where.format = format as BookFormat;
  }
  if ((MEDIA_TYPE_VALUES as readonly string[]).includes(mediaType)) {
    where.mediaType = mediaType as MediaType;
  }
  if ((CONDITION_VALUES as readonly string[]).includes(condition)) {
    where.condition = condition as BookCondition;
  }
  if (Number.isFinite(yearFrom) || Number.isFinite(yearTo)) {
    where.publicationYear = {
      ...(Number.isFinite(yearFrom) ? { gte: yearFrom } : {}),
      ...(Number.isFinite(yearTo) ? { lte: yearTo } : {}),
    };
  }

  const books = await prisma.book.findMany({
    where,
    select: {
      status: true,
      publicationYear: true,
      languageCode: true,
      publisher: true,
      authors: { select: { author: { select: { name: true } } } },
    },
  });

  const count = (values: (string | null | undefined)[]) => {
    const map = new Map<string, number>();
    for (const value of values) {
      if (!value) continue;
      map.set(value, (map.get(value) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };

  const byStatus = count(books.map((book) => book.status));
  const byYear = count(books.map((book) => (book.publicationYear ? String(book.publicationYear) : null))).sort(
    (a, b) => Number(a[0]) - Number(b[0]),
  );
  const byLanguage = count(books.map((book) => book.languageCode));
  const byPublisher = count(books.map((book) => book.publisher)).slice(0, 20);
  const authorCounts = new Map<string, number>();
  for (const book of books) {
    for (const link of book.authors) {
      authorCounts.set(link.author.name, (authorCounts.get(link.author.name) ?? 0) + 1);
    }
  }
  const byAuthor = [...authorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);

  const t = await getTranslations("statistics");
  const enums = await getTranslations("enums");

  const labelFor = (
    options: readonly { value: string; key: string }[],
    namespace: string,
    value: string,
  ) => {
    const option = options.find((entry) => entry.value === value);
    return option ? enums(`${namespace}.${option.key}`) : value;
  };

  const inputClass =
    "rounded-md border border-border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("total", { count: books.length })}
        </p>
      </div>

      <form className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap gap-2">
          <select name="status" defaultValue={status} className={inputClass}>
            <option value="">{t("status")}: —</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`status.${option.key}`)}
              </option>
            ))}
          </select>
          <select name="language" defaultValue={language} className={inputClass}>
            <option value="">{t("language")}: —</option>
            {LANGUAGES.map((entry) => (
              <option key={entry.code} value={entry.code}>
                {entry.label}
              </option>
            ))}
          </select>
          <select name="mediaType" defaultValue={mediaType} className={inputClass}>
            <option value="">{t("mediaType")}: —</option>
            {MEDIA_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`mediaType.${option.key}`)}
              </option>
            ))}
          </select>
          <select name="format" defaultValue={format} className={inputClass}>
            <option value="">{t("format")}: —</option>
            {FORMAT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`format.${option.key}`)}
              </option>
            ))}
          </select>
          <select name="condition" defaultValue={condition} className={inputClass}>
            <option value="">{t("condition")}: —</option>
            {CONDITION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`condition.${option.key}`)}
              </option>
            ))}
          </select>
          <input
            name="yearFrom"
            type="number"
            defaultValue={single(sp.yearFrom)}
            placeholder={t("yearFrom")}
            className={`${inputClass} w-24`}
          />
          <input
            name="yearTo"
            type="number"
            defaultValue={single(sp.yearTo)}
            placeholder={t("yearTo")}
            className={`${inputClass} w-24`}
          />
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
          >
            {t("apply")}
          </button>
          <Link
            href="/statistics"
            className="rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
          >
            {t("reset")}
          </Link>
        </div>
      </form>

      <div className="grid gap-4 lg:grid-cols-2">
        <Bars
          title={t("byStatus")}
          entries={byStatus}
          emptyLabel={t("empty")}
          formatKey={(value) => labelFor(STATUS_OPTIONS, "status", value)}
        />
        <Bars title={t("byLanguage")} entries={byLanguage} emptyLabel={t("empty")} />
        <Bars title={t("byYear")} entries={byYear} emptyLabel={t("empty")} />
        <Bars title={t("byAuthor")} entries={byAuthor} emptyLabel={t("empty")} />
        <Bars title={t("byPublisher")} entries={byPublisher} emptyLabel={t("empty")} />
      </div>
    </div>
  );
}
