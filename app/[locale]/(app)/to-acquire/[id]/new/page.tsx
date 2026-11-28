import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { BookForm } from "@/components/books/book-form";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function NewWishlistBookPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const list = await prisma.wishlistList.findFirst({
    where: { id, familyId },
    select: { id: true, name: true },
  });

  const t = await getTranslations("wishlists");

  if (!list) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-muted-foreground">{t("notFound")}</p>
        <Link href="/to-acquire" className="text-sm text-primary hover:underline">
          {t("backToWishlists")}
        </Link>
      </div>
    );
  }

  const collections = await prisma.collection.findMany({
    where: { familyId },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("newBook")} — {list.name}
      </h1>
      <BookForm
        locale={locale}
        collections={collections}
        listId={list.id}
        defaultStatus="WISHLIST"
      />
    </div>
  );
}
