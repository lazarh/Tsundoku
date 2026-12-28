import { z } from "zod";
import { normalizeIsbn } from "@/lib/isbn";
import { LANGUAGE_CODES } from "@/lib/languages";

const coverExtractionSchema = z.object({
  isbn: z.string().trim().nullable().optional(),
  title: z.string().trim().nullable().optional(),
  authors: z.array(z.string().trim().min(1)).max(20).default([]),
  languageCode: z.string().trim().nullable().optional(),
});

export type CoverExtraction = {
  isbn?: string;
  title?: string;
  authors: string[];
  languageCode?: string;
};

/**
 * Validates the vision model's JSON extracted from a cover photo. Returns
 * undefined when neither a valid ISBN nor a title could be read.
 */
export function parseCoverExtraction(raw: unknown): CoverExtraction | undefined {
  const parsed = coverExtractionSchema.safeParse(raw);
  if (!parsed.success) return undefined;

  const data = parsed.data;
  const isbn = data.isbn ? normalizeIsbn(data.isbn) ?? undefined : undefined;
  const title = data.title || undefined;
  if (!isbn && !title) return undefined;

  const authors = Array.from(
    new Set(data.authors.map((author) => author.trim()).filter(Boolean)),
  );

  return {
    isbn,
    title,
    authors,
    languageCode: normalizeLanguage(data.languageCode),
  };
}

const aiOptionalString = (max: number) =>
  z.string().trim().max(max).nullable().optional().catch(undefined);

const aiMetadataSchema = z.object({
  title: z.string().trim().min(1),
  subtitle: aiOptionalString(300),
  authors: z.array(z.string().trim().min(1)).min(1).max(20),
  publisher: z.string().trim().min(1),
  placeOfPublication: aiOptionalString(200),
  publicationYear: z.number().int().min(1).max(2100),
  languageCode: z.string().trim().nullable().optional(),
  numPages: z.number().int().min(1).max(100000),
  dimensions: aiOptionalString(100),
  genre: aiOptionalString(120),
  notes: aiOptionalString(4000),
  listPriceMinor: z
    .number()
    .int()
    .min(0)
    .max(100000000)
    .nullable()
    .optional()
    .catch(undefined),
  isbn: z.string().trim().nullable().optional().catch(undefined),
  coverUrl: z.string().url().nullable().optional(),
});

export type AiMetadata = {
  title: string;
  subtitle?: string;
  authors: string[];
  publisher: string;
  placeOfPublication?: string;
  publicationYear: number;
  languageCode: string;
  numPages: number;
  dimensions?: string;
  genre?: string;
  notes?: string;
  listPriceMinor?: number;
  isbn?: string;
  coverUrl?: string;
};

function normalizeLanguage(value?: string | null): string | undefined {
  if (!value) return undefined;
  const code = value.toLowerCase().slice(0, 2);
  return LANGUAGE_CODES.includes(code) ? code : undefined;
}

function fallbackLanguage(
  isbn: string | undefined,
  title: string,
  authors: string[],
): string {
  if (isbn?.startsWith("978954") || isbn?.startsWith("978619")) return "bg";
  if (/[\u0400-\u04FF]/.test(`${title} ${authors.join(" ")}`)) return "bg";
  return "en";
}

/**
 * Validates the model's JSON and drops URLs that were not offered as image
 * candidates (prevents arbitrary/SSRF URLs from model output). Missing or
 * invalid language/cover values fall back deterministically: ISBN/Cyrillic
 * detection for language, and the first image candidate for the cover.
 */
export function sanitizeAiMetadata(
  raw: unknown,
  options: {
    candidates: Set<string>;
    fallbackCoverUrl?: string;
    isbn?: string;
  },
): AiMetadata | undefined {
  const parsed = aiMetadataSchema.safeParse(raw);
  if (!parsed.success) return undefined;

  const data = parsed.data;
  const aiCover =
    data.coverUrl && options.candidates.has(data.coverUrl)
      ? data.coverUrl
      : undefined;
  const coverUrl = aiCover ?? options.fallbackCoverUrl;
  const isbn = data.isbn ? normalizeIsbn(data.isbn) ?? undefined : undefined;

  return {
    title: data.title,
    subtitle: data.subtitle ?? undefined,
    authors: data.authors,
    publisher: data.publisher,
    placeOfPublication: data.placeOfPublication ?? undefined,
    publicationYear: data.publicationYear,
    languageCode:
      normalizeLanguage(data.languageCode) ??
      fallbackLanguage(options.isbn ?? isbn, data.title, data.authors),
    numPages: data.numPages,
    dimensions: data.dimensions ?? undefined,
    genre: data.genre ?? undefined,
    notes: data.notes ?? undefined,
    listPriceMinor: data.listPriceMinor ?? undefined,
    isbn,
    coverUrl,
  };
}

/**
 * Validates a list response from the AI (`{ results: [...] }` or a bare
 * array), drops invalid/duplicate entries and caps the list at 10 books.
 */
export function sanitizeAiMetadataList(
  raw: unknown,
  options: {
    candidates: Set<string>;
  },
): AiMetadata[] | undefined {
  let items: unknown;
  if (Array.isArray(raw)) {
    items = raw;
  } else if (raw && typeof raw === "object" && "results" in raw) {
    items = (raw as { results?: unknown }).results;
  }
  if (!Array.isArray(items)) return undefined;

  const seen = new Set<string>();
  const results: AiMetadata[] = [];

  for (const item of items) {
    if (results.length >= 10) break;
    const metadata = sanitizeAiMetadata(item, options);
    if (!metadata) continue;

    const key = `${metadata.title.toLowerCase()}|${
      metadata.isbn ?? metadata.authors[0]?.toLowerCase() ?? ""
    }`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(metadata);
  }

  return results.length > 0 ? results : undefined;
}
