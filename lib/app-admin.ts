/**
 * App administrators are configured per deployment through the comma-separated
 * `APP_ADMIN_EMAILS` environment variable. They can switch the active family to
 * any family in the app.
 */
export function parseAppAdminEmails(
  value: string | undefined = process.env.APP_ADMIN_EMAILS,
): string[] {
  return (value ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAppAdmin(
  email: string | null | undefined,
  value: string | undefined = process.env.APP_ADMIN_EMAILS,
): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return parseAppAdminEmails(value).includes(normalized);
}
