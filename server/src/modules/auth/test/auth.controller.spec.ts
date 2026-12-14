import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from '../auth.controller';
import { AuthService } from '../auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  const authServiceMock = {
    signUp: jest.fn(),
    signIn: jest.fn(),
    signOut: jest.fn(),
    verifyEmail: jest.fn(),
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
});
