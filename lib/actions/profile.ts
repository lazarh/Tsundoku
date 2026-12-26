"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getFamilyContext, isFamilyOwnerOrAdmin } from "@/lib/family";
import { deleteStoredImage } from "@/lib/storage";

export type CleanupBooksState = {
  ok?: true;
  deleted?: number;
  error?: "session" | "forbidden" | "failed";
};

/**
 * Deletes every Book in the current family (catalogue, wishlist and for-sale).
 * Keeps authors, collections, series (slots become unassigned), wishlist lists,
 * archived books and the family/accounts. Owner/admin only.
 */
export async function deleteAllFamilyBooks(
  _previous: CleanupBooksState,
  _formData: FormData,
): Promise<CleanupBooksState> {
  const { session, familyId } = await getFamilyContext();
  if (!session || !familyId) return { error: "session" };

  if (!(await isFamilyOwnerOrAdmin(familyId, session.user.id))) {
    return { error: "forbidden" };
  }

  try {
    const books = await prisma.book.findMany({
      where: { familyId },
      select: {
        coverPath: true,
        images: { select: { path: true } },
      },
    });

    const imagePaths = new Set<string>();
    for (const book of books) {
      if (book.coverPath) imagePaths.add(book.coverPath);
      for (const image of book.images) imagePaths.add(image.path);
    }

    const result = await prisma.book.deleteMany({ where: { familyId } });

    if (imagePaths.size > 0) {
      const paths = [...imagePaths];
      const [remainingCovers, remainingImages, archivedCovers] =
        await Promise.all([
          prisma.book.findMany({
            where: { coverPath: { in: paths } },
            select: { coverPath: true },
          }),
          prisma.bookImage.findMany({
            where: { path: { in: paths } },
            select: { path: true },
          }),
          prisma.archivedBook.findMany({
            where: { coverPath: { in: paths } },
            select: { coverPath: true },
          }),
        ]);

      const stillReferenced = new Set<string>();
      for (const book of remainingCovers) {
        if (book.coverPath) stillReferenced.add(book.coverPath);
      }
      for (const image of remainingImages) stillReferenced.add(image.path);
      for (const archived of archivedCovers) {
        if (archived.coverPath) stillReferenced.add(archived.coverPath);
      }

      for (const path of paths) {
        if (!stillReferenced.has(path)) await deleteStoredImage(path);
      }
    }

    revalidatePath("/", "layout");
    return { ok: true, deleted: result.count };
  } catch (error) {
    console.error(
      "[cleanup] failed to delete family books:",
      error instanceof Error ? error.message : error,
    );
    return { error: "failed" };
  }
}
