import { describe, expect, it } from "vitest";
import { sanitizeAiMetadata } from "@/lib/ai-metadata-schema";

const candidates = new Set(["https://cdn.example.com/cover.jpg"]);

describe("sanitizeAiMetadata", () => {
  it("accepts a valid extraction and offers a whitelisted cover", () => {
    const result = sanitizeAiMetadata(
      {
        title: "Градинарят и смъртта",
        authors: ["Георги Господинов"],
        publisher: "Жанет 45",
        publicationYear: 2024,
        languageCode: "BG",
        numPages: 200,
        coverUrl: "https://cdn.example.com/cover.jpg",
      },
      { candidates },
    );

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

  it("drops covers that were not image candidates", () => {
    const result = sanitizeAiMetadata(
      {
        title: "Dune",
        authors: ["Frank Herbert"],
        coverUrl: "https://evil.example/cover.jpg",
      },
      { candidates },
    );

    expect(result?.coverUrl).toBeUndefined();
  });

  it("rejects an extraction without a title", () => {
    expect(
      sanitizeAiMetadata({ authors: ["Frank Herbert"] }, { candidates }),
    ).toBeUndefined();
  });

  it("normalizes unknown language codes to undefined", () => {
    const result = sanitizeAiMetadata(
      { title: "Dune", authors: [], languageCode: "xx" },
      { candidates },
    );
    expect(result?.languageCode).toBeUndefined();
  });
});
