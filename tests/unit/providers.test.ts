import { describe, expect, it } from "vitest";
import {
  containsCyrillic,
  decodeHtmlBody,
  parseGooglePageMetadata,
} from "@/lib/providers";

describe("containsCyrillic", () => {
  it("detects Cyrillic titles", () => {
    expect(containsCyrillic("Физика на тъгата")).toBe(true);
  });

  it("rejects transliterated titles", () => {
    expect(containsCyrillic("Fizika na tăgata")).toBe(false);
  });

  it("ignores Latin text with diacritics", () => {
    expect(containsCyrillic("Café")).toBe(false);
  });
});

describe("parseGooglePageMetadata", () => {
  it("extracts the localized title and author", () => {
    const html = `<html><head>
      <meta property="og:title" content="Градинарят и смъртта">
      <title>Градинарят и смъртта - Георги Господинов - Google Книги</title>
    </head></html>`;
    expect(parseGooglePageMetadata(html)).toEqual({
      title: "Градинарят и смъртта",
      authors: ["Георги Господинов"],
    });
  });

  it("returns undefined for a Latin page", () => {
    const html = `<html><head>
      <meta property="og:title" content="Vremeubežište">
      <title>Vremeubežište - Georgi Gospodinov - Google Books</title>
    </head></html>`;
    expect(parseGooglePageMetadata(html)).toBeUndefined();
  });
});

describe("decodeHtmlBody", () => {
  it("decodes windows-1251 pages", () => {
    // "Времеубежище" encoded as windows-1251.
    const bytes = Uint8Array.from([
      0xc2, 0xf0, 0xe5, 0xec, 0xe5, 0xf3, 0xe1, 0xe5, 0xe6, 0xe8, 0xf9, 0xe5,
    ]);
    expect(decodeHtmlBody(bytes, "text/html; charset=windows-1251")).toBe(
      "Времеубежище",
    );
  });

  it("falls back to utf-8", () => {
    const bytes = new TextEncoder().encode("Физика");
    expect(decodeHtmlBody(bytes, "text/html")).toBe("Физика");
  });
});
