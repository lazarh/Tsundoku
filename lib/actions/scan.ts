"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { resolveAuthorIds } from "@/lib/author-utils";
import { normalizeIsbn } from "@/lib/isbn";
import { LANGUAGE_CODES } from "@/lib/languages";
import { saveImageFromUrl } from "@/lib/storage";

export type ScanBulkState = {
  error?: "session" | "invalid" | "empty" | "tooMany";
  ok?: true;
  created?: number;
  skipped?: number;
};

type IncomingScanBook = {
  isbn?: unknown;
  title?: unknown;
  subtitle?: unknown;
  authors?: unknown;
  publisher?: unknown;
  placeOfPublication?: unknown;
  publicationYear?: unknown;
  numPages?: unknown;
  dimensions?: unknown;
  genre?: unknown;
  notes?: unknown;
  listPriceMinor?: unknown;
  languageCode?: unknown;
  coverUrl?: unknown;
};

export type ScannedBookInput = {
  isbn?: string;
  title: string;
  subtitle?: string;
  authors: string[];
  publisher?: string;
  placeOfPublication?: string;
  publicationYear?: number;
  numPages?: number;
  dimensions?: string;
  genre?: string;
  notes?: string;
  listPriceMinor?: number;
  languageCode?: string;
  coverUrl?: string;
};

const MAX_BATCH = 50;

function text(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed || undefined;
}

function positiveInt(value: unknown, max: number): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value)) return undefined;
  return value > 0 && value <= max ? value : undefined;
}

function nonNegativeInt(value: unknown, max: number): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value)) return undefined;
  return value >= 0 && value <= max ? value : undefined;
}

function defaultLanguage(isbn?: string): string {
  return isbn && (isbn.startsWith("978954") || isbn.startsWith("978619"))
    ? "bg"
    : "en";
}

function parseItem(raw: unknown): ScannedBookInput | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as IncomingScanBook;
  const title = text(item.title, 500);
  if (!title) return null;

  const authors = Array.isArray(item.authors)
    ? item.authors
        .map((author) => text(author, 200))
        .filter((author): author is string => Boolean(author))
        .slice(0, 20)
    : [];

  const isbn = text(item.isbn, 20);
  const normalizedIsbn = isbn ? (normalizeIsbn(isbn) ?? undefined) : undefined;
  const languageCode = text(item.languageCode, 8)?.toLowerCase().slice(0, 2);
  const coverUrl = text(item.coverUrl, 2000);

  return {
    isbn: normalizedIsbn,
    title,
    subtitle: text(item.subtitle, 300),
    authors,
    publisher: text(item.publisher, 300),
    placeOfPublication: text(item.placeOfPublication, 200),
    publicationYear: positiveInt(item.publicationYear, 2100),
    numPages: positiveInt(item.numPages, 100000),
    dimensions: text(item.dimensions, 100),
    genre: text(item.genre, 120),
    notes: text(item.notes, 4000),
    listPriceMinor: nonNegativeInt(item.listPriceMinor, 100000000),
    languageCode:
      languageCode && LANGUAGE_CODES.includes(languageCode)
        ? languageCode
        : defaultLanguage(normalizedIsbn),
    coverUrl: coverUrl && /^https:\/\//i.test(coverUrl) ? coverUrl : undefined,
  };
}

/**
 * Creates catalogue books for the batch-scan queue in one submission.
 * Items without a title or with an ISBN already in the family are skipped so
 * a batch never creates duplicates.
 */
export async function createScannedBooks(
  _previous: ScanBulkState,
  formData: FormData,
): Promise<ScanBulkState> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return { error: "session" };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return { error: "invalid" };
  }

  if (!Array.isArray(raw) || raw.length === 0) return { error: "empty" };
  if (raw.length > MAX_BATCH) return { error: "tooMany" };

  const items = raw
    .map(parseItem)
    .filter((item): item is ScannedBookInput => item !== null);

  if (items.length === 0) return { error: "empty" };

  const isbns = items
    .map((item) => item.isbn)
    .filter((isbn): isbn is string => Boolean(isbn));

  const existing = isbns.length
    ? await prisma.book.findMany({
        where: { familyId, isbn: { in: isbns } },
        select: { isbn: true },
      })
    : [];
  const seen = new Set(existing.map((book) => book.isbn));

  let created = 0;
  let skipped = raw.length - items.length;

  for (const item of items) {
    if (item.isbn && seen.has(item.isbn)) {
      skipped += 1;
      continue;
    }

    const authorIds = await resolveAuthorIds(familyId, item.authors);
    const coverPath = item.coverUrl
      ? ((await saveImageFromUrl(item.coverUrl)) ?? undefined)
      : undefined;

    await prisma.book.create({
      data: {
        familyId,
        createdById: session.user.id,
        title: item.title,
        subtitle: item.subtitle,
        isbn: item.isbn,
        publisher: item.publisher,
        placeOfPublication: item.placeOfPublication,
        publicationYear: item.publicationYear,
        numPages: item.numPages,
        dimensions: item.dimensions,
        genre: item.genre,
        notes: item.notes,
        listPriceMinor: item.listPriceMinor,
        languageCode: item.languageCode ?? "en",
        coverPath,
        status: "CATALOGUE",
        authors: {
          create: authorIds.map((authorId) => ({ authorId })),
        },
        changes: {
          create: {
            action: "created",
            userId: session.user.id,
          },
        },
      },
    });

    if (item.isbn) seen.add(item.isbn);
    created += 1;
  }

  if (created > 0) revalidatePath("/", "layout");

  return { ok: true, created, skipped };
}
