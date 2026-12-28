import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { isAiMetadataConfigured } from "@/lib/metadata-ai";
import { readCoverMetadata } from "@/lib/cover-scan";
import {
  lookupByIsbn,
  lookupByTitle,
  type MetadataMode,
  type MetadataResult,
} from "@/lib/providers";
import { startUsageQuery } from "@/lib/usage";

const MAX_COVER_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!isAiMetadataConfigured()) {
    return NextResponse.json({ error: "ai_unavailable" }, { status: 503 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const file = formData.get("cover");
  if (!(file instanceof File) || file.size === 0 || !file.type.startsWith("image/")) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  if (file.size > MAX_COVER_BYTES) {
    return NextResponse.json({ error: "too_large" }, { status: 413 });
  }

  const locale = new URL(request.url).searchParams.get("lang")?.trim() || undefined;
  const mode: MetadataMode =
    session.user.metadataMode === "google" ? "google" : "serper";

  const buffer = Buffer.from(await file.arrayBuffer());
  const usage = await startUsageQuery({
    userId: session.user.id,
    familyId,
    kind: "cover",
    query: file.name || "Cover photo",
  });
  const read = await readCoverMetadata(buffer, file.type, usage);

  if (read.status === "failed") {
    return NextResponse.json({ error: "vision_failed" }, { status: 502 });
  }
  if (read.status === "unreadable") {
    return NextResponse.json({ error: "unreadable" }, { status: 422 });
  }

  const extraction = read.extraction;
  let results: MetadataResult[] = [];
  let duplicate: { id: string; title: string } | null = null;

  if (extraction.isbn) {
    duplicate = await prisma.book.findFirst({
      where: { familyId, isbn: extraction.isbn },
      select: { id: true, title: true },
    });
    results = await lookupByIsbn(extraction.isbn, { locale, mode, usage });
  }

  if (results.length === 0 && extraction.title) {
    const query = extraction.authors[0]
      ? `${extraction.title} ${extraction.authors[0]}`
      : extraction.title;
    results = await lookupByTitle(query, { locale, mode, usage });
  }

  return NextResponse.json({
    extraction,
    isbn: extraction.isbn ?? null,
    duplicate,
    results,
  });
}
