import { describe, expect, it } from "vitest";
import { summarizeUsage } from "@/lib/usage-summary";

describe("summarizeUsage", () => {
  it("splits Serper requests and OpenAI tokens by model", () => {
    const summary = summarizeUsage([
      {
        provider: "serper",
        operation: "search",
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      },
      {
        provider: "serper",
        operation: "images",
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      },
      {
        provider: "openai",
        operation: "chat",
        model: "gpt-4o-mini",
        inputTokens: 1000,
        outputTokens: 250,
        totalTokens: 1250,
      },
      {
        provider: "openai",
        operation: "vision",
        model: "gpt-4o-mini",
        inputTokens: 800,
        outputTokens: 100,
        totalTokens: 900,
      },
      {
        provider: "openai",
        operation: "chat",
        model: "gpt-4o",
        inputTokens: 200,
        outputTokens: 50,
        totalTokens: 250,
      },
    ]);

    expect(summary).toEqual({
      totalTokens: 2400,
      inputTokens: 2000,
      outputTokens: 400,
      openAiRequests: 3,
      serperRequests: 2,
      serperSearch: 1,
      serperImages: 1,
      byModel: [
        {
          model: "gpt-4o-mini",
          calls: 2,
          inputTokens: 1800,
          outputTokens: 350,
          totalTokens: 2150,
        },
        {
          model: "gpt-4o",
          calls: 1,
          inputTokens: 200,
          outputTokens: 50,
          totalTokens: 250,
        },
      ],
    });
  });

  it("returns zeroed totals for no calls", () => {
    expect(summarizeUsage([])).toEqual({
      totalTokens: 0,
      inputTokens: 0,
      outputTokens: 0,
      openAiRequests: 0,
      serperRequests: 0,
      serperSearch: 0,
      serperImages: 0,
      byModel: [],
    });
  });
});
