import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import {
  parseCoverExtraction,
  type CoverExtraction,
} from "@/lib/ai-metadata-schema";
import { logUsageCall, type UsageContext } from "@/lib/usage";

const COVER_TIMEOUT_MS = 30_000;
const CACHE_VERSION = 1;
const CACHE_PREFIX = "cover:v1";

export type CoverReadResult =
  | { status: "ok"; extraction: CoverExtraction }
  | { status: "unreadable" }
  | { status: "failed" };

function openAiKey(): string | undefined {
  return process.env.OPENAI_API_KEY?.trim() || undefined;
}

const COVER_PROMPT = `Read this photo of a book cover and extract its metadata.
The photo may show the front cover, spine, back cover, or a barcode.
Reply with JSON only:
{"title": string|null, "authors": string[], "isbn": string|null, "languageCode": string|null}

Rules:
- Use the title and author names in the language printed on the cover. If the text is Bulgarian (Cyrillic), keep it in Cyrillic.
- isbn must be a 10- or 13-digit ISBN (EAN-13 barcode) if one is visible; otherwise null. Do not guess an ISBN.
- languageCode must be an ISO 639-1 code (e.g. "bg", "en") when the language is clear; otherwise null.
- If the image is not a book or no text is readable, return {"title": null, "authors": [], "isbn": null, "languageCode": null}.
- Do not invent values; use null (or an empty array) when a field is unknown.`;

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

async function readCachedExtraction(
  key: string,
): Promise<CoverReadResult | undefined> {
  try {
    const row = await prisma.metadataCache.findUnique({ where: { key } });
    if (!row) return undefined;

    const payload = row.payload as {
      version?: unknown;
      extraction?: unknown;
    };
    if (!payload || payload.version !== CACHE_VERSION) return undefined;
    if (payload.extraction === null) return { status: "unreadable" };

    const extraction = parseCoverExtraction(payload.extraction);
    return extraction ? { status: "ok", extraction } : undefined;
  } catch {
    return undefined;
  }
}

async function writeCachedExtraction(
  key: string,
  extraction: CoverExtraction | null,
): Promise<void> {
  try {
    // Strip undefined optional fields; Prisma's Json type does not accept them.
    const payload = JSON.parse(
      JSON.stringify({ version: CACHE_VERSION, extraction }),
    );
    await prisma.metadataCache.upsert({
      where: { key },
      create: { key, payload },
      update: { payload },
    });
  } catch {
    // Caching is best-effort; the extraction itself still succeeds.
  }
}

/**
 * Sends a book cover photo to OpenAI's vision model and extracts title,
 * authors, ISBN and language. Results are cached by image hash so the same
 * photo is only billed once.
 */
export async function readCoverMetadata(
  buffer: Buffer,
  mimeType: string,
  usage?: UsageContext,
): Promise<CoverReadResult> {
  const key = openAiKey();
  if (!key) return { status: "failed" };

  const hash = createHash("sha256").update(buffer).digest("hex");
  const cacheKey = `${CACHE_PREFIX}:${hash}`;

  const cached = await readCachedExtraction(cacheKey);
  if (cached) return cached;

  const baseUrl = (
    process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  try {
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
        messages: [
          {
            role: "system",
            content:
              "You extract book metadata from photographs of book covers. Reply with a single JSON object only, no markdown.",
          },
          {
            role: "user",
            content: [
              { type: "text", text: COVER_PROMPT },
              {
                type: "image_url",
                image_url: {
                  url: `data:${mimeType};base64,${buffer.toString("base64")}`,
                },
              },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(COVER_TIMEOUT_MS),
    });

    if (!response.ok) {
      console.warn(`[metadata] cover vision responded ${response.status}`);
      return { status: "failed" };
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
      operation: "vision",
      model,
      inputTokens: payload.usage?.prompt_tokens,
      outputTokens: payload.usage?.completion_tokens,
      totalTokens: payload.usage?.total_tokens,
    });

    const content = payload.choices?.[0]?.message?.content;
    if (!content) return { status: "failed" };

    const raw = parseJsonContent(content);
    if (raw === undefined) return { status: "failed" };

    const extraction = parseCoverExtraction(raw);
    await writeCachedExtraction(cacheKey, extraction ?? null);

    return extraction
      ? { status: "ok", extraction }
      : { status: "unreadable" };
  } catch (error) {
    console.warn(
      "[metadata] cover vision failed:",
      error instanceof Error ? error.message : error,
    );
    return { status: "failed" };
  }
}
