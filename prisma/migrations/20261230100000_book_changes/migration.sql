-- AlterTable
ALTER TABLE "archived_book" ADD COLUMN     "changeLog" JSONB;

-- CreateTable
CREATE TABLE "book_change" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "field" TEXT,
    "before" TEXT,
    "after" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "book_change_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "book_change_bookId_createdAt_idx" ON "book_change"("bookId", "createdAt");

-- CreateIndex
CREATE INDEX "book_change_userId_idx" ON "book_change"("userId");

-- AddForeignKey
ALTER TABLE "book_change" ADD CONSTRAINT "book_change_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_change" ADD CONSTRAINT "book_change_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
