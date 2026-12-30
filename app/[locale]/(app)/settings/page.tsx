import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { isAppAdmin } from "@/lib/app-admin";
import { getFamilyContext, listAllFamilies } from "@/lib/family";
import { SettingsClient } from "@/components/settings/settings-client";

export default async function SettingsPage() {
  const { session, familyId } = await getFamilyContext();

  if (!session || !familyId) {
    return null;
  }

  const appAdmin = isAppAdmin(session.user.email);
  const [family, membership, members, invitations, allFamilies] =
    await Promise.all([
      prisma.organization.findUnique({
        where: { id: familyId },
        select: { name: true },
      }),
      prisma.member.findFirst({
        where: { organizationId: familyId, userId: session.user.id },
        select: { role: true },
      }),
      prisma.member.findMany({
        where: { organizationId: familyId },
        orderBy: { createdAt: "asc" },
        include: {
          user: {
            select: { name: true, email: true, displayName: true },
          },
        },
      }),
      prisma.invitation.findMany({
        where: { organizationId: familyId, status: "pending" },
        orderBy: { createdAt: "desc" },
        select: { id: true, email: true, role: true, expiresAt: true },
      }),
      appAdmin ? listAllFamilies() : Promise.resolve([]),
    ]);

  const t = await getTranslations("settings");

  return (
    <SettingsClient
      familyId={familyId}
      familyName={family?.name ?? ""}
      isAppAdmin={appAdmin}
      allFamilies={allFamilies}
      canInvite={membership?.role === "owner"}
      members={members.map((member) => ({
        id: member.id,
        name: member.user.displayName || member.user.name,
        email: member.user.email,
        role:
          member.role === "owner"
            ? String(t("roleOwner"))
            : String(t("roleMember")),
      }))}
      invitations={invitations.map((invitation) => ({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role ?? "member",
        expiresAt: invitation.expiresAt.toISOString(),
      }))}
    />
  );
}
