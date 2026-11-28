import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { normalizeIsbn } from "@/lib/isbn";
import { lookupByIsbn, lookupByTitle } from "@/lib/providers";

export async function GET(request: Request) {
  const { familyId } = await getFamilyContext();
  if (!familyId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim();
  const locale = url.searchParams.get("lang")?.trim() || undefined;

  if (query) {
    if (query.length < 2) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const results = await lookupByTitle(query, { locale });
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

  const results = await lookupByIsbn(isbn, { locale });
  return NextResponse.json({ isbn, duplicate, results });
}
