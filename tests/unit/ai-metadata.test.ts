import { describe, expect, it } from "vitest";
import { sanitizeAiMetadata } from "@/lib/ai-metadata-schema";

const candidates = new Set([
  "https://cdn.example.com/cover.jpg",
  "https://cdn.example.com/alternate.jpg",
]);

const validExtraction = {
  title: "Градинарят и смъртта",
  authors: ["Георги Господинов"],
  publisher: "Жанет 45",
  publicationYear: 2024,
  languageCode: "BG",
  numPages: 200,
  coverUrl: "https://cdn.example.com/cover.jpg",
};

describe("sanitizeAiMetadata", () => {
  it("accepts a complete extraction and a whitelisted cover", () => {
    const result = sanitizeAiMetadata(validExtraction, { candidates });

    expect(result).toEqual({
      title: "Градинарят и смъртта",
      authors: ["Георги Господинов"],
      publisher: "Жанет 45",
      publicationYear: 2024,
      languageCode: "bg",
      numPages: 200,
      coverUrl: "https://cdn.example.com/cover.jpg",
    });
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
});
