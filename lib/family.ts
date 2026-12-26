import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Returns true when the user is an owner or admin of the family/organization. */
export async function isFamilyOwnerOrAdmin(
  familyId: string,
  userId: string,
): Promise<boolean> {
  const member = await prisma.member.findFirst({
    where: { organizationId: familyId, userId },
    select: { role: true },
  });
  if (!member) return false;

  return member.role
    .split(",")
    .map((role) => role.trim().toLowerCase())
    .some((role) => role === "owner" || role === "admin");
}

/**
 * Returns the current session and the family (organization) it belongs to.
 * If the session has no active organization but the user already belongs to
 * one, the first membership is activated so the rest of the app can rely on
 * `activeOrganizationId`.
 */
export async function getFamilyContext() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return { session: null, familyId: null as string | null };
  }

  let familyId = session.session.activeOrganizationId ?? null;

  if (!familyId) {
    const organizations = await auth.api.listOrganizations({
      headers: await headers(),
    });

    if (organizations.length > 0) {
      familyId = organizations[0].id;
      await auth.api.setActiveOrganization({
        headers: await headers(),
        body: { organizationId: familyId },
      });
    }
  }

  return { session, familyId };
}
