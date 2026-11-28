import { redirect } from "@/i18n/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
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

  const family = await prisma.organization.findUnique({
    where: { id: familyId },
    select: { name: true },
  });

  return <AppShell familyName={family?.name ?? ""}>{children}</AppShell>;
}
