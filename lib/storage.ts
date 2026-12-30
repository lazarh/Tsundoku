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
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/bmp": "bmp",
  "image/x-ms-bmp": "bmp",
};

export type ImageDownloadErrorCode =
  | "blocked_url"
  | "timeout"
  | "network"
  | "http_error"
  | "blocked_redirect"
  | "too_large"
  | "empty"
  | "not_image"
  | "unsupported_format"
  | "write_failed";

export type ImageDownloadError = {
  code: ImageDownloadErrorCode;
  status?: number;
  host?: string;
};

export type ImageDownloadResult =
  | { ok: true; path: string }
  | { ok: false; error: ImageDownloadError };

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

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

function normalizeContentType(value: string | null): string {
  return (value ?? "").split(";")[0].trim().toLowerCase();
}

function detectImageType(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer.toString("ascii", 1, 4) === "PNG"
  ) {
    return "image/png";
  }
  if (buffer.length >= 6 && buffer.toString("ascii", 0, 4) === "GIF8") {
    return "image/gif";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 4, 8) === "ftyp" &&
    ["avif", "avis"].includes(buffer.toString("ascii", 8, 12))
  ) {
    return "image/avif";
  }
  if (buffer.length >= 2 && buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return "image/bmp";
  }
  return null;
}

async function saveBuffer(
  buffer: Buffer,
  contentType: string,
): Promise<string | null> {
  const extension = EXTENSION_BY_TYPE[contentType];
  if (!extension) return null;

  try {
    const directory = path.resolve(process.env.IMAGES_DIR ?? "./data/images");
    await mkdir(directory, { recursive: true });

    const filename = `${randomUUID()}.${extension}`;
    await writeFile(path.join(directory, filename), buffer);
    return filename;
  } catch {
    return null;
  }
}

/**
 * Downloads a cover image and reports the precise failure reason (HTTP status,
 * blocked host, unsupported format, …) so the UI can explain what happened.
 */
export async function saveImageFromUrlResult(
  url: string,
): Promise<ImageDownloadResult> {
  const parsed = (() => {
    try {
      return new URL(url);
    } catch {
      return null;
    }
  })();
  const originalHost = parsed?.hostname;

  if (isBlockedImageHost(url)) {
    return { ok: false, error: { code: "blocked_url", host: originalHost } };
  }

  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      headers: {
        "User-Agent": "Tsundoku/0.1 (self-hosted library)",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    return {
      ok: false,
      error: {
        code: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network",
        host: originalHost,
      },
    };
  }

  const finalUrl = response.url || url;
  const finalHost = hostOf(finalUrl) ?? originalHost;

  if (!response.ok) {
    return {
      ok: false,
      error: {
        code: "http_error",
        status: response.status,
        host: finalHost,
      },
    };
  }
  if (isBlockedImageHost(finalUrl)) {
    return { ok: false, error: { code: "blocked_redirect", host: finalHost } };
  }

  const declaredLength = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
    return { ok: false, error: { code: "too_large", host: finalHost } };
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(await response.arrayBuffer());
  } catch {
    return { ok: false, error: { code: "network", host: finalHost } };
  }

  if (buffer.byteLength === 0) {
    return { ok: false, error: { code: "empty", host: finalHost } };
  }
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    return { ok: false, error: { code: "too_large", host: finalHost } };
  }

  const headerType = normalizeContentType(response.headers.get("content-type"));
  const detectedType = detectImageType(buffer);
  if (!detectedType && !headerType.startsWith("image/")) {
    return { ok: false, error: { code: "not_image", host: finalHost } };
  }
  const effectiveType = detectedType ?? headerType;
  if (!EXTENSION_BY_TYPE[effectiveType]) {
    return { ok: false, error: { code: "unsupported_format", host: finalHost } };
  }

  const savedPath = await saveBuffer(buffer, effectiveType);
  if (!savedPath) {
    return { ok: false, error: { code: "write_failed", host: finalHost } };
  }

  return { ok: true, path: savedPath };
}

/** Downloads a cover image (Google Books, Serper image result, …) to local storage. */
export async function saveImageFromUrl(url: string): Promise<string | null> {
  const result = await saveImageFromUrlResult(url);
  return result.ok ? result.path : null;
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
