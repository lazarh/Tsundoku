import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Resolves a stored image path safely inside IMAGES_DIR. */
export function resolveImagePath(relativePath: string): string | null {
  const directory = path.resolve(process.env.IMAGES_DIR ?? "./data/images");
  const target = path.resolve(directory, relativePath);

  if (!target.startsWith(`${directory}${path.sep}`)) return null;
  return target;
}

const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    return true;
  }
  if (host === "::1" || /^(fc|fd|fe80)/.test(host)) return true;

  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;

  const a = Number(ipv4[1]);
  const b = Number(ipv4[2]);

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

/**
 * Rejects non-HTTPS URLs and private/local hosts so user- or model-supplied
 * cover URLs cannot be used for SSRF.
 */
export function isBlockedImageHost(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return true;
    return isPrivateHostname(parsed.hostname);
  } catch {
    return true;
  }
}

async function saveBuffer(
  buffer: Buffer,
  contentType: string,
): Promise<string | null> {
  const extension = EXTENSION_BY_TYPE[contentType.split(";")[0]];
  if (!extension) return null;

  const directory = path.resolve(process.env.IMAGES_DIR ?? "./data/images");
  await mkdir(directory, { recursive: true });

  const filename = `${randomUUID()}.${extension}`;
  await writeFile(path.join(directory, filename), buffer);
  return filename;
}

/** Downloads a cover image (Google Books, Serper image result, …) to local storage. */
export async function saveImageFromUrl(url: string): Promise<string | null> {
  if (isBlockedImageHost(url)) return null;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      headers: { "User-Agent": "Tsundoku/0.1 (self-hosted library)" },
    });

    if (!response.ok) return null;
    if (isBlockedImageHost(response.url)) return null;

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.startsWith("image/")) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      return null;
    }

    return saveBuffer(buffer, contentType);
  } catch {
    return null;
  }
}

export async function saveUploadedImage(file: File): Promise<string | null> {
  if (!file.type.startsWith("image/")) return null;
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) return null;

  const buffer = Buffer.from(await file.arrayBuffer());
  return saveBuffer(buffer, file.type);
}

/** Removes a stored image file if it exists; ignores missing/permission errors. */
export async function deleteStoredImage(relativePath: string): Promise<void> {
  const target = resolveImagePath(relativePath);
  if (!target) return;
  try {
    await unlink(target);
  } catch {
    // Missing files or filesystem errors should not block cleanup.
  }
}
