import { z } from "zod";
import {
  ARCHIVE_REASON_VALUES,
  CONDITION_VALUES,
  FORMAT_VALUES,
  MEDIA_TYPE_VALUES,
  STATUS_VALUES,
} from "@/lib/options";
import { LANGUAGE_CODES } from "@/lib/languages";

const optionalString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value === "" ? undefined : value));

export const bookSchema = z.object({
  title: z.string().trim().min(1).max(500),
  subtitle: optionalString(300),
  mediaType: z.enum(MEDIA_TYPE_VALUES),
  edition: optionalString(200),
  isbn: optionalString(20),
  issn: optionalString(20),
  publicationYear: z.number().int().min(1).max(2100).nullable(),
  numPages: z.number().int().min(1).max(100000).nullable(),
  dimensions: optionalString(100),
  format: z.enum(FORMAT_VALUES).nullable(),
  publisher: optionalString(300),
  placeOfPublication: optionalString(200),
  genre: optionalString(120),
  languageCode: z.string().refine((code) => LANGUAGE_CODES.includes(code)),
  languageOther: optionalString(100),
  notes: optionalString(4000),
  acquisitionDate: z.date().nullable(),
  acquisitionPriceMinor: z.number().int().min(0).nullable(),
  listPriceMinor: z.number().int().min(0).nullable(),
  readStatus: z.boolean().nullable(),
  signed: z.boolean().nullable(),
  condition: z.enum(CONDITION_VALUES).nullable(),
  conditionNotes: optionalString(2000),
  shelfLocation: optionalString(200),
  status: z.enum(STATUS_VALUES),
  authorNames: z.array(z.string().trim().min(1).max(200)).min(1),
  collectionIds: z.array(z.string()).max(200),
});

export type BookInput = z.infer<typeof bookSchema>;

export const collectionNameSchema = z.string().trim().min(1).max(120);

export const authorSchema = z.object({
  name: z.string().trim().min(1).max(200),
  aliases: z.array(z.string().trim().min(1).max(200)).max(50),
});

export const archiveSchema = z.object({
  id: z.string().min(1),
  reason: z.enum(ARCHIVE_REASON_VALUES),
});
