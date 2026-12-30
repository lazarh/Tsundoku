"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAppAdmin } from "@/lib/app-admin";

export type SwitchFamilyError =
  | "session"
  | "forbidden"
  | "notFound"
  | "failed";

export type SwitchFamilyResult =
  | { ok: true }
  | { error: SwitchFamilyError };

/**
 * Changes the active family for the current session. Only app administrators
 * (configured through `APP_ADMIN_EMAILS`) may switch to any family.
 */
export async function switchActiveFamily(
  familyId: string,
): Promise<SwitchFamilyResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "session" };
  if (!isAppAdmin(session.user.email)) return { error: "forbidden" };
  if (typeof familyId !== "string" || !familyId) {
    return { error: "notFound" };
  }

  const family = await prisma.organization.findUnique({
    where: { id: familyId },
    select: { id: true },
  });
  if (!family) return { error: "notFound" };

  try {
    // Better Auth's setActiveOrganization rejects non-members. App admins are
    // allowed to view any family, so update the session directly after the
    // app-admin check above.
    await prisma.session.update({
      where: { id: session.session.id },
      data: { activeOrganizationId: family.id },
    });
  } catch (error) {
    console.error(
      "[family-switch] failed to update active family:",
      error instanceof Error ? error.message : error,
    );
    return { error: "failed" };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
