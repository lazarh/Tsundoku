"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath, parseDateValue, parsePriceToMinor } from "@/lib/format";
import {
  CONDITION_VALUES,
  FORMAT_VALUES,
  MEDIA_TYPE_VALUES,
  STATUS_VALUES,
} from "@/lib/options";
import { archiveSchema, bookSchema } from "@/lib/validation";
import { resolveAuthorIds } from "@/lib/author-utils";
import { ensureBookInSellGroup } from "@/lib/sell-groups";
import { saveImageFromUrl, saveUploadedImage } from "@/lib/storage";

export type BookActionState = { error?: string; ok?: true; id?: string };

function optionalString(value: FormDataEntryValue | null): string | undefined {
  const text = String(value ?? "").trim();
  return text || undefined;
}

function optionalInt(value: FormDataEntryValue | null): number | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : Number.NaN;
}

function triState(value: FormDataEntryValue | null): boolean | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  return text === "true";
}

function enumValue<T extends readonly string[]>(
  value: FormDataEntryValue | null,
  values: T,
): T[number] | null {
  const text = String(value ?? "").trim();
  return (values as readonly string[]).includes(text) ? (text as T[number]) : null;
}

function parseAuthorNames(value: FormDataEntryValue | null): string[] {
  const names = String(value ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  return names.filter((name) => {
    const key = name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function syncSellGroupForBook(
  familyId: string,
  locale: string,
  bookId: string,
  status: string,
): Promise<void> {
  if (status === "FOR_SALE") {
    await ensureBookInSellGroup(familyId, locale, bookId);
  } else {
    await prisma.sellGroupItem.deleteMany({ where: { bookId } });
  }
}

export async function saveBook(
  _previous: BookActionState,
  formData: FormData,
): Promise<BookActionState> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return { error: "session" };

  const locale = String(formData.get("locale") ?? "en");
  const stayOnPage = String(formData.get("stayOnPage") ?? "") === "true";
  const id = optionalString(formData.get("id"));
  const listId = optionalString(formData.get("listId"));

  let wishlist: { id: string } | null = null;
  if (listId) {
    wishlist = await prisma.wishlistList.findFirst({
      where: { id: listId, familyId },
      select: { id: true },
    });
  }

  const parsed = bookSchema.safeParse({
    title: String(formData.get("title") ?? ""),
    subtitle: optionalString(formData.get("subtitle")),
    mediaType: enumValue(formData.get("mediaType"), MEDIA_TYPE_VALUES) ?? "BOOK",
    edition: optionalString(formData.get("edition")),
    isbn: optionalString(formData.get("isbn")),
    issn: optionalString(formData.get("issn")),
    publicationYear: optionalInt(formData.get("publicationYear")),
    numPages: optionalInt(formData.get("numPages")),
    dimensions: optionalString(formData.get("dimensions")),
    format: enumValue(formData.get("format"), FORMAT_VALUES),
    publisher: optionalString(formData.get("publisher")),
    placeOfPublication: optionalString(formData.get("placeOfPublication")),
    genre: optionalString(formData.get("genre")),
    languageCode: String(formData.get("languageCode") ?? ""),
    languageOther: optionalString(formData.get("languageOther")),
    notes: optionalString(formData.get("notes")),
    acquisitionDate: parseDateValue(formData.get("acquisitionDate")),
    acquisitionPriceMinor: parsePriceToMinor(formData.get("acquisitionPrice")),
    listPriceMinor: parsePriceToMinor(formData.get("listPrice")),
    readStatus: triState(formData.get("readStatus")),
    signed: triState(formData.get("signed")),
    condition: enumValue(formData.get("condition"), CONDITION_VALUES),
    conditionNotes: optionalString(formData.get("conditionNotes")),
    shelfLocation: optionalString(formData.get("shelfLocation")),
    status: enumValue(formData.get("status"), STATUS_VALUES) ?? "CATALOGUE",
    authorNames: parseAuthorNames(formData.get("authors")),
    collectionIds: formData.getAll("collectionIds").map(String),
  });

  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "authorNames") return { error: "authors" };
    if (field === "languageCode") return { error: "language" };
    return { error: "invalid" };
  }

  const data = parsed.data;
  const authorIds = await resolveAuthorIds(familyId, data.authorNames);

  const coverUpload = formData.get("cover");
  const coverUrl = optionalString(formData.get("coverUrl"));
  let coverPath: string | undefined;

  if (coverUpload instanceof File && coverUpload.size > 0) {
    coverPath = (await saveUploadedImage(coverUpload)) ?? undefined;
  } else if (coverUrl) {
    coverPath = (await saveImageFromUrl(coverUrl)) ?? undefined;
  }

  const collections = await prisma.collection.findMany({
    where: { familyId, id: { in: data.collectionIds } },
    select: { id: true },
  });

  const scalars = {
    title: data.title,
    subtitle: data.subtitle,
    mediaType: data.mediaType,
    edition: data.edition,
    isbn: data.isbn,
    issn: data.issn,
    publicationYear: data.publicationYear,
    numPages: data.numPages,
    dimensions: data.dimensions,
    format: data.format,
    publisher: data.publisher,
    placeOfPublication: data.placeOfPublication,
    genre: data.genre,
    languageCode: data.languageCode,
    languageOther: data.languageOther,
    notes: data.notes,
    acquisitionDate: data.acquisitionDate,
    acquisitionPriceMinor: data.acquisitionPriceMinor,
    listPriceMinor: data.listPriceMinor,
    readStatus: data.readStatus,
    signed: data.signed,
    condition: data.condition,
    conditionNotes: data.conditionNotes,
    shelfLocation: data.shelfLocation,
    status: wishlist ? "WISHLIST" : data.status,
    coverPath,
  };

  if (id) {
    const existing = await prisma.book.findFirst({
      where: { id, familyId },
      select: { id: true },
    });

    if (!existing) return { error: "notfound" };

    await prisma.book.update({
      where: { id },
      data: {
        ...scalars,
        authors: {
          deleteMany: {},
          create: authorIds.map((authorId) => ({ authorId })),
        },
        collections: {
          deleteMany: {},
          create: collections.map((collection) => ({
            collectionId: collection.id,
          })),
        },
      },
    });

    await syncSellGroupForBook(familyId, locale, id, scalars.status);

    revalidatePath("/", "layout");
    if (stayOnPage) return { ok: true, id };
    redirect(localePath(locale, `/catalogue/${id}`));
  }

  const created = await prisma.book.create({
    data: {
      ...scalars,
      familyId,
      createdById: session.user.id,
      authors: {
        create: authorIds.map((authorId) => ({ authorId })),
      },
      collections: {
        create: collections.map((collection) => ({
          collectionId: collection.id,
        })),
      },
    },
  });

  await syncSellGroupForBook(familyId, locale, created.id, scalars.status);

  if (wishlist) {
    await prisma.wishlistItem.createMany({
      data: [{ listId: wishlist.id, bookId: created.id }],
      skipDuplicates: true,
    });
    revalidatePath("/", "layout");
    if (stayOnPage) return { ok: true, id: created.id };
    redirect(localePath(locale, `/to-acquire/${wishlist.id}`));
  }

  revalidatePath("/", "layout");
  if (stayOnPage) return { ok: true, id: created.id };
  redirect(localePath(locale, `/catalogue/${created.id}`));
}

export async function archiveBook(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const parsed = archiveSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    reason: String(formData.get("reason") ?? ""),
  });

  if (!parsed.success) return;

  const book = await prisma.book.findFirst({
    where: { id: parsed.data.id, familyId },
  });

  if (!book) return;

  await prisma.$transaction([
    prisma.archivedBook.create({
      data: {
        familyId,
        reason: parsed.data.reason,
        archivedById: session.user.id,
        originalBookId: book.id,
        title: book.title,
        subtitle: book.subtitle,
        mediaType: book.mediaType,
        edition: book.edition,
        isbn: book.isbn,
        issn: book.issn,
        publicationYear: book.publicationYear,
        numPages: book.numPages,
        dimensions: book.dimensions,
        format: book.format,
        publisher: book.publisher,
        placeOfPublication: book.placeOfPublication,
        genre: book.genre,
        languageCode: book.languageCode,
        languageOther: book.languageOther,
        notes: book.notes,
        acquisitionDate: book.acquisitionDate,
        acquisitionPriceMinor: book.acquisitionPriceMinor,
        listPriceMinor: book.listPriceMinor,
        readStatus: book.readStatus,
        signed: book.signed,
        condition: book.condition,
        conditionNotes: book.conditionNotes,
        shelfLocation: book.shelfLocation,
        coverPath: book.coverPath,
        status: book.status,
        createdById: book.createdById,
        createdAt: book.createdAt,
      },
    }),
    prisma.book.delete({ where: { id: book.id } }),
  ]);

  revalidatePath("/", "layout");
  const redirectTo = String(formData.get("redirectTo") ?? "/catalogue");
  const safeTarget =
    redirectTo.startsWith("/") && !redirectTo.startsWith("//")
      ? redirectTo
      : "/catalogue";
  redirect(localePath(String(formData.get("locale") ?? "en"), safeTarget));
}
