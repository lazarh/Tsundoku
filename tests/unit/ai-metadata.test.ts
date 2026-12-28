import { describe, expect, it } from "vitest";
import {
  sanitizeAiMetadata,
  sanitizeAiMetadataList,
} from "@/lib/ai-metadata-schema";

const candidates = new Set([
  "https://cdn.example.com/cover.jpg",
  "https://cdn.example.com/alternate.jpg",
]);

const validExtraction = {
  title: "Смъртоносна събота",
  subtitle: "криминален роман",
  authors: ["Димитър Петров Цолов"],
  publisher: "Потайниче",
  placeOfPublication: "София",
  publicationYear: 2024,
  languageCode: "BG",
  numPages: 232,
  dimensions: "21 см",
  genre: "роман",
  notes: "Кн. 2 от поредицата Инспектор Даниел Целов",
  listPriceMinor: 1600,
  coverUrl: "https://cdn.example.com/cover.jpg",
};

describe("sanitizeAiMetadata", () => {
  it("accepts a complete extraction and a whitelisted cover", () => {
    const result = sanitizeAiMetadata(validExtraction, { candidates });

    expect(result).toEqual({
      title: "Смъртоносна събота",
      subtitle: "криминален роман",
      authors: ["Димитър Петров Цолов"],
      publisher: "Потайниче",
      placeOfPublication: "София",
      publicationYear: 2024,
      languageCode: "bg",
      numPages: 232,
      dimensions: "21 см",
      genre: "роман",
      notes: "Кн. 2 от поредицата Инспектор Даниел Целов",
      listPriceMinor: 1600,
      coverUrl: "https://cdn.example.com/cover.jpg",
    });
  });

  it("drops invalid extra catalogue fields instead of rejecting the book", () => {
    const result = sanitizeAiMetadata(
      {
        ...validExtraction,
        listPriceMinor: -5,
        subtitle: "x".repeat(400),
      },
      { candidates },
    );

    expect(result?.title).toBe("Смъртоносна събота");
    expect(result?.subtitle).toBeUndefined();
    expect(result?.listPriceMinor).toBeUndefined();
  });

  it("rejects an extraction without a title", () => {
    expect(
      sanitizeAiMetadata(
        { ...validExtraction, title: undefined },
        { candidates },
      ),
    ).toBeUndefined();
  });

  it("requires publisher, publication year, pages and at least one author", () => {
    expect(
      sanitizeAiMetadata({ ...validExtraction, publisher: null }, { candidates }),
    ).toBeUndefined();
    expect(
      sanitizeAiMetadata(
        { ...validExtraction, publicationYear: null },
        { candidates },
      ),
    ).toBeUndefined();
    expect(
      sanitizeAiMetadata({ ...validExtraction, numPages: null }, { candidates }),
    ).toBeUndefined();
    expect(
      sanitizeAiMetadata({ ...validExtraction, authors: [] }, { candidates }),
    ).toBeUndefined();
  });

  it("falls back to a deterministic language when the AI value is invalid", () => {
    expect(
      sanitizeAiMetadata(
        { ...validExtraction, languageCode: "xx" },
        { candidates },
      )?.languageCode,
    ).toBe("bg");

    expect(
      sanitizeAiMetadata(
        {
          ...validExtraction,
          title: "Dune",
          authors: ["Frank Herbert"],
          languageCode: null,
        },
        { candidates },
      )?.languageCode,
    ).toBe("en");

    expect(
      sanitizeAiMetadata(
        {
          ...validExtraction,
          title: "Dune",
          authors: ["Frank Herbert"],
          languageCode: null,
        },
        { candidates, isbn: "9786191869121" },
      )?.languageCode,
    ).toBe("bg");
  });

  it("uses the first image candidate when the AI omits or invents a cover", () => {
    const fallbackCoverUrl = "https://cdn.example.com/cover.jpg";

    expect(
      sanitizeAiMetadata(
        { ...validExtraction, coverUrl: null },
        { candidates, fallbackCoverUrl },
      )?.coverUrl,
    ).toBe(fallbackCoverUrl);

    expect(
      sanitizeAiMetadata(
        { ...validExtraction, coverUrl: "https://evil.example/cover.jpg" },
        { candidates, fallbackCoverUrl },
      )?.coverUrl,
    ).toBe(fallbackCoverUrl);

    expect(
      sanitizeAiMetadata(
        {
          ...validExtraction,
          coverUrl: "https://cdn.example.com/alternate.jpg",
        },
        { candidates, fallbackCoverUrl },
      )?.coverUrl,
    ).toBe("https://cdn.example.com/alternate.jpg");
  });

  it("drops a non-candidate cover when no fallback is available", () => {
    const result = sanitizeAiMetadata(
      { ...validExtraction, coverUrl: "https://evil.example/cover.jpg" },
      { candidates },
    );

    expect(result?.coverUrl).toBeUndefined();
  });

  it("normalizes a per-result ISBN", () => {
    const result = sanitizeAiMetadata(
      { ...validExtraction, isbn: "978-619-186-912-1" },
      { candidates },
    );

    expect(result?.isbn).toBe("9786191869121");
  });

  it("validates title-search result lists, drops invalid/duplicate entries and caps at 10", () => {
    const items = Array.from({ length: 12 }, (_, index) => ({
      ...validExtraction,
      title: `Book ${index + 1}`,
      isbn: null,
    }));
    items.push({ ...validExtraction, title: "Book 1", isbn: null });
    items.push({ ...validExtraction, title: "", isbn: null });

    const results = sanitizeAiMetadataList({ results: items }, { candidates });

    expect(results).toHaveLength(10);
    expect(results?.map((entry) => entry.title)).toEqual(
      Array.from({ length: 10 }, (_, index) => `Book ${index + 1}`),
    );
  });

  it("accepts a bare array list and rejects malformed lists", () => {
    expect(
      sanitizeAiMetadataList([validExtraction], { candidates })?.[0]?.title,
    ).toBe("Смъртоносна събота");
    expect(sanitizeAiMetadataList({ results: "nope" }, { candidates })).toBeUndefined();
    expect(sanitizeAiMetadataList([], { candidates })).toBeUndefined();
  });
});
