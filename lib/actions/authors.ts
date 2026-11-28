"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { localePath } from "@/lib/format";
import { authorSchema } from "@/lib/validation";

function parseAliases(value: FormDataEntryValue | null): string[] {
  const aliases = String(value ?? "")
    .split(/\r?\n/)
    .map((alias) => alias.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  return aliases.filter((alias) => {
    const key = alias.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function createAuthor(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const parsed = authorSchema.safeParse({
    name: formData.get("name"),
    aliases: parseAliases(formData.get("aliases")),
  });

  if (!parsed.success) return;

  await prisma.author.create({
    data: {
      familyId,
      name: parsed.data.name,
      aliases: {
        create: parsed.data.aliases.map((alias) => ({ alias })),
      },
    },
  });

  revalidatePath("/", "layout");
}

export async function updateAuthor(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const parsed = authorSchema.safeParse({
    name: formData.get("name"),
    aliases: parseAliases(formData.get("aliases")),
  });

  if (!parsed.success) return;

  const author = await prisma.author.findFirst({
    where: { id, familyId },
    select: { id: true },
  });

  if (!author) return;

  await prisma.author.update({
    where: { id: author.id },
    data: {
      name: parsed.data.name,
      aliases: {
        deleteMany: {},
        create: parsed.data.aliases.map((alias) => ({ alias })),
      },
    },
  });

  revalidatePath("/", "layout");
}

export async function mergeAuthors(formData: FormData): Promise<void> {
  const { familyId } = await getFamilyContext();
  if (!familyId) return;

  const primaryId = String(formData.get("primaryId") ?? "");
  const duplicateId = String(formData.get("duplicateId") ?? "");
  if (!primaryId || !duplicateId || primaryId === duplicateId) return;

  const authors = await prisma.author.findMany({
    where: { familyId, id: { in: [primaryId, duplicateId] } },
    select: { id: true, name: true },
  });

  if (authors.length !== 2) return;

  const primary = authors.find((author) => author.id === primaryId)!;
  const duplicate = authors.find((author) => author.id === duplicateId)!;

  await prisma.$transaction(async (tx) => {
    const duplicateLinks = await tx.bookAuthor.findMany({
      where: { authorId: duplicate.id },
      select: { bookId: true },
    });

    for (const link of duplicateLinks) {
      await tx.bookAuthor.upsert({
        where: {
          bookId_authorId: { bookId: link.bookId, authorId: primary.id },
        },
        create: { bookId: link.bookId, authorId: primary.id },
        update: {},
      });
    }

    const duplicateAliases = await tx.authorAlias.findMany({
      where: { authorId: duplicate.id },
      select: { alias: true },
    });

    const aliases = new Set(duplicateAliases.map((entry) => entry.alias));
    if (duplicate.name.toLowerCase() !== primary.name.toLowerCase()) {
      aliases.add(duplicate.name);
    }

    for (const alias of aliases) {
      await tx.authorAlias.upsert({
        where: { authorId_alias: { authorId: primary.id, alias } },
        create: { authorId: primary.id, alias },
        update: {},
      });
    }

    await tx.author.delete({ where: { id: duplicate.id } });
  });

  revalidatePath("/", "layout");
  redirect(
    localePath(String(formData.get("locale") ?? "en"), `/authors/${primary.id}`),
  );
}
