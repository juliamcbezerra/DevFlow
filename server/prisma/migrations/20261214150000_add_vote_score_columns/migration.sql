-- AlterTable
ALTER TABLE "Post" ADD COLUMN "voteScore" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN "voteScore" INTEGER NOT NULL DEFAULT 0;

-- Backfill existing scores
UPDATE "Post" p
SET "voteScore" = COALESCE((SELECT SUM(v.value) FROM "Vote" v WHERE v."postId" = p.id), 0);

UPDATE "Comment" c
SET "voteScore" = COALESCE((SELECT SUM(v.value) FROM "Vote" v WHERE v."commentId" = c.id), 0);

-- CreateIndex
CREATE INDEX "Post_deletedAt_createdAt_idx" ON "Post"("deletedAt", "createdAt");
