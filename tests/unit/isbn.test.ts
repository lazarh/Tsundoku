import { describe, expect, it } from "vitest";
import { isbnFromBarcode, normalizeIsbn } from "@/lib/isbn";

describe("normalizeIsbn", () => {
  it("accepts a valid ISBN-13", () => {
    expect(normalizeIsbn("9780306406157")).toBe("9780306406157");
  });

  it("ignores hyphens and spaces", () => {
    expect(normalizeIsbn("978-0-306-40615-7")).toBe("9780306406157");
    expect(normalizeIsbn("978 0 306 40615 7")).toBe("9780306406157");
  });

  it("converts a valid ISBN-10 to ISBN-13", () => {
    expect(normalizeIsbn("0-306-40615-2")).toBe("9780306406157");
  });

  it("rejects a bad ISBN-13 checksum", () => {
    expect(normalizeIsbn("9780306406158")).toBeNull();
  });

  it("rejects a bad ISBN-10 checksum", () => {
    expect(normalizeIsbn("0306406153")).toBeNull();
  });

  it("rejects arbitrary barcode payloads", () => {
    expect(normalizeIsbn("ABC-123")).toBeNull();
    expect(normalizeIsbn("12345")).toBeNull();
    expect(normalizeIsbn("")).toBeNull();
  });
});

describe("isbnFromBarcode", () => {
  it("accepts any symbology payload that validates as an ISBN", () => {
    expect(isbnFromBarcode("9780306406157")).toBe("9780306406157");
    expect(isbnFromBarcode("0306406152")).toBe("9780306406157");
  });

  it("rejects non-ISBN payloads", () => {
    expect(isbnFromBarcode("PROD-0001")).toBeNull();
  });
});
