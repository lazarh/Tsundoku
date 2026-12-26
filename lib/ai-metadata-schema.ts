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

const aiMetadataSchema = z.object({
  title: z.string().trim().min(1),
  authors: z.array(z.string().trim().min(1)).max(20).default([]),
  publisher: z.string().trim().nullable().optional(),
  publicationYear: z.number().int().min(1).max(2100).nullable().optional(),
  languageCode: z.string().trim().nullable().optional(),
  numPages: z.number().int().min(1).max(100000).nullable().optional(),
  coverUrl: z.string().url().nullable().optional(),
});

export type AiMetadata = z.infer<typeof aiMetadataSchema>;

function normalizeLanguage(value?: string | null): string | undefined {
  if (!value) return undefined;
  const code = value.toLowerCase().slice(0, 2);
  return LANGUAGE_CODES.includes(code) ? code : undefined;
}

/**
 * Validates the model's JSON and drops URLs that were not offered as image
 * candidates (prevents arbitrary/SSRF URLs from model output).
 */
export function sanitizeAiMetadata(
  raw: unknown,
  options: { candidates: Set<string> },
): AiMetadata | undefined {
  const parsed = aiMetadataSchema.safeParse(raw);
  if (!parsed.success) return undefined;

  const data = parsed.data;
  const coverUrl =
    data.coverUrl && options.candidates.has(data.coverUrl)
      ? data.coverUrl
      : undefined;

  return {
    title: data.title,
    authors: data.authors,
    publisher: data.publisher ?? undefined,
    publicationYear: data.publicationYear ?? undefined,
    languageCode: normalizeLanguage(data.languageCode),
    numPages: data.numPages ?? undefined,
    coverUrl,
  };
}
