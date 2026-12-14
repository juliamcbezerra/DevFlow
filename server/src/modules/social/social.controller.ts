import {
  Controller, Post, Body, Param, UseGuards, Req, Get,
  NotFoundException, Patch, Delete, ForbiddenException, Query,
} from '@nestjs/common';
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
  async findAllGlobal(@Req() req: any, @Query('type') type: string) {
    const feedType = type === 'following' ? 'following' : 'foryou';
    return this.socialService.findAllSmart(req.user.id, feedType);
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
  async findByUser(@Param('username') username: string, @Req() req: any) {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) throw new NotFoundException('Usuário não encontrado');

    const posts = await this.prisma.post.findMany({
      where: {
        authorId: user.id,
        deletedAt: null,
        OR: [
          { projectId: null },
          { project: { isPublic: true } },
          { project: { members: { some: { userId: req.user.id } } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        author: { select: { id: true, name: true, username: true, avatarUrl: true } },
        project: { select: { id: true, name: true, slug: true } },
        votes: { select: { value: true, userId: true } },
        _count: { select: { comments: true } }
      }
    });

    return posts.map(post => {
        const score = post.votes.reduce((acc, curr) => acc + curr.value, 0);
        const userVote = post.votes.find(v => v.userId === req.user.id)?.value || 0;
        const { votes, ...rest } = post;
        return { ...rest, userVote, _count: { comments: post._count.comments, votes: score } };
    });
  }

  @Post('projects/:projectId/posts')
  async createPost(@Param('projectId') projectId: string, @Body() dto: CreatePostDto, @Req() req: any) {
    return this.socialService.createPost(dto, req.user.id, projectId);
  }

  @Get('projects/:projectId/posts')
  async findAllByProject(@Param('projectId') projectId: string, @Req() req: any) {
    return this.socialService.findAllByProject(projectId, req.user.id);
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

