import { describe, expect, it } from "vitest";
import {
  classifyCoverCandidates,
  rankCoverCandidates,
} from "@/lib/cover-matching";
import { COVERS_PER_CHUNK, MAX_COVERS_PER_RUN, planCoverRun } from "@/lib/cover-fetch";

const book = {
  title: "Смъртоносна събота",
  authors: ["Димитър Цолов"],
  isbn: "9786191869121",
};

describe("classifyCoverCandidates", () => {
  it("accepts an ISBN match as confident", () => {
    const result = classifyCoverCandidates(book, [
      {
        title: "A different edition title",
        authors: ["Someone Else"],
        isbn: "978-619-186-912-1",
        coverUrl: "https://cdn.example.com/isbn.jpg",
      },
    ]);

    expect(result.confident?.coverUrl).toBe("https://cdn.example.com/isbn.jpg");
    expect(result.candidates).toEqual([]);
  });

  it("accepts a strong title and author match as confident", () => {
    const result = classifyCoverCandidates(
      { title: "Dune", authors: ["Frank Herbert"] },
      [
        {
          title: "Dune",
          authors: ["Frank Herbert"],
          coverUrl: "https://cdn.example.com/dune.jpg",
        },
      ],
    );

    expect(result.confident?.coverUrl).toBe("https://cdn.example.com/dune.jpg");
    expect(result.candidates).toEqual([]);
  });

  it("keeps partial matches for review, ranked by score", () => {
    const result = classifyCoverCandidates(
      { title: "Dune Messiah", authors: ["Frank Herbert"] },
      [
        {
          title: "Dune",
          authors: ["Frank Herbert"],
          coverUrl: "https://cdn.example.com/dune.jpg",
        },
        {
          title: "Dune Messiah",
          authors: ["Kevin J. Anderson"],
          coverUrl: "https://cdn.example.com/messiah.jpg",
        },
        {
          title: "Unrelated Cookbook",
          authors: ["Someone Else"],
          coverUrl: "https://cdn.example.com/unrelated.jpg",
        },
      ],
    );

    expect(result.confident).toBeNull();
    expect(result.candidates.map((candidate) => candidate.coverUrl)).toEqual([
      "https://cdn.example.com/messiah.jpg",
      "https://cdn.example.com/dune.jpg",
    ]);
  });

  it("ignores results without usable HTTPS covers and caps review candidates", () => {
    const result = classifyCoverCandidates(
      { title: "Dune", authors: ["Frank Herbert"] },
      [
        {
          title: "Dune",
          authors: ["Frank Herbert"],
          coverUrl: "http://cdn.example.com/insecure.jpg",
        },
        {
          title: "Dune",
          authors: ["Frank Herbert"],
          coverUrl: null,
        },
        ...Array.from({ length: 8 }, (_, index) => ({
          title: `Dune edition ${index + 1}`,
          authors: ["Frank Herbert"],
          coverUrl: `https://cdn.example.com/dune-${index + 1}.jpg`,
        })),
      ],
    );

    expect(result.confident).toBeNull();
    expect(result.candidates).toHaveLength(5);
    expect(
      result.candidates.every((candidate) =>
        candidate.coverUrl.startsWith("https://"),
      ),
    ).toBe(true);
  });
});

describe("rankCoverCandidates", () => {
  it("includes confident matches and deduplicates cover URLs", () => {
    const results = [
      {
        title: "Dune",
        authors: ["Frank Herbert"],
        coverUrl: "https://cdn.example.com/cover-a.jpg",
      },
      {
        title: "Dune",
        authors: ["Frank Herbert"],
        coverUrl: "https://cdn.example.com/cover-b.jpg",
      },
      {
        title: "Dune",
        authors: ["Frank Herbert"],
        coverUrl: "https://cdn.example.com/cover-a.jpg",
      },
      {
        title: "Dune Messiah",
        authors: ["Frank Herbert"],
        coverUrl: "https://cdn.example.com/messiah.jpg",
      },
      {
        title: "Unrelated Cookbook",
        authors: ["Someone Else"],
        coverUrl: "https://cdn.example.com/unrelated.jpg",
      },
    ];

    const ranked = rankCoverCandidates(
      { title: "Dune", authors: ["Frank Herbert"] },
      results,
    );

    expect(ranked.map((candidate) => candidate.coverUrl)).toEqual([
      "https://cdn.example.com/cover-a.jpg",
      "https://cdn.example.com/cover-b.jpg",
      "https://cdn.example.com/messiah.jpg",
    ]);
    // A confident match is still offered for manual selection.
    expect(
      classifyCoverCandidates(
        { title: "Dune", authors: ["Frank Herbert"] },
        results,
      ).confident?.coverUrl,
    ).toBe("https://cdn.example.com/cover-a.jpg");
  });
});

describe("planCoverRun", () => {
  it("caps a run at 20 books and splits it into chunks of 5", () => {
    const ids = Array.from({ length: 27 }, (_, index) => `book-${index}`);
    const plan = planCoverRun(ids);

    expect(plan.runIds).toHaveLength(MAX_COVERS_PER_RUN);
    expect(plan.chunks).toEqual([
      ids.slice(0, 5),
      ids.slice(5, 10),
      ids.slice(10, 15),
      ids.slice(15, 20),
    ]);
    expect(plan.chunks.every((chunk) => chunk.length <= COVERS_PER_CHUNK)).toBe(
      true,
    );
  });

  it("handles empty and short selections", () => {
    expect(planCoverRun([])).toEqual({ runIds: [], chunks: [] });
    expect(planCoverRun(["a", "b"])).toEqual({
      runIds: ["a", "b"],
      chunks: [["a", "b"]],
    });
  });
});
