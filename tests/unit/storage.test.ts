import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isBlockedImageHost, saveImageFromUrlResult } from "@/lib/storage";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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

describe("saveImageFromUrlResult", () => {
  const imageUrl = "https://knigomania.bg/cover.jpg";

  it("reports the HTTP status and host when the source blocks the download", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response("<html>challenge</html>", {
          status: 403,
          headers: { "content-type": "text/html; charset=UTF-8" },
        }),
      ),
    );

    const result = await saveImageFromUrlResult(imageUrl);

    expect(result).toEqual({
      ok: false,
      error: { code: "http_error", status: 403, host: "knigomania.bg" },
    });
  });

  it("reports not_image for an HTML challenge returned with HTTP 200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response("<!doctype html><title>Just a moment...</title>", {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
      ),
    );

    const result = await saveImageFromUrlResult(imageUrl);

    expect(result).toEqual({
      ok: false,
      error: { code: "not_image", host: "knigomania.bg" },
    });
  });

  it("reports timeout and network failures distinctly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const error = new Error("timed out");
        error.name = "TimeoutError";
        throw error;
      }),
    );
    expect(await saveImageFromUrlResult(imageUrl)).toEqual({
      ok: false,
      error: { code: "timeout", host: "knigomania.bg" },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("connection reset");
      }),
    );
    expect(await saveImageFromUrlResult(imageUrl)).toEqual({
      ok: false,
      error: { code: "network", host: "knigomania.bg" },
    });
  });

  it("does not fetch blocked URLs", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await saveImageFromUrlResult("http://127.0.0.1/cover.jpg");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("blocked_url");
  });

  it("accepts mislabeled image bytes by sniffing common formats", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "tsundoku-storage-"));
    process.env.IMAGES_DIR = directory;
    const webpBody = Buffer.concat([
      Buffer.from("RIFF"),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from("WEBPVP8 "),
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(webpBody, {
          status: 200,
          headers: { "content-type": "application/octet-stream" },
        }),
      ),
    );

    try {
      const result = await saveImageFromUrlResult(imageUrl);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.path.endsWith(".webp")).toBe(true);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
