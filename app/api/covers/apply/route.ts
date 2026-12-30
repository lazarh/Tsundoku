import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { saveImageFromUrl } from "@/lib/storage";

type ApplyBody = {
  bookId?: unknown;
  coverUrl?: unknown;
};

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
    select: { id: true },
  });
  if (!book) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const coverPath = await saveImageFromUrl(coverUrl);
  if (!coverPath) {
    return NextResponse.json({ error: "download_failed" }, { status: 422 });
  }

  try {
    await prisma.book.update({
      where: { id: book.id },
      data: { coverPath },
    });
  } catch (error) {
    console.warn(
      "[covers] apply failed:",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, coverPath });
}
