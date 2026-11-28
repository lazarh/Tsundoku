import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { isAiMetadataConfigured } from "@/lib/metadata-ai";
import { ProfileForm } from "@/components/profile/profile-form";

export default async function ProfilePage() {
  const { session } = await getFamilyContext();

  if (!session) {
    return null;
  }

  const booksAdded = await prisma.book.count({
    where: { createdById: session.user.id },
  });

  return (
    <ProfileForm
      initialDisplayName={session.user.displayName ?? ""}
      fallbackName={session.user.name}
      email={session.user.email}
      booksAdded={booksAdded}
      metadataMode={session.user.metadataMode ?? "serper"}
      aiAvailable={isAiMetadataConfigured()}
    />
  );
}
