export type UsageCallLike = {
  provider: string;
  operation: string;
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

export type UsageModelSummary = {
  model: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

export type UsageSummary = {
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  openAiRequests: number;
  serperRequests: number;
  serperSearch: number;
  serperImages: number;
  byModel: UsageModelSummary[];
};

export function summarizeUsage(calls: UsageCallLike[]): UsageSummary {
  let totalTokens = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let openAiRequests = 0;
  let serperRequests = 0;
  let serperSearch = 0;
  let serperImages = 0;
  const models = new Map<string, UsageModelSummary>();

  for (const call of calls) {
    if (call.provider === "openai") {
      openAiRequests += 1;
      inputTokens += call.inputTokens;
      outputTokens += call.outputTokens;
      totalTokens += call.totalTokens;

      const modelName = call.model || "unknown";
      const existing = models.get(modelName) ?? {
        model: modelName,
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      };
      existing.calls += 1;
      existing.inputTokens += call.inputTokens;
      existing.outputTokens += call.outputTokens;
      existing.totalTokens += call.totalTokens;
      models.set(modelName, existing);
    } else if (call.provider === "serper") {
      serperRequests += 1;
      if (call.operation === "search") serperSearch += 1;
      if (call.operation === "images") serperImages += 1;
    }
  }

  return {
    totalTokens,
    inputTokens,
    outputTokens,
    openAiRequests,
    serperRequests,
    serperSearch,
    serperImages,
    byModel: [...models.values()].sort(
      (a, b) => b.totalTokens - a.totalTokens,
    ),
  };
}
