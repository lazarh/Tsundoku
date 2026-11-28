export const MEDIA_TYPE_VALUES = ["BOOK", "MAGAZINE", "COMIC", "OTHER"] as const;
export const FORMAT_VALUES = [
  "PAPERBACK",
  "HARDCOVER",
  "LEATHER_BOUND",
  "SPIRAL_BOUND",
  "SPECIAL",
] as const;
export const CONDITION_VALUES = [
  "POOR",
  "OK",
  "GOOD",
  "VERY_GOOD",
  "NEAR_GREAT",
  "GREAT",
  "MINT",
] as const;
export const STATUS_VALUES = ["CATALOGUE", "WISHLIST", "FOR_SALE"] as const;
export const ARCHIVE_REASON_VALUES = ["SOLD", "ARCHIVED", "LOST", "OTHER"] as const;

type Option = { value: string; key: string };

export const MEDIA_TYPE_OPTIONS: Option[] = [
  { value: "BOOK", key: "book" },
  { value: "MAGAZINE", key: "magazine" },
  { value: "COMIC", key: "comic" },
  { value: "OTHER", key: "other" },
];

export const FORMAT_OPTIONS: Option[] = [
  { value: "PAPERBACK", key: "paperback" },
  { value: "HARDCOVER", key: "hardcover" },
  { value: "LEATHER_BOUND", key: "leatherBound" },
  { value: "SPIRAL_BOUND", key: "spiralBound" },
  { value: "SPECIAL", key: "special" },
];

export const CONDITION_OPTIONS: Option[] = [
  { value: "POOR", key: "poor" },
  { value: "OK", key: "ok" },
  { value: "GOOD", key: "good" },
  { value: "VERY_GOOD", key: "veryGood" },
  { value: "NEAR_GREAT", key: "nearGreat" },
  { value: "GREAT", key: "great" },
  { value: "MINT", key: "mint" },
];

export const STATUS_OPTIONS: Option[] = [
  { value: "CATALOGUE", key: "catalogue" },
  { value: "WISHLIST", key: "wishlist" },
  { value: "FOR_SALE", key: "forSale" },
];

export const ARCHIVE_REASON_OPTIONS: Option[] = [
  { value: "SOLD", key: "sold" },
  { value: "ARCHIVED", key: "archived" },
  { value: "LOST", key: "lost" },
  { value: "OTHER", key: "other" },
];
