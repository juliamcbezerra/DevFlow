import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { NotificationService } from '../notification.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { AppGateway } from '../../../gateway/app.gateway';

describe('NotificationService', () => {
  let service: NotificationService;

  const prismaMock = {
    notification: {
      create: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  const emitMock = jest.fn();
  const appGatewayMock = {
    server: {
      to: jest.fn(() => ({ emit: emitMock })),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AppGateway, useValue: appGatewayMock },
      ],
    }).compile();

    service = module.get<NotificationService>(NotificationService);
  });

  describe('createAndSend', () => {
    it('should save notification with postId and emit WebSocket event', async () => {
      const saved = { id: 'n1', userId: 'u2', type: 'LIKE', postId: 'p1' };
      prismaMock.notification.create.mockResolvedValue(saved);

      const res = await service.createAndSend('u2', 'curtiu', 'LIKE', 'u1', undefined, undefined, 'p1');

      expect(prismaMock.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: 'u2', type: 'LIKE', postId: 'p1' }),
        }),
      );
      expect(appGatewayMock.server.to).toHaveBeenCalledWith('user_u2');
      expect(emitMock).toHaveBeenCalledWith('notification', saved);
      expect(res).toEqual(saved);
    });

    it('should swallow WebSocket errors and still return notification', async () => {
      const saved = { id: 'n1', userId: 'u2', type: 'COMMENT' };
      prismaMock.notification.create.mockResolvedValue(saved);
      appGatewayMock.server.to.mockImplementationOnce(() => {
        throw new Error('WS offline');
      });

      const res = await service.createAndSend('u2', 'comentou', 'COMMENT', 'u1');
      expect(res).toEqual(saved);
    });
  });

  describe('findAll', () => {
    it('should return cursor-paginated notifications with nextCursor', async () => {
      prismaMock.notification.findMany.mockResolvedValue([
        { id: 'n1' },
        { id: 'n2' },
        { id: 'n3' },
      ]);

      const res = await service.findAll('u1', { limit: 2, cursor: 'n0' });

      expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'u1' },
          take: 3,
          cursor: { id: 'n0' },
          skip: 1,
        }),
      );
      expect(res).toEqual({
        items: [{ id: 'n1' }, { id: 'n2' }],
        nextCursor: 'n2',
      });
    });
  });

  describe('markOneAsRead & remove', () => {
    it('should throw NotFoundException when notification does not belong to user', async () => {
      prismaMock.notification.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.markOneAsRead('u1', 'n-missing')).rejects.toThrow(NotFoundException);

      prismaMock.notification.deleteMany.mockResolvedValue({ count: 0 });
      await expect(service.remove('u1', 'n-missing')).rejects.toThrow(NotFoundException);
    });

    it('should return success when notification exists for user', async () => {
      prismaMock.notification.updateMany.mockResolvedValue({ count: 1 });
      await expect(service.markOneAsRead('u1', 'n1')).resolves.toEqual({ success: true });

      prismaMock.notification.deleteMany.mockResolvedValue({ count: 1 });
      await expect(service.remove('u1', 'n1')).resolves.toEqual({ success: true });
    });
  });
});
