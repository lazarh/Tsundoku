import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { normalizeIsbn } from "@/lib/isbn";
import { isAiMetadataConfigured } from "@/lib/metadata-ai";
import {
  lookupByIsbn,
  lookupByTitle,
  type MetadataMode,
} from "@/lib/providers";
import { startUsageQuery } from "@/lib/usage";

export async function GET(request: Request) {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim();
  const locale = url.searchParams.get("lang")?.trim() || undefined;

  const aiConfigured = isAiMetadataConfigured();
  const mode: MetadataMode =
    !aiConfigured || session.user.metadataMode === "google"
      ? "google"
      : "serper";

  if (query) {
    if (query.length < 2) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const usage = await startUsageQuery({
      userId: session.user.id,
      familyId,
      kind: "title",
      query,
    });
    const results = await lookupByTitle(query, { locale, mode, usage });
    return NextResponse.json({ results });
  }

  const raw = url.searchParams.get("isbn")?.trim();
  if (!raw) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const isbn = normalizeIsbn(raw);
  if (!isbn) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const duplicate = await prisma.book.findFirst({
    where: { familyId, OR: [{ isbn }, { isbn: raw }] },
    select: { id: true, title: true },
  });

  const usage = await startUsageQuery({
    userId: session.user.id,
    familyId,
    kind: "isbn",
    query: isbn,
  });
  const results = await lookupByIsbn(isbn, { locale, mode, usage });
  return NextResponse.json({ isbn, duplicate, results });
}
