import { prisma } from "@/lib/db";

/** Finds or creates authors by case-insensitive name within a family. */
export async function resolveAuthorIds(
  familyId: string,
  names: string[],
): Promise<string[]> {
  const ids: string[] = [];

  for (const name of names) {
    let author = await prisma.author.findFirst({
      where: { familyId, name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });

    if (!author) {
      author = await prisma.author.create({
        data: { familyId, name },
        select: { id: true },
      });
    }

    if (!ids.includes(author.id)) ids.push(author.id);
  }

  return ids;
}
