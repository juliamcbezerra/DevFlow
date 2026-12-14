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
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'u1',
        verificationTokenExpires: new Date(Date.now() + 60_000),
      });
      prismaMock.user.update.mockResolvedValue({ id: 'u1', isVerified: true });

      const res = await service.verifyEmail('valid-token');

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { isVerified: true, verificationToken: null, verificationTokenExpires: null },
      });
      expect(res.message).toContain('verificado');
    });

    it('should clear token and throw BadRequestException when verificationToken is expired', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'u1',
        verificationTokenExpires: new Date(Date.now() - 1000),
      });
      prismaMock.user.update.mockResolvedValue({});

      await expect(service.verifyEmail('expired-token')).rejects.toThrow(BadRequestException);
      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { verificationToken: null, verificationTokenExpires: null },
      });
    });
  });

  describe('resendVerificationEmail', () => {
    it('should return identical generic response for missing, verified, and unverified emails and only send email for unverified', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(null);
      const missingRes = await service.resendVerificationEmail('missing@devflow.com');

      prismaMock.user.findUnique.mockResolvedValueOnce({
        id: 'u-ver',
        email: 'verified@devflow.com',
        isVerified: true,
      });
      const verifiedRes = await service.resendVerificationEmail('verified@devflow.com');

      prismaMock.user.findUnique.mockResolvedValueOnce({
        id: 'u-unver',
        email: 'unverified@devflow.com',
        isVerified: false,
      });
      prismaMock.user.update.mockResolvedValue({});
      mailServiceMock.sendVerificationEmail.mockResolvedValue(undefined);
      const unverifiedRes = await service.resendVerificationEmail('UNVERIFIED@devflow.com');

      expect(missingRes).toEqual(verifiedRes);
      expect(verifiedRes).toEqual(unverifiedRes);
      expect(prismaMock.user.update).toHaveBeenCalledTimes(1);
      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'u-unver' },
        data: {
          verificationToken: expect.any(String),
          verificationTokenExpires: expect.any(Date),
        },
      });
      expect(mailServiceMock.sendVerificationEmail).toHaveBeenCalledTimes(1);
      expect(mailServiceMock.sendVerificationEmail).toHaveBeenCalledWith(
        'unverified@devflow.com',
        expect.any(String),
      );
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
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      );
      expect((out as any).access_token).toBeUndefined();
      expect(out.user.id).toBe('u1');
    });
  });

  describe('getMe', () => {
    it('should return safe user data without isVerified when user exists and is verified', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'dev@devflow.com',
        name: 'Dev',
        username: 'dev',
        avatarUrl: null,
        bannerUrl: null,
        bio: null,
        location: null,
        socialLinks: null,
        interestTags: ['ts'],
        onboardingCompleted: true,
        isVerified: true,
      });

      const me = await service.getMe('u1');

      expect(me).toEqual(expect.objectContaining({ id: 'u1', username: 'dev', onboardingCompleted: true }));
      expect((me as any).isVerified).toBeUndefined();
    });

    it('should throw UnauthorizedException when user is missing or not verified', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(null);
      await expect(service.getMe('u-missing')).rejects.toThrow(UnauthorizedException);

      prismaMock.user.findUnique.mockResolvedValueOnce({ id: 'u2', isVerified: false });
      await expect(service.getMe('u2')).rejects.toThrow(UnauthorizedException);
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
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      );
    });
  });

  describe('signOutAll', () => {
    it('should delete all user sessions and clear cookie', async () => {
      prismaMock.session.deleteMany.mockResolvedValue({ count: 3 });
      const res = { clearCookie: jest.fn() } as any;

      const out = await service.signOutAll('u1', res);

      expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'u1' },
      });
      expect(res.clearCookie).toHaveBeenCalledWith(
        'access_token',
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      );
      expect(out.message).toContain('sessões');
    });
  });
});
