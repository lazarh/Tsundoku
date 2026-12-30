import { describe, expect, it } from "vitest";
import {
  coverChangeDraft,
  diffBookSnapshots,
  parseArchivedChangeLog,
  serializeBookChanges,
  snapshotBook,
  type BookSnapshotRecord,
} from "@/lib/book-changes";

const baseBook: BookSnapshotRecord = {
  title: "Dune",
  subtitle: null,
  mediaType: "BOOK",
  edition: null,
  isbn: "9780441013593",
  issn: null,
  publicationYear: 1965,
  numPages: 412,
  dimensions: null,
  format: "PAPERBACK",
  publisher: "Chilton",
  placeOfPublication: null,
  genre: "Science fiction",
  languageCode: "en",
  languageOther: null,
  notes: null,
  acquisitionDate: new Date("2026-01-02T00:00:00.000Z"),
  acquisitionPriceMinor: 1500,
  listPriceMinor: null,
  readStatus: true,
  signed: false,
  condition: "GOOD",
  conditionNotes: null,
  shelfLocation: null,
  status: "CATALOGUE",
  coverPath: "old-cover.jpg",
  authors: ["Frank Herbert"],
  collections: ["Sci-Fi"],
};

describe("book change snapshots", () => {
  it("returns no changes for an identical snapshot", () => {
    const before = snapshotBook(baseBook);
    expect(diffBookSnapshots(before, snapshotBook({ ...baseBook }))).toEqual([]);
  });

  it("detects added, updated and removed fields", () => {
    const before = snapshotBook(baseBook);
    const after = snapshotBook({
      ...baseBook,
      title: "Dune (Revised)",
      subtitle: "A Novel",
      condition: null,
      shelfLocation: "Shelf 2",
    });

    expect(diffBookSnapshots(before, after)).toEqual([
      {
        action: "updated",
        field: "title",
        before: "Dune",
        after: "Dune (Revised)",
      },
      {
        action: "added",
        field: "subtitle",
        before: null,
        after: "A Novel",
      },
      {
        action: "removed",
        field: "condition",
        before: "GOOD",
        after: null,
      },
      {
        action: "added",
        field: "shelfLocation",
        before: null,
        after: "Shelf 2",
      },
    ]);
  });

  it("normalizes authors and collections and detects membership changes", () => {
    const before = snapshotBook({
      ...baseBook,
      authors: ["Frank Herbert", "Brian Herbert"],
      collections: ["Sci-Fi", "Favourites"],
    });
    const after = snapshotBook({
      ...baseBook,
      authors: ["Brian Herbert", "Frank Herbert"],
      collections: ["Favourites"],
    });

    expect(diffBookSnapshots(before, after)).toEqual([
      {
        action: "updated",
        field: "collections",
        before: "Favourites, Sci-Fi",
        after: "Favourites",
      },
    ]);
  });

  it("records cover added, changed and removed events", () => {
    const withNoCover = snapshotBook({ ...baseBook, coverPath: null });
    const withCover = snapshotBook({ ...baseBook, coverPath: "cover.jpg" });
    const withNewCover = snapshotBook({ ...baseBook, coverPath: "new.jpg" });

    expect(diffBookSnapshots(withNoCover, withCover)).toEqual([
      {
        action: "cover_added",
        field: "cover",
        before: null,
        after: null,
      },
    ]);
    expect(diffBookSnapshots(withCover, withNewCover)).toEqual([
      {
        action: "cover_changed",
        field: "cover",
        before: null,
        after: null,
      },
    ]);
    expect(diffBookSnapshots(withCover, withNoCover)).toEqual([
      {
        action: "cover_removed",
        field: "cover",
        before: null,
        after: null,
      },
    ]);
  });

  it("builds cover change drafts and ignores unchanged paths", () => {
    expect(coverChangeDraft(null, "new.jpg")).toEqual([
      { action: "cover_added", field: "cover", before: null, after: null },
    ]);
    expect(coverChangeDraft("old.jpg", null)).toEqual([
      { action: "cover_removed", field: "cover", before: null, after: null },
    ]);
    expect(coverChangeDraft("same.jpg", "same.jpg")).toEqual([]);
  });
});

describe("archived change log serialization", () => {
  it("round-trips a change snapshot", () => {
    const createdAt = new Date("2026-12-30T10:00:00.000Z");
    const serialized = serializeBookChanges([
      {
        action: "updated",
        field: "title",
        before: "Old",
        after: "New",
        userId: "user-1",
        createdAt,
      },
    ]);

    expect(serialized).toEqual([
      {
        action: "updated",
        field: "title",
        before: "Old",
        after: "New",
        userId: "user-1",
        createdAt: createdAt.toISOString(),
      },
    ]);
    expect(parseArchivedChangeLog(serialized)).toEqual(serialized);
    expect(parseArchivedChangeLog(null)).toEqual([]);
    expect(parseArchivedChangeLog([{ field: "title" }, "invalid"])).toEqual([]);
  });
});
