import { describe, expect, it } from "vitest";
import { containsCyrillic } from "@/lib/providers";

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
