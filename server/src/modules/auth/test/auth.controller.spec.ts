import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from '../auth.controller';
import { AuthService } from '../auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  const authServiceMock = {
    signUp: jest.fn(),
    signIn: jest.fn(),
    getMe: jest.fn(),
    signOut: jest.fn(),
    signOutAll: jest.fn(),
    verifyEmail: jest.fn(),
    resendVerificationEmail: jest.fn(),
    requestPasswordChange: jest.fn(),
    confirmPasswordChange: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authServiceMock }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('verifyEmail should delegate token from DTO to AuthService', async () => {
    authServiceMock.verifyEmail.mockResolvedValue({ message: 'ok' });
    const res = await controller.verifyEmail({ token: 'abc-token' });
    expect(authServiceMock.verifyEmail).toHaveBeenCalledWith('abc-token');
    expect(res).toEqual({ message: 'ok' });
  });

  it('signOut should delegate req and res to AuthService', async () => {
    authServiceMock.signOut.mockResolvedValue({ message: 'Logout realizado com sucesso.' });
    const req = { cookies: { access_token: 'tok' } } as any;
    const res = { clearCookie: jest.fn() } as any;
    const result = await controller.signOut(req, res);
    expect(authServiceMock.signOut).toHaveBeenCalledWith(req, res);
    expect(result).toEqual({ message: 'Logout realizado com sucesso.' });
  });

  it('getMe should delegate user id from req.user to AuthService', async () => {
    const me = { id: 'u1', username: 'dev' };
    authServiceMock.getMe.mockResolvedValue(me);
    const req = { user: { id: 'u1' } } as any;
    const result = await controller.getMe(req);
    expect(authServiceMock.getMe).toHaveBeenCalledWith('u1');
    expect(result).toEqual(me);
  });

  it('signOutAll should delegate user id and res to AuthService', async () => {
    authServiceMock.signOutAll.mockResolvedValue({ message: 'Todas as sessões foram encerradas com sucesso.' });
    const req = { user: { id: 'u1' } } as any;
    const res = { clearCookie: jest.fn() } as any;
    const result = await controller.signOutAll(req, res);
    expect(authServiceMock.signOutAll).toHaveBeenCalledWith('u1', res);
    expect(result.message).toContain('sessões');
  });

  it('resendVerification should delegate email from DTO to AuthService', async () => {
    authServiceMock.resendVerificationEmail.mockResolvedValue({ message: 'ok' });
    const result = await controller.resendVerification({ email: 'dev@devflow.com' });
    expect(authServiceMock.resendVerificationEmail).toHaveBeenCalledWith('dev@devflow.com');
    expect(result).toEqual({ message: 'ok' });
  });
});
