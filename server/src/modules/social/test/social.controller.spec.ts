import { Test, TestingModule } from '@nestjs/testing';
import { SocialController } from '../social.controller';
import { PrismaService } from 'src/prisma/prisma.service';
import { SocialService } from '../social.service';
import { NotificationService } from '../../notification/notification.service';

describe('SocialController', () => {
  let controller: SocialController;

  const prismaMock = {
    post: { findMany: jest.fn(), findFirst: jest.fn() },
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    follows: { findMany: jest.fn() },
    project: { findMany: jest.fn() },
    $queryRaw: jest.fn(),
  };

  const notificationServiceMock = {
    createAndSend: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SocialController],
      providers: [
        SocialService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: NotificationService, useValue: notificationServiceMock },
      ],
    }).compile();

    controller = module.get<SocialController>(SocialController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
