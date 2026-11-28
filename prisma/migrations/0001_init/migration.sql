-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('BOOK', 'MAGAZINE', 'COMIC', 'OTHER');

-- CreateEnum
CREATE TYPE "BookFormat" AS ENUM ('PAPERBACK', 'HARDCOVER', 'LEATHER_BOUND', 'SPIRAL_BOUND', 'SPECIAL');

-- CreateEnum
CREATE TYPE "BookCondition" AS ENUM ('POOR', 'OK', 'GOOD', 'VERY_GOOD', 'NEAR_GREAT', 'GREAT', 'MINT');

-- CreateEnum
CREATE TYPE "BookStatus" AS ENUM ('CATALOGUE', 'WISHLIST', 'FOR_SALE');

-- CreateEnum
CREATE TYPE "ArchiveReason" AS ENUM ('SOLD', 'ARCHIVED', 'LOST', 'OTHER');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "displayName" TEXT DEFAULT '',

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,
    "activeOrganizationId" TEXT,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "metadata" TEXT,

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inviterId" TEXT NOT NULL,

    CONSTRAINT "invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "book" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mediaType" "MediaType" NOT NULL DEFAULT 'BOOK',
    "edition" TEXT,
    "isbn" TEXT,
    "issn" TEXT,
    "publicationYear" INTEGER,
    "numPages" INTEGER,
    "format" "BookFormat",
    "publisher" TEXT,
    "languageCode" TEXT NOT NULL,
    "languageOther" TEXT,
    "acquisitionDate" TIMESTAMP(3),
    "acquisitionPriceMinor" INTEGER,
    "readStatus" BOOLEAN,
    "signed" BOOLEAN,
    "condition" "BookCondition",
    "conditionNotes" TEXT,
    "shelfLocation" TEXT,
    "coverPath" TEXT,
    "status" "BookStatus" NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "book_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "book_image" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "book_image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "archived_book" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "reason" "ArchiveReason" NOT NULL,
    "archivedById" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "originalBookId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mediaType" "MediaType" NOT NULL,
    "edition" TEXT,
    "isbn" TEXT,
    "issn" TEXT,
    "publicationYear" INTEGER,
    "numPages" INTEGER,
    "format" "BookFormat",
    "publisher" TEXT,
    "languageCode" TEXT NOT NULL,
    "languageOther" TEXT,
    "acquisitionDate" TIMESTAMP(3),
    "acquisitionPriceMinor" INTEGER,
    "readStatus" BOOLEAN,
    "signed" BOOLEAN,
    "condition" "BookCondition",
    "conditionNotes" TEXT,
    "shelfLocation" TEXT,
    "coverPath" TEXT,
    "status" "BookStatus" NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "archived_book_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collection" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "book_collection" (
    "bookId" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,

    CONSTRAINT "book_collection_pkey" PRIMARY KEY ("bookId","collectionId")
);

-- CreateTable
CREATE TABLE "series" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "totalBooks" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "series_slot" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "bookId" TEXT,

    CONSTRAINT "series_slot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wishlist_list" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wishlist_list_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wishlist_item" (
    "listId" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,

    CONSTRAINT "wishlist_item_pkey" PRIMARY KEY ("listId","bookId")
);

-- CreateTable
CREATE TABLE "author" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "author_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "author_alias" (
    "authorId" TEXT NOT NULL,
    "alias" TEXT NOT NULL,

    CONSTRAINT "author_alias_pkey" PRIMARY KEY ("authorId","alias")
);

-- CreateTable
CREATE TABLE "book_author" (
    "bookId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,

    CONSTRAINT "book_author_pkey" PRIMARY KEY ("bookId","authorId")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "account_userId_idx" ON "account"("userId");

-- CreateIndex
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "organization_slug_key" ON "organization"("slug");

-- CreateIndex
CREATE INDEX "member_organizationId_idx" ON "member"("organizationId");

-- CreateIndex
CREATE INDEX "member_userId_idx" ON "member"("userId");

-- CreateIndex
CREATE INDEX "invitation_organizationId_idx" ON "invitation"("organizationId");

-- CreateIndex
CREATE INDEX "invitation_email_idx" ON "invitation"("email");

-- CreateIndex
CREATE INDEX "book_familyId_status_idx" ON "book"("familyId", "status");

-- CreateIndex
CREATE INDEX "book_familyId_isbn_idx" ON "book"("familyId", "isbn");

-- CreateIndex
CREATE INDEX "book_familyId_issn_idx" ON "book"("familyId", "issn");

-- CreateIndex
CREATE INDEX "book_familyId_title_idx" ON "book"("familyId", "title");

-- CreateIndex
CREATE INDEX "book_createdById_idx" ON "book"("createdById");

-- CreateIndex
CREATE INDEX "book_image_bookId_idx" ON "book_image"("bookId");

-- CreateIndex
CREATE INDEX "archived_book_familyId_archivedAt_idx" ON "archived_book"("familyId", "archivedAt");

-- CreateIndex
CREATE INDEX "archived_book_archivedById_idx" ON "archived_book"("archivedById");

-- CreateIndex
CREATE INDEX "collection_familyId_idx" ON "collection"("familyId");

-- CreateIndex
CREATE INDEX "book_collection_collectionId_idx" ON "book_collection"("collectionId");

-- CreateIndex
CREATE INDEX "series_familyId_idx" ON "series"("familyId");

-- CreateIndex
CREATE INDEX "series_slot_bookId_idx" ON "series_slot"("bookId");

-- CreateIndex
CREATE UNIQUE INDEX "series_slot_seriesId_position_key" ON "series_slot"("seriesId", "position");

-- CreateIndex
CREATE INDEX "wishlist_list_familyId_idx" ON "wishlist_list"("familyId");

-- CreateIndex
CREATE INDEX "wishlist_item_bookId_idx" ON "wishlist_item"("bookId");

-- CreateIndex
CREATE INDEX "author_familyId_name_idx" ON "author"("familyId", "name");

-- CreateIndex
CREATE INDEX "book_author_authorId_idx" ON "book_author"("authorId");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book" ADD CONSTRAINT "book_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book" ADD CONSTRAINT "book_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_image" ADD CONSTRAINT "book_image_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archived_book" ADD CONSTRAINT "archived_book_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archived_book" ADD CONSTRAINT "archived_book_archivedById_fkey" FOREIGN KEY ("archivedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection" ADD CONSTRAINT "collection_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_collection" ADD CONSTRAINT "book_collection_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_collection" ADD CONSTRAINT "book_collection_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "collection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "series" ADD CONSTRAINT "series_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "series_slot" ADD CONSTRAINT "series_slot_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "series_slot" ADD CONSTRAINT "series_slot_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "book"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_list" ADD CONSTRAINT "wishlist_list_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_item" ADD CONSTRAINT "wishlist_item_listId_fkey" FOREIGN KEY ("listId") REFERENCES "wishlist_list"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_item" ADD CONSTRAINT "wishlist_item_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "author" ADD CONSTRAINT "author_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "author_alias" ADD CONSTRAINT "author_alias_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "author"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_author" ADD CONSTRAINT "book_author_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_author" ADD CONSTRAINT "book_author_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "author"("id") ON DELETE CASCADE ON UPDATE CASCADE;

