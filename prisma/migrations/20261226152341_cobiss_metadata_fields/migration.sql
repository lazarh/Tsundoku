-- AlterTable
ALTER TABLE "archived_book" ADD COLUMN     "dimensions" TEXT,
ADD COLUMN     "genre" TEXT,
ADD COLUMN     "listPriceMinor" INTEGER,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "placeOfPublication" TEXT,
ADD COLUMN     "subtitle" TEXT;

-- AlterTable
ALTER TABLE "book" ADD COLUMN     "dimensions" TEXT,
ADD COLUMN     "genre" TEXT,
ADD COLUMN     "listPriceMinor" INTEGER,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "placeOfPublication" TEXT,
ADD COLUMN     "subtitle" TEXT;
