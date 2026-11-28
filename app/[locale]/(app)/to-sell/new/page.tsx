import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { BookForm } from "@/components/books/book-form";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function NewListingPage({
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

  const t = await getTranslations("sell");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("addListing")}
      </h1>
      <BookForm
        locale={locale}
        collections={collections}
        defaultStatus="FOR_SALE"
      />
    </div>
  );
}
