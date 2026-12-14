import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';
import { PrismaService } from 'src/prisma/prisma.service';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;

  const prismaMock = {
    user: { findUnique: jest.fn() },
    session: { findUnique: jest.fn(), delete: jest.fn() },
  };

  const configServiceMock = {
    getOrThrow: jest.fn().mockReturnValue('test-secret-minimum-32-chars-length'),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    strategy = new JwtStrategy(
      prismaMock as unknown as PrismaService,
      configServiceMock as unknown as ConfigService,
    );
  });

  it('should reject invalid payload without sub', async () => {
    await expect(strategy.validate({ cookies: { access_token: 'tok' } } as any, {})).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject missing or unverified user', async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      strategy.validate({ cookies: { access_token: 'tok' } } as any, { sub: 'u1' }),
    ).rejects.toThrow(UnauthorizedException);

    prismaMock.user.findUnique.mockResolvedValueOnce({ id: 'u1', email: 'a@b.com', isVerified: false });
    await expect(
      strategy.validate({ cookies: { access_token: 'tok' } } as any, { sub: 'u1' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should reject missing cookie or mismatched session', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@b.com', isVerified: true });

    await expect(strategy.validate({ cookies: {} } as any, { sub: 'u1' })).rejects.toThrow(
      UnauthorizedException,
    );

    prismaMock.session.findUnique.mockResolvedValueOnce({
      id: 's1',
      userId: 'other-user',
      expires: new Date(Date.now() + 60_000),
    });
    await expect(
      strategy.validate({ cookies: { access_token: 'tok' } } as any, { sub: 'u1' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should delete expired session and throw UnauthorizedException', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@b.com', isVerified: true });
    prismaMock.session.findUnique.mockResolvedValue({
      id: 's-expired',
      userId: 'u1',
      expires: new Date(Date.now() - 1000),
    });
    prismaMock.session.delete.mockResolvedValue({});

    await expect(
      strategy.validate({ cookies: { access_token: 'tok' } } as any, { sub: 'u1' }),
    ).rejects.toThrow(UnauthorizedException);

    expect(prismaMock.session.delete).toHaveBeenCalledWith({ where: { id: 's-expired' } });
  });

  it('should return safe user payload when session is valid', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@b.com', isVerified: true });
    prismaMock.session.findUnique.mockResolvedValue({
      id: 's1',
      userId: 'u1',
      expires: new Date(Date.now() + 60_000),
    });

    const user = await strategy.validate(
      { cookies: { access_token: 'tok' } } as any,
      { sub: 'u1', email: 'a@b.com' },
    );

    expect(user).toEqual({ id: 'u1', email: 'a@b.com', sub: 'u1' });
  });
});
