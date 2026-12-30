import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isAppAdmin } from "@/lib/app-admin";
import { prisma } from "@/lib/db";

export type FamilySummary = {
  id: string;
  name: string;
  bookCount: number;
  memberCount: number;
};

/** Lists every family in the app with basic counts (for app admins). */
export async function listAllFamilies(): Promise<FamilySummary[]> {
  const organizations = await prisma.organization.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      _count: { select: { books: true, members: true } },
    },
  });

  return organizations.map((organization) => ({
    id: organization.id,
    name: organization.name,
    bookCount: organization._count.books,
    memberCount: organization._count.members,
  }));
}

/**
 * Returns true when the user is an owner or admin of the family/organization.
 * App administrators (APP_ADMIN_EMAILS) count as admins for every family.
 */
export async function isFamilyOwnerOrAdmin(
  familyId: string,
  userId: string,
): Promise<boolean> {
  const [member, user] = await Promise.all([
    prisma.member.findFirst({
      where: { organizationId: familyId, userId },
      select: { role: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    }),
  ]);

  if (isAppAdmin(user?.email)) return true;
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
