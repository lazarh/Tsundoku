import { z } from "zod";
import { prisma } from "@/lib/db";
import { normalizeIsbn } from "@/lib/isbn";
import {
  sanitizeAiMetadata,
  sanitizeAiMetadataList,
  type AiMetadata,
} from "@/lib/ai-metadata-schema";
import { logUsageCall, type UsageContext } from "@/lib/usage";
import type { MetadataResult } from "@/lib/providers";

const SERPER_ENDPOINT = "https://google.serper.dev";
const PROVIDER_TIMEOUT_MS = 12_000;
const AI_TIMEOUT_MS = 25_000;
const CACHE_VERSION = 4;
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

export function isSerperConfigured(): boolean {
  return Boolean(serperKey());
}

export type CoverImageSearchResult = {
  title?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  source?: string;
  link?: string;
};

/** Raw Serper image results used to find an accessible alternative cover source. */
export async function searchSerperImages(
  query: string,
  locale?: string,
  usage?: UsageContext,
  num = 10,
): Promise<CoverImageSearchResult[]> {
  if (!serperKey()) return [];
  try {
    const response = await serperRequest<SerperImagesResponse>(
      "images",
      query,
      locale,
      usage,
      num,
    );
    return response.images ?? [];
  } catch (error) {
    console.warn(
      "[metadata] serper images fallback failed:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

async function serperRequest<T>(
  path: "search" | "images",
  query: string,
  locale?: string,
  usage?: UsageContext,
  num = 8,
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
      num,
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });

  await logUsageCall(usage, { provider: "serper", operation: path });

  if (!response.ok) {
    throw new Error(`Serper ${path} responded ${response.status}`);
  }

  return (await response.json()) as T;
}



type ImageCandidate = { url: string; title?: string; source?: string };

function collectImageCandidates(
  images: SerperImagesResponse,
  isbn: string | null,
): ImageCandidate[] {
  const candidates: ImageCandidate[] = [];
  const seen = new Set<string>();

  for (const image of images.images ?? []) {
    const url = (image.imageUrl ?? image.thumbnailUrl)?.trim();
    if (!url || !url.startsWith("https://") || seen.has(url)) continue;
    seen.add(url);
    candidates.push({ url, title: image.title, source: image.source });
    if (candidates.length >= 8) break;
  }

  if (candidates.length === 0 && isbn) {
    const url = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
    candidates.push({
      url,
      title: "Open Library ISBN cover",
      source: "Open Library",
    });
  }

  return candidates;
}

function buildPrompt(
  isbn: string | null,
  query: string | null,
  locale: string | undefined,
  search: SerperSearchResponse,
  imageCandidates: ImageCandidate[],
): string {
  const organic = (search.organic ?? [])
    .slice(0, isbn ? 6 : 15)
    .map(
      (item, index) =>
        `${index + 1}. ${item.title ?? ""}\n   ${item.snippet ?? ""}\n   ${item.link ?? ""}`,
    )
    .join("\n");

  const knowledgeGraph = search.knowledgeGraph
    ? `Knowledge graph: ${search.knowledgeGraph.title ?? ""} — ${search.knowledgeGraph.description ?? ""}`
    : "";

  const imageList = imageCandidates
    .map(
      (image, index) =>
        `${index + 1}. ${image.title ?? ""} | ${image.source ?? ""} | ${image.url}`,
    )
    .join("\n");

  const context = `Search results:
${organic || "(none)"}

${knowledgeGraph}

Image candidates:
${imageList || "(none)"}`;

  if (!isbn) {
    return `Target: search query "${query}"
App locale: ${locale ?? "en"}

Extract up to 10 distinct matching books or editions from the search results and reply with JSON only:
{"results": [{"title": string, "subtitle": string|null, "authors": string[], "publisher": string, "placeOfPublication": string|null, "publicationYear": number, "languageCode": string, "numPages": number, "dimensions": string|null, "genre": string|null, "notes": string|null, "listPriceMinor": number|null, "isbn": string|null, "coverUrl": string|null}]}

Rules:
- Return as many distinct matching books/editions as the search results support, up to 10, ordered by relevance. When the query is broad (e.g. a series or author), extract multiple matching entries instead of only one. Never include unrelated books; if fewer than 10 distinct matching books are supported, return only those.
- Every result must contain all fields. The core fields (title, authors, publisher, publicationYear, languageCode, numPages) are mandatory: never return null, an empty string, an empty array, or omit a core key.
- Prefer exact values from the search results. Use the title and author names in the book's original script. For Bulgarian books, use Cyrillic when the app locale is "bg"; otherwise use the Latin/English form if the sources provide one.
- If the search results do not state the publisher, publication year, page count, or language for a result, use your bibliographic knowledge of that exact book to provide your best concrete estimate. Never leave a core field blank or empty.
- title is the main title only; put a subtitle after a colon or dash into "subtitle" instead of merging it into title (null if there is no subtitle).
- languageCode must be an ISO 639-1 code (e.g. "bg", "en").
- Fill the extra catalogue fields (subtitle, placeOfPublication, dimensions, genre, notes, listPriceMinor) when the search results or a Cobiss/publisher/library record state or clearly imply them; otherwise return null for that extra field. Do not invent dimensions, prices, or notes.
- placeOfPublication is the city from the imprint (e.g. "София" from "София : Потайниче, 2024").
- dimensions is the physical size from the description, e.g. "21 см" (from "232 с. ; 21 см").
- genre is the content type / literary genre when stated (e.g. "роман" from a Cobiss "Вид на материала" or content type row).
- notes holds catalogue record notes (e.g. "Кн. 2 от поредицата ..."), not condition notes.
- listPriceMinor is the printed/list price in minor units (e.g. "16 лв." -> 1600), not what the user paid.
- isbn is a valid 10- or 13-digit ISBN for that specific result when visible or known, otherwise null. Never copy the same ISBN to different books.
- coverUrl for each result must be exactly one of the image URLs listed below when it clearly matches that specific book; otherwise null. Do not reuse the same cover URL for different books.
- Prefer matching editions; ignore unrelated books.

${context}`;
  }

  return `Target: ISBN ${isbn}
App locale: ${locale ?? "en"}

Extract one book's metadata and reply with JSON only:
{"title": string, "subtitle": string|null, "authors": string[], "publisher": string, "placeOfPublication": string|null, "publicationYear": number, "languageCode": string, "numPages": number, "dimensions": string|null, "genre": string|null, "notes": string|null, "listPriceMinor": number|null, "coverUrl": string}

Rules:
- Core fields (title, authors, publisher, publicationYear, languageCode, numPages, coverUrl) are mandatory. Never return null, an empty string, an empty array, or omit a core key.
- Prefer exact values from the search results. Use the title and author names in the book's original script. For Bulgarian books, use Cyrillic when the app locale is "bg"; otherwise use the Latin/English form if the sources provide one.
- If the search results do not state the publisher, publication year, page count, or language, use your bibliographic knowledge of this exact book to provide your best concrete estimate. Never leave a core field blank or empty.
- title is the main title only; put a subtitle after a colon or dash into "subtitle" instead of merging it into title (null if there is no subtitle).
- languageCode must be an ISO 639-1 code (e.g. "bg", "en").
- Fill the extra catalogue fields (subtitle, placeOfPublication, dimensions, genre, notes, listPriceMinor) when the search results or a Cobiss/publisher/library record state or clearly imply them; otherwise return null for that extra field. Do not invent dimensions, prices, or notes.
- placeOfPublication is the city from the imprint (e.g. "София" from "София : Потайниче, 2024").
- dimensions is the physical size from the description, e.g. "21 см" (from "232 с. ; 21 см").
- genre is the content type / literary genre when stated (e.g. "роман" from a Cobiss "Вид на материала" or content type row).
- notes holds catalogue record notes (e.g. "Кн. 2 от поредицата ..."), not condition notes.
- listPriceMinor is the printed/list price in minor units (e.g. "16 лв." -> 1600), not what the user paid.
- coverUrl must be exactly one of the image URLs listed below. When image candidates are listed, always pick the most appropriate front cover. If none are listed, set coverUrl to null.
- Prefer the matching ISBN/edition; ignore unrelated books.

${context}`;
}

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

function parseJsonContent(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) return undefined;
    try {
      return JSON.parse(match[0]);
    } catch {
      return undefined;
    }
  }
}

async function requestCompletion(
  key: string,
  messages: ChatMessage[],
  usage?: UsageContext,
): Promise<string | undefined> {
  const baseUrl = (
    process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages,
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`OpenAI responded ${response.status}`);
  }

  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };

  await logUsageCall(usage, {
    provider: "openai",
    operation: "chat",
    model,
    inputTokens: payload.usage?.prompt_tokens,
    outputTokens: payload.usage?.completion_tokens,
    totalTokens: payload.usage?.total_tokens,
  });

  return payload.choices?.[0]?.message?.content;
}

async function extractMetadata(
  isbn: string | null,
  query: string | null,
  locale: string | undefined,
  search: SerperSearchResponse,
  images: SerperImagesResponse,
  usage?: UsageContext,
): Promise<AiMetadata | undefined> {
  const key = openAiKey();
  if (!key) return undefined;

  const imageCandidates = collectImageCandidates(images, isbn);
  const candidates = new Set(imageCandidates.map((image) => image.url));
  const fallbackCoverUrl = imageCandidates[0]?.url;
  const sanitizeOptions = {
    candidates,
    fallbackCoverUrl,
    isbn: isbn ?? undefined,
  };

  const messages: ChatMessage[] = [
    {
      role: "system",
      content:
        "You extract book metadata from web search results. Reply with a single JSON object only, no markdown. Every field is required.",
    },
    {
      role: "user",
      content: buildPrompt(isbn, query, locale, search, imageCandidates),
    },
  ];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const content = await requestCompletion(key, messages, usage);
    if (!content) return undefined;

    const raw = parseJsonContent(content);
    if (raw !== undefined) {
      const metadata = sanitizeAiMetadata(raw, sanitizeOptions);
      if (metadata) return metadata;
    }

    if (attempt === 0) {
      messages.push(
        { role: "assistant", content },
        {
          role: "user",
          content:
            "Your previous response was invalid or incomplete. Reply again with a single JSON object only. Every field is required: non-empty title, non-empty authors array, publisher, publicationYear, languageCode, numPages, and coverUrl (exactly one of the listed image candidate URLs when candidates were listed; null only if none were listed). Use your best bibliographic estimate if the search results do not state a value.",
        },
      );
    }
  }

  return undefined;
}

async function extractMetadataList(
  query: string,
  locale: string | undefined,
  search: SerperSearchResponse,
  images: SerperImagesResponse,
  usage?: UsageContext,
): Promise<AiMetadata[] | undefined> {
  const key = openAiKey();
  if (!key) return undefined;

  const imageCandidates = collectImageCandidates(images, null);
  const candidates = new Set(imageCandidates.map((image) => image.url));

  const messages: ChatMessage[] = [
    {
      role: "system",
      content:
        "You extract a list of books from web search results. Reply with a single JSON object only, no markdown. Every field in every result is required.",
    },
    {
      role: "user",
      content: buildPrompt(null, query, locale, search, imageCandidates),
    },
  ];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const content = await requestCompletion(key, messages, usage);
    if (!content) return undefined;

    const raw = parseJsonContent(content);
    if (raw !== undefined) {
      const metadata = sanitizeAiMetadataList(raw, { candidates });
      if (metadata) return metadata;
    }

    if (attempt === 0) {
      messages.push(
        { role: "assistant", content },
        {
          role: "user",
          content:
            'Your previous response was invalid or incomplete. Reply again with a single JSON object {"results": [...]} containing up to 10 distinct books. Every result must include non-empty title and authors array, publisher, publicationYear, languageCode and numPages; estimate missing core values instead of using null. isbn and coverUrl may be null when unknown.',
        },
      );
    }
  }

  return undefined;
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
    subtitle: ai.subtitle,
    authors: ai.authors,
    publisher: ai.publisher,
    placeOfPublication: ai.placeOfPublication,
    publicationYear: ai.publicationYear,
    languageCode: ai.languageCode,
    numPages: ai.numPages,
    dimensions: ai.dimensions,
    genre: ai.genre,
    notes: ai.notes,
    listPriceMinor: ai.listPriceMinor,
    coverUrl: ai.coverUrl,
    isbn: isbn ?? ai.isbn,
  };
}

export async function lookupAiByIsbn(
  isbn: string,
  locale?: string,
  usage?: UsageContext,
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
      serperRequest<SerperSearchResponse>("search", normalized, locale, usage),
      serperRequest<SerperImagesResponse>(
        "images",
        imageQuery,
        locale,
        usage,
      ),
    ]);

    const ai = await extractMetadata(
      normalized,
      null,
      locale,
      search,
      images,
      usage,
    );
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
  usage?: UsageContext,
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
      serperRequest<SerperSearchResponse>(
        "search",
        query,
        locale,
        usage,
        20,
      ),
      serperRequest<SerperImagesResponse>(
        "images",
        imageQuery,
        locale,
        usage,
        10,
      ),
    ]);

    const metadata = await extractMetadataList(
      query,
      locale,
      search,
      images,
      usage,
    );
    if (!metadata) return [];

    const results = metadata.map((ai) => {
      const result = toResult(ai);
      if (!result.coverUrl && result.isbn) {
        result.coverUrl = `https://covers.openlibrary.org/b/isbn/${result.isbn}-L.jpg?default=false`;
      }
      return result;
    });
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
