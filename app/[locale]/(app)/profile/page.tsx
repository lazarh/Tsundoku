import { prisma } from "@/lib/db";
import { getFamilyContext, isFamilyOwnerOrAdmin } from "@/lib/family";
import { isAiMetadataConfigured } from "@/lib/metadata-ai";
import { ProfileForm } from "@/components/profile/profile-form";

export default async function ProfilePage() {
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
  );
}
