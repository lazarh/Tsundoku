import { LANGUAGE_CODES } from "@/lib/languages";

export type MetadataSource = "openlibrary" | "googlebooks";

export function containsCyrillic(value: string): boolean {
  return /[\u0400-\u04FF]/.test(value);
}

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
  /** Google Books volume id, used to look up the localized title. */
  googleId?: string;
};

export type LocalizedPageMetadata = {
  title: string;
  authors?: string[];
};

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
  id?: string;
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
          title: clean(
            info.subtitle ? `${info.title}: ${info.subtitle}` : info.title,
          )!,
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
          googleId: item.id,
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
      `https://openlibrary.org/search.json?title=${encodeURIComponent(query)}&limit=8&fields=title,author_name,first_publish_year,publisher,isbn,cover_i`,
    );
    if (!response.ok) {
      console.warn(`[metadata] openlibrary responded ${response.status}`);
      return [];
    }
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
  } catch (error) {
    console.warn(
      "[metadata] openlibrary failed:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

/**
 * Google Books pages may be served as windows-1251. Decode using the charset
 * from the Content-Type header (or the document's meta charset).
 */
export function decodeHtmlBody(
  buffer: Uint8Array,
  contentType: string,
): string {
  const bytes = Buffer.from(buffer);
  const head = bytes.subarray(0, 2048).toString("latin1");
  const headerCharset = contentType.match(/charset=["']?([^\s;"']+)/i)?.[1];
  const metaCharset = head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  const charset = (headerCharset ?? metaCharset ?? "utf-8").toLowerCase();

  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return bytes.toString("utf-8");
  }
}

/**
 * The Google Books API returns a transliterated title for some Bulgarian
 * editions, but the localized volume page exposes the Cyrillic title in
 * `og:title` (and often the author in the page `<title>`). Parse it so we can
 * either find a Cyrillic API record or merge the localized values.
 */
export function parseGooglePageMetadata(
  html: string,
): LocalizedPageMetadata | undefined {
  const ogMatch =
    html.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i,
    ) ??
    html.match(
      /<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:title["']/i,
    );
  const ogTitle = ogMatch ? decodeHtmlEntities(ogMatch[1]).trim() : "";

  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch
    ? decodeHtmlEntities(titleMatch[1])
        .replace(/\s*-\s*Google (Книги|Books)\s*$/i, "")
        .trim()
    : "";
  const parts = pageTitle.split(/\s+-\s+/);

  const title = ogTitle || parts[0];
  if (!title || !containsCyrillic(title)) return undefined;

  const parsedAuthors = parts
    .slice(1)
    .join(" - ")
    .split(/\s*,\s*/)
    .map((author) => author.trim())
    .filter(Boolean);

  return {
    title,
    authors:
      parsedAuthors.length > 0 && parsedAuthors.some(containsCyrillic)
        ? parsedAuthors
        : undefined,
  };
}

/**
 * Fetches the localized Google Books volume page. The page may be served as
 * windows-1251, so decode using its declared charset.
 */
async function googleVolumeLocalized(
  googleId: string,
): Promise<LocalizedPageMetadata | undefined> {
  try {
    const response = await fetch(
      `https://books.google.com/books?id=${encodeURIComponent(googleId)}&hl=bg`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        headers: {
          "User-Agent": "Tsundoku/0.1 (family library catalogue)",
          Accept: "text/html",
        },
      },
    );
    if (!response.ok) return undefined;

    const html = decodeHtmlBody(
      new Uint8Array(await response.arrayBuffer()),
      response.headers.get("content-type") ?? "",
    );
    return parseGooglePageMetadata(html);
  } catch {
    return undefined;
  }
}

function sortEnriched(
  candidates: MetadataResult[],
  targetYear: number | undefined,
  isbn: string,
): MetadataResult[] {
  const sorted = [...candidates].sort((a, b) =>
    targetYear == null
      ? 0
      : Math.abs((a.publicationYear ?? 0) - targetYear) -
        Math.abs((b.publicationYear ?? 0) - targetYear),
  );

  const seen = new Set<string>();
  return sorted
    .filter((result) => {
      const key = result.title.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 3)
    .map((result) => ({ ...result, isbn }));
}

/**
 * Google often stores Bulgarian editions with a transliterated title (e.g.
 * "Vremeubežište") while another record carries the Cyrillic title. When the
 * app locale is Bulgarian, find the Cyrillic record, keeping the scanned ISBN.
 */
async function enrichBulgarian(
  isbn: string,
  google: MetadataResult[],
  locale?: string,
): Promise<MetadataResult[]> {
  if (locale !== "bg" || google.length === 0) return google;

  const top = google[0];
  const isBulgarian =
    top.languageCode === "bg" ||
    isbn.startsWith("978954") ||
    isbn.startsWith("978619");

  if (!isBulgarian || containsCyrillic(top.title)) return google;

  const localized = top.googleId
    ? await googleVolumeLocalized(top.googleId)
    : undefined;

  const queries: string[] = [];
  if (localized) queries.push(`intitle:${localized.title}`);
  const latinTitle = top.title.replace(/"/g, "").trim();
  if (latinTitle) queries.push(`intitle:${latinTitle}`);

  for (const query of queries) {
    const candidates = await googleBooks(query, 12);
    const cyrillic = candidates.filter(
      (candidate) =>
        candidate.languageCode === "bg" && containsCyrillic(candidate.title),
    );
    if (cyrillic.length > 0) {
      return sortEnriched(cyrillic, top.publicationYear, isbn);
    }
  }

  // No separate Cyrillic API record: use the localized page metadata itself.
  if (localized) {
    return [
      {
        ...top,
        title: localized.title,
        authors:
          localized.authors && localized.authors.length > 0
            ? localized.authors
            : top.authors,
        isbn,
      },
      ...google.slice(1),
    ];
  }

  return google;
}

/**
 * ISBN lookup: Google Books first (requires GOOGLE_BOOKS_API_KEY for reliable
 * quota; without it the anonymous quota is quickly exhausted), Open Library as
 * the fallback.
 */
export async function lookupByIsbn(
  isbn: string,
  options?: { locale?: string },
): Promise<MetadataResult[]> {
  const google = await googleBooks(`isbn:${isbn}`);
  if (google.length > 0) {
    return enrichBulgarian(isbn, google, options?.locale);
  }
  return openLibraryByIsbn(isbn);
}

/** Title lookup: Google Books and Open Library, merged. */
export async function lookupByTitle(
  query: string,
  options?: { locale?: string },
): Promise<MetadataResult[]> {
  const [google, openLibrary] = await Promise.all([
    googleBooks(query),
    openLibraryByTitle(query),
  ]);

  const merged = new Map<string, MetadataResult>();
  for (const result of [...google, ...openLibrary]) {
    const key = `${result.title.toLowerCase()}|${(result.authors[0] ?? "").toLowerCase()}`;
    if (!merged.has(key)) merged.set(key, result);
  }

  const results = [...merged.values()];
  if (options?.locale === "bg") {
    results.sort(
      (a, b) =>
        Number(containsCyrillic(b.title)) - Number(containsCyrillic(a.title)) ||
        a.title.localeCompare(b.title),
    );
  } else {
    results.sort((a, b) => a.title.localeCompare(b.title));
  }

  return results.slice(0, 12);
}
