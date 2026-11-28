import * as cheerio from "cheerio";
import { LANGUAGE_CODES } from "@/lib/languages";

export type MetadataSource = "cobiss" | "openlibrary" | "googlebooks";

export type MetadataResult = {
  source: MetadataSource;
  title: string;
  authors: string[];
  publisher?: string;
  publicationYear?: number;
  isbn?: string;
  languageCode?: string;
  numPages?: number;
  coverUrl?: string;
};

const FETCH_OPTIONS: RequestInit = {
  cache: "no-store",
  signal: AbortSignal.timeout(8000),
  headers: {
    "User-Agent": "Tsundoku/0.1 (family library catalogue)",
    Accept: "application/json,text/html;q=0.9,*/*;q=0.8",
  },
};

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

async function openLibraryByIsbn(isbn: string): Promise<MetadataResult[]> {
  try {
    const response = await fetch(
      `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
      FETCH_OPTIONS,
    );
    if (!response.ok) return [];
    const payload = (await response.json()) as Record<
      string,
      {
        title?: string;
        authors?: { name?: string }[];
        publishers?: { name?: string }[];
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
        authors: (entry.authors ?? [])
          .map((author) => clean(author.name))
          .filter((name): name is string => Boolean(name)),
        publisher: clean(entry.publishers?.[0]?.name),
        publicationYear: parseYear(entry.publish_date),
        isbn,
        numPages: entry.number_of_pages,
        coverUrl: entry.cover?.large ?? entry.cover?.medium,
      },
    ];
  } catch {
    return [];
  }
}

async function googleBooksByIsbn(isbn: string): Promise<MetadataResult[]> {
  try {
    const response = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`,
      FETCH_OPTIONS,
    );
    if (!response.ok) return [];
    const payload = (await response.json()) as {
      items?: {
        volumeInfo?: {
          title?: string;
          authors?: string[];
          publisher?: string;
          publishedDate?: string;
          pageCount?: number;
          language?: string;
          imageLinks?: { thumbnail?: string; smallThumbnail?: string };
        };
      }[];
    };

    return (payload.items ?? [])
      .map((item) => item.volumeInfo)
      .filter((info): info is NonNullable<typeof info> => Boolean(info?.title))
      .map((info) => ({
        source: "googlebooks" as const,
        title: info.title!,
        authors: info.authors ?? [],
        publisher: clean(info.publisher),
        publicationYear: parseYear(info.publishedDate),
        isbn,
        languageCode: normalizeLanguage(info.language),
        numPages: info.pageCount,
        coverUrl: (info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail)?.replace(
          /^http:/,
          "https:",
        ),
      }));
  } catch {
    return [];
  }
}

async function cobissByIsbn(isbn: string): Promise<MetadataResult[]> {
  try {
    const response = await fetch(
      `https://plus.bg.cobiss.net/opac7/bib/search?q=${encodeURIComponent(isbn)}`,
      FETCH_OPTIONS,
    );
    if (!response.ok) return [];
    const html = await response.text();
    const $ = cheerio.load(html);

    const meta = (name: string) => $(`meta[name="${name}"]`).attr("content");
    const title = clean(meta("citation_title")) ?? clean($("h1").first().text());
    if (!title) return [];

    const authors = $('meta[name="citation_author"]')
      .map((_, element) => clean($(element).attr("content")))
      .get()
      .filter((name): name is string => Boolean(name));

    return [
      {
        source: "cobiss",
        title,
        authors,
        publisher: clean(meta("citation_publisher")),
        publicationYear: parseYear(meta("citation_publication_date")),
        isbn: clean(meta("citation_isbn")) ?? isbn,
      },
    ];
  } catch {
    return [];
  }
}

async function openLibraryByTitle(query: string): Promise<MetadataResult[]> {
  try {
    const response = await fetch(
      `https://openlibrary.org/search.json?title=${encodeURIComponent(query)}&limit=8&fields=title,author_name,first_publish_year,publisher,isbn,cover_i`,
      FETCH_OPTIONS,
    );
    if (!response.ok) return [];
    const payload = (await response.json()) as {
      docs?: {
        title?: string;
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
        authors: doc.author_name ?? [],
        publisher: clean(doc.publisher?.[0]),
        publicationYear: doc.first_publish_year,
        isbn: doc.isbn?.[0],
        coverUrl: doc.cover_i
          ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
          : undefined,
      }));
  } catch {
    return [];
  }
}

async function googleBooksByTitle(query: string): Promise<MetadataResult[]> {
  try {
    const response = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(query)}&maxResults=8`,
      FETCH_OPTIONS,
    );
    if (!response.ok) return [];
    const payload = (await response.json()) as {
      items?: {
        volumeInfo?: {
          title?: string;
          authors?: string[];
          publisher?: string;
          publishedDate?: string;
          pageCount?: number;
          language?: string;
          imageLinks?: { thumbnail?: string };
          industryIdentifiers?: { type?: string; identifier?: string }[];
        };
      }[];
    };

    return (payload.items ?? [])
      .map((item) => item.volumeInfo)
      .filter((info): info is NonNullable<typeof info> => Boolean(info?.title))
      .map((info) => ({
        source: "googlebooks" as const,
        title: info.title!,
        authors: info.authors ?? [],
        publisher: clean(info.publisher),
        publicationYear: parseYear(info.publishedDate),
        isbn: info.industryIdentifiers?.find((identifier) =>
          identifier.type?.startsWith("ISBN"),
        )?.identifier,
        languageCode: normalizeLanguage(info.language),
        numPages: info.pageCount,
        coverUrl: info.imageLinks?.thumbnail?.replace(/^http:/, "https:"),
      }));
  } catch {
    return [];
  }
}

function byTitle(a: MetadataResult, b: MetadataResult): number {
  return a.title.localeCompare(b.title);
}

/** ISBN lookup chain: Cobiss for Bulgarian prefixes, then Open Library, then Google Books. */
export async function lookupByIsbn(isbn: string): Promise<MetadataResult[]> {
  const isBulgarian = isbn.startsWith("978954") || isbn.startsWith("978619");

  if (isBulgarian) {
    const cobiss = await cobissByIsbn(isbn);
    if (cobiss.length > 0) return cobiss;
  }

  const openLibrary = await openLibraryByIsbn(isbn);
  if (openLibrary.length > 0) return openLibrary;

  return googleBooksByIsbn(isbn);
}

/** Title lookup: Open Library and Google Books, merged. */
export async function lookupByTitle(query: string): Promise<MetadataResult[]> {
  const [openLibrary, googleBooks] = await Promise.all([
    openLibraryByTitle(query),
    googleBooksByTitle(query),
  ]);

  const merged = new Map<string, MetadataResult>();
  for (const result of [...openLibrary, ...googleBooks]) {
    const key = `${result.title.toLowerCase()}|${(result.authors[0] ?? "").toLowerCase()}`;
    if (!merged.has(key)) merged.set(key, result);
  }

  return [...merged.values()].sort(byTitle).slice(0, 12);
}
