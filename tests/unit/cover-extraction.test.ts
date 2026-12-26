import { describe, expect, it } from "vitest";
import { parseCoverExtraction } from "@/lib/ai-metadata-schema";

describe("parseCoverExtraction", () => {
  it("extracts title, authors, ISBN and normalized language", () => {
    const result = parseCoverExtraction({
      title: "Градинарят и смъртта",
      authors: ["Георги Господинов", "Георги Господинов"],
      isbn: "978-619-186-912-1",
      languageCode: "BG",
    });

    expect(result).toEqual({
      title: "Градинарят и смъртта",
      authors: ["Георги Господинов"],
      isbn: "9786191869121",
      languageCode: "bg",
    });
  });

  it("normalizes ISBN-10 to ISBN-13", () => {
    const result = parseCoverExtraction({
      title: "Dune",
      authors: ["Frank Herbert"],
      isbn: "0-306-40615-2",
    });

    expect(result?.isbn).toBe("9780306406157");
  });

  it("works when no ISBN is visible", () => {
    const result = parseCoverExtraction({
      title: "The Left Hand of Darkness",
      authors: ["Ursula K. Le Guin"],
      isbn: null,
      languageCode: "en",
    });

    expect(result).toEqual({
      title: "The Left Hand of Darkness",
      authors: ["Ursula K. Le Guin"],
      isbn: undefined,
      languageCode: "en",
    });
  });

  it("drops an invalid ISBN but keeps the title", () => {
    const result = parseCoverExtraction({
      title: "Dune",
      authors: [],
      isbn: "not-an-isbn",
    });

    expect(result?.title).toBe("Dune");
    expect(result?.isbn).toBeUndefined();
  });

  it("returns undefined when neither a title nor a valid ISBN is readable", () => {
    expect(
      parseCoverExtraction({
        title: null,
        authors: [],
        isbn: null,
      }),
    ).toBeUndefined();
    expect(parseCoverExtraction({ title: "   ", isbn: "123" })).toBeUndefined();
  });

  it("keeps an ISBN-only extraction", () => {
    const result = parseCoverExtraction({
      title: null,
      authors: [],
      isbn: "9780306406157",
    });

    expect(result).toEqual({
      title: undefined,
      authors: [],
      isbn: "9780306406157",
      languageCode: undefined,
    });
  });

  it("ignores unknown language codes", () => {
    const result = parseCoverExtraction({
      title: "Dune",
      authors: [],
      languageCode: "xx",
    });

    expect(result?.languageCode).toBeUndefined();
  });
});
