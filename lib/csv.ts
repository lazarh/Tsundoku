/**
 * Minimal RFC 4180 CSV writer.
 *
 * Fields containing commas, quotes, or line breaks are wrapped in double
 * quotes; embedded double quotes are doubled.
 */

export function escapeCsvField(value: unknown): string {
  if (value === null || value === undefined) return "";

  const text = String(value);

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(escapeCsvField).join(",")).join("\r\n");
}
