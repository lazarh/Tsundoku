import { z } from "zod";
import { prisma } from "@/lib/db";
import { normalizeIsbn } from "@/lib/isbn";
import { sanitizeAiMetadata, type AiMetadata } from "@/lib/ai-metadata-schema";
import type { MetadataResult } from "@/lib/providers";

const SERPER_ENDPOINT = "https://google.serper.dev";
const PROVIDER_TIMEOUT_MS = 12_000;
const AI_TIMEOUT_MS = 25_000;
const CACHE_VERSION = 1;
const CACHE_PREFIX = "serper";

type SerperOrganic = { title?: string; link?: string; snippet?: string };
type SerperImage = {
  title?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  source?: string;
  link?: string;
};
type SerperSearchResponse = {
  organic?: SerperOrganic[];
  knowledgeGraph?: { title?: string; description?: string; imageUrl?: string };
};
type SerperImagesResponse = { images?: SerperImage[] };

function serperKey(): string | undefined {
  return process.env.SERPER_API_KEY?.trim() || undefined;
}

function openAiKey(): string | undefined {
  return process.env.OPENAI_API_KEY?.trim() || undefined;
}

export function isAiMetadataConfigured(): boolean {
  return Boolean(serperKey() && openAiKey());
}

async function serperRequest<T>(
  path: "search" | "images",
  query: string,
  locale?: string,
): Promise<T> {
  const key = serperKey();
  if (!key) throw new Error("SERPER_API_KEY is not configured");

  const response = await fetch(`${SERPER_ENDPOINT}/${path}`, {
    method: "POST",
    headers: {
      "X-API-KEY": key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      q: query,
      gl: locale === "bg" ? "bg" : "us",
      hl: locale === "bg" ? "bg" : "en",
      num: 8,
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Serper ${path} responded ${response.status}`);
  }

  return (await response.json()) as T;
}



function buildPrompt(
  isbn: string | null,
  query: string | null,
  locale: string | undefined,
  search: SerperSearchResponse,
  images: SerperImagesResponse,
): string {
  const organic = (search.organic ?? [])
    .slice(0, 6)
    .map(
      (item, index) =>
        `${index + 1}. ${item.title ?? ""}\n   ${item.snippet ?? ""}\n   ${item.link ?? ""}`,
    )
    .join("\n");

  const knowledgeGraph = search.knowledgeGraph
    ? `Knowledge graph: ${search.knowledgeGraph.title ?? ""} — ${search.knowledgeGraph.description ?? ""}`
    : "";

  const imageList = (images.images ?? [])
    .slice(0, 8)
    .map(
      (image, index) =>
        `${index + 1}. ${image.title ?? ""} | ${image.source ?? ""} | ${image.imageUrl ?? ""}`,
    )
    .join("\n");

  return `Target: ${isbn ? `ISBN ${isbn}` : `search query "${query}"`}
App locale: ${locale ?? "en"}

Extract one book's metadata and reply with JSON only:
{"title": string, "authors": string[], "publisher": string|null, "publicationYear": number|null, "languageCode": string|null, "numPages": number|null, "coverUrl": string|null}

Rules:
- Use the title and author names in the book's original script. For Bulgarian books, use Cyrillic when the app locale is "bg"; otherwise use the Latin/English form if the sources provide one.
- languageCode must be an ISO 639-1 code (e.g. "bg", "en").
- coverUrl must be exactly one of the image URLs listed below, or null.
- Do not invent values; use null when a field is unknown.
- Prefer the matching ISBN/edition; ignore unrelated books.

Search results:
${organic || "(none)"}

${knowledgeGraph}

Image candidates:
${imageList || "(none)"}`;
}

async function extractMetadata(
  isbn: string | null,
  query: string | null,
  locale: string | undefined,
  search: SerperSearchResponse,
  images: SerperImagesResponse,
): Promise<AiMetadata | undefined> {
  const key = openAiKey();
  if (!key) return undefined;

  const baseUrl = (
    process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You extract book metadata from web search results. Reply with a single JSON object only, no markdown.",
        },
        {
          role: "user",
          content: buildPrompt(isbn, query, locale, search, images),
        },
      ],
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`OpenAI responded ${response.status}`);
  }

  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };

  const content = payload.choices?.[0]?.message?.content;
  if (!content) return undefined;

  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) return undefined;
    try {
      raw = JSON.parse(match[0]);
    } catch {
      return undefined;
    }
  }

  const candidates = new Set(
    (images.images ?? [])
      .map((image) => image.imageUrl)
      .filter((url): url is string => Boolean(url)),
  );

  return sanitizeAiMetadata(raw, { candidates });
}

async function readCache(key: string): Promise<MetadataResult[] | undefined> {
  const row = await prisma.metadataCache.findUnique({ where: { key } });
  if (!row) return undefined;

  const schema = z.object({
    version: z.literal(CACHE_VERSION),
    results: z.array(
      z
        .object({
          source: z.string(),
          title: z.string(),
          authors: z.array(z.string()),
        })
        .passthrough(),
    ),
  });

  const parsed = schema.safeParse(row.payload);
  return parsed.success ? (parsed.data.results as MetadataResult[]) : undefined;
}

async function writeCache(
  key: string,
  results: MetadataResult[],
): Promise<void> {
  // Strip undefined optional fields; Prisma's Json type does not accept them.
  const payload = JSON.parse(
    JSON.stringify({ version: CACHE_VERSION, results }),
  );
  await prisma.metadataCache.upsert({
    where: { key },
    create: { key, payload },
    update: { payload },
  });
}

function toResult(ai: AiMetadata, isbn?: string): MetadataResult {
  return {
    source: "serper",
    title: ai.title,
    authors: ai.authors,
    publisher: ai.publisher ?? undefined,
    publicationYear: ai.publicationYear ?? undefined,
    languageCode: ai.languageCode ?? undefined,
    numPages: ai.numPages ?? undefined,
    coverUrl: ai.coverUrl ?? undefined,
    isbn,
  };
}

export async function lookupAiByIsbn(
  isbn: string,
  locale?: string,
): Promise<MetadataResult[]> {
  if (!isAiMetadataConfigured()) return [];

  const normalized = normalizeIsbn(isbn) ?? isbn;
  const key = `${CACHE_PREFIX}:isbn:${normalized}`;

  const cached = await readCache(key);
  if (cached) return cached;

  try {
    const imageQuery = `${normalized} ${
      locale === "bg" ? "корица книга" : "book cover"
    }`;
    const [search, images] = await Promise.all([
      serperRequest<SerperSearchResponse>("search", normalized, locale),
      serperRequest<SerperImagesResponse>("images", imageQuery, locale),
    ]);

    const ai = await extractMetadata(normalized, null, locale, search, images);
    if (!ai) return [];

    const results = [toResult(ai, normalized)];
    await writeCache(key, results);
    return results;
  } catch (error) {
    console.warn(
      "[metadata] serper+ai ISBN lookup failed:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

export async function lookupAiByTitle(
  query: string,
  locale?: string,
): Promise<MetadataResult[]> {
  if (!isAiMetadataConfigured()) return [];

  const normalizedQuery = query.toLowerCase().replace(/\s+/g, " ").trim();
  if (!normalizedQuery) return [];
  const key = `${CACHE_PREFIX}:query:${normalizedQuery}`;

  const cached = await readCache(key);
  if (cached) return cached;

  try {
    const imageQuery = `${query} ${
      locale === "bg" ? "корица книга" : "book cover"
    }`;
    const [search, images] = await Promise.all([
      serperRequest<SerperSearchResponse>("search", query, locale),
      serperRequest<SerperImagesResponse>("images", imageQuery, locale),
    ]);

    const ai = await extractMetadata(null, query, locale, search, images);
    if (!ai) return [];

    const results = [toResult(ai)];
    await writeCache(key, results);
    return results;
  } catch (error) {
    console.warn(
      "[metadata] serper+ai title lookup failed:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}
