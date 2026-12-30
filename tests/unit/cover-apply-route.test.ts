import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getFamilyContext: vi.fn(),
  bookFindFirst: vi.fn(),
  bookUpdate: vi.fn(),
  logBookChanges: vi.fn(),
  deleteUnreferencedCover: vi.fn(),
  saveImageFromUrlResult: vi.fn(),
  isSerperConfigured: vi.fn(),
  searchSerperImages: vi.fn(),
  startUsageQuery: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    book: { findFirst: mocks.bookFindFirst },
    $transaction: async (callback: (tx: unknown) => unknown) =>
      callback({ book: { update: mocks.bookUpdate } }),
  },
}));

vi.mock("@/lib/family", () => ({
  getFamilyContext: mocks.getFamilyContext,
}));

vi.mock("@/lib/book-changes", () => ({
  coverChangeDraft: () => [
    { action: "cover_added", field: "cover", before: null, after: null },
  ],
  deleteUnreferencedCover: mocks.deleteUnreferencedCover,
  logBookChanges: mocks.logBookChanges,
}));

vi.mock("@/lib/metadata-ai", () => ({
  isSerperConfigured: mocks.isSerperConfigured,
  searchSerperImages: mocks.searchSerperImages,
}));

vi.mock("@/lib/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/storage")>();
  return {
    ...actual,
    saveImageFromUrlResult: mocks.saveImageFromUrlResult,
  };
});

vi.mock("@/lib/usage", () => ({
  startUsageQuery: mocks.startUsageQuery,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("next/server", () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) =>
      new Response(JSON.stringify(body), {
        status: init?.status ?? 200,
        headers: { "content-type": "application/json" },
      }),
  },
}));

import { POST } from "@/app/api/covers/apply/route";

const blockedUrl =
  "https://knigomania.bg/media/catalog/product/cache/8c8162ff98e575c1fba083625a969d7a/b/a/balgarite-sa-v_osnovata-na-choveshkata-civilizaciya-9786197470222.jpg";
const bukleoUrl =
  "https://66oezewf5fv44uh5.public.blob.vercel-storage.com/covers/9786197470222-CD4IbRJshrQLIxJnZdX48Z5LEsCzJ2.webp";

const serperImages = [
  {
    title: "Българите са в основата на човешката цивилизаци | Bukleo",
    imageUrl: bukleoUrl,
    thumbnailUrl:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTaoT5ynBK4rjeSFDl8hLF5PVmr7w0bMYaluYsJShmSfQ&s=10",
  },
  {
    title:
      "Българите са в основата на човешката цивилизация I една книга от Евгений Сачев I Издател:Новата цивилизация I Книгомания",
    imageUrl: blockedUrl,
    thumbnailUrl:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSbvZmEjxSuyw2-qf6_OntSPW7SSQv5oCqDKtFOYlgbBg&s=10",
  },
];

function request(locale = "bg") {
  return new Request("http://localhost/api/covers/apply", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      bookId: "book-1",
      coverUrl: blockedUrl,
      locale,
    }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getFamilyContext.mockResolvedValue({
    session: { user: { id: "user-1" } },
    familyId: "family-1",
  });
  mocks.bookFindFirst.mockResolvedValue({
    id: "book-1",
    coverPath: null,
    title: "Българите са в основата на човешката цивилизация",
    isbn: "9786197470222",
    languageCode: "bg",
    authors: [{ author: { name: "Евгений Сачев" } }],
  });
  mocks.startUsageQuery.mockResolvedValue({
    queryId: "query-1",
    userId: "user-1",
  });
  mocks.isSerperConfigured.mockReturnValue(true);
  mocks.searchSerperImages.mockResolvedValue(serperImages);
  mocks.logBookChanges.mockResolvedValue(undefined);
  mocks.deleteUnreferencedCover.mockResolvedValue(undefined);
});

describe("POST /api/covers/apply", () => {
  it("uses an accessible Serper image fallback when the clicked source returns 403", async () => {
    mocks.saveImageFromUrlResult
      .mockResolvedValueOnce({
        ok: false,
        error: { code: "http_error", status: 403, host: "knigomania.bg" },
      })
      .mockResolvedValueOnce({ ok: true, path: "fallback.webp" });

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, coverPath: "fallback.webp" });
    expect(mocks.saveImageFromUrlResult.mock.calls).toEqual([
      [blockedUrl],
      [bukleoUrl],
    ]);
    expect(mocks.searchSerperImages).toHaveBeenCalledWith(
      "9786197470222 корица книга",
      "bg",
      { queryId: "query-1", userId: "user-1" },
    );
    expect(mocks.bookUpdate).toHaveBeenCalledWith({
      where: { id: "book-1" },
      data: { coverPath: "fallback.webp" },
    });
    expect(mocks.logBookChanges).toHaveBeenCalledTimes(1);
  });

  it("returns the precise failure reason when no fallback can be downloaded", async () => {
    mocks.saveImageFromUrlResult.mockResolvedValue({
      ok: false,
      error: { code: "http_error", status: 403, host: "knigomania.bg" },
    });

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body).toEqual({
      error: "download_failed",
      reason: "http_error",
      status: 403,
      host: "knigomania.bg",
    });
    expect(mocks.bookUpdate).not.toHaveBeenCalled();
    expect(mocks.logBookChanges).not.toHaveBeenCalled();
  });

  it("skips fallback search when Serper is not configured", async () => {
    mocks.isSerperConfigured.mockReturnValue(false);
    mocks.saveImageFromUrlResult.mockResolvedValue({
      ok: false,
      error: { code: "http_error", status: 403, host: "knigomania.bg" },
    });

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.reason).toBe("http_error");
    expect(mocks.searchSerperImages).not.toHaveBeenCalled();
  });
});
