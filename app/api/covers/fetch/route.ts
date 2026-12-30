import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { normalizeIsbn } from "@/lib/isbn";
import { isAiMetadataConfigured } from "@/lib/metadata-ai";
import { classifyCoverCandidates } from "@/lib/cover-matching";
import {
  coverChangeDraft,
  deleteUnreferencedCover,
  logBookChanges,
} from "@/lib/book-changes";
import { COVERS_PER_CHUNK, type CoverFetchResult } from "@/lib/cover-fetch";
import { lookupByIsbn, lookupByTitle, type MetadataMode } from "@/lib/providers";
import { isBlockedImageHost, saveImageFromUrl } from "@/lib/storage";
import { startUsageQuery } from "@/lib/usage";

type FetchBody = {
  bookIds?: unknown;
  locale?: unknown;
};

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current]);
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    () => runWorker(),
  );
  await Promise.all(workers);
  return results;
}

export async function POST(request: Request) {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: FetchBody;
  try {
    body = (await request.json()) as FetchBody;
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  if (
    !Array.isArray(body.bookIds) ||
    body.bookIds.length === 0 ||
    body.bookIds.length > COVERS_PER_CHUNK ||
    !body.bookIds.every(
      (value): value is string => typeof value === "string" && value.trim().length > 0,
    )
  ) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const bookIds = [...new Set(body.bookIds.map((id) => id.trim()))];
  const locale = body.locale === "bg" ? "bg" : "en";
  const mode: MetadataMode =
    !isAiMetadataConfigured() || session.user.metadataMode === "google"
      ? "google"
      : "serper";

  const books = await prisma.book.findMany({
    where: { id: { in: bookIds }, familyId },
    select: {
      id: true,
      title: true,
      isbn: true,
      coverPath: true,
      authors: {
        select: { author: { select: { name: true } } },
      },
    },
  });
  const booksById = new Map(books.map((book) => [book.id, book]));

  let anyUpdated = false;

  const results = await mapWithConcurrency(
    bookIds,
    2,
    async (bookId): Promise<CoverFetchResult> => {
      const book = booksById.get(bookId);
      if (!book) {
        return { id: bookId, status: "error", message: "not_found" };
      }

      const authors = book.authors.map((entry) => entry.author.name);
      const rawIsbn = book.isbn?.trim() || null;
      const isbn = rawIsbn ? (normalizeIsbn(rawIsbn) ?? rawIsbn) : null;
      const searchQuery = isbn || [book.title, ...authors].filter(Boolean).join(" ");

      try {
        const usage = await startUsageQuery({
          userId: session.user.id,
          familyId,
          kind: "cover",
          query: searchQuery,
        });
        const lookupResults = isbn
          ? await lookupByIsbn(isbn, { locale, mode, usage })
          : await lookupByTitle(searchQuery, { locale, mode, usage });
        const classification = classifyCoverCandidates(
          { title: book.title, authors, isbn },
          lookupResults,
          { byIsbn: Boolean(isbn) },
        );

        let confidentDownloadFailed = false;
        if (classification.confident) {
          const coverPath = await saveImageFromUrl(classification.confident.coverUrl);
          if (coverPath) {
            await prisma.$transaction(async (tx) => {
              await tx.book.update({
                where: { id: book.id },
                data: { coverPath },
              });
              await logBookChanges(tx, {
                bookId: book.id,
                userId: session.user.id,
                changes: coverChangeDraft(book.coverPath, coverPath),
              });
            });
            if (book.coverPath !== coverPath) {
              await deleteUnreferencedCover(book.coverPath);
            }
            anyUpdated = true;
            return { id: book.id, status: "updated", coverPath };
          }
          confidentDownloadFailed = true;
        }

        const candidates = classification.candidates.filter(
          (candidate) => !isBlockedImageHost(candidate.coverUrl),
        );
        if (candidates.length > 0) {
          return {
            id: book.id,
            status: "needs-review",
            title: book.title,
            authors,
            candidates,
          };
        }

        if (confidentDownloadFailed) {
          return { id: book.id, status: "error", message: "download_failed" };
        }
        return { id: book.id, status: "no-match" };
      } catch (error) {
        console.warn(
          "[covers] lookup failed:",
          error instanceof Error ? error.message : error,
        );
        return { id: book.id, status: "error", message: "lookup_failed" };
      }
    },
  );

  if (anyUpdated) {
    revalidatePath("/", "layout");
  }

  return NextResponse.json({ results });
}
