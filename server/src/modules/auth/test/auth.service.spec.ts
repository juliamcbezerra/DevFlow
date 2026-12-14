import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from '../auth.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { MailService } from '../../mail/mail.service';

describe('AuthService', () => {
  let service: AuthService;
  let validPasswordHash: string;

  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    session: {
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(async (operations: Promise<unknown>[]) => Promise.all(operations)),
  };

  const jwtServiceMock = {
    signAsync: jest.fn(),
  };

  const mailServiceMock = {
    sendVerificationEmail: jest.fn(),
    sendPasswordResetCode: jest.fn(),
  };

  beforeAll(async () => {
    validPasswordHash = await bcrypt.hash('SenhaSegura123', 4);
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: jwtServiceMock },
        { provide: MailService, useValue: mailServiceMock },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('verifyEmail', () => {
    it('should reject empty token without querying prisma', async () => {
      await expect(service.verifyEmail('   ')).rejects.toThrow(BadRequestException);
      expect(prismaMock.user.findFirst).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException for unknown token', async () => {
      prismaMock.user.findFirst.mockResolvedValue(null);
      await expect(service.verifyEmail('invalid-token')).rejects.toThrow(NotFoundException);
    });

    it('should verify user and clear verificationToken', async () => {
      prismaMock.user.findFirst.mockResolvedValue({ id: 'u1' });
      prismaMock.user.update.mockResolvedValue({ id: 'u1', isVerified: true });

      const res = await service.verifyEmail('valid-token');

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { isVerified: true, verificationToken: null },
      });
      expect(res.message).toContain('verificado');
    });
  });

  describe('signIn', () => {
    it('should reject invalid password with UnauthorizedException', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'u1',
        email: 'dev@devflow.com',
        password: validPasswordHash,
        isVerified: true,
      });

      const res = { cookie: jest.fn() } as any;
      await expect(
        service.signIn({ login: 'dev@devflow.com', password: 'WrongPassword!' }, res),
      ).rejects.toThrow(UnauthorizedException);
      expect(res.cookie).not.toHaveBeenCalled();
    });

    it('should reject unverified user only after password matches', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'u1',
        email: 'dev@devflow.com',
        password: validPasswordHash,
        isVerified: false,
      });

      const res = { cookie: jest.fn() } as any;
      await expect(
        service.signIn({ login: 'dev@devflow.com', password: 'SenhaSegura123' }, res),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should create session with aligned TTL and set httpOnly cookie', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'u1',
        email: 'dev@devflow.com',
        name: 'Dev',
        username: 'dev',
        password: validPasswordHash,
        avatarUrl: null,
        isVerified: true,
        onboardingCompleted: true,
      });
      jwtServiceMock.signAsync.mockResolvedValue('signed-jwt');
      prismaMock.session.create.mockResolvedValue({ id: 's1' });

      const res = { cookie: jest.fn() } as any;
      const out = await service.signIn(
        { login: 'dev@devflow.com', password: 'SenhaSegura123', rememberMe: true },
        res,
      );

      expect(jwtServiceMock.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({ sub: 'u1', email: 'dev@devflow.com', jti: expect.any(String) }),
        { expiresIn: '30d' },
      );
      expect(prismaMock.session.create).toHaveBeenCalled();
      expect(res.cookie).toHaveBeenCalledWith(
        'access_token',
        'signed-jwt',
        expect.objectContaining({ httpOnly: true, sameSite: 'lax' }),
      );
      expect(out.access_token).toBe('signed-jwt');
    });
  });

  describe('password recovery', () => {
    it('requestPasswordChange should return identical generic response for existing and missing emails and store sha256 hash', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(null);
      const missingRes = await service.requestPasswordChange('nobody@devflow.com');

      prismaMock.user.findUnique.mockResolvedValueOnce({ id: 'u1', email: 'dev@devflow.com' });
      prismaMock.user.update.mockResolvedValue({});
      mailServiceMock.sendPasswordResetCode.mockResolvedValue(undefined);
      const existingRes = await service.requestPasswordChange('DEV@devflow.com');

      expect(missingRes).toEqual(existingRes);
      const updateArg = prismaMock.user.update.mock.calls[0][0].data;
      const sentCode = mailServiceMock.sendPasswordResetCode.mock.calls[0][1];
      expect(sentCode).toMatch(/^\d{6}$/);
      expect(updateArg.resetCode).toMatch(/^[a-f0-9]{64}$/);
      expect(updateArg.resetCode).not.toBe(sentCode);
    });

    it('confirmPasswordChange should reject expired or invalid codes', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce({
        id: 'u1',
        resetCode: 'abc',
        resetCodeExpires: new Date(Date.now() - 1000),
      });
      await expect(
        service.confirmPasswordChange({
          email: 'dev@devflow.com',
          code: '123456',
          newPassword: 'NovaSenha123',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('confirmPasswordChange should update password, clear resetCode and revoke all sessions atomically', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce({ id: 'u1', email: 'dev@devflow.com' });
      prismaMock.user.update.mockResolvedValue({});
      mailServiceMock.sendPasswordResetCode.mockResolvedValue(undefined);
      await service.requestPasswordChange('dev@devflow.com');

      const storedHash = prismaMock.user.update.mock.calls[0][0].data.resetCode;
      const sentCode = mailServiceMock.sendPasswordResetCode.mock.calls[0][1];

      prismaMock.user.findUnique.mockResolvedValueOnce({
        id: 'u1',
        email: 'dev@devflow.com',
        resetCode: storedHash,
        resetCodeExpires: new Date(Date.now() + 60_000),
      });
      prismaMock.user.update.mockResolvedValue({});
      prismaMock.session.deleteMany.mockResolvedValue({ count: 2 });

      const result = await service.confirmPasswordChange({
        email: 'dev@devflow.com',
        code: sentCode,
        newPassword: 'NovaSenha123!',
      });

      expect(prismaMock.$transaction).toHaveBeenCalled();
      expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
      expect(result.message).toContain('sucesso');
    });
  });

  describe('signOut', () => {
    it('should delete session by cookie token and clear cookie', async () => {
      prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
      const req = { cookies: { access_token: 'tok-1' } } as any;
      const res = { clearCookie: jest.fn() } as any;

      await service.signOut(req, res);

      expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({
        where: { sessionToken: 'tok-1' },
      });
      expect(res.clearCookie).toHaveBeenCalledWith(
        'access_token',
        expect.objectContaining({ httpOnly: true, sameSite: 'lax' }),
      );
    });
  });
});
