-- CreateTable
CREATE TABLE "sell_group" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sell_group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sell_group_item" (
    "groupId" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,

    CONSTRAINT "sell_group_item_pkey" PRIMARY KEY ("groupId","bookId")
);

-- CreateIndex
CREATE INDEX "sell_group_familyId_idx" ON "sell_group"("familyId");

-- CreateIndex
CREATE UNIQUE INDEX "sell_group_familyId_name_key" ON "sell_group"("familyId", "name");

-- CreateIndex
CREATE INDEX "sell_group_item_bookId_idx" ON "sell_group_item"("bookId");

-- AddForeignKey
ALTER TABLE "sell_group" ADD CONSTRAINT "sell_group_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sell_group_item" ADD CONSTRAINT "sell_group_item_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "sell_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sell_group_item" ADD CONSTRAINT "sell_group_item_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "book"("id") ON DELETE CASCADE ON UPDATE CASCADE;
