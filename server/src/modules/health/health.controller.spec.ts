import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';
import { PrismaService } from '../../prisma/prisma.service';

describe('HealthController', () => {
  let controller: HealthController;

  const prismaMock = {
    $queryRaw: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new HealthController(prismaMock as unknown as PrismaService);
  });

  it('should return ok status when database responds', async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    const res = await controller.check();
    expect(res).toEqual(
      expect.objectContaining({
        status: 'ok',
        database: 'up',
        uptime: expect.any(Number),
        timestamp: expect.any(String),
      }),
    );
  });

  it('should throw ServiceUnavailableException when database fails', async () => {
    prismaMock.$queryRaw.mockRejectedValue(new Error('Connection refused'));
    await expect(controller.check()).rejects.toThrow(ServiceUnavailableException);
  });
});
