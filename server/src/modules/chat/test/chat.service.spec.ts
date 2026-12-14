import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ChatService } from '../chat.service';
import { PrismaService } from '../../../prisma/prisma.service';

describe('ChatService', () => {
  let service: ChatService;

  const prismaMock = {
    user: { findUnique: jest.fn() },
    message: {
      create: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<ChatService>(ChatService);
  });

  describe('saveMessage', () => {
    it('should reject self-messages', async () => {
      await expect(service.saveMessage('u1', 'u1', 'oi')).rejects.toThrow(BadRequestException);
    });

    it('should reject empty or oversized content', async () => {
      await expect(service.saveMessage('u1', 'u2', '   ')).rejects.toThrow(BadRequestException);
      await expect(service.saveMessage('u1', 'u2', 'a'.repeat(4001))).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException when receiver does not exist', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);
      await expect(service.saveMessage('u1', 'missing', 'oi')).rejects.toThrow(NotFoundException);
    });

    it('should trim and create message when valid', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u2' });
      const created = { id: 'm1', senderId: 'u1', receiverId: 'u2', content: 'olá' };
      prismaMock.message.create.mockResolvedValue(created);

      const res = await service.saveMessage('u1', 'u2', '  olá  ');
      expect(prismaMock.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { senderId: 'u1', receiverId: 'u2', content: 'olá' },
        }),
      );
      expect(res).toEqual(created);
    });
  });

  describe('getConversations', () => {
    it('should map raw conversation rows and mark self-sent last message as read', async () => {
      const now = new Date();
      prismaMock.$queryRaw.mockResolvedValue([
        {
          otherId: 'u2',
          otherName: 'Ana',
          otherUsername: 'ana',
          otherAvatarUrl: null,
          lastMessage: 'oi',
          date: now,
          read: false,
          senderId: 'u1',
        },
        {
          otherId: 'u3',
          otherName: 'Bia',
          otherUsername: 'bia',
          otherAvatarUrl: 'https://img/bia.png',
          lastMessage: 'tudo bem?',
          date: now,
          read: false,
          senderId: 'u3',
        },
      ]);

      const res = await service.getConversations('u1');
      expect(res).toEqual([
        {
          user: { id: 'u2', name: 'Ana', username: 'ana', avatarUrl: undefined },
          lastMessage: 'oi',
          date: now,
          read: true,
        },
        {
          user: { id: 'u3', name: 'Bia', username: 'bia', avatarUrl: 'https://img/bia.png' },
          lastMessage: 'tudo bem?',
          date: now,
          read: false,
        },
      ]);
    });
  });

  describe('getMessages', () => {
    it('should clamp limit, mark unread messages from other user as read, and return chronological order', async () => {
      prismaMock.message.findMany.mockResolvedValue([
        { id: 'm2', content: 'second' },
        { id: 'm1', content: 'first' },
      ]);

      const res = await service.getMessages('u1', 'u2', 500);

      expect(prismaMock.message.updateMany).toHaveBeenCalledWith({
        where: { senderId: 'u2', receiverId: 'u1', read: false },
        data: { read: true },
      });
      expect(prismaMock.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 200, orderBy: { createdAt: 'desc' } }),
      );
      expect(res).toEqual([
        { id: 'm1', content: 'first' },
        { id: 'm2', content: 'second' },
      ]);
    });
  });
});
