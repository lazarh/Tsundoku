-- CreateTable
CREATE TABLE "usage_query" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "familyId" TEXT,
    "kind" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usage_query_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_call" (
    "id" TEXT NOT NULL,
    "queryId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "model" TEXT,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usage_call_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "usage_query_userId_createdAt_idx" ON "usage_query"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "usage_call_queryId_idx" ON "usage_call"("queryId");

-- CreateIndex
CREATE INDEX "usage_call_provider_model_idx" ON "usage_call"("provider", "model");

-- AddForeignKey
ALTER TABLE "usage_query" ADD CONSTRAINT "usage_query_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_call" ADD CONSTRAINT "usage_call_queryId_fkey" FOREIGN KEY ("queryId") REFERENCES "usage_query"("id") ON DELETE CASCADE ON UPDATE CASCADE;
