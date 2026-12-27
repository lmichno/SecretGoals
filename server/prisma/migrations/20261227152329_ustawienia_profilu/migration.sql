-- AlterTable
ALTER TABLE "User" ADD COLUMN     "hideInSimilar" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "showMilestones" BOOLEAN NOT NULL DEFAULT true;
