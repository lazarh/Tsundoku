/**
 * ISBN normalization and validation.
 *
 * ISBN-10 values are converted to ISBN-13. Hyphens and spaces are ignored.
 * Invalid values return `null` from `normalizeIsbn`.
 */

function isValidIsbn10(value: string): boolean {
  if (!/^\d{9}[\dX]$/i.test(value)) return false;

  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const char = value[i].toUpperCase();
    const digit = char === "X" ? 10 : Number(char);
    sum += (10 - i) * digit;
  }

  return sum % 11 === 0;
}

function isValidIsbn13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;

  let sum = 0;
  for (let i = 0; i < 13; i++) {
    sum += Number(value[i]) * (i % 2 === 0 ? 1 : 3);
  }

  return sum % 10 === 0;
}

function isbn10ToIsbn13(value: string): string {
  const body = `978${value.slice(0, 9)}`;
  let sum = 0;

  for (let i = 0; i < body.length; i++) {
    sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  }

  const checkDigit = (10 - (sum % 10)) % 10;
  return `${body}${checkDigit}`;
}

/**
 * Normalizes an ISBN-10 or ISBN-13 to its ISBN-13 form.
 * Returns `null` when the input is not a valid ISBN.
 */
export function normalizeIsbn(input: string): string | null {
  const value = input.replace(/[\s-]/g, "").toUpperCase();

  if (isValidIsbn13(value)) return value;
  if (isValidIsbn10(value)) return isbn10ToIsbn13(value);

  return null;
}

/**
 * Interprets a scanned barcode payload as an ISBN.
 * Accepts any supported symbology payload (EAN/UPC/Code-128/Code-39) as long
 * as it passes ISBN checksum validation.
 */
export function isbnFromBarcode(payload: string): string | null {
  return normalizeIsbn(payload);
}
