import { LANGUAGE_CODES } from "@/lib/languages";
import { lookupAiByIsbn, lookupAiByTitle } from "@/lib/metadata-ai";
import type { UsageContext } from "@/lib/usage";

export type MetadataSource = "openlibrary" | "googlebooks" | "serper";

export type MetadataResult = {
  source: MetadataSource;
  title: string;
  subtitle?: string;
  authors: string[];
  publisher?: string;
  placeOfPublication?: string;
  publicationYear?: number;
  isbn?: string;
  languageCode?: string;
  numPages?: number;
  dimensions?: string;
  genre?: string;
  notes?: string;
  listPriceMinor?: number;
  coverUrl?: string;
};

export type MetadataMode = "serper" | "google";

const FETCH_OPTIONS: RequestInit = {
  cache: "no-store",
  headers: {
    "User-Agent": "Tsundoku/0.1 (family library catalogue)",
    Accept: "application/json",
  },
};

const PROVIDER_TIMEOUT_MS = 8000;

function providerFetch(url: string): Promise<Response> {
  // A new signal per request: AbortSignal.timeout() is single-use, so creating
  // it at module scope would abort every request once the first timeout
  // elapsed (which made lookups work only right after a restart).
  return fetch(url, {
    ...FETCH_OPTIONS,
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
}

function googleKeyParam(): string {
  const key = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  return key ? `&key=${encodeURIComponent(key)}` : "";
}

function parseYear(value: unknown): number | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const match = String(value).match(/\d{4}/);
  if (!match) return undefined;
  const year = Number(match[0]);
  return year >= 1 && year <= 2100 ? year : undefined;
}

function normalizeLanguage(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const code = value.toLowerCase().slice(0, 2);
  return LANGUAGE_CODES.includes(code) ? code : undefined;
}

function clean(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text || undefined;
}

type GoogleVolume = {
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    pageCount?: number;
    language?: string;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: { type?: string; identifier?: string }[];
  };
};

async function googleBooks(query: string, maxResults = 8): Promise<MetadataResult[]> {
  try {
    const response = await providerFetch(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=${maxResults}${googleKeyParam()}`,
    );
    if (!response.ok) {
      console.warn(`[metadata] googlebooks responded ${response.status}`);
      return [];
    }
    const payload = (await response.json()) as { items?: GoogleVolume[] };

    return (payload.items ?? [])
      .filter((item) => Boolean(item.volumeInfo?.title))
      .map((item) => {
        const info = item.volumeInfo!;
        return {
          source: "googlebooks" as const,
          title: clean(info.title)!,
          subtitle: clean(info.subtitle),
          authors: info.authors ?? [],
          publisher: clean(info.publisher),
          publicationYear: parseYear(info.publishedDate),
          isbn: info.industryIdentifiers?.find((identifier) =>
            identifier.type?.startsWith("ISBN"),
          )?.identifier,
          languageCode: normalizeLanguage(info.language),
          numPages: info.pageCount,
          coverUrl: (
            info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail
          )?.replace(/^http:/, "https:"),
        };
      });
  } catch (error) {
    console.warn(
      "[metadata] googlebooks failed:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

async function openLibraryByIsbn(isbn: string): Promise<MetadataResult[]> {
  try {
    const response = await providerFetch(
      `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
    );
    if (!response.ok) {
      console.warn(`[metadata] openlibrary responded ${response.status}`);
      return [];
    }
    const payload = (await response.json()) as Record<
      string,
      {
        title?: string;
        subtitle?: string;
        authors?: { name?: string }[];
        publishers?: { name?: string }[];
        publish_places?: { name?: string }[];
        publish_date?: string;
        number_of_pages?: number;
        cover?: { medium?: string; large?: string };
      }
    >;
    const entry = payload[`ISBN:${isbn}`];
    if (!entry?.title) return [];

    return [
      {
        source: "openlibrary",
        title: entry.title,
        subtitle: clean(entry.subtitle),
        authors: (entry.authors ?? [])
          .map((author) => clean(author.name))
          .filter((name): name is string => Boolean(name)),
        publisher: clean(entry.publishers?.[0]?.name),
        placeOfPublication: clean(entry.publish_places?.[0]?.name),
        publicationYear: parseYear(entry.publish_date),
        isbn,
        numPages: entry.number_of_pages,
        coverUrl: entry.cover?.large ?? entry.cover?.medium,
      },
    ];
  } catch (error) {
    console.warn(
      "[metadata] openlibrary failed:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

async function openLibraryByTitle(query: string): Promise<MetadataResult[]> {
  try {
    const response = await providerFetch(
      `https://openlibrary.org/search.json?title=${encodeURIComponent(query)}&limit=8&fields=title,subtitle,author_name,first_publish_year,publisher,isbn,cover_i`,
    );
    if (!response.ok) {
      console.warn(`[metadata] openlibrary responded ${response.status}`);
      return [];
    }
    const payload = (await response.json()) as {
      docs?: {
        title?: string;
        subtitle?: string;
        author_name?: string[];
        first_publish_year?: number;
        publisher?: string[];
        isbn?: string[];
        cover_i?: number;
      }[];
    };

    return (payload.docs ?? [])
      .filter((doc) => Boolean(doc.title))
      .map((doc) => ({
        source: "openlibrary" as const,
        title: doc.title!,
        subtitle: clean(doc.subtitle),
        authors: doc.author_name ?? [],
        publisher: clean(doc.publisher?.[0]),
        publicationYear: doc.first_publish_year,
        isbn: doc.isbn?.[0],
        coverUrl: doc.cover_i
          ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
          : undefined,
      }));
  } catch (error) {
    console.warn(
      "[metadata] openlibrary failed:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

/**
 * ISBN lookup: Serper + OpenAI by default (when configured), otherwise Google
 * Books with Open Library as the fallback.
 */
export async function lookupByIsbn(
  isbn: string,
  options?: { locale?: string; mode?: MetadataMode; usage?: UsageContext },
): Promise<MetadataResult[]> {
  if (options?.mode !== "google") {
    const ai = await lookupAiByIsbn(isbn, options?.locale, options?.usage);
    if (ai.length > 0) return ai;
  }

  const google = await googleBooks(`isbn:${isbn}`);
  if (google.length > 0) return google;

  return openLibraryByIsbn(isbn);
}

const MAX_TITLE_RESULTS = 10;

function mergeTitleResults(groups: MetadataResult[][]): MetadataResult[] {
  const merged = new Map<string, MetadataResult>();
  for (const group of groups) {
    for (const result of group) {
      const key = `${result.title.toLowerCase()}|${(result.authors[0] ?? "").toLowerCase()}`;
      if (!merged.has(key)) merged.set(key, result);
    }
  }
  return [...merged.values()];
}

/** Title lookup: Serper + OpenAI when selected, otherwise Google + Open Library. */
export async function lookupByTitle(
  query: string,
  options?: { locale?: string; mode?: MetadataMode; usage?: UsageContext },
): Promise<MetadataResult[]> {
  if (options?.mode !== "google") {
    const ai = await lookupAiByTitle(query, options?.locale, options?.usage);
    if (ai.length >= MAX_TITLE_RESULTS) {
      return ai.slice(0, MAX_TITLE_RESULTS);
    }

    const [google, openLibrary] = await Promise.all([
      googleBooks(query),
      openLibraryByTitle(query),
    ]);
    const fallback = mergeTitleResults([google, openLibrary]).sort((a, b) =>
      a.title.localeCompare(b.title),
    );

    return mergeTitleResults([ai, fallback]).slice(0, MAX_TITLE_RESULTS);
  }

  const [google, openLibrary] = await Promise.all([
    googleBooks(query),
    openLibraryByTitle(query),
  ]);

  return mergeTitleResults([google, openLibrary])
    .sort((a, b) => a.title.localeCompare(b.title))
    .slice(0, MAX_TITLE_RESULTS);
}
