import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { NotificationType, Role } from '@prisma/client';
import { ProjectService } from '../project.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { NotificationService } from '../../notification/notification.service';

describe('ProjectService', () => {
  let service: ProjectService;

  const prismaMock: any = {
    project: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    member: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    notification: {
      findFirst: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(async (cb: (tx: any) => Promise<unknown>) => cb(prismaMock)),
  };

  const notificationServiceMock = {
    createAndSend: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: NotificationService, useValue: notificationServiceMock },
      ],
    }).compile();

    service = module.get<ProjectService>(ProjectService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('inviteUser', () => {
    it('should forbid inviting someone as OWNER', async () => {
      await expect(
        service.inviteUser('proj-1', 'owner-1', 'target', Role.OWNER),
      ).rejects.toThrow(ForbiddenException);
      expect(notificationServiceMock.createAndSend).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when pending invite already exists', async () => {
      prismaMock.project.findUnique.mockResolvedValue({ id: 'proj-1', name: 'DevFlow' });
      prismaMock.member.findUnique
        .mockResolvedValueOnce({ role: Role.OWNER })
        .mockResolvedValueOnce(null);
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u2', username: 'target' });
      prismaMock.notification.findFirst.mockResolvedValue({ id: 'notif-1' });

      await expect(
        service.inviteUser('proj-1', 'owner-1', 'target', Role.ADMIN),
      ).rejects.toThrow(ConflictException);
    });

    it('should send INVITE notification for valid invite', async () => {
      prismaMock.project.findUnique.mockResolvedValue({ id: 'proj-1', name: 'DevFlow' });
      prismaMock.member.findUnique
        .mockResolvedValueOnce({ role: Role.OWNER })
        .mockResolvedValueOnce(null);
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u2', username: 'target' });
      prismaMock.notification.findFirst.mockResolvedValue(null);

      const res = await service.inviteUser('proj-1', 'owner-1', 'target', Role.ADMIN);

      expect(notificationServiceMock.createAndSend).toHaveBeenCalledWith(
        'u2',
        expect.stringContaining('Desenvolvedor'),
        NotificationType.INVITE,
        'owner-1',
        'proj-1',
        Role.ADMIN,
      );
      expect(res.message).toBe('Convite enviado.');
    });
  });

  describe('acceptInvite', () => {
    it('should throw ForbiddenException when no valid INVITE notification exists', async () => {
      prismaMock.notification.findFirst.mockResolvedValue(null);

      await expect(service.acceptInvite('u2', 'proj-1')).rejects.toThrow(ForbiddenException);
      expect(prismaMock.member.create).not.toHaveBeenCalled();
    });

    it('should assign role from stored notification and consume invites inside transaction', async () => {
      prismaMock.notification.findFirst.mockResolvedValue({
        id: 'notif-1',
        inviteRole: Role.ADMIN,
      });
      prismaMock.member.findUnique.mockResolvedValue(null);
      prismaMock.member.create.mockResolvedValue({ id: 'm1' });
      prismaMock.notification.deleteMany.mockResolvedValue({ count: 1 });

      const res = await service.acceptInvite('u2', 'proj-1', 'notif-1');

      expect(prismaMock.member.create).toHaveBeenCalledWith({
        data: { userId: 'u2', projectId: 'proj-1', role: Role.ADMIN },
      });
      expect(prismaMock.notification.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'u2', projectId: 'proj-1', type: NotificationType.INVITE },
      });
      expect(res).toEqual({ success: true });
    });

    it('should never assign OWNER even if notification had OWNER', async () => {
      prismaMock.notification.findFirst.mockResolvedValue({
        id: 'notif-1',
        inviteRole: Role.OWNER,
      });
      prismaMock.member.findUnique.mockResolvedValue(null);

      await service.acceptInvite('u2', 'proj-1');

      expect(prismaMock.member.create).toHaveBeenCalledWith({
        data: { userId: 'u2', projectId: 'proj-1', role: Role.MEMBER },
      });
    });
  });

  describe('private projects', () => {
    it('joinProject should forbid joining a private project', async () => {
      prismaMock.project.findFirst.mockResolvedValue({ id: 'proj-1', isPublic: false });

      await expect(service.joinProject('proj-1', 'u2')).rejects.toThrow(ForbiddenException);
      expect(prismaMock.member.create).not.toHaveBeenCalled();
    });

    it('findOne should forbid non-members from viewing a private project', async () => {
      prismaMock.project.findFirst.mockResolvedValue({ id: 'proj-1', isPublic: false });
      prismaMock.member.findMany.mockResolvedValue([]);
      prismaMock.member.findUnique.mockResolvedValue(null);

      await expect(service.findOne('proj-1', 'outsider')).rejects.toThrow(ForbiddenException);
    });
  });
});
