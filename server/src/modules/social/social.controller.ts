import {
  Controller, Post, Body, Param, UseGuards, Req, Get,
  Patch, Delete, Query, Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { SocialService } from './social.service';
import { CreatePostDto } from './dto/create-post.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { CommentVoteDto, PostVoteDto } from './dto/vote.dto';
import { JwtGuard } from '../jwt/jwt.guard';
import { PrismaService } from '../../prisma/prisma.service';

@UseGuards(JwtGuard)
@Controller('social')
export class SocialController {
  constructor(
    private readonly socialService: SocialService,
    private readonly prisma: PrismaService 
  ) {}

  // --- 1. FEED E WIDGETS ---

  @Get('posts') 
  async findAllGlobal(
    @Req() req: any,
    @Query('type') type: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const feedType = type === 'following' ? 'following' : 'foryou';
    const { items, nextCursor } = await this.socialService.findAllSmart(req.user.id, feedType, { cursor, limit });
    if (nextCursor && res) res.setHeader('X-Next-Cursor', nextCursor);
    return items;
  }

  @Get('tags/trending')
  async getTrendingTags() {
    try {
        const result = await this.prisma.$queryRaw`
            SELECT tag, count(*)::int as count 
            FROM (SELECT unnest(tags) as tag FROM "Project") t 
            GROUP BY tag ORDER BY count DESC LIMIT 10
        `;
        return result; 
    } catch { return []; }
  }

  @Get('users/suggestions')
  async getWhoToFollow(@Req() req: any) {
      const following = await this.prisma.follows.findMany({
          where: { followerId: req.user.id },
          select: { followingId: true }
      });
      const followingIds = following.map(f => f.followingId);

      return this.prisma.user.findMany({
          where: { id: { notIn: [req.user.id, ...followingIds] } },
          take: 5,
          orderBy: { createdAt: 'desc' },
          select: { id: true, name: true, username: true, avatarUrl: true }
      });
  }

  // --- 2. PERFIL E POSTS ---

  @Get('posts/user/:username')
  async findByUser(
    @Param('username') username: string,
    @Req() req: any,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const { items, nextCursor } = await this.socialService.findByUser(username, req.user.id, { cursor, limit });
    if (nextCursor && res) res.setHeader('X-Next-Cursor', nextCursor);
    return items;
  }

  @Post('projects/:projectId/posts')
  async createPost(@Param('projectId') projectId: string, @Body() dto: CreatePostDto, @Req() req: any) {
    return this.socialService.createPost(dto, req.user.id, projectId);
  }

  @Get('projects/:projectId/posts')
  async findAllByProject(
    @Param('projectId') projectId: string,
    @Req() req: any,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const { items, nextCursor } = await this.socialService.findAllByProject(projectId, req.user.id, { cursor, limit });
    if (nextCursor && res) res.setHeader('X-Next-Cursor', nextCursor);
    return items;
  }

  // --- 3. INTERAÇÕES (VOTOS E COMENTÁRIOS) ---

  @Post('vote')
  async vote(@Body() body: PostVoteDto, @Req() req: any) {
    return this.socialService.toggleVote(req.user.id, body.postId, { value: body.value });
  }

  // NOVO: Votar em Comentário
  @Post('comments/vote')
  async voteComment(@Body() body: CommentVoteDto, @Req() req: any) {
    return this.socialService.toggleCommentVote(req.user.id, body.commentId, { value: body.value });
  }

  @Post('posts/:postId/comments')
  async createComment(@Param('postId') postId: string, @Body() dto: CreateCommentDto, @Req() req: any) {
    return this.socialService.createComment(req.user.id, postId, dto);
  }

  @Get('posts/:postId/comments')
  async getComments(@Param('postId') postId: string, @Req() req: any) {
    return this.socialService.getCommentsTree(postId, req.user.id);
  }

  // --- 4. CRUD POST ---

  @Get('posts/:postId')
  async getPost(@Param('postId') postId: string, @Req() req: any) {
    return this.socialService.findPostById(postId, req.user.id);
  }

  @Patch('posts/:postId')
  async update(@Param('postId') postId: string, @Body() dto: UpdatePostDto, @Req() req: any) {
    return this.socialService.updatePost(req.user.id, postId, dto);
  }

  @Delete('posts/:postId')
  async remove(@Param('postId') postId: string, @Req() req: any) {
    return this.socialService.removePost(req.user.id, postId);
  }

// --- 5. BUSCA GLOBAL (USUÁRIOS E PROJETOS) ---
  @Get('search')
  async searchGlobal(@Query('q') query: string, @Req() req: any) {
    if (!query) return { users: [], projects: [] };

    const users = await this.prisma.user.findMany({
      where: {
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { username: { contains: query, mode: 'insensitive' } }
        ]
      },
      take: 5,
      select: { id: true, name: true, username: true, avatarUrl: true, bio: true }
    });

    const projects = await this.prisma.project.findMany({
      where: {
        AND: [
          {
            OR: [
              { isPublic: true },
              { members: { some: { userId: req.user.id } } },
            ],
          },
          {
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { slug: { contains: query, mode: 'insensitive' } },
            ],
          },
        ],
      },
      take: 5,
      select: { id: true, name: true, slug: true, avatarUrl: true, description: true }
    });

    return { users, projects };
  }
}

