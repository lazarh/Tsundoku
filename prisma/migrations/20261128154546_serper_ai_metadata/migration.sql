-- AlterTable
ALTER TABLE "user" ADD COLUMN     "metadataMode" TEXT DEFAULT 'serper';

-- CreateTable
CREATE TABLE "metadata_cache" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "metadata_cache_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "metadata_cache_key_key" ON "metadata_cache"("key");
