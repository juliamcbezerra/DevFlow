import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class FeedService {
  constructor(private prisma: PrismaService) {}

  private normalizeLimit(limit?: number): number {
    return Math.min(Math.max(Number(limit) || 20, 1), 50);
  }

  async getFeed({
    userId,
    limit = 20,
    cursor,
  }: {
    userId: string;
    limit?: number;
    cursor?: string | null;
  }) {
    const safeLimit = this.normalizeLimit(limit);
    const cursorFilter = cursor
      ? Prisma.sql`AND p."createdAt" < (SELECT "createdAt" FROM "Post" WHERE id = ${cursor})`
      : Prisma.empty;

    const result = await this.prisma.$queryRaw<any[]>`
      SELECT
        p.id,
        p.title,
        p.content,
        p."createdAt",
        p."updatedAt",
        p.type,
        p."projectId",

        json_build_object(
          'id', u.id,
          'name', u.name,
          'username', u.username,
          'avatarUrl', u."avatarUrl"
        ) AS author,

        (SELECT COUNT(*)::int FROM "Comment" c WHERE c."postId" = p.id) AS "commentCount",
        (SELECT COALESCE(SUM(v.value), 0)::int FROM "Vote" v WHERE v."postId" = p.id) AS "voteScore"

      FROM "Post" p
      JOIN "Project" pr ON pr.id = p."projectId"
      JOIN "User" u ON u.id = p."authorId"

      WHERE p."deletedAt" IS NULL
        AND (
          pr."ownerId" = ${userId}
          OR EXISTS (
            SELECT 1
            FROM "FollowProject" fp
            WHERE fp."projectId" = pr.id
              AND fp."userId" = ${userId}
          )
        )
        ${cursorFilter}

      ORDER BY p."createdAt" DESC
      LIMIT ${safeLimit};
    `;

    return {
      items: result,
      nextCursor: result.length === safeLimit ? result[result.length - 1].id : null,
    };
  }

  async getFollowingFeed({
    userId,
    limit = 20,
    cursor,
  }: {
    userId: string;
    limit?: number;
    cursor?: string | null;
  }) {
    const safeLimit = this.normalizeLimit(limit);
    const cursorFilter = cursor
      ? Prisma.sql`AND p."createdAt" < (SELECT "createdAt" FROM "Post" WHERE id = ${cursor})`
      : Prisma.empty;

    const result = await this.prisma.$queryRaw<any[]>`
      SELECT
        p.id,
        p.title,
        p.content,
        p."createdAt",
        p."updatedAt",
        p.type,
        p."projectId",

        json_build_object(
          'id', u.id,
          'name', u.name,
          'username', u.username,
          'avatarUrl', u."avatarUrl"
        ) AS author,

        (SELECT COUNT(*)::int FROM "Comment" c WHERE c."postId" = p.id) AS "commentCount",
        (SELECT COALESCE(SUM(v.value), 0)::int FROM "Vote" v WHERE v."postId" = p.id) AS "voteScore"

      FROM "Post" p
      JOIN "Project" pr ON pr.id = p."projectId"
      JOIN "User" u ON u.id = p."authorId"

      WHERE p."deletedAt" IS NULL
        AND pr.id IN (
          SELECT fp."projectId"
          FROM "FollowProject" fp
          WHERE fp."userId" = ${userId}
        )
        ${cursorFilter}

      ORDER BY p."createdAt" DESC
      LIMIT ${safeLimit};
    `;

    return {
      items: result,
      nextCursor: result.length === safeLimit ? result[result.length - 1].id : null,
    };
  }
}
