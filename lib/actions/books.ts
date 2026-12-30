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
import { parseArchivedAuthorNames, serializeArchivedAuthorNames } from "@/lib/archive";
import { resolveAuthorIds } from "@/lib/author-utils";
import {
  deleteUnreferencedCover,
  diffBookSnapshots,
  logBookChanges,
  logBookCreated,
  logBookEvent,
  parseArchivedChangeLog,
  serializeBookChanges,
  snapshotBook,
} from "@/lib/book-changes";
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
  userId: string,
): Promise<void> {
  if (status === "FOR_SALE") {
    const addedGroup = await ensureBookInSellGroup(familyId, locale, bookId);
    if (addedGroup) {
      await prisma.bookChange.create({
        data: {
          bookId,
          userId,
          action: "added",
          field: "sellGroup",
          after: addedGroup,
        },
      });
    }
  } else {
    const items = await prisma.sellGroupItem.findMany({
      where: { bookId },
      include: { group: { select: { name: true } } },
    });
    if (items.length === 0) return;
    await prisma.$transaction(async (tx) => {
      await tx.sellGroupItem.deleteMany({ where: { bookId } });
      await logBookChanges(tx, {
        bookId,
        userId,
        changes: items.map((item) => ({
          action: "removed",
          field: "sellGroup",
          before: item.group.name,
          after: null,
        })),
      });
    });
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

  const existing = id
    ? await prisma.book.findFirst({
        where: { id, familyId },
        include: {
          authors: { include: { author: { select: { name: true } } } },
          collections: { include: { collection: { select: { name: true } } } },
        },
      })
    : null;
  if (id && !existing) return { error: "notfound" };

  const coverUpload = formData.get("cover");
  const coverUrl = optionalString(formData.get("coverUrl"));
  const removeCover = String(formData.get("removeCover") ?? "") === "true";
  let uploadedCoverPath: string | undefined;

  if (coverUpload instanceof File && coverUpload.size > 0) {
    uploadedCoverPath = (await saveUploadedImage(coverUpload)) ?? undefined;
  } else if (coverUrl) {
    uploadedCoverPath = (await saveImageFromUrl(coverUrl)) ?? undefined;
  }

  let nextCoverPath: string | null | undefined = uploadedCoverPath;
  if (nextCoverPath === undefined && removeCover && existing?.coverPath) {
    nextCoverPath = null;
  }

  const collections = await prisma.collection.findMany({
    where: { familyId, id: { in: data.collectionIds } },
    select: { id: true, name: true },
  });

  const scalars = {
    title: data.title,
    subtitle: data.subtitle ?? null,
    mediaType: data.mediaType,
    edition: data.edition ?? null,
    isbn: data.isbn ?? null,
    issn: data.issn ?? null,
    publicationYear: data.publicationYear,
    numPages: data.numPages,
    dimensions: data.dimensions ?? null,
    format: data.format,
    publisher: data.publisher ?? null,
    placeOfPublication: data.placeOfPublication ?? null,
    genre: data.genre ?? null,
    languageCode: data.languageCode,
    languageOther: data.languageOther ?? null,
    notes: data.notes ?? null,
    acquisitionDate: data.acquisitionDate,
    acquisitionPriceMinor: data.acquisitionPriceMinor,
    listPriceMinor: data.listPriceMinor,
    readStatus: data.readStatus,
    signed: data.signed,
    condition: data.condition,
    conditionNotes: data.conditionNotes ?? null,
    shelfLocation: data.shelfLocation ?? null,
    status: wishlist ? "WISHLIST" : data.status,
  };

  if (id) {
    const afterCoverPath =
      nextCoverPath !== undefined ? nextCoverPath : existing!.coverPath;

    const changes = diffBookSnapshots(
      snapshotBook({
        ...existing!,
        authors: existing!.authors.map((entry) => entry.author.name),
        collections: existing!.collections.map((entry) => entry.collection.name),
      }),
      snapshotBook({
        ...existing!,
        ...scalars,
        coverPath: afterCoverPath,
        authors: data.authorNames,
        collections: collections.map((collection) => collection.name),
      }),
    );

    await prisma.$transaction(async (tx) => {
      await tx.book.update({
        where: { id },
        data: {
          ...scalars,
          ...(nextCoverPath !== undefined ? { coverPath: nextCoverPath } : {}),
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

      await logBookChanges(tx, {
        bookId: id,
        userId: session.user.id,
        changes,
      });
    });

    await syncSellGroupForBook(
      familyId,
      locale,
      id,
      scalars.status,
      session.user.id,
    );

    if (existing?.coverPath && existing.coverPath !== afterCoverPath) {
      await deleteUnreferencedCover(existing.coverPath);
    }

    revalidatePath("/", "layout");
    if (stayOnPage) return { ok: true, id };
    redirect(localePath(locale, `/catalogue/${id}`));
  }

  const created = await prisma.$transaction(async (tx) => {
    const book = await tx.book.create({
      data: {
        ...scalars,
        coverPath: nextCoverPath ?? null,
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
    await logBookCreated(tx, {
      bookId: book.id,
      userId: session.user.id,
    });
    return book;
  });

  await syncSellGroupForBook(
    familyId,
    locale,
    created.id,
    scalars.status,
    session.user.id,
  );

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
    include: {
      authors: { include: { author: { select: { name: true } } } },
      changes: {
        orderBy: { createdAt: "asc" },
        select: {
          action: true,
          field: true,
          before: true,
          after: true,
          userId: true,
          createdAt: true,
        },
      },
    },
  });

  if (!book) return;

  const archivedChangeLog = [
    ...serializeBookChanges(book.changes),
    {
      action: "archived",
      field: "reason",
      before: null,
      after: parsed.data.reason,
      userId: session.user.id,
      createdAt: new Date().toISOString(),
    },
  ];

  await prisma.$transaction([
    prisma.archivedBook.create({
      data: {
        familyId,
        reason: parsed.data.reason,
        archivedById: session.user.id,
        originalBookId: book.id,
        changeLog: JSON.parse(JSON.stringify(archivedChangeLog)),
        title: book.title,
        authorNames: serializeArchivedAuthorNames(
          book.authors.map((entry) => entry.author.name),
        ),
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

export async function restoreArchivedBook(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const locale = String(formData.get("locale") ?? "en");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const archived = await prisma.archivedBook.findFirst({
    where: { id, familyId },
  });
  if (!archived) {
    redirect(localePath(locale, "/archive"));
  }

  const authorIds = await resolveAuthorIds(
    familyId,
    parseArchivedAuthorNames(archived.authorNames),
  );
  const creator = await prisma.user.findUnique({
    where: { id: archived.createdById },
    select: { id: true },
  });
  const createdById = creator ? archived.createdById : session.user.id;
  const existingBook = await prisma.book.findUnique({
    where: { id: archived.originalBookId },
    select: { id: true },
  });
  const archivedChanges = parseArchivedChangeLog(archived.changeLog);
  const changeUserIds = [
    ...new Set(
      archivedChanges
        .map((change) => change.userId)
        .filter((userId): userId is string => Boolean(userId)),
    ),
  ];
  const existingUserIds = new Set(
    changeUserIds.length > 0
      ? (
          await prisma.user.findMany({
            where: { id: { in: changeUserIds } },
            select: { id: true },
          })
        ).map((user) => user.id)
      : [],
  );

  const restored = await prisma.$transaction(async (tx) => {
    const removed = await tx.archivedBook.deleteMany({
      where: { id: archived.id, familyId },
    });
    if (removed.count === 0) return null;

    const book = await tx.book.create({
      data: {
        ...(existingBook ? {} : { id: archived.originalBookId }),
        familyId,
        createdById,
        title: archived.title,
        subtitle: archived.subtitle,
        mediaType: archived.mediaType,
        edition: archived.edition,
        isbn: archived.isbn,
        issn: archived.issn,
        publicationYear: archived.publicationYear,
        numPages: archived.numPages,
        dimensions: archived.dimensions,
        format: archived.format,
        publisher: archived.publisher,
        placeOfPublication: archived.placeOfPublication,
        genre: archived.genre,
        languageCode: archived.languageCode,
        languageOther: archived.languageOther,
        notes: archived.notes,
        acquisitionDate: archived.acquisitionDate,
        acquisitionPriceMinor: archived.acquisitionPriceMinor,
        listPriceMinor: archived.listPriceMinor,
        readStatus: archived.readStatus,
        signed: archived.signed,
        condition: archived.condition,
        conditionNotes: archived.conditionNotes,
        shelfLocation: archived.shelfLocation,
        coverPath: archived.coverPath,
        status: archived.status,
        createdAt: archived.createdAt,
        authors: {
          create: authorIds.map((authorId) => ({ authorId })),
        },
      },
      select: { id: true, status: true },
    });

    await tx.bookChange.createMany({
      data: [
        ...archivedChanges.map((change) => ({
          bookId: book.id,
          userId:
            change.userId && existingUserIds.has(change.userId)
              ? change.userId
              : null,
          action: change.action,
          field: change.field,
          before: change.before,
          after: change.after,
          createdAt: new Date(change.createdAt),
        })),
        {
          bookId: book.id,
          userId: session.user.id,
          action: "restored",
          field: null,
          before: null,
          after: null,
        },
      ],
    });

    return book;
  });

  if (!restored) {
    redirect(localePath(locale, "/archive"));
  }

  if (restored.status === "FOR_SALE") {
    const addedGroup = await ensureBookInSellGroup(
      familyId,
      locale,
      restored.id,
    );
    if (addedGroup) {
      await logBookEvent(prisma, {
        bookId: restored.id,
        userId: session.user.id,
        action: "added",
        field: "sellGroup",
        after: addedGroup,
      });
    }
  }

  revalidatePath("/", "layout");
  redirect(localePath(locale, `/catalogue/${restored.id}`));
}
