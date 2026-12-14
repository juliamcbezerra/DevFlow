import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service'; // <--- OBRIGATÓRIO
import { CreatePostDto } from './dto/create-post.dto';
import { VoteDto } from './dto/vote.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdatePostDto } from './dto/update-post.dto';

@Injectable()
export class SocialService {
  constructor(
    private prisma: PrismaService,
    private notificationService: NotificationService // <--- Já injetado
  ) {}

  private normalizeLimit(limit?: number | string, defaultLimit = 20): number {
    return Math.min(Math.max(Number(limit) || defaultLimit, 1), 50);
  }

  // --- POSTS ---
  async createPost(dto: CreatePostDto, userId: string, projectId?: string) {
    if (projectId) {
      const project = await this.prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) throw new NotFoundException('Projeto não encontrado.');

      const membership = await this.prisma.member.findUnique({
        where: { userId_projectId: { userId, projectId } },
      });
      if (!membership) {
        throw new ForbiddenException('Apenas membros podem publicar neste projeto.');
      }
    }

    const data: any = {
      title: dto.title,
      content: dto.content,
      type: dto.type || 'TEXT',
      author: { connect: { id: userId } },
    };
    if (projectId) data.project = { connect: { id: projectId } };

    return this.prisma.post.create({
      data,
      include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } }
    });
  }

  async findAllSmart(
    userId: string,
    type: 'foryou' | 'following',
    options?: { cursor?: string; limit?: number | string },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado');

    const safeLimit = this.normalizeLimit(options?.limit, 20);
    const visibilityFilter = {
      OR: [
        { projectId: null },
        { project: { isPublic: true } },
        { project: { members: { some: { userId } } } },
      ],
    };

    let whereClause: any = { deletedAt: null, ...visibilityFilter };

    if (type === 'following') {
      const following = await this.prisma.follows.findMany({ where: { followerId: userId }, select: { followingId: true } });
      const followingIds = following.map(f => f.followingId);
      
      const memberships = await this.prisma.member.findMany({ where: { userId: userId }, select: { projectId: true } });
      const projectIds = memberships.map(m => m.projectId);

      whereClause = {
        AND: [
          { deletedAt: null },
          visibilityFilter,
          { OR: [{ authorId: { in: followingIds } }, { projectId: { in: projectIds } }] },
        ],
      };
    }

    const posts = await this.prisma.post.findMany({
      where: whereClause,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: safeLimit + 1,
      ...(options?.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
      include: {
        author: { select: { id: true, name: true, username: true, avatarUrl: true } },
        project: { select: { id: true, name: true, slug: true, tags: true } },
        votes: { where: { userId }, select: { value: true }, take: 1 },
        _count: { select: { comments: true } }
      }
    });

    const hasMore = posts.length > safeLimit;
    const page = hasMore ? posts.slice(0, safeLimit) : posts;
    const nextCursor = hasMore ? page[page.length - 1].id : null;

    const mappedPosts = page.map(post => {
      const score = post.voteScore ?? 0;
      const userVote = post.votes?.[0]?.value || 0;
      let sortScore = score;
      
      if (type === 'foryou' && post.project && post.project.tags) {
         const matches = post.project.tags.filter(tag => user.interestTags.includes(tag)).length;
         if (matches > 0) sortScore += (matches * 5); 
      }

      const { votes, ...rest } = post;
      return { ...rest, userVote, _count: { comments: post._count.comments, votes: score }, sortScore };
    });

    const items = type === 'foryou' ? mappedPosts.sort((a, b) => b.sortScore - a.sortScore) : mappedPosts;
    return { items, nextCursor };
  }

  async findAllByProject(
    projectId: string,
    userId: string,
    options?: { cursor?: string; limit?: number | string },
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, isPublic: true },
    });
    if (!project) throw new NotFoundException('Projeto não encontrado');

    if (!project.isPublic) {
      const membership = await this.prisma.member.findUnique({
        where: { userId_projectId: { userId, projectId } },
      });
      if (!membership) throw new ForbiddenException('Este projeto é privado.');
    }

    const safeLimit = this.normalizeLimit(options?.limit, 20);
    const posts = await this.prisma.post.findMany({
      where: { projectId: projectId, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: safeLimit + 1,
      ...(options?.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
      include: {
        author: { select: { id: true, name: true, username: true, avatarUrl: true } },
        project: { select: { id: true, name: true, slug: true } },
        votes: { where: { userId }, select: { value: true }, take: 1 },
        _count: { select: { comments: true } }
      },
    });

    const hasMore = posts.length > safeLimit;
    const page = hasMore ? posts.slice(0, safeLimit) : posts;
    const nextCursor = hasMore ? page[page.length - 1].id : null;

    const items = page.map(post => {
      const score = post.voteScore ?? 0;
      const userVote = post.votes?.[0]?.value || 0;
      const { votes, ...rest } = post;
      return { ...rest, userVote, _count: { comments: post._count.comments, votes: score } };
    });

    return { items, nextCursor };
  }

  async findByUser(
    username: string,
    currentUserId: string,
    options?: { cursor?: string; limit?: number | string },
  ) {
    const user = await this.prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (!user) throw new NotFoundException('Usuário não encontrado');

    const safeLimit = this.normalizeLimit(options?.limit, 20);
    const posts = await this.prisma.post.findMany({
      where: {
        authorId: user.id,
        deletedAt: null,
        OR: [
          { projectId: null },
          { project: { isPublic: true } },
          { project: { members: { some: { userId: currentUserId } } } },
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: safeLimit + 1,
      ...(options?.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
      include: {
        author: { select: { id: true, name: true, username: true, avatarUrl: true } },
        project: { select: { id: true, name: true, slug: true } },
        votes: { where: { userId: currentUserId }, select: { value: true }, take: 1 },
        _count: { select: { comments: true } },
      },
    });

    const hasMore = posts.length > safeLimit;
    const page = hasMore ? posts.slice(0, safeLimit) : posts;
    const nextCursor = hasMore ? page[page.length - 1].id : null;

    const items = page.map(post => {
      const score = post.voteScore ?? 0;
      const userVote = post.votes?.[0]?.value || 0;
      const { votes, ...rest } = post;
      return { ...rest, userVote, _count: { comments: post._count.comments, votes: score } };
    });

    return { items, nextCursor };
  }

  // --- VOTOS (POST E COMENTÁRIO) ---

  async toggleVote(userId: string, postId: string, dto: VoteDto) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
      select: { id: true, authorId: true, projectId: true, project: { select: { isPublic: true } } },
    });
    if (!post) throw new NotFoundException('Post não encontrado');

    if (post.projectId && post.project && !post.project.isPublic) {
      const membership = await this.prisma.member.findUnique({
        where: { userId_projectId: { userId, projectId: post.projectId } },
      });
      if (!membership) throw new ForbiddenException('Este projeto é privado.');
    }

    let voteAction = 'neutral';

    try {
      await this.prisma.$transaction(async (tx) => {
        const existingVote = await tx.vote.findUnique({
          where: { userId_postId: { userId, postId } },
        });

        let scoreDelta = 0;

        if (existingVote) {
          if (existingVote.value === dto.value) {
            await tx.vote.delete({ where: { id: existingVote.id } });
            scoreDelta = -existingVote.value;
          } else {
            await tx.vote.update({ where: { id: existingVote.id }, data: { value: dto.value } });
            scoreDelta = dto.value - existingVote.value;
            if (dto.value === 1) voteAction = 'upvote';
          }
        } else {
          await tx.vote.create({ data: { value: dto.value, userId, postId } });
          scoreDelta = dto.value;
          if (dto.value === 1) voteAction = 'upvote';
        }

        if (scoreDelta !== 0) {
          await tx.post.update({
            where: { id: postId },
            data: { voteScore: { increment: scoreDelta } },
          });
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return { success: true };
      }
      throw error;
    }

    // --- NOTIFICAÇÃO DE LIKE (UPVOTE) ---
    if (voteAction === 'upvote' && post.authorId !== userId) {
      const liker = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
      if (liker) {
        await this.notificationService.createAndSend(
          post.authorId,
          `${liker.name} curtiu sua publicação.`,
          'LIKE',
          userId,
          undefined,
          undefined,
          postId,
        );
      }
    }

    return { success: true };
  }

  async toggleCommentVote(userId: string, commentId: string, dto: VoteDto) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: {
        id: true,
        post: {
          select: {
            deletedAt: true,
            projectId: true,
            project: { select: { isPublic: true } },
          },
        },
      },
    });
    if (!comment || comment.post.deletedAt) {
      throw new NotFoundException('Comentário não encontrado');
    }

    if (comment.post.projectId && comment.post.project && !comment.post.project.isPublic) {
      const membership = await this.prisma.member.findUnique({
        where: { userId_projectId: { userId, projectId: comment.post.projectId } },
      });
      if (!membership) throw new ForbiddenException('Este projeto é privado.');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existingVote = await tx.vote.findUnique({
          where: { userId_commentId: { userId, commentId } },
        });

        let scoreDelta = 0;
        let result: unknown;

        if (existingVote) {
          if (existingVote.value === dto.value) {
            result = await tx.vote.delete({ where: { id: existingVote.id } });
            scoreDelta = -existingVote.value;
          } else {
            result = await tx.vote.update({ where: { id: existingVote.id }, data: { value: dto.value } });
            scoreDelta = dto.value - existingVote.value;
          }
        } else {
          result = await tx.vote.create({ data: { value: dto.value, userId, commentId } });
          scoreDelta = dto.value;
        }

        if (scoreDelta !== 0) {
          await tx.comment.update({
            where: { id: commentId },
            data: { voteScore: { increment: scoreDelta } },
          });
        }

        return result;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return { success: true };
      }
      throw error;
    }
  }

  // --- COMENTÁRIOS ---

  async createComment(userId: string, postId: string, dto: CreateCommentDto) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
      select: {
        id: true,
        authorId: true,
        projectId: true,
        project: { select: { isPublic: true } },
      },
    });
    if (!post) throw new NotFoundException('Post não encontrado');

    if (post.projectId && post.project && !post.project.isPublic) {
      const membership = await this.prisma.member.findUnique({
        where: { userId_projectId: { userId, projectId: post.projectId } },
      });
      if (!membership) throw new ForbiddenException('Este projeto é privado.');
    }

    let parentAuthorId: string | null = null;
    if (dto.parentId) {
      const parent = await this.prisma.comment.findUnique({
        where: { id: dto.parentId },
        select: { id: true, postId: true, authorId: true },
      });
      if (!parent || parent.postId !== postId) {
        throw new BadRequestException('Comentário pai inválido para este post.');
      }
      parentAuthorId = parent.authorId;
    }

    const comment = await this.prisma.comment.create({
      data: {
        content: dto.content,
        postId,
        authorId: userId,
        parentId: dto.parentId || undefined,
      },
      include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    });

    if (parentAuthorId && parentAuthorId !== userId) {
      await this.notificationService.createAndSend(
        parentAuthorId,
        `${comment.author.name} respondeu ao seu comentário.`,
        'REPLY',
        userId,
        undefined,
        undefined,
        postId,
      );
    }

    if (post.authorId !== userId && post.authorId !== parentAuthorId) {
      await this.notificationService.createAndSend(
        post.authorId,
        `${comment.author.name} comentou na sua publicação.`,
        'COMMENT',
        userId,
        undefined,
        undefined,
        postId,
      );
    }

    return comment;
  }

  async findCommentsByPost(postId: string, userId?: string) {
    return this.prisma.comment.findMany({
      where: { postId },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: { id: true, name: true, username: true, avatarUrl: true } },
        votes: userId ? { where: { userId }, select: { value: true }, take: 1 } : false,
      }
    });
  }

  private buildCommentTree(comments: any[], userId?: string): any[] {
    const childrenMap = new Map<string | null, any[]>();
    
    const processedComments = comments.map(c => {
        const score = c.voteScore ?? 0;
        const userVote = userId ? (c.votes?.[0]?.value || 0) : 0;
        return { ...c, score, userVote };
    });

    for (const comment of processedComments) {
      const parentId = comment.parentId ?? null;
      if (!childrenMap.has(parentId)) childrenMap.set(parentId, []);
      childrenMap.get(parentId)!.push(comment);
    }

    const buildBranch = (parentId: string | null): any[] => {
      const nodes = (childrenMap.get(parentId) ?? []) as any[];
      return nodes.map((comment) => ({
        id: comment.id,
        postId: comment.postId, 
        content: comment.content,
        createdAt: comment.createdAt,
        author: comment.author,
        score: comment.score,
        userVote: comment.userVote,
        replies: buildBranch(comment.id)
      }));
    };
    return buildBranch(null);
  }

  async getCommentsTree(postId: string, userId?: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
      select: { id: true, projectId: true, project: { select: { isPublic: true } } },
    });
    if (!post) throw new NotFoundException('Post não encontrado');

    if (post.projectId && post.project && !post.project.isPublic) {
      const membership = userId
        ? await this.prisma.member.findUnique({ where: { userId_projectId: { userId, projectId: post.projectId } } })
        : null;
      if (!membership) throw new ForbiddenException('Este projeto é privado.');
    }

    const comments = await this.findCommentsByPost(postId, userId);
    return this.buildCommentTree(comments, userId);
  }

  // --- UTILITÁRIOS ---

  async findPostById(postId: string, userId?: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
      include: {
        author: { select: { id: true, name: true, username: true, avatarUrl: true } },
        project: { select: { id: true, name: true, slug: true, isPublic: true } },
        votes: userId ? { where: { userId }, select: { value: true }, take: 1 } : false,
        _count: { select: { comments: true } },
      },
    });

    if (!post) throw new NotFoundException('Post não encontrado');

    if (post.project && !post.project.isPublic) {
      const membership = userId
        ? await this.prisma.member.findUnique({ where: { userId_projectId: { userId, projectId: post.project.id } } })
        : null;
      if (!membership) throw new ForbiddenException('Este projeto é privado.');
    }

    const score = post.voteScore ?? 0;
    const userVote = userId ? (post.votes?.[0]?.value || 0) : 0;
    const { votes, ...rest } = post;
    
    return { ...rest, userVote, _count: { comments: post._count.comments, votes: score } };
  }

  async updatePost(userId: string, postId: string, dto: UpdatePostDto) {
    const post = await this.prisma.post.findFirst({ where: { id: postId, deletedAt: null } });
    if (!post) throw new NotFoundException('Post não encontrado');
    if (post.authorId !== userId) throw new ForbiddenException('Sem permissão');
    return this.prisma.post.update({ where: { id: postId }, data: { title: dto.title, content: dto.content } });
  }

  async removePost(userId: string, postId: string) {
    const post = await this.prisma.post.findFirst({ where: { id: postId, deletedAt: null } });
    if (!post) throw new NotFoundException('Post não encontrado');
    if (post.authorId !== userId) throw new ForbiddenException('Sem permissão');
    return this.prisma.post.update({ where: { id: postId }, data: { deletedAt: new Date() } });
  }
}