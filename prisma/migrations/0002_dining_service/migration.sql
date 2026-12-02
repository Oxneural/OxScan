-- CreateTable
CREATE TABLE "DiningTable" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "restaurantId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "DiningTable_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DiningSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tableId" TEXT NOT NULL,
    "openTableId" TEXT,
    "joinCode" TEXT,
    "openedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" DATETIME,
    "billRequested" BOOLEAN NOT NULL DEFAULT false,
    "taxBps" INTEGER NOT NULL DEFAULT 0,
    "discountPaise" INTEGER NOT NULL DEFAULT 0,
    "paidPaise" INTEGER,
    "paymentMethod" TEXT,
    "invoiceTable" TEXT,
    "invoiceRestaurant" TEXT,
    "paidBy" TEXT,
    CONSTRAINT "DiningSession_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "DiningTable" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FoodImage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "restaurantId" TEXT NOT NULL,
    "webp" BLOB NOT NULL,
    CONSTRAINT "FoodImage_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Additive changes preserve legacy orders without inventing historical sessions.
ALTER TABLE Restaurant ADD COLUMN taxBps INTEGER NOT NULL DEFAULT 0;
ALTER TABLE MenuItem ADD COLUMN archived BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE TableOrder ADD COLUMN sessionId TEXT REFERENCES DiningSession(id) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateIndex
CREATE UNIQUE INDEX "DiningTable_token_key" ON "DiningTable"("token");

-- CreateIndex
CREATE UNIQUE INDEX "DiningTable_restaurantId_label_key" ON "DiningTable"("restaurantId", "label");

-- CreateIndex
CREATE UNIQUE INDEX "DiningSession_openTableId_key" ON "DiningSession"("openTableId");

-- CreateIndex
CREATE INDEX "DiningSession_tableId_openedAt_idx" ON "DiningSession"("tableId", "openedAt");

