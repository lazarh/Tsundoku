import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { summarizeUsage } from "@/lib/usage-summary";

export async function UsagePanel({
  userId,
  locale,
}: {
  userId: string;
  locale: string;
}) {
  const t = await getTranslations("usage");
  const numberFormat = new Intl.NumberFormat(locale);
  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const [queries, allCalls] = await Promise.all([
    prisma.usageQuery.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { calls: { orderBy: { createdAt: "asc" } } },
    }),
    prisma.usageCall.findMany({
      where: { query: { userId } },
      select: {
        provider: true,
        operation: true,
        model: true,
        inputTokens: true,
        outputTokens: true,
        totalTokens: true,
      },
    }),
  ]);

  const totals = summarizeUsage(allCalls);

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{t("title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("totalTokens")}
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {numberFormat.format(totals.totalTokens)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("promptCompletion", {
              input: numberFormat.format(totals.inputTokens),
              output: numberFormat.format(totals.outputTokens),
            })}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("openAiRequests")}
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {numberFormat.format(totals.openAiRequests)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("serperRequests")}
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {numberFormat.format(totals.serperRequests)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("serperBreakdown", {
              search: numberFormat.format(totals.serperSearch),
              images: numberFormat.format(totals.serperImages),
            })}
          </p>
        </div>
      </div>

      {totals.byModel.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold">{t("byModel")}</h3>
          <ul className="mt-3 space-y-2">
            {totals.byModel.map((model) => (
              <li
                key={model.model}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="font-medium">{model.model}</span>
                <span className="text-xs text-muted-foreground">
                  {t("modelUsage", {
                    calls: numberFormat.format(model.calls),
                    tokens: numberFormat.format(model.totalTokens),
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3 className="mb-2 text-sm font-semibold">{t("logTitle")}</h3>
        {queries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("logEmpty")}
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {queries.map((query) => {
              const queryTokens = query.calls.reduce(
                (sum, call) => sum + call.totalTokens,
                0,
              );

              return (
                <li key={query.id} className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="mr-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {t(`kinds.${query.kind}`)}
                      </span>
                      <span className="break-words text-sm font-medium">
                        {query.query}
                      </span>
                    </div>
                    <div className="shrink-0 text-right text-xs text-muted-foreground">
                      <div>{dateFormat.format(query.createdAt)}</div>
                      {queryTokens > 0 && (
                        <div className="mt-0.5 font-medium text-foreground">
                          {t("queryTokens", {
                            tokens: numberFormat.format(queryTokens),
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {query.calls.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {t("noCalls")}
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {query.calls.map((call) => (
                        <li
                          key={call.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
                        >
                          <span>
                            {t(`providers.${call.provider}`)} ·{" "}
                            {t(`operations.${call.operation}`)}
                            {call.model ? ` · ${call.model}` : ""}
                          </span>
                          <span>
                            {call.provider === "openai"
                              ? t("tokenBreakdown", {
                                  input: numberFormat.format(call.inputTokens),
                                  output: numberFormat.format(
                                    call.outputTokens,
                                  ),
                                  total: numberFormat.format(call.totalTokens),
                                })
                              : t("oneRequest")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}
