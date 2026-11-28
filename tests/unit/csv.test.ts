import { describe, expect, it } from "vitest";
import { escapeCsvField, toCsv } from "@/lib/csv";

describe("escapeCsvField", () => {
  it("leaves plain values untouched", () => {
    expect(escapeCsvField("plain")).toBe("plain");
  });

  it("quotes values containing commas", () => {
    expect(escapeCsvField("a,b")).toBe('"a,b"');
  });

  it("doubles embedded quotes", () => {
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""');
  });

  it("quotes values containing line breaks", () => {
    expect(escapeCsvField("line1\nline2")).toBe('"line1\nline2"');
  });

  it("renders null and undefined as empty strings", () => {
    expect(escapeCsvField(null)).toBe("");
    expect(escapeCsvField(undefined)).toBe("");
  });
});

describe("toCsv", () => {
  it("joins rows with CRLF and escapes each field", () => {
    expect(
      toCsv([
        ["title", "collections"],
        ["Dune", "Sci-Fi, Classics"],
        [null, "x"],
      ]),
    ).toBe('title,collections\r\nDune,"Sci-Fi, Classics"\r\n,x');
  });
});
