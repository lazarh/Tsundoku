"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type {
  ArchiveReason,
  BookCondition,
  BookFormat,
  BookStatus,
  MediaType,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath } from "@/lib/format";
import { parseArchivedChangeLog } from "@/lib/book-changes";

type BackupBook = {
  id: string;
  title: string;
  subtitle: string | null;
  mediaType: MediaType;
  edition: string | null;
  isbn: string | null;
  issn: string | null;
  publicationYear: number | null;
  numPages: number | null;
  dimensions: string | null;
  format: BookFormat | null;
  publisher: string | null;
  placeOfPublication: string | null;
  genre: string | null;
  languageCode: string;
  languageOther: string | null;
  notes: string | null;
  acquisitionDate: string | null;
  acquisitionPriceMinor: number | null;
  listPriceMinor: number | null;
  readStatus: boolean | null;
  signed: boolean | null;
  condition: BookCondition | null;
  conditionNotes: string | null;
  shelfLocation: string | null;
  coverPath: string | null;
  status: BookStatus;
  createdAt: string;
  authors: { authorId: string }[];
  collections: { collectionId: string }[];
  images: { path: string; createdAt: string }[];
  changes?: {
    action: string;
    field: string | null;
    before: string | null;
    after: string | null;
    userId: string | null;
    createdAt: string;
  }[];
};

type BackupPayload = {
  version: 1;
  exportedAt: string;
  authors: { id: string; name: string; aliases: { alias: string }[] }[];
  collections: { id: string; name: string; createdAt: string }[];
  books: BackupBook[];
  series: {
    id: string;
    name: string;
    totalBooks: number;
    createdAt: string;
    slots: { id: string; position: number; bookId: string | null }[];
  }[];
  wishlists: {
    id: string;
    name: string;
    createdAt: string;
    items: { bookId: string; fromCatalogue?: boolean }[];
  }[];
  sellGroups?: {
    id: string;
    name: string;
    createdAt: string;
    items: { bookId: string }[];
  }[];
  archived: {
    reason: ArchiveReason;
    archivedAt: string;
    originalBookId: string;
    title: string;
    subtitle: string | null;
    mediaType: MediaType;
    edition: string | null;
    isbn: string | null;
    issn: string | null;
    publicationYear: number | null;
    numPages: number | null;
    dimensions: string | null;
    format: BookFormat | null;
    publisher: string | null;
    placeOfPublication: string | null;
    genre: string | null;
    languageCode: string;
    languageOther: string | null;
    notes: string | null;
    acquisitionDate: string | null;
    acquisitionPriceMinor: number | null;
    listPriceMinor: number | null;
    readStatus: boolean | null;
    signed: boolean | null;
    condition: BookCondition | null;
    conditionNotes: string | null;
    shelfLocation: string | null;
    coverPath: string | null;
    status: BookStatus;
    createdById: string;
    createdAt: string;
    authorNames?: string | null;
    changeLog?: unknown;
  }[];
};

function toDate(value: string | null): Date | null {
  return value ? new Date(value) : null;
}

export async function restoreBackup(formData: FormData): Promise<void> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return;

  const locale = String(formData.get("locale") ?? "en");

  const membership = await prisma.member.findFirst({
    where: { organizationId: familyId, userId: session.user.id },
    select: { role: true },
  });

  if (membership?.role !== "owner") {
    redirect(localePath(locale, "/backup-restore?error=forbidden"));
  }

  const file = formData.get("backup");
  if (!(file instanceof File) || file.size === 0) {
    redirect(localePath(locale, "/backup-restore?error=invalid"));
  }

  let payload: BackupPayload;
  try {
    const parsed = JSON.parse(await file.text()) as BackupPayload;
    if (
      parsed.version !== 1 ||
      !Array.isArray(parsed.authors) ||
      !Array.isArray(parsed.books) ||
      !Array.isArray(parsed.collections) ||
      !Array.isArray(parsed.series) ||
      !Array.isArray(parsed.wishlists) ||
      !Array.isArray(parsed.archived)
    ) {
      redirect(localePath(locale, "/backup-restore?error=invalid"));
    }
    payload = parsed;
  } catch {
    redirect(localePath(locale, "/backup-restore?error=invalid"));
  }

  const changedUserIds = new Set<string>();
  for (const book of payload.books) {
    for (const change of book.changes ?? []) {
      if (change.userId) changedUserIds.add(change.userId);
    }
  }
  for (const archived of payload.archived) {
    for (const change of parseArchivedChangeLog(archived.changeLog)) {
      if (change.userId) changedUserIds.add(change.userId);
    }
  }
  const existingUserIds = new Set(
    changedUserIds.size > 0
      ? (
          await prisma.user.findMany({
            where: { id: { in: [...changedUserIds] } },
            select: { id: true },
          })
        ).map((user) => user.id)
      : [],
  );

  try {
    await prisma.$transaction(async (tx) => {
      await tx.book.deleteMany({ where: { familyId } });
      await tx.archivedBook.deleteMany({ where: { familyId } });
      await tx.series.deleteMany({ where: { familyId } });
      await tx.wishlistList.deleteMany({ where: { familyId } });
      await tx.sellGroup.deleteMany({ where: { familyId } });
      await tx.collection.deleteMany({ where: { familyId } });
      await tx.author.deleteMany({ where: { familyId } });

      for (const author of payload.authors) {
        await tx.author.create({
          data: {
            id: author.id,
            familyId,
            name: author.name,
            aliases: {
              create: author.aliases.map((alias) => ({ alias: alias.alias })),
            },
          },
        });
      }

      for (const collection of payload.collections) {
        await tx.collection.create({
          data: {
            id: collection.id,
            familyId,
            name: collection.name,
            createdAt: toDate(collection.createdAt) ?? new Date(),
          },
        });
      }

      for (const book of payload.books) {
        await tx.book.create({
          data: {
            id: book.id,
            familyId,
            createdById: session.user.id,
            title: book.title,
            subtitle: book.subtitle ?? null,
            mediaType: book.mediaType,
            edition: book.edition,
            isbn: book.isbn,
            issn: book.issn,
            publicationYear: book.publicationYear,
            numPages: book.numPages,
            dimensions: book.dimensions ?? null,
            format: book.format,
            publisher: book.publisher,
            placeOfPublication: book.placeOfPublication ?? null,
            genre: book.genre ?? null,
            languageCode: book.languageCode,
            languageOther: book.languageOther,
            notes: book.notes ?? null,
            acquisitionDate: toDate(book.acquisitionDate),
            acquisitionPriceMinor: book.acquisitionPriceMinor,
            listPriceMinor: book.listPriceMinor ?? null,
            readStatus: book.readStatus,
            signed: book.signed,
            condition: book.condition,
            conditionNotes: book.conditionNotes,
            shelfLocation: book.shelfLocation,
            coverPath: book.coverPath,
            status: book.status,
            createdAt: toDate(book.createdAt) ?? new Date(),
            authors: {
              create: book.authors.map((link) => ({ authorId: link.authorId })),
            },
            collections: {
              create: book.collections.map((link) => ({
                collectionId: link.collectionId,
              })),
            },
            images: {
              create: book.images.map((image) => ({
                path: image.path,
                createdAt: toDate(image.createdAt) ?? new Date(),
              })),
            },
          },
        });

        if (book.changes && book.changes.length > 0) {
          await tx.bookChange.createMany({
            data: book.changes.map((change) => ({
              bookId: book.id,
              userId:
                change.userId && existingUserIds.has(change.userId)
                  ? change.userId
                  : null,
              action: change.action,
              field: change.field,
              before: change.before,
              after: change.after,
              createdAt: toDate(change.createdAt) ?? new Date(),
            })),
          });
        } else {
          await tx.bookChange.create({
            data: {
              bookId: book.id,
              userId: session.user.id,
              action: "created",
            },
          });
        }
      }

      for (const series of payload.series) {
        await tx.series.create({
          data: {
            id: series.id,
            familyId,
            name: series.name,
            totalBooks: series.totalBooks,
            createdAt: toDate(series.createdAt) ?? new Date(),
            slots: {
              create: series.slots.map((slot) => ({
                id: slot.id,
                position: slot.position,
                bookId: slot.bookId,
              })),
            },
          },
        });
      }

      for (const wishlist of payload.wishlists) {
        await tx.wishlistList.create({
          data: {
            id: wishlist.id,
            familyId,
            name: wishlist.name,
            createdAt: toDate(wishlist.createdAt) ?? new Date(),
            items: {
              create: wishlist.items.map((item) => ({
                bookId: item.bookId,
                fromCatalogue: item.fromCatalogue ?? false,
              })),
            },
          },
        });
      }

      for (const group of payload.sellGroups ?? []) {
        await tx.sellGroup.create({
          data: {
            id: group.id,
            familyId,
            name: group.name,
            createdAt: toDate(group.createdAt) ?? new Date(),
            items: {
              create: group.items.map((item) => ({ bookId: item.bookId })),
            },
          },
        });
      }

      for (const archived of payload.archived) {
        await tx.archivedBook.create({
          data: {
            familyId,
            reason: archived.reason,
            archivedById: session.user.id,
            archivedAt: toDate(archived.archivedAt) ?? new Date(),
            originalBookId: archived.originalBookId,
            title: archived.title,
            subtitle: archived.subtitle ?? null,
            mediaType: archived.mediaType,
            edition: archived.edition,
            isbn: archived.isbn,
            issn: archived.issn,
            publicationYear: archived.publicationYear,
            numPages: archived.numPages,
            dimensions: archived.dimensions ?? null,
            format: archived.format,
            publisher: archived.publisher,
            placeOfPublication: archived.placeOfPublication ?? null,
            genre: archived.genre ?? null,
            languageCode: archived.languageCode,
            languageOther: archived.languageOther,
            notes: archived.notes ?? null,
            acquisitionDate: toDate(archived.acquisitionDate),
            acquisitionPriceMinor: archived.acquisitionPriceMinor,
            listPriceMinor: archived.listPriceMinor ?? null,
            readStatus: archived.readStatus,
            signed: archived.signed,
            condition: archived.condition,
            conditionNotes: archived.conditionNotes,
            shelfLocation: archived.shelfLocation,
            coverPath: archived.coverPath,
            status: archived.status,
            createdById: session.user.id,
            createdAt: toDate(archived.createdAt) ?? new Date(),
            authorNames: archived.authorNames ?? null,
            changeLog:
              archived.changeLog === undefined
                ? undefined
                : JSON.parse(JSON.stringify(archived.changeLog)),
          },
        });
      }
    });
  } catch {
    redirect(localePath(locale, "/backup-restore?error=invalid"));
  }

  revalidatePath("/", "layout");
  redirect(localePath(locale, "/backup-restore?restored=1"));
}
