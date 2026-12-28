import { prisma } from "@/lib/db";
import { getFamilyContext, isFamilyOwnerOrAdmin } from "@/lib/family";
import { isAiMetadataConfigured } from "@/lib/metadata-ai";
import { ProfileForm } from "@/components/profile/profile-form";
import { UsagePanel } from "@/components/profile/usage-panel";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { session, familyId } = await getFamilyContext();

  if (!session) {
    return null;
  }

  const [booksAdded, totalBooks, canCleanup] = await Promise.all([
    prisma.book.count({
      where: { createdById: session.user.id },
    }),
    familyId ? prisma.book.count({ where: { familyId } }) : Promise.resolve(0),
    familyId
      ? isFamilyOwnerOrAdmin(familyId, session.user.id)
      : Promise.resolve(false),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <ProfileForm
        initialDisplayName={session.user.displayName ?? ""}
        fallbackName={session.user.name}
        email={session.user.email}
        booksAdded={booksAdded}
        metadataMode={session.user.metadataMode ?? "serper"}
        aiAvailable={isAiMetadataConfigured()}
        totalBooks={totalBooks}
        canCleanup={canCleanup}
      />
      <UsagePanel userId={session.user.id} locale={locale} />
    </div>
  );
}
