"use client";

import { Loader2, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { BookForm } from "@/components/books/book-form";
import {
  bookFormInitialFrom,
  type BookLookupResult,
} from "@/lib/book-mapping";
import { normalizeIsbn } from "@/lib/isbn";

type Duplicate = { id: string; title: string };
type CollectionOption = { id: string; name: string };

export function BookLookup({
  locale,
  collections,
  listId,
}: {
  locale: string;
  collections: CollectionOption[];
  listId: string;
}) {
  const t = useTranslations("wishlists");
  const scanT = useTranslations("scan");

  const [mode, setMode] = useState<"isbn" | "title">("isbn");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<BookLookupResult[] | null>(null);
  const [duplicate, setDuplicate] = useState<Duplicate | null>(null);
  const [searchedIsbn, setSearchedIsbn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{
    isbn: string;
    result?: BookLookupResult;
  } | null>(null);

  if (prefill) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setPrefill(null)}
          className="text-sm text-muted-foreground hover:underline"
        >
          ← {t("backToSearch")}
        </button>
        <BookForm
          locale={locale}
          collections={collections}
          listId={listId}
          defaultStatus="WISHLIST"
          stayOnPage
          onSaved={() => {
            setPrefill(null);
            setSuccess(t("savedToWishlist"));
          }}
          initial={{
            ...bookFormInitialFrom(prefill.isbn, prefill.result),
            status: "WISHLIST",
          }}
        />
      </div>
    );
  }

  async function runSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setResults(null);
    setDuplicate(null);
    setSearchedIsbn("");
    setSearching(true);

    try {
      if (mode === "isbn") {
        const isbn = normalizeIsbn(query);
        if (!isbn) {
          setError(scanT("invalidIsbn"));
          return;
        }
        setSearchedIsbn(isbn);
        const response = await fetch(
          `/api/scan/lookup?isbn=${encodeURIComponent(isbn)}&lang=${encodeURIComponent(locale)}`,
        );
        if (!response.ok) throw new Error();
        const data = (await response.json()) as {
          duplicate: Duplicate | null;
          results: BookLookupResult[];
        };
        setDuplicate(data.duplicate ?? null);
        setResults(data.results);
        if (data.results.length === 0 && !data.duplicate) {
          setError(scanT("noResults"));
        }
      } else {
        const trimmed = query.trim();
        if (trimmed.length < 2) {
          setError(scanT("noResults"));
          return;
        }
        const response = await fetch(
          `/api/scan/lookup?q=${encodeURIComponent(trimmed)}&lang=${encodeURIComponent(locale)}`,
        );
        if (!response.ok) throw new Error();
        const data = (await response.json()) as {
          results: BookLookupResult[];
        };
        setResults(data.results);
        if (data.results.length === 0) setError(scanT("noResults"));
      }
    } catch {
      setError(scanT("searchError"));
    } finally {
      setSearching(false);
    }
  }

  function selectResult(result: BookLookupResult) {
    setSuccess(null);
    setPrefill({
      isbn: result.isbn ?? searchedIsbn,
      result,
    });
  }

  function manualEntry() {
    setSuccess(null);
    const trimmed = query.trim();
    if (mode === "isbn") {
      setPrefill({ isbn: normalizeIsbn(trimmed) ?? trimmed });
    } else {
      setPrefill({
        isbn: "",
        result: trimmed
          ? { source: "serper", title: trimmed, authors: [] }
          : undefined,
      });
    }
  }

  return (
    <div className="space-y-6">
      {success && <p className="text-sm text-green-600">{success}</p>}
      <p className="text-sm text-muted-foreground">{t("lookupHelp")}</p>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 text-sm font-semibold">{t("lookupTitle")}</h2>
        <form onSubmit={runSearch} className="flex flex-wrap gap-2">
          <select
            value={mode}
            onChange={(event) => {
              const next = event.target.value as "isbn" | "title";
              if (next === mode) return;
              setMode(next);
              setQuery("");
              setResults(null);
              setDuplicate(null);
              setSearchedIsbn("");
              setError(null);
            }}
            className="rounded-md border border-border bg-background px-2.5 py-1.5 text-sm"
          >
            <option value="isbn">{scanT("searchIsbn")}</option>
            <option value="title">{scanT("searchTitle")}</option>
          </select>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            required
            placeholder={
              mode === "isbn"
                ? scanT("isbnPlaceholder")
                : scanT("titlePlaceholder")
            }
            className="min-w-56 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {searching ? scanT("searching") : scanT("search")}
          </button>
        </form>

        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

        {duplicate && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/20">
            <p>{scanT("alreadyInCatalogue", { title: duplicate.title })}</p>
            <Link
              href={`/catalogue/${duplicate.id}`}
              className="text-xs font-medium text-primary hover:underline"
            >
              {scanT("viewExisting")}
            </Link>
          </div>
        )}

        {results && results.length > 0 && (
          <div className="mt-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {scanT("resultsTitle")}
            </h3>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {results.map((result, index) => (
                <li
                  key={`${result.title}-${index}`}
                  className="flex flex-wrap items-center gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {result.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {result.authors.join(", ")}
                      {result.publisher ? ` · ${result.publisher}` : ""}
                      {result.publicationYear
                        ? ` · ${result.publicationYear}`
                        : ""}
                    </p>
                    <p className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                      {scanT(`providers.${result.source}`)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectResult(result)}
                    className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    {scanT("use")}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={manualEntry}
          className="mt-3 text-sm text-muted-foreground hover:underline"
        >
          {scanT("manualEntry")}
        </button>
      </section>
    </div>
  );
}
