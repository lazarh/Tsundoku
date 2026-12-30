import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { normalizeIsbn } from "@/lib/isbn";
import { rankCoverCandidates } from "@/lib/cover-matching";
import { isAiMetadataConfigured } from "@/lib/metadata-ai";
import { lookupByIsbn, lookupByTitle, type MetadataMode } from "@/lib/providers";
import { isBlockedImageHost } from "@/lib/storage";
import { startUsageQuery } from "@/lib/usage";

const MAX_CANDIDATES = 5;

type ProposeBody = {
  bookId?: unknown;
  locale?: unknown;
};

export async function POST(request: Request) {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: ProposeBody;
  try {
    body = (await request.json()) as ProposeBody;
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const bookId = typeof body.bookId === "string" ? body.bookId.trim() : "";
  if (!bookId) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const locale = body.locale === "bg" ? "bg" : "en";
  const mode: MetadataMode =
    !isAiMetadataConfigured() || session.user.metadataMode === "google"
      ? "google"
      : "serper";

  const book = await prisma.book.findFirst({
    where: { id: bookId, familyId },
    select: {
      id: true,
      title: true,
      isbn: true,
      coverPath: true,
      authors: { select: { author: { select: { name: true } } } },
    },
  });

  if (!book) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const authors = book.authors.map((entry) => entry.author.name);
  const rawIsbn = book.isbn?.trim() || null;
  const isbn = rawIsbn ? (normalizeIsbn(rawIsbn) ?? rawIsbn) : null;
  const titleQuery = [book.title, ...authors].filter(Boolean).join(" ").trim();

  try {
    const usage = await startUsageQuery({
      userId: session.user.id,
      familyId,
      kind: "cover",
      query: isbn ? `${book.title} (${isbn})` : titleQuery,
    });

    const lookupGroups = await Promise.all([
      isbn
        ? lookupByIsbn(isbn, { locale, mode, usage })
        : Promise.resolve([]),
      titleQuery
        ? lookupByTitle(titleQuery, { locale, mode, usage })
        : Promise.resolve([]),
    ]);
    const results = lookupGroups.flat();

    const candidates = rankCoverCandidates(
      { title: book.title, authors, isbn },
      results,
      { byIsbn: Boolean(isbn) },
    )
      .filter((candidate) => !isBlockedImageHost(candidate.coverUrl))
      .slice(0, MAX_CANDIDATES);

    return NextResponse.json({
      candidates: candidates.map((candidate) => ({
        coverUrl: candidate.coverUrl,
        title: candidate.title,
        authors: candidate.authors,
        isbn: candidate.isbn ?? null,
        score: candidate.score,
      })),
      currentCoverPath: book.coverPath,
    });
  } catch (error) {
    console.warn(
      "[covers] propose failed:",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json({ candidates: [], currentCoverPath: book.coverPath });
  }
}
