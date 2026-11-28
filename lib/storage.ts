import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const ALLOWED_COVER_HOSTS = new Set([
  "covers.openlibrary.org",
  "books.google.com",
  "books.googleusercontent.com",
]);

export function imagesDir(): string {
  return path.resolve(process.env.IMAGES_DIR ?? "./data/images");
}

export function resolveImagePath(relative: string): string | null {
  const base = imagesDir();
  const full = path.resolve(base, relative);
  if (full !== base && !full.startsWith(`${base}${path.sep}`)) return null;
  return full;
}

function extensionFor(contentType: string): string {
  if (contentType.includes("png")) return ".png";
  if (contentType.includes("webp")) return ".webp";
  if (contentType.includes("gif")) return ".gif";
  return ".jpg";
}

export async function saveImageBuffer(
  buffer: Buffer,
  extension: string,
): Promise<string> {
  const directory = imagesDir();
  await mkdir(directory, { recursive: true });
  const name = `${randomUUID()}${extension}`;
  await writeFile(path.join(directory, name), buffer);
  return name;
}

export async function saveImageFromUrl(url: string): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) return null;
  if (!ALLOWED_COVER_HOSTS.has(parsed.hostname)) return null;

  try {
    const response = await fetch(parsed, {
      signal: AbortSignal.timeout(10_000),
      headers: { "User-Agent": "Tsundoku/0.1 (self-hosted library)" },
    });
    if (!response.ok) return null;

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.startsWith("image/")) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      return null;
    }

    return saveImageBuffer(buffer, extensionFor(contentType));
  } catch {
    return null;
  }
}

export async function saveUploadedImage(file: File): Promise<string | null> {
  if (!file.type.startsWith("image/")) return null;
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) return null;

  const buffer = Buffer.from(await file.arrayBuffer());
  return saveImageBuffer(buffer, extensionFor(file.type));
}
