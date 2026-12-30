import { redirect } from "@/i18n/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext, listAllFamilies } from "@/lib/family";
import { isAppAdmin } from "@/lib/app-admin";
import { AppShell } from "@/components/app-shell";

export default async function ProtectedLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { session, familyId } = await getFamilyContext();

  if (!session) return redirect({ href: "/sign-in", locale });
  if (!familyId) return redirect({ href: "/onboarding", locale });

  const appAdmin = isAppAdmin(session.user.email);
  const [family, families] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: familyId },
      select: { name: true },
    }),
    appAdmin ? listAllFamilies() : Promise.resolve([]),
  ]);

  return (
    <AppShell
      familyName={family?.name ?? ""}
      currentFamilyId={familyId}
      isAppAdmin={appAdmin}
      families={families}
    >
      {children}
    </AppShell>
  );
}
