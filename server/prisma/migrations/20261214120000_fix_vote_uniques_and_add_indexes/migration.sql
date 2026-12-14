-- Remove eventuais votos duplicados antes de recriar constraints únicas separadas
DELETE FROM "Vote" a USING "Vote" b
WHERE a.ctid < b.ctid
  AND a."userId" = b."userId"
  AND a."postId" IS NOT NULL
  AND a."postId" = b."postId";

DELETE FROM "Vote" a USING "Vote" b
WHERE a.ctid < b.ctid
  AND a."userId" = b."userId"
  AND a."commentId" IS NOT NULL
  AND a."commentId" = b."commentId";

-- Substitui constraint única composta (ineficaz para NULL) por índices únicos separados
DROP INDEX IF EXISTS "Vote_userId_postId_commentId_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Vote_userId_postId_key" ON "Vote"("userId", "postId");
CREATE UNIQUE INDEX IF NOT EXISTS "Vote_userId_commentId_key" ON "Vote"("userId", "commentId");

-- Índices de performance
CREATE INDEX IF NOT EXISTS "User_verificationToken_idx" ON "User"("verificationToken");
CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId");
CREATE INDEX IF NOT EXISTS "Follows_followingId_idx" ON "Follows"("followingId");
CREATE INDEX IF NOT EXISTS "Comment_postId_idx" ON "Comment"("postId");
CREATE INDEX IF NOT EXISTS "Comment_parentId_idx" ON "Comment"("parentId");
CREATE INDEX IF NOT EXISTS "Comment_authorId_idx" ON "Comment"("authorId");
CREATE INDEX IF NOT EXISTS "Vote_postId_idx" ON "Vote"("postId");
CREATE INDEX IF NOT EXISTS "Vote_commentId_idx" ON "Vote"("commentId");
CREATE INDEX IF NOT EXISTS "Notification_userId_read_createdAt_idx" ON "Notification"("userId", "read", "createdAt");
CREATE INDEX IF NOT EXISTS "Message_senderId_receiverId_createdAt_idx" ON "Message"("senderId", "receiverId", "createdAt");
CREATE INDEX IF NOT EXISTS "Message_receiverId_read_idx" ON "Message"("receiverId", "read");
