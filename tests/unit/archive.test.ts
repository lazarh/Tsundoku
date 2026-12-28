import { describe, expect, it } from "vitest";
import {
  parseArchivedAuthorNames,
  serializeArchivedAuthorNames,
} from "@/lib/archive";

describe("archived author snapshot", () => {
  it("round-trips author names through JSON", () => {
    const value = serializeArchivedAuthorNames([
      "Frank Herbert",
      "  Brian Herbert  ",
    ]);
    expect(value).toBe('["Frank Herbert","Brian Herbert"]');
    expect(parseArchivedAuthorNames(value)).toEqual([
      "Frank Herbert",
      "Brian Herbert",
    ]);
  });

  it("handles empty, missing and invalid snapshots", () => {
    expect(serializeArchivedAuthorNames([])).toBeNull();
    expect(parseArchivedAuthorNames(null)).toEqual([]);
    expect(parseArchivedAuthorNames("not json")).toEqual([]);
    expect(parseArchivedAuthorNames('{"name":"x"}')).toEqual([]);
    expect(parseArchivedAuthorNames('["Ok", 3, "  "]')).toEqual(["Ok"]);
  });
});
