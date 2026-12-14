import { 
  Injectable, 
  UnauthorizedException, 
  ConflictException, 
  NotFoundException, 
  BadRequestException, 
  ForbiddenException 
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import type { Request, Response } from 'express';
import { CreateUserDto, LoginSessionDto, ResetPasswordDto } from './dto/user.dto';
import { MailService } from '../mail/mail.service';
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

const DUMMY_BCRYPT_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8lR4E2xO7Q6k5z8N1jK0p9L3w5Y6eS';
const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private mailService: MailService,
  ) {}

  private getCookieOptions() {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: '/',
    };
  }

  private hashResetCode(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  private safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  }

  // --- CADASTRO ---
  async signUp(dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();

    // 1. Verificar se email já existe
    const emailExists = await this.prisma.user.findUnique({
      where: { email },
    });

    if (emailExists) throw new ConflictException('Email já está em uso.');

    // 2. Lógica de Username (Blindagem)
    let finalUsername = dto.username?.trim().toLowerCase();

    if (finalUsername) {
      const usernameExists = await this.prisma.user.findUnique({
        where: { username: finalUsername },
      });
      if (usernameExists) throw new ConflictException('Este nome de usuário já está em uso.');
    } else {
      const emailPrefix = email.split('@')[0].replace(/[^a-zA-Z0-9_.-]/g, '');
      finalUsername = `${emailPrefix || 'dev'}_${Date.now()}`;
    }

    // 3. Hash da senha
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // 4. Gera Token de Verificação com expiração (24h)
    const verificationToken = randomUUID();
    const verificationTokenExpires = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

    // 5. Criar usuário (Não verificado e onboarding em false inicialmente)
    try {
      await this.prisma.user.create({
        data: {
          email,
          name: dto.name.trim(),
          password: hashedPassword,
          username: finalUsername, 
          birthDate: new Date(dto.birthDate),
          isVerified: false, 
          verificationToken,
          verificationTokenExpires,
          onboardingCompleted: false,
          avatarUrl: dto.profilePic || `https://ui-avatars.com/api/?name=${encodeURIComponent(dto.name.trim())}&background=random`,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email ou nome de usuário já está em uso.');
      }
      throw error;
    }

    // 6. Envia Email (Com tratamento de erro para não travar o cadastro)
    try {
      await this.mailService.sendVerificationEmail(email, verificationToken);
    } catch (error) {
      console.error("⚠️ Erro ao enviar email de verificação:", error);
    }

    return { message: 'Cadastro realizado. Verifique seu e-mail!' };
  }

  // --- LOGIN ---
  async signIn(dto: LoginSessionDto, res: Response) {
    const login = dto.login.trim().toLowerCase();

    // 1. Buscar usuário por email ou username
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: login, mode: 'insensitive' } },
          { username: { equals: login, mode: 'insensitive' } },
        ],
      },
      select: {
          id: true,
          email: true,
          name: true,
          username: true,
          password: true, 
          avatarUrl: true,
          bannerUrl: true,
          bio: true,
          location: true,
          socialLinks: true,
          interestTags: true,
          isVerified: true,
          onboardingCompleted: true,
      }
    });

    // 2. Validar senha em tempo constante aproximado (evita enumeração por timing)
    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user ? user.password : DUMMY_BCRYPT_HASH,
    );
    if (!user || !isPasswordValid) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    // 3. 🔥 BLOQUEIO DE VERIFICAÇÃO (após validar senha) 🔥
    if (!user.isVerified) {
      throw new ForbiddenException('Por favor, verifique seu e-mail antes de entrar.');
    }

    // 4. Gerar JWT com jti único e TTL alinhado com rememberMe
    const payload = { sub: user.id, email: user.email, jti: randomUUID() };
    const expiresIn = dto.rememberMe ? '30d' : '1d';
    const token = await this.jwtService.signAsync(payload, { expiresIn });

    // 5. Salvar Sessão
    const expiresAt = new Date();
    if (dto.rememberMe) {
      expiresAt.setDate(expiresAt.getDate() + 30);
    } else {
      expiresAt.setDate(expiresAt.getDate() + 1);
    }
    
    await this.prisma.session.create({
      data: {
        sessionToken: token,
        userId: user.id,
        expires: expiresAt,
      },
    });

    // 6. Injetar Cookie
    res.cookie('access_token', token, {
      ...this.getCookieOptions(),
      expires: expiresAt,
    });

    // 7. Retornar apenas dados seguros do Usuário (JWT trafega exclusivamente no cookie HttpOnly)
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        avatarUrl: user.avatarUrl,
        bannerUrl: user.bannerUrl,
        bio: user.bio,
        location: user.location,
        socialLinks: user.socialLinks,
        interestTags: user.interestTags,
        onboardingCompleted: user.onboardingCompleted, 
      },
    };
  }

  // --- SESSÃO ATUAL (/auth/me) ---
  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        username: true,
        avatarUrl: true,
        bannerUrl: true,
        bio: true,
        location: true,
        socialLinks: true,
        interestTags: true,
        onboardingCompleted: true,
        isVerified: true,
      },
    });

    if (!user || !user.isVerified) {
      throw new UnauthorizedException('Usuário não autenticado.');
    }

    const { isVerified: _isVerified, ...safeUser } = user;
    return safeUser;
  }

  // --- LOGOUT ---
  async signOut(req: Request, res: Response) {
    const token = req.cookies?.access_token;
    if (token && typeof token === 'string') {
      await this.prisma.session.deleteMany({
        where: { sessionToken: token },
      });
    }

    res.clearCookie('access_token', this.getCookieOptions());

    return { message: 'Logout realizado com sucesso.' };
  }

  // --- LOGOUT DE TODOS OS DISPOSITIVOS ---
  async signOutAll(userId: string, res: Response) {
    await this.prisma.session.deleteMany({
      where: { userId },
    });

    res.clearCookie('access_token', this.getCookieOptions());

    return { message: 'Todas as sessões foram encerradas com sucesso.' };
  }

  // --- VERIFICAR EMAIL ---
  async verifyEmail(token: string) {
    if (!token || typeof token !== 'string' || !token.trim()) {
      throw new BadRequestException('Token de verificação inválido.');
    }

    const user = await this.prisma.user.findFirst({
      where: { verificationToken: token.trim() },
    });

    if (!user) throw new NotFoundException('Token de verificação inválido ou expirado.');

    if (user.verificationTokenExpires && new Date() > user.verificationTokenExpires) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          verificationToken: null,
          verificationTokenExpires: null,
        },
      });
      throw new BadRequestException('Token de verificação expirado. Solicite um novo link.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { 
        isVerified: true, 
        verificationToken: null,
        verificationTokenExpires: null,
      },
    });

    return { message: 'E-mail verificado com sucesso! Você já pode fazer login.' };
  }

  // --- REENVIAR VERIFICAÇÃO DE E-MAIL ---
  async resendVerificationEmail(rawEmail: string) {
    const email = rawEmail.trim().toLowerCase();
    const genericResponse = {
      message: 'Se o e-mail existir e ainda não estiver verificado, um novo link de confirmação foi enviado.',
    };

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, isVerified: true },
    });

    if (!user || user.isVerified) {
      return genericResponse;
    }

    const verificationToken = randomUUID();
    const verificationTokenExpires = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        verificationToken,
        verificationTokenExpires,
      },
    });

    try {
      await this.mailService.sendVerificationEmail(user.email, verificationToken);
    } catch (error) {
      console.error('⚠️ Erro ao reenviar email de verificação:', error);
    }

    return genericResponse;
  }

  // --- RECUPERAÇÃO DE SENHA (Solicitar Código) ---
  async requestPasswordChange(rawEmail: string) {
    const email = rawEmail.trim().toLowerCase();
    const genericResponse = {
      message: 'Se o e-mail existir, um código de verificação foi enviado.',
    };

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return genericResponse;

    const code = randomInt(100000, 1000000).toString();
    const expires = new Date();
    expires.setMinutes(expires.getMinutes() + 15);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { 
        resetCode: this.hashResetCode(code),
        resetCodeExpires: expires,
      },
    });

    try {
      await this.mailService.sendPasswordResetCode(user.email, code);
    } catch (error) {
      console.error("Erro ao enviar código:", error);
    }

    return genericResponse;
  }

  // --- RECUPERAÇÃO DE SENHA (Confirmar Troca) ---
  async confirmPasswordChange(dto: ResetPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    
    if (!user || !user.resetCode || !user.resetCodeExpires) {
      throw new BadRequestException('Nenhum pedido de troca de senha ativo.');
    }

    if (new Date() > user.resetCodeExpires) {
      throw new BadRequestException('Código expirado. Solicite novamente.');
    }

    const hashedInput = this.hashResetCode(dto.code.trim());
    if (!this.safeEqual(user.resetCode, hashedInput)) {
      throw new BadRequestException('Código incorreto.');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { 
          password: hashedPassword,
          resetCode: null,
          resetCodeExpires: null,
        },
      }),
      this.prisma.session.deleteMany({
        where: { userId: user.id },
      }),
    ]);

    return { message: 'Senha alterada com sucesso!' };
  }
}