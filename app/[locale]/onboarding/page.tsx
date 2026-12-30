import { redirect } from "@/i18n/navigation";
import { isAppAdmin } from "@/lib/app-admin";
import { getFamilyContext, listAllFamilies } from "@/lib/family";
import { prisma } from "@/lib/db";
import { OnboardingClient } from "@/components/onboarding/onboarding-client";

export default async function OnboardingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { session, familyId } = await getFamilyContext();

  if (!session) return redirect({ href: "/sign-in", locale });
  if (familyId) return redirect({ href: "/home", locale });

  // Query by the signed-in account's email directly: better-auth's
  // `listUserInvitations` demands a verified email, and Phase 1 has no
  // verification flow. `acceptInvitation` still checks that the session
  // email matches the invitation recipient.
  const [invitations, appAdminFamilies] = await Promise.all([
    prisma.invitation.findMany({
      where: { email: session.user.email, status: "pending" },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, organizationId: true, expiresAt: true },
    }),
    isAppAdmin(session.user.email) ? listAllFamilies() : Promise.resolve([]),
  ]);

  const organizations = await prisma.organization.findMany({
    where: { id: { in: invitations.map((invitation) => invitation.organizationId) } },
    select: { id: true, name: true },
  });

  const organizationNames = new Map(
    organizations.map((organization) => [organization.id, organization.name]),
  );

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-16">
      <OnboardingClient
        email={session.user.email}
        invitations={invitations.map((invitation) => ({
          id: invitation.id,
          organizationName:
            organizationNames.get(invitation.organizationId) ?? "",
          email: invitation.email,
          expiresAt: invitation.expiresAt.toISOString(),
        }))}
        appAdminFamilies={appAdminFamilies}
      />
    </div>
  );
}
