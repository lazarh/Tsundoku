import { describe, expect, it } from "vitest";
import { searchBooks, type BookSearchItem } from "@/lib/book-search";

const books: BookSearchItem[] = [
  {
    id: "1",
    title: "Foundation",
    authors: "Isaac Asimov",
    isbn: "9780553293357",
  },
  {
    id: "2",
    title: "Градинарят и смъртта",
    authors: "Георги Господинов",
    isbn: "9786191869121",
  },
  {
    id: "3",
    title: "Dune",
    authors: "Frank Herbert",
    isbn: "9780441172719",
  },
];

describe("searchBooks", () => {
  it("returns all books for an empty query", () => {
    expect(searchBooks(books, "")).toEqual(books);
    expect(searchBooks(books, "   ")).toEqual(books);
  });

  it("matches title case-insensitively", () => {
    expect(searchBooks(books, "FOUNDATION").map((book) => book.id)).toEqual([
      "1",
    ]);
  });

  it("matches authors", () => {
    expect(searchBooks(books, "herbert").map((book) => book.id)).toEqual(["3"]);
  });

  it("matches ISBN digits", () => {
    expect(searchBooks(books, "9786191869121").map((book) => book.id)).toEqual([
      "2",
    ]);
  });

  it("matches every whitespace-separated token", () => {
    expect(
      searchBooks(books, "asimov foundation").map((book) => book.id),
    ).toEqual(["1"]);
    expect(searchBooks(books, "asimov dune")).toEqual([]);
  });

  it("tolerates typos through ordered subsequence matching", () => {
    expect(searchBooks(books, "foundaton").map((book) => book.id)).toEqual(["1"]);
  });

  it("matches Cyrillic text", () => {
    expect(searchBooks(books, "градинар").map((book) => book.id)).toEqual(["2"]);
    expect(searchBooks(books, "господинов").map((book) => book.id)).toEqual(["2"]);
  });

  it("ranks title matches above author matches", () => {
    const results = searchBooks(
      [
        { id: "a", title: "Other", authors: "Dune Writer" },
        { id: "b", title: "Dune", authors: "Frank Herbert" },
      ],
      "dune",
    );
    expect(results[0].id).toBe("b");
  });
});
