import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { ScanFlow } from "@/components/scan/scan-flow";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function ScanPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const collections = await prisma.collection.findMany({
    where: { familyId },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const t = await getTranslations("scan");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <ScanFlow locale={locale} collections={collections} />
    </div>
  );
}
