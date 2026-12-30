import { describe, expect, it } from "vitest";
import {
  buildCoverSearchQuery,
  rankFallbackCoverImages,
} from "@/lib/cover-fallback";

const book = {
  title: "Българите са в основата на човешката цивилизация",
  authors: ["Евгений Сачев"],
  isbn: "9786197470222",
};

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
    source: "Bukleo",
  },
  {
    title:
      "Българите са в основата на човешката цивилизация I една книга от Евгений Сачев I Издател:Новата цивилизация I Книгомания",
    imageUrl: blockedUrl,
    thumbnailUrl:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSbvZmEjxSuyw2-qf6_OntSPW7SSQv5oCqDKtFOYlgbBg&s=10",
    source: "Knigomania.bg",
  },
  {
    title: "Избрани приказки - меки корици】Пан • Цена | Ciela.com",
    imageUrl:
      "https://www.ciela.com/media/catalog/product/cache/332cf88b637d37883ec9cea105be873e/_/-/_-_-_-_9786192407803_-__2.jpg",
    thumbnailUrl:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTwx1YEg7M-9vs3A3C0cSmgIxecNmf4j62jWerVljd_w&s=10",
    source: "Сиела",
  },
];

describe("cover fallback", () => {
  it("builds ISBN or title search queries for the user's locale", () => {
    expect(buildCoverSearchQuery(book, "bg")).toBe(
      "9786197470222 корица книга",
    );
    expect(
      buildCoverSearchQuery(
        { title: "Dune", authors: ["Frank Herbert"], isbn: null },
        "en",
      ),
    ).toBe("Dune Frank Herbert book cover");
  });

  it("ranks accessible alternative images and thumbnails for the book", () => {
    const { coverUrls, thumbnailUrls } = rankFallbackCoverImages(
      book,
      serperImages,
      blockedUrl,
    );

    expect(coverUrls[0]).toBe(bukleoUrl);
    expect(coverUrls).not.toContain(blockedUrl);
    expect(coverUrls.some((url) => url.includes("9786192407803"))).toBe(false);
    expect(thumbnailUrls).toContain(
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSbvZmEjxSuyw2-qf6_OntSPW7SSQv5oCqDKtFOYlgbBg&s=10",
    );
  });
});
