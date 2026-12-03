ALTER TABLE "DiningSession"
  ADD COLUMN "codeRestaurantId" TEXT,
  ADD COLUMN "codeDay" TEXT,
  ADD COLUMN "reservedCode" TEXT,
  ADD COLUMN "joinFailures" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "joinWindowStartedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "DiningSession_codeRestaurantId_codeDay_reservedCode_key"
  ON "DiningSession"("codeRestaurantId", "codeDay", "reservedCode");

CREATE UNIQUE INDEX "DiningSession_codeRestaurantId_joinCode_key"
  ON "DiningSession"("codeRestaurantId", "joinCode");
