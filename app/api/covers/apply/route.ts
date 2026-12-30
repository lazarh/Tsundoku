import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import {
  coverChangeDraft,
  deleteUnreferencedCover,
  logBookChanges,
} from "@/lib/book-changes";
import {
  buildCoverSearchQuery,
  rankFallbackCoverImages,
} from "@/lib/cover-fallback";
import {
  isSerperConfigured,
  searchSerperImages,
} from "@/lib/metadata-ai";
import {
  saveImageFromUrlResult,
  type ImageDownloadError,
} from "@/lib/storage";
import { startUsageQuery } from "@/lib/usage";

type ApplyBody = {
  bookId?: unknown;
  coverUrl?: unknown;
  locale?: unknown;
};

function shouldTryFallback(error: ImageDownloadError): boolean {
  return error.code !== "blocked_url" && error.code !== "write_failed";
}

export async function POST(request: Request) {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: ApplyBody;
  try {
    body = (await request.json()) as ApplyBody;
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const bookId = typeof body.bookId === "string" ? body.bookId.trim() : "";
  const coverUrl =
    typeof body.coverUrl === "string" ? body.coverUrl.trim() : "";
  if (!bookId || !coverUrl || coverUrl.length > 2048) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const book = await prisma.book.findFirst({
    where: { id: bookId, familyId },
    select: {
      id: true,
      coverPath: true,
      title: true,
      isbn: true,
      languageCode: true,
      authors: {
        select: { author: { select: { name: true } } },
      },
    },
  });
  if (!book) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const locale =
    body.locale === "bg"
      ? "bg"
      : body.locale === "en"
        ? "en"
        : book.languageCode === "bg"
          ? "bg"
          : "en";
  const authors = book.authors.map((entry) => entry.author.name);
  const bookInfo = { title: book.title, authors, isbn: book.isbn };

  let download = await saveImageFromUrlResult(coverUrl);
  const originalError = download.ok ? null : download.error;

  if (
    !download.ok &&
    originalError &&
    shouldTryFallback(originalError) &&
    isSerperConfigured()
  ) {
    const query = buildCoverSearchQuery(bookInfo, locale);
    const usage = await startUsageQuery({
      userId: session.user.id,
      familyId,
      kind: "cover",
      query,
    });
    const images = await searchSerperImages(query, locale, usage);
    const { coverUrls, thumbnailUrls } = rankFallbackCoverImages(
      bookInfo,
      images,
      coverUrl,
    );

    for (const fallbackUrl of [
      ...coverUrls.slice(0, 3),
      ...thumbnailUrls.slice(0, 2),
    ]) {
      const attempt = await saveImageFromUrlResult(fallbackUrl);
      if (attempt.ok) {
        download = attempt;
        break;
      }
    }
  }

  if (!download.ok) {
    return NextResponse.json(
      {
        error: "download_failed",
        reason: originalError?.code ?? download.error.code,
        status: originalError?.status ?? download.error.status ?? null,
        host: originalError?.host ?? download.error.host ?? null,
      },
      { status: 422 },
    );
  }

  const coverPath = download.path;

  try {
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
  } catch (error) {
    await deleteUnreferencedCover(coverPath);
    console.warn(
      "[covers] apply failed:",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }

  if (book.coverPath !== coverPath) {
    await deleteUnreferencedCover(book.coverPath);
  }

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, coverPath });
}
