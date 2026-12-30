import { describe, expect, it } from "vitest";
import { isAppAdmin, parseAppAdminEmails } from "@/lib/app-admin";

describe("app admin configuration", () => {
  it("parses comma-separated emails case-insensitively", () => {
    expect(
      parseAppAdminEmails(" Def@Example.com, ops@example.com ,, "),
    ).toEqual(["def@example.com", "ops@example.com"]);
  });

  it("treats empty or missing config as no admins", () => {
    expect(parseAppAdminEmails("")).toEqual([]);
    expect(parseAppAdminEmails(undefined)).toEqual([]);
    expect(isAppAdmin("def@example.com", "")).toBe(false);
    expect(isAppAdmin(null, "def@example.com")).toBe(false);
  });

  it("matches configured admin emails regardless of case", () => {
    expect(isAppAdmin("DEF@example.com", "def@example.com")).toBe(true);
    expect(
      isAppAdmin("ops@example.com", "def@example.com, OPS@example.com"),
    ).toBe(true);
    expect(isAppAdmin("other@example.com", "def@example.com")).toBe(false);
  });
});
