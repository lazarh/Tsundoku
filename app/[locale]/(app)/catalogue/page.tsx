import type { BookStatus, BookCondition, BookFormat, MediaType, Prisma } from "@prisma/client";
import { BookOpen, LayoutGrid, List, ScanLine } from "lucide-react";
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

const PAGE_SIZE = 24;

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

const statusClasses: Record<string, string> = {
  CATALOGUE:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  WISHLIST: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  FOR_SALE: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
};

export default async function CataloguePage({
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

  const q = single(sp.q).trim();
  const status = single(sp.status);
  const language = single(sp.language);
  const format = single(sp.format);
  const mediaType = single(sp.mediaType);
  const condition = single(sp.condition);
  const read = single(sp.read);
  const collectionId = single(sp.collectionId);
  const authorId = single(sp.authorId);
  const publisher = single(sp.publisher).trim();
  const year = single(sp.year).trim();
  const sort = single(sp.sort) || "added";
  const order = single(sp.order) || (sort === "added" ? "desc" : "asc");
  const page = Math.max(1, Number.parseInt(single(sp.page), 10) || 1);
  const showTiles = single(sp.view) === "tiles";

  const where: Prisma.BookWhereInput = { familyId };

  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { authors: { some: { author: { name: { contains: q, mode: "insensitive" } } } } },
      { publisher: { contains: q, mode: "insensitive" } },
      { isbn: { contains: q } },
      { issn: { contains: q } },
      { shelfLocation: { contains: q, mode: "insensitive" } },
    ];
  }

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
  if (read === "read") where.readStatus = true;
  if (read === "unread") where.readStatus = false;
  if (collectionId) where.collections = { some: { collectionId } };
  if (authorId) where.authors = { some: { authorId } };
  if (publisher) where.publisher = { contains: publisher, mode: "insensitive" };
  if (year) where.publicationYear = Number.parseInt(year, 10) || -1;

  const [books, collections, authors] = await Promise.all([
    prisma.book.findMany({
      where,
      include: {
        authors: { include: { author: { select: { id: true, name: true } } } },
        collections: {
          include: { collection: { select: { id: true, name: true } } },
        },
      },
    }),
    prisma.collection.findMany({
      where: { familyId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.author.findMany({
      where: { familyId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const conditionRank = new Map<string, number>(
    CONDITION_VALUES.map((value, index) => [value, index]),
  );
  const direction = order === "desc" ? -1 : 1;
  const firstAuthor = (book: (typeof books)[number]) =>
    book.authors[0]?.author.name ?? "";

  books.sort((a, b) => {
    let result = 0;
    switch (sort) {
      case "title":
        result = a.title.localeCompare(b.title, locale);
        break;
      case "author":
        result = firstAuthor(a).localeCompare(firstAuthor(b), locale);
        break;
      case "year":
        result = (a.publicationYear ?? 0) - (b.publicationYear ?? 0);
        break;
      case "condition":
        result =
          (conditionRank.get(a.condition ?? "") ?? -1) -
          (conditionRank.get(b.condition ?? "") ?? -1);
        break;
      case "read":
        result =
          (a.readStatus === true ? 1 : 0) - (b.readStatus === true ? 1 : 0);
        break;
      default:
        result = a.createdAt.getTime() - b.createdAt.getTime();
    }
    if (result === 0) result = a.title.localeCompare(b.title, locale);
    return result * direction;
  });

  const total = books.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = books.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const t = await getTranslations("catalogue");
  const enums = await getTranslations("enums");
  const common = await getTranslations("common");

  const optionLabel = (value: string) => {
    const map: Record<string, readonly { value: string; key: string }[]> = {
      status: STATUS_OPTIONS,
      format: FORMAT_OPTIONS,
      mediaType: MEDIA_TYPE_OPTIONS,
      condition: CONDITION_OPTIONS,
    };
    const namespace: Record<string, string> = {
      status: "status",
      format: "format",
      mediaType: "mediaType",
      condition: "condition",
    };
    const option = map[value]?.find((entry) => entry.value === value);
    return option ? enums(`${namespace[value]}.${option.key}`) : value;
  };

  function pageHref(targetPage: number) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(sp)) {
      if (key !== "page" && typeof value === "string" && value) {
        query.set(key, value);
      }
    }
    query.set("page", String(targetPage));
    return `/catalogue?${query.toString()}`;
  }

  function viewHref(nextView: "list" | "tiles") {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(sp)) {
      if (key !== "view" && typeof value === "string" && value) {
        query.set(key, value);
      }
    }
    if (nextView === "tiles") query.set("view", "tiles");
    const queryString = query.toString();
    return queryString ? `/catalogue?${queryString}` : "/catalogue";
  }

  const resetHref = showTiles ? "/catalogue?view=tiles" : "/catalogue";

  const inputClass =
    "rounded-md border border-border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("results", { count: total })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t("viewMode")}
            className="inline-flex items-center rounded-md border border-border p-0.5"
          >
            <Link
              href={viewHref("list")}
              aria-label={t("viewList")}
              aria-current={!showTiles ? "page" : undefined}
              title={t("viewList")}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-sm font-medium transition-colors ${
                !showTiles
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <List className="h-4 w-4" />
              <span className="hidden sm:inline">{t("viewListShort")}</span>
            </Link>
            <Link
              href={viewHref("tiles")}
              aria-label={t("viewTiles")}
              aria-current={showTiles ? "page" : undefined}
              title={t("viewTiles")}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-sm font-medium transition-colors ${
                showTiles
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
              <span className="hidden sm:inline">{t("viewTilesShort")}</span>
            </Link>
          </div>
          <Link
            href="/scan"
            className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            <ScanLine className="h-4 w-4" />
            {t("scan")}
          </Link>
          <Link
            href="/catalogue/new"
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            {t("addBook")}
          </Link>
        </div>
      </div>

      <form className="space-y-3 rounded-xl border border-border bg-card p-4">
        {showTiles && <input type="hidden" name="view" value="tiles" />}
        <div className="flex flex-wrap gap-2">
          <input
            name="q"
            defaultValue={q}
            placeholder={t("searchPlaceholder")}
            className={`${inputClass} min-w-64 flex-1`}
          />
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
          >
            {common("search")}
          </button>
          <Link
            href={resetHref}
            className="rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
          >
            {common("reset")}
          </Link>
        </div>

        <div className="flex flex-wrap gap-2">
          <select name="status" defaultValue={status} className={inputClass}>
            <option value="">{t("status")}: {t("all")}</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`status.${option.key}`)}
              </option>
            ))}
          </select>

          <select name="language" defaultValue={language} className={inputClass}>
            <option value="">{t("language")}: {t("all")}</option>
            {LANGUAGES.map((entry) => (
              <option key={entry.code} value={entry.code}>
                {entry.label}
              </option>
            ))}
          </select>

          <select name="mediaType" defaultValue={mediaType} className={inputClass}>
            <option value="">{t("mediaType")}: {t("all")}</option>
            {MEDIA_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`mediaType.${option.key}`)}
              </option>
            ))}
          </select>

          <select name="format" defaultValue={format} className={inputClass}>
            <option value="">{t("format")}: {t("all")}</option>
            {FORMAT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`format.${option.key}`)}
              </option>
            ))}
          </select>

          <select name="condition" defaultValue={condition} className={inputClass}>
            <option value="">{t("condition")}: {t("all")}</option>
            {CONDITION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`condition.${option.key}`)}
              </option>
            ))}
          </select>

          <select name="read" defaultValue={read} className={inputClass}>
            <option value="">{t("readState")}: {t("all")}</option>
            <option value="read">{enums("readState.read")}</option>
            <option value="unread">{enums("readState.unread")}</option>
          </select>

          <select name="collectionId" defaultValue={collectionId} className={inputClass}>
            <option value="">{t("collection")}: {t("all")}</option>
            {collections.map((collection) => (
              <option key={collection.id} value={collection.id}>
                {collection.name}
              </option>
            ))}
          </select>

          <select name="authorId" defaultValue={authorId} className={inputClass}>
            <option value="">{t("author")}: {t("all")}</option>
            {authors.map((author) => (
              <option key={author.id} value={author.id}>
                {author.name}
              </option>
            ))}
          </select>

          <input
            name="publisher"
            defaultValue={publisher}
            placeholder={t("publisher")}
            className={`${inputClass} w-36`}
          />
          <input
            name="year"
            type="number"
            defaultValue={year}
            placeholder={t("year")}
            className={`${inputClass} w-24`}
          />

          <select name="sort" defaultValue={sort} className={inputClass}>
            <option value="added">{t("sort")}: {t("sortAdded")}</option>
            <option value="title">{t("sort")}: {t("sortTitle")}</option>
            <option value="author">{t("sort")}: {t("sortAuthor")}</option>
            <option value="year">{t("sort")}: {t("sortYear")}</option>
            <option value="condition">{t("sort")}: {t("sortCondition")}</option>
            <option value="read">{t("sort")}: {t("sortRead")}</option>
          </select>

          <select name="order" defaultValue={order} className={inputClass}>
            <option value="asc">{t("sortAsc")}</option>
            <option value="desc">{t("sortDesc")}</option>
          </select>

          <button
            type="submit"
            className="rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
          >
            {common("apply")}
          </button>
        </div>
      </form>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center">
          <BookOpen className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : showTiles ? (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((book) => (
            <li key={book.id} className="min-w-0">
              <Link
                href={`/catalogue/${book.id}`}
                className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/50 hover:shadow-sm"
              >
                <div className="aspect-[2/3] w-full overflow-hidden bg-muted">
                  {book.coverPath ? (
                    <img
                      src={`/api/images/${book.coverPath}`}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs font-medium text-muted-foreground">
                      {book.mediaType === "BOOK"
                        ? "BK"
                        : book.mediaType.slice(0, 2)}
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-3">
                  <p className="line-clamp-2 text-sm font-medium group-hover:underline">
                    {book.title}
                  </p>
                  <span
                    className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-medium ${statusClasses[book.status] ?? ""}`}
                  >
                    {optionLabel(book.status)}
                  </span>
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {book.authors
                      .map((entry) => entry.author.name)
                      .join(", ") || t("unknownAuthor")}
                    {book.publicationYear
                      ? ` · ${book.publicationYear}`
                      : ""}
                  </p>
                  {book.publisher && (
                    <p className="mt-auto truncate text-[11px] text-muted-foreground">
                      {book.publisher}
                    </p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {visible.map((book) => (
            <li key={book.id} className="flex items-center gap-3 px-4 py-3">
              {book.coverPath ? (
                <img
                  src={`/api/images/${book.coverPath}`}
                  alt=""
                  className="h-12 w-8 shrink-0 rounded object-cover"
                />
              ) : (
                <div className="flex h-12 w-8 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-medium text-muted-foreground">
                  {book.mediaType === "BOOK" ? "BK" : book.mediaType.slice(0, 2)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/catalogue/${book.id}`}
                    className="truncate text-sm font-medium hover:underline"
                  >
                    {book.title}
                  </Link>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClasses[book.status] ?? ""}`}
                  >
                    {optionLabel(book.status)}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {book.authors.map((entry) => entry.author.name).join(", ") ||
                    t("unknownAuthor")}
                  {book.publicationYear ? ` · ${book.publicationYear}` : ""}
                  {book.publisher ? ` · ${book.publisher}` : ""}
                </p>
                {book.collections.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {book.collections.map((entry) => (
                      <span
                        key={entry.collectionId}
                        className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                      >
                        {entry.collection.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="hidden shrink-0 text-right text-xs text-muted-foreground sm:block">
                {book.condition ? (
                  <p>{optionLabel(book.condition)}</p>
                ) : null}
                {book.shelfLocation ? (
                  <p>
                    {t("shelf")}: {book.shelfLocation}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          {currentPage > 1 ? (
            <Link href={pageHref(currentPage - 1)} className="hover:underline">
              ← {t("previous")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            {t("page", { page: currentPage, pages })}
          </span>
          {currentPage < pages ? (
            <Link href={pageHref(currentPage + 1)} className="hover:underline">
              {t("next")} →
            </Link>
          ) : (
            <span />
          )}
        </div>
      )}
    </div>
  );
}
