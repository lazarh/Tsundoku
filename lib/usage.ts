import { prisma } from "@/lib/db";

export type UsageKind = "isbn" | "title" | "cover";

/**
 * Minimal context threaded through lookup/scan code so every external call can
 * be attached to the user query that caused it.
 */
export type UsageContext = {
  queryId: string | null;
  userId: string;
};

/** Creates a usage query row for a lookup. Logging is best-effort. */
export async function startUsageQuery(input: {
  userId: string;
  familyId?: string | null;
  kind: UsageKind;
  query: string;
}): Promise<UsageContext> {
  try {
    const row = await prisma.usageQuery.create({
      data: {
        userId: input.userId,
        familyId: input.familyId ?? null,
        kind: input.kind,
        query: input.query.trim().slice(0, 500) || "—",
      },
      select: { id: true },
    });
    return { queryId: row.id, userId: input.userId };
  } catch {
    // Usage tracking must never break metadata lookup.
    return { queryId: null, userId: input.userId };
  }
}

export type UsageCallInput = {
  provider: "serper" | "openai";
  operation: string;
  model?: string | null;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
};

/** Appends one external API call to its usage query. Best-effort. */
export async function logUsageCall(
  usage: UsageContext | undefined,
  call: UsageCallInput,
): Promise<void> {
  if (!usage?.queryId) return;

  try {
    const inputTokens = Math.max(0, Math.trunc(call.inputTokens ?? 0));
    const outputTokens = Math.max(0, Math.trunc(call.outputTokens ?? 0));
    const totalTokens = Math.max(
      inputTokens + outputTokens,
      Math.trunc(call.totalTokens ?? 0),
    );

    await prisma.usageCall.create({
      data: {
        queryId: usage.queryId,
        provider: call.provider,
        operation: call.operation,
        model: call.model ?? null,
        inputTokens,
        outputTokens,
        totalTokens,
      },
    });
  } catch {
    // Usage logging is best-effort and must not affect the user request.
  }
}
