import { z } from "zod";
import { LANGUAGE_CODES } from "@/lib/languages";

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
