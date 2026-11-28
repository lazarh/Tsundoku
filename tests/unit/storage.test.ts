import { describe, expect, it } from "vitest";
import { isBlockedImageHost } from "@/lib/storage";

describe("isBlockedImageHost", () => {
  it("allows public HTTPS image hosts", () => {
    expect(isBlockedImageHost("https://books.google.com/books/content?id=x")).toBe(
      false,
    );
    expect(isBlockedImageHost("https://cdn.example.com/cover.jpg")).toBe(false);
  });

  it("blocks non-HTTPS URLs", () => {
    expect(isBlockedImageHost("http://cdn.example.com/cover.jpg")).toBe(true);
  });

  it("blocks localhost and private IPv4 ranges", () => {
    expect(isBlockedImageHost("https://localhost/cover.jpg")).toBe(true);
    expect(isBlockedImageHost("https://127.0.0.1/cover.jpg")).toBe(true);
    expect(isBlockedImageHost("https://10.1.2.3/cover.jpg")).toBe(true);
    expect(isBlockedImageHost("https://192.168.1.5/cover.jpg")).toBe(true);
    expect(isBlockedImageHost("https://172.16.0.1/cover.jpg")).toBe(true);
    expect(isBlockedImageHost("https://169.254.1.1/cover.jpg")).toBe(true);
  });

  it("blocks malformed URLs", () => {
    expect(isBlockedImageHost("not-a-url")).toBe(true);
  });
});
