import { describe, expect, it } from "vitest";
import { archiveSchema, bookSchema } from "@/lib/validation";

const baseBook = {
  title: "Dune",
  mediaType: "BOOK" as const,
  edition: undefined,
  isbn: "9780306406157",
  issn: undefined,
  publicationYear: 1965,
  numPages: 412,
  format: "PAPERBACK" as const,
  publisher: "Chilton",
  languageCode: "en",
  languageOther: undefined,
  acquisitionDate: null,
  acquisitionPriceMinor: 2500,
  listPriceMinor: 2500,
  readStatus: null,
  signed: null,
  condition: "GOOD" as const,
  conditionNotes: undefined,
  shelfLocation: undefined,
  status: "CATALOGUE" as const,
  authorNames: ["Frank Herbert"],
  collectionIds: [],
};

describe("bookSchema", () => {
  it("accepts a complete valid book", () => {
    expect(bookSchema.safeParse(baseBook).success).toBe(true);
  });

  it("requires a title", () => {
    expect(
      bookSchema.safeParse({ ...baseBook, title: "   " }).success,
    ).toBe(false);
  });

  it("requires at least one author", () => {
    expect(
      bookSchema.safeParse({ ...baseBook, authorNames: [] }).success,
    ).toBe(false);
  });

  it("rejects an unknown language code", () => {
    expect(
      bookSchema.safeParse({ ...baseBook, languageCode: "xx" }).success,
    ).toBe(false);
  });

  it("rejects an invalid status", () => {
    expect(
      bookSchema.safeParse({ ...baseBook, status: "SOLD" }).success,
    ).toBe(false);
  });
});

describe("archiveSchema", () => {
  it("accepts a valid archive reason", () => {
    expect(archiveSchema.safeParse({ id: "b1", reason: "SOLD" }).success).toBe(
      true,
    );
  });

  it("rejects an unknown reason", () => {
    expect(
      archiveSchema.safeParse({ id: "b1", reason: "DONATED" }).success,
    ).toBe(false);
  });
});
