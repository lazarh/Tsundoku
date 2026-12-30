import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { deleteStoredImage } from "@/lib/storage";

export type BookChangeAction =
  | "created"
  | "updated"
  | "added"
  | "removed"
  | "cover_added"
  | "cover_changed"
  | "cover_removed"
  | "archived"
  | "restored";

export type BookSnapshot = {
  title: string | null;
  subtitle: string | null;
  mediaType: string | null;
  edition: string | null;
  isbn: string | null;
  issn: string | null;
  publicationYear: string | null;
  numPages: string | null;
  dimensions: string | null;
  format: string | null;
  publisher: string | null;
  placeOfPublication: string | null;
  genre: string | null;
  language: string | null;
  languageOther: string | null;
  notes: string | null;
  acquisitionDate: string | null;
  acquisitionPrice: string | null;
  listPrice: string | null;
  readStatus: string | null;
  signed: string | null;
  condition: string | null;
  conditionNotes: string | null;
  shelfLocation: string | null;
  status: string | null;
  authors: string | null;
  collections: string | null;
  coverPath: string | null;
};

export type BookSnapshotRecord = {
  title: string;
  subtitle: string | null;
  mediaType: string;
  edition: string | null;
  isbn: string | null;
  issn: string | null;
  publicationYear: number | null;
  numPages: number | null;
  dimensions: string | null;
  format: string | null;
  publisher: string | null;
  placeOfPublication: string | null;
  genre: string | null;
  languageCode: string;
  languageOther: string | null;
  notes: string | null;
  acquisitionDate: Date | null;
  acquisitionPriceMinor: number | null;
  listPriceMinor: number | null;
  readStatus: boolean | null;
  signed: boolean | null;
  condition: string | null;
  conditionNotes: string | null;
  shelfLocation: string | null;
  status: string;
  coverPath: string | null;
  authors: string[];
  collections: string[];
};

export type BookChangeDraft = {
  action: BookChangeAction;
  field: string | null;
  before: string | null;
  after: string | null;
};

export type ArchivedBookChange = {
  action: string;
  field: string | null;
  before: string | null;
  after: string | null;
  userId: string | null;
  createdAt: string;
};

export const BOOK_DIFF_FIELDS = [
  "title",
  "subtitle",
  "mediaType",
  "edition",
  "isbn",
  "issn",
  "publicationYear",
  "numPages",
  "dimensions",
  "format",
  "publisher",
  "placeOfPublication",
  "genre",
  "language",
  "languageOther",
  "notes",
  "acquisitionDate",
  "acquisitionPrice",
  "listPrice",
  "readStatus",
  "signed",
  "condition",
  "conditionNotes",
  "shelfLocation",
  "status",
  "authors",
  "collections",
] as const;

function optionalText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function optionalNumber(value: number | null | undefined): string | null {
  return value === null || value === undefined ? null : String(value);
}

function optionalBool(value: boolean | null | undefined): string | null {
  return value === null || value === undefined ? null : value ? "true" : "false";
}

function optionalDate(value: Date | null | undefined): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

function sortedNames(values: string[]): string | null {
  const cleaned = values
    .map((value) => value.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  return cleaned.length > 0 ? cleaned.join(", ") : null;
}

/** Converts a Prisma book row (with flattened author/collection names) to a comparable snapshot. */
export function snapshotBook(book: BookSnapshotRecord): BookSnapshot {
  return {
    title: optionalText(book.title),
    subtitle: optionalText(book.subtitle),
    mediaType: optionalText(book.mediaType),
    edition: optionalText(book.edition),
    isbn: optionalText(book.isbn),
    issn: optionalText(book.issn),
    publicationYear: optionalNumber(book.publicationYear),
    numPages: optionalNumber(book.numPages),
    dimensions: optionalText(book.dimensions),
    format: optionalText(book.format),
    publisher: optionalText(book.publisher),
    placeOfPublication: optionalText(book.placeOfPublication),
    genre: optionalText(book.genre),
    language: optionalText(book.languageCode),
    languageOther: optionalText(book.languageOther),
    notes: optionalText(book.notes),
    acquisitionDate: optionalDate(book.acquisitionDate),
    acquisitionPrice: optionalNumber(book.acquisitionPriceMinor),
    listPrice: optionalNumber(book.listPriceMinor),
    readStatus: optionalBool(book.readStatus),
    signed: optionalBool(book.signed),
    condition: optionalText(book.condition),
    conditionNotes: optionalText(book.conditionNotes),
    shelfLocation: optionalText(book.shelfLocation),
    status: optionalText(book.status),
    authors: sortedNames(book.authors),
    collections: sortedNames(book.collections),
    coverPath: optionalText(book.coverPath),
  };
}

/** Returns one change row per changed field plus a cover change row when the cover changed. */
export function diffBookSnapshots(
  before: BookSnapshot,
  after: BookSnapshot,
): BookChangeDraft[] {
  const changes: BookChangeDraft[] = [];

  for (const field of BOOK_DIFF_FIELDS) {
    const previous = before[field];
    const next = after[field];
    if (previous === next) continue;

    const action: BookChangeAction =
      previous === null ? "added" : next === null ? "removed" : "updated";
    changes.push({
      action,
      field,
      before: previous,
      after: next,
    });
  }

  if (before.coverPath !== after.coverPath) {
    changes.push({
      action:
        before.coverPath === null
          ? "cover_added"
          : after.coverPath === null
            ? "cover_removed"
            : "cover_changed",
      field: "cover",
      before: null,
      after: null,
    });
  }

  return changes;
}

export function coverChangeDraft(
  beforeCoverPath: string | null | undefined,
  afterCoverPath: string | null | undefined,
): BookChangeDraft[] {
  const before = optionalText(beforeCoverPath);
  const after = optionalText(afterCoverPath);
  if (before === after) return [];
  return [
    {
      action: before === null ? "cover_added" : after === null ? "cover_removed" : "cover_changed",
      field: "cover",
      before: null,
      after: null,
    },
  ];
}

type ChangeDb = Pick<Prisma.TransactionClient, "bookChange">;

export async function logBookChanges(
  db: ChangeDb,
  input: {
    bookId: string;
    userId?: string | null;
    changes: BookChangeDraft[];
  },
): Promise<void> {
  if (input.changes.length === 0) return;
  await db.bookChange.createMany({
    data: input.changes.map((change) => ({
      bookId: input.bookId,
      userId: input.userId ?? null,
      action: change.action,
      field: change.field,
      before: change.before,
      after: change.after,
    })),
  });
}

export async function logBookEvent(
  db: ChangeDb,
  input: {
    bookId: string;
    userId?: string | null;
    action: BookChangeAction;
    field?: string | null;
    before?: string | null;
    after?: string | null;
  },
): Promise<void> {
  await db.bookChange.create({
    data: {
      bookId: input.bookId,
      userId: input.userId ?? null,
      action: input.action,
      field: input.field ?? null,
      before: input.before ?? null,
      after: input.after ?? null,
    },
  });
}

export async function logBookCreated(
  db: ChangeDb,
  input: { bookId: string; userId?: string | null },
): Promise<void> {
  await logBookEvent(db, {
    bookId: input.bookId,
    userId: input.userId,
    action: "created",
  });
}

export async function logBookStatusChange(
  db: ChangeDb,
  input: {
    bookId: string;
    userId?: string | null;
    before: string;
    after: string;
  },
): Promise<void> {
  if (input.before === input.after) return;
  await logBookEvent(db, {
    bookId: input.bookId,
    userId: input.userId,
    action: "updated",
    field: "status",
    before: input.before,
    after: input.after,
  });
}

export function serializeBookChanges(
  rows: {
    action: string;
    field: string | null;
    before: string | null;
    after: string | null;
    userId: string | null;
    createdAt: Date;
  }[],
): ArchivedBookChange[] {
  return rows.map((row) => ({
    action: row.action,
    field: row.field,
    before: row.before,
    after: row.after,
    userId: row.userId,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Validates a change log snapshot loaded from `ArchivedBook.changeLog`. */
export function parseArchivedChangeLog(value: unknown): ArchivedBookChange[] {
  if (!Array.isArray(value)) return [];

  const result: ArchivedBookChange[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.action !== "string") continue;
    const createdAt =
      typeof record.createdAt === "string" &&
      !Number.isNaN(new Date(record.createdAt).getTime())
        ? record.createdAt
        : new Date(0).toISOString();

    result.push({
      action: record.action,
      field: typeof record.field === "string" ? record.field : null,
      before: typeof record.before === "string" ? record.before : null,
      after: typeof record.after === "string" ? record.after : null,
      userId: typeof record.userId === "string" ? record.userId : null,
      createdAt,
    });
  }

  return result;
}

/** Deletes an old cover file only when no book, gallery image or archive row still uses it. */
export async function deleteUnreferencedCover(
  path: string | null | undefined,
): Promise<void> {
  if (!path) return;

  const [books, archived, images] = await Promise.all([
    prisma.book.count({ where: { coverPath: path } }),
    prisma.archivedBook.count({ where: { coverPath: path } }),
    prisma.bookImage.count({ where: { path } }),
  ]);

  if (books > 0 || archived > 0 || images > 0) return;
  await deleteStoredImage(path);
}
