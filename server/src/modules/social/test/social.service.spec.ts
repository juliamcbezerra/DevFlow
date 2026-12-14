import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SocialService } from '../social.service';
import { FeedService } from '../feed.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { NotificationService } from '../../notification/notification.service';

describe('SocialService & FeedService', () => {
  let service: SocialService;
  let feed: FeedService;
  let prisma: any;

  const notificationServiceMock = {
    createAndSend: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const prismaMock: any = {
      project: {
        findUnique: jest.fn(),
      },
      member: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
      post: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      comment: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      vote: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: any) => Promise<unknown>) => cb(prismaMock)),
      $queryRaw: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SocialService,
        FeedService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: NotificationService, useValue: notificationServiceMock },
      ],
    }).compile();

    service = module.get(SocialService);
    feed = module.get(FeedService);
    prisma = module.get(PrismaService);
  });

  describe('createPost', () => {
    it('should throw NotFoundException if project does not exist', async () => {
      prisma.project.findUnique.mockResolvedValue(null);
      await expect(
        service.createPost({ title: 'Hello', content: 'Body' } as any, 'user-1', 'proj-1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if user is not a project member', async () => {
      prisma.project.findUnique.mockResolvedValue({ id: 'proj-1' });
      prisma.member.findUnique.mockResolvedValue(null);
      await expect(
        service.createPost({ title: 'Hello', content: 'Body' } as any, 'user-1', 'proj-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should create post when user is a member', async () => {
      prisma.project.findUnique.mockResolvedValue({ id: 'proj-1' });
      prisma.member.findUnique.mockResolvedValue({ id: 'm1' });
      const mockPost = { id: 'post-1', title: 'Hello', content: 'Body' };
      prisma.post.create.mockResolvedValue(mockPost);

      const result = await service.createPost(
        { title: 'Hello', content: 'Body' } as any,
        'user-1',
        'proj-1',
      );

      expect(prisma.post.create).toHaveBeenCalledWith({
        data: {
          title: 'Hello',
          content: 'Body',
          type: 'TEXT',
          author: { connect: { id: 'user-1' } },
          project: { connect: { id: 'proj-1' } },
        },
        include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } },
      });
      expect(result).toEqual(mockPost);
    });
  });

  describe('findAllByProject', () => {
    it('should forbid non-member on private project', async () => {
      prisma.project.findUnique.mockResolvedValue({ id: 'proj-1', isPublic: false });
      prisma.member.findUnique.mockResolvedValue(null);

      await expect(service.findAllByProject('proj-1', 'outsider')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should return posts with computed score and userVote', async () => {
      prisma.project.findUnique.mockResolvedValue({ id: 'proj-1', isPublic: true });
      prisma.post.findMany.mockResolvedValue([
        {
          id: 'p1',
          voteScore: 2,
          votes: [{ value: 1 }],
          _count: { comments: 3 },
        },
      ]);

      const result = await service.findAllByProject('proj-1', 'u1');

      expect(result).toEqual({
        items: [
          {
            id: 'p1',
            voteScore: 2,
            userVote: 1,
            _count: { comments: 3, votes: 2 },
          },
        ],
        nextCursor: null,
      });
    });

    it('should paginate with nextCursor when more rows exist than limit', async () => {
      prisma.project.findUnique.mockResolvedValue({ id: 'proj-1', isPublic: true });
      prisma.post.findMany.mockResolvedValue([
        { id: 'p1', voteScore: 1, votes: [], _count: { comments: 0 } },
        { id: 'p2', voteScore: 0, votes: [], _count: { comments: 0 } },
        { id: 'p3', voteScore: 0, votes: [], _count: { comments: 0 } },
      ]);

      const result = await service.findAllByProject('proj-1', 'u1', { limit: 2 });

      expect(result.items).toHaveLength(2);
      expect(result.nextCursor).toBe('p2');
    });
  });

  describe('toggleVote', () => {
    it('should throw NotFoundException if post is missing or deleted', async () => {
      prisma.post.findFirst.mockResolvedValue(null);
      await expect(service.toggleVote('u1', 'p1', { value: 1 })).rejects.toThrow(NotFoundException);
    });

    it('should create a vote inside transaction when none exists', async () => {
      prisma.post.findFirst.mockResolvedValue({
        id: 'p1',
        authorId: 'author-2',
        projectId: null,
        project: null,
      });
      prisma.vote.findUnique.mockResolvedValue(null);
      prisma.vote.create.mockResolvedValue({ id: 'v1' });
      prisma.user.findUnique.mockResolvedValue({ name: 'Liker' });

      const result = await service.toggleVote('u1', 'p1', { value: 1 });

      expect(prisma.vote.findUnique).toHaveBeenCalledWith({
        where: { userId_postId: { userId: 'u1', postId: 'p1' } },
      });
      expect(prisma.vote.create).toHaveBeenCalledWith({
        data: { value: 1, userId: 'u1', postId: 'p1' },
      });
      expect(prisma.post.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { voteScore: { increment: 1 } },
      });
      expect(notificationServiceMock.createAndSend).toHaveBeenCalled();
      expect(result).toEqual({ success: true });
    });

    it('should update vote and voteScore atomically when value differs and delete when same', async () => {
      prisma.post.findFirst.mockResolvedValue({
        id: 'p1',
        authorId: 'u1',
        projectId: null,
        project: null,
      });
      prisma.vote.findUnique.mockResolvedValueOnce({ id: 'v1', value: 1 });
      await service.toggleVote('u1', 'p1', { value: -1 });
      expect(prisma.vote.update).toHaveBeenCalledWith({
        where: { id: 'v1' },
        data: { value: -1 },
      });
      expect(prisma.post.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { voteScore: { increment: -2 } },
      });

      prisma.vote.findUnique.mockResolvedValueOnce({ id: 'v1', value: 1 });
      await service.toggleVote('u1', 'p1', { value: 1 });
      expect(prisma.vote.delete).toHaveBeenCalledWith({ where: { id: 'v1' } });
      expect(prisma.post.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { voteScore: { increment: -1 } },
      });
    });

    it('toggleCommentVote should update comment voteScore atomically inside transaction', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        post: { deletedAt: null, projectId: null, project: null },
      });
      prisma.vote.findUnique.mockResolvedValueOnce(null);
      prisma.vote.create.mockResolvedValueOnce({ id: 'vc1', value: 1 });

      await service.toggleCommentVote('u1', 'c1', { value: 1 });

      expect(prisma.vote.create).toHaveBeenCalledWith({
        data: { value: 1, userId: 'u1', commentId: 'c1' },
      });
      expect(prisma.comment.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { voteScore: { increment: 1 } },
      });
    });
  });

  describe('comments', () => {
    it('createComment should reject parentId belonging to a different post', async () => {
      prisma.post.findFirst.mockResolvedValue({
        id: 'p1',
        authorId: 'u2',
        projectId: null,
        project: null,
      });
      prisma.comment.findUnique.mockResolvedValue({ id: 'c-other', postId: 'p-other' });

      await expect(
        service.createComment('u1', 'p1', { content: 'hi', parentId: 'c-other' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('createComment should create comment and notify post author', async () => {
      prisma.post.findFirst.mockResolvedValue({
        id: 'p1',
        authorId: 'u2',
        projectId: null,
        project: null,
      });
      const mockComment = {
        id: 'c1',
        content: 'hi',
        author: { id: 'u1', name: 'User', username: 'user', avatarUrl: null },
      };
      prisma.comment.create.mockResolvedValue(mockComment);

      const res = await service.createComment('u1', 'p1', { content: 'hi' });

      expect(res).toEqual(mockComment);
      expect(notificationServiceMock.createAndSend).toHaveBeenCalledWith(
        'u2',
        expect.stringContaining('comentou'),
        'COMMENT',
        'u1',
        undefined,
        undefined,
        'p1',
      );
    });

    it('createComment with parentId should send REPLY notification to parent author and avoid duplicate COMMENT if same author', async () => {
      prisma.post.findFirst.mockResolvedValue({
        id: 'p1',
        authorId: 'u2',
        projectId: null,
        project: null,
      });
      prisma.comment.findUnique.mockResolvedValue({
        id: 'parent1',
        postId: 'p1',
        authorId: 'u2',
      });
      const mockReply = {
        id: 'c2',
        content: 'reply',
        author: { id: 'u1', name: 'User', username: 'user', avatarUrl: null },
      };
      prisma.comment.create.mockResolvedValue(mockReply);

      const res = await service.createComment('u1', 'p1', { content: 'reply', parentId: 'parent1' });

      expect(res).toEqual(mockReply);
      expect(notificationServiceMock.createAndSend).toHaveBeenCalledTimes(1);
      expect(notificationServiceMock.createAndSend).toHaveBeenCalledWith(
        'u2',
        expect.stringContaining('respondeu'),
        'REPLY',
        'u1',
        undefined,
        undefined,
        'p1',
      );
    });

    it('createComment with parentId from different user should notify both parent author (REPLY) and post author (COMMENT)', async () => {
      prisma.post.findFirst.mockResolvedValue({
        id: 'p1',
        authorId: 'u3',
        projectId: null,
        project: null,
      });
      prisma.comment.findUnique.mockResolvedValue({
        id: 'parent1',
        postId: 'p1',
        authorId: 'u2',
      });
      const mockReply = {
        id: 'c2',
        content: 'reply',
        author: { id: 'u1', name: 'User', username: 'user', avatarUrl: null },
      };
      prisma.comment.create.mockResolvedValue(mockReply);

      await service.createComment('u1', 'p1', { content: 'reply', parentId: 'parent1' });

      expect(notificationServiceMock.createAndSend).toHaveBeenCalledTimes(2);
      expect(notificationServiceMock.createAndSend).toHaveBeenCalledWith(
        'u2',
        expect.stringContaining('respondeu'),
        'REPLY',
        'u1',
        undefined,
        undefined,
        'p1',
      );
      expect(notificationServiceMock.createAndSend).toHaveBeenCalledWith(
        'u3',
        expect.stringContaining('comentou'),
        'COMMENT',
        'u1',
        undefined,
        undefined,
        'p1',
      );
    });

    it('getCommentsTree should expose score and userVote without leaking votes array', async () => {
      const createdAt = new Date('2025-11-23T00:27:41.112Z');
      prisma.post.findFirst.mockResolvedValue({ id: 'p1', projectId: null, project: null });
      prisma.comment.findMany.mockResolvedValue([
        {
          id: 'c1',
          postId: 'p1',
          content: 'text',
          createdAt,
          parentId: null,
          voteScore: 0,
          author: { id: 'u1', name: 'User' },
          votes: [{ value: 1 }],
        },
      ]);

      const tree = await service.getCommentsTree('p1', 'u1');

      expect(tree).toEqual([
        {
          id: 'c1',
          postId: 'p1',
          content: 'text',
          createdAt,
          author: { id: 'u1', name: 'User' },
          score: 0,
          userVote: 1,
          replies: [],
        },
      ]);
      expect(tree[0]).not.toHaveProperty('votes');
    });
  });

  describe('updatePost & removePost', () => {
    it('should throw NotFoundException and ForbiddenException properly', async () => {
      prisma.post.findFirst.mockResolvedValueOnce(null);
      await expect(service.updatePost('u1', 'missing', { title: 'x' } as any)).rejects.toThrow(
        NotFoundException,
      );

      prisma.post.findFirst.mockResolvedValueOnce({ id: 'p1', authorId: 'other' });
      await expect(service.updatePost('u1', 'p1', { title: 'x' } as any)).rejects.toThrow(
        ForbiddenException,
      );

      prisma.post.findFirst.mockResolvedValueOnce({ id: 'p1', authorId: 'someone' });
      await expect(service.removePost('u1', 'p1')).rejects.toThrow(ForbiddenException);
    });

    it('should update and soft-delete when user is author', async () => {
      prisma.post.findFirst.mockResolvedValue({ id: 'p1', authorId: 'u1' });
      prisma.post.update.mockResolvedValue({ id: 'p1', title: 'updated' });

      const updated = await service.updatePost('u1', 'p1', { title: 'updated' } as any);
      expect(updated).toEqual({ id: 'p1', title: 'updated' });

      await service.removePost('u1', 'p1');
      expect(prisma.post.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { deletedAt: expect.any(Date) },
      });
    });
  });

  describe('FeedService', () => {
    it('getFeed should query via $queryRaw and compute nextCursor accurately', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);
      const empty = await feed.getFeed({ userId: 'u1', limit: 10, cursor: null });
      expect(empty).toEqual({ items: [], nextCursor: null });

      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }]);
      const page = await feed.getFeed({ userId: 'u1', limit: 2, cursor: null });
      expect(page).toEqual({ items: [{ id: 'a' }, { id: 'b' }], nextCursor: 'b' });
    });
  });
});
