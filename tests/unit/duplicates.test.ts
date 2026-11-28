import { describe, expect, it } from "vitest";
import {
  authorsMatch,
  normalizeTitle,
  titlesMatch,
} from "@/lib/duplicates";

describe("normalizeTitle", () => {
  it("lowercases, strips punctuation, and collapses whitespace", () => {
    expect(normalizeTitle("  Dune:  Messiah! ")).toBe("dune messiah");
  });

  it("removes diacritics", () => {
    expect(normalizeTitle("Búlgarski")).toBe("bulgarski");
  });
});

describe("titlesMatch", () => {
  it("matches normalized titles", () => {
    expect(titlesMatch("Dune Messiah", "dune-messiah")).toBe(true);
  });

  it("does not match different titles", () => {
    expect(titlesMatch("Dune", "Dune Messiah")).toBe(false);
  });
});

describe("authorsMatch", () => {
  it("matches the primary name", () => {
    expect(authorsMatch(["Frank Herbert"], "frank herbert")).toBe(true);
  });

  it("matches an alias", () => {
    expect(
      authorsMatch(["F. Herbert"], "Frank Herbert", ["F. Herbert"]),
    ).toBe(true);
  });

  it("fails when no author matches", () => {
    expect(authorsMatch(["Brian Herbert"], "Frank Herbert")).toBe(false);
  });
});
