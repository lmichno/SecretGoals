/*
  Warnings:

  - Added the required column `day` to the `ProgressEntry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `kind` to the `ProgressEntry` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Goal" ADD COLUMN "completedReason" TEXT;

-- AlterTable
ALTER TABLE "Post" ADD COLUMN "milestone" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ProgressEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "goalId" TEXT NOT NULL,
    "day" DATETIME NOT NULL,
    "kind" TEXT NOT NULL,
    "value" REAL NOT NULL DEFAULT 1,
    "note" TEXT,
    "isShared" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProgressEntry_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ProgressEntry" ("createdAt", "goalId", "id", "isShared", "note", "value") SELECT "createdAt", "goalId", "id", "isShared", "note", "value" FROM "ProgressEntry";
DROP TABLE "ProgressEntry";
ALTER TABLE "new_ProgressEntry" RENAME TO "ProgressEntry";
CREATE INDEX "ProgressEntry_goalId_createdAt_idx" ON "ProgressEntry"("goalId", "createdAt");
CREATE INDEX "ProgressEntry_goalId_day_idx" ON "ProgressEntry"("goalId", "day");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
