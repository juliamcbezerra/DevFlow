import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserService } from '../user.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { NotificationService } from '../../notification/notification.service';

describe('UserService', () => {
  let service: UserService;
  let validPasswordHash: string;

  const prismaMock: any = {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    follows: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    vote: { deleteMany: jest.fn() },
    comment: { deleteMany: jest.fn() },
    notification: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    message: { deleteMany: jest.fn() },
    $transaction: jest.fn(async (cb: (tx: any) => Promise<unknown>) => cb(prismaMock)),
  };

  const notificationServiceMock = {
    createAndSend: jest.fn(),
  };

  beforeAll(async () => {
    validPasswordHash = await bcrypt.hash('SenhaSegura123', 4);
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: NotificationService, useValue: notificationServiceMock },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
  });

  it('updateProfile should not set onboardingCompleted', async () => {
    prismaMock.user.update.mockResolvedValue({ id: 'u1', name: 'Dev' });
    await service.updateProfile('u1', { name: 'Dev' } as any);
    const callData = prismaMock.user.update.mock.calls[0][0].data;
    expect(callData).not.toHaveProperty('onboardingCompleted');
  });

  it('finishOnboarding should set onboardingCompleted to true', async () => {
    prismaMock.user.update.mockResolvedValue({ id: 'u1', onboardingCompleted: true });
    const res = await service.finishOnboarding('u1', { name: 'Dev' } as any);
    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u1' },
        data: expect.objectContaining({ onboardingCompleted: true }),
      }),
    );
    expect(res.onboardingCompleted).toBe(true);
  });

  describe('deleteAccount', () => {
    it('should reject wrong password with UnauthorizedException', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', password: validPasswordHash });
      const res = { clearCookie: jest.fn() } as any;

      await expect(service.deleteAccount('u1', 'WrongPass!', res)).rejects.toThrow(UnauthorizedException);
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('should delete user data in transaction and clear cookie with path /', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', password: validPasswordHash });
      const res = { clearCookie: jest.fn() } as any;

      const out = await service.deleteAccount('u1', 'SenhaSegura123', res);

      expect(prismaMock.$transaction).toHaveBeenCalled();
      expect(prismaMock.user.delete).toHaveBeenCalledWith({ where: { id: 'u1' } });
      expect(res.clearCookie).toHaveBeenCalledWith(
        'access_token',
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      );
      expect(out.message).toContain('excluída');
    });
  });

  describe('findByUsername', () => {
    it('should throw NotFoundException when user does not exist', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);
      await expect(service.findByUsername('missing', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('should compute isFollowing and isMe accurately', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u2',
        username: 'lucas',
        followedBy: [{ followerId: 'u1' }],
        posts: [],
        _count: { followedBy: 1, following: 0, posts: 0, projectsOwned: 0 },
      });

      const res = await service.findByUsername('lucas', 'u1');
      expect(res.isFollowing).toBe(true);
      expect(res.isMe).toBe(false);
    });
  });

  describe('toggleFollow', () => {
    it('should throw BadRequestException when trying to follow self', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', username: 'me' });
      await expect(service.toggleFollow('u1', 'me')).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException when target user is missing', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);
      await expect(service.toggleFollow('u1', 'ghost')).rejects.toThrow(NotFoundException);
    });

    it('should unfollow when already following', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u2', username: 'target' });
      prismaMock.follows.findUnique.mockResolvedValue({ followerId: 'u1', followingId: 'u2' });

      const res = await service.toggleFollow('u1', 'target');
      expect(prismaMock.follows.delete).toHaveBeenCalled();
      expect(res).toEqual({ isFollowing: false });
    });

    it('should follow and skip duplicate FOLLOW notification if recent one exists', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u2', username: 'target' });
      prismaMock.follows.findUnique.mockResolvedValue(null);
      prismaMock.notification.findFirst.mockResolvedValue({ id: 'notif-recent' });

      const res = await service.toggleFollow('u1', 'target');
      expect(prismaMock.follows.create).toHaveBeenCalled();
      expect(notificationServiceMock.createAndSend).not.toHaveBeenCalled();
      expect(res).toEqual({ isFollowing: true });
    });

    it('should follow and send FOLLOW notification when no recent notification exists', async () => {
      prismaMock.user.findUnique
        .mockResolvedValueOnce({ id: 'u2', username: 'target' })
        .mockResolvedValueOnce({ name: 'Follower' });
      prismaMock.follows.findUnique.mockResolvedValue(null);
      prismaMock.notification.findFirst.mockResolvedValue(null);

      const res = await service.toggleFollow('u1', 'target');
      expect(notificationServiceMock.createAndSend).toHaveBeenCalledWith(
        'u2',
        'Follower começou a te seguir.',
        'FOLLOW',
        'u1',
      );
      expect(res).toEqual({ isFollowing: true });
    });
  });
});
