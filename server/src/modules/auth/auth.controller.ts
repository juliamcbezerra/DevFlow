// server/src/auth/auth.controller.ts

import { Controller, Post, Body, Res, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from 'src/modules/auth/auth.service';
import {
  CreateUserDto,
  LoginSessionDto,
  VerifyEmailDto,
  ForgotPasswordDto,
  ResetPasswordDto,
} from 'src/modules/auth/dto/user.dto';
import { JwtGuard } from 'src/modules/jwt/jwt.guard';
import type { Request, Response } from 'express';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('signup')
  async signUp(@Body() dto: CreateUserDto) {
    return this.authService.signUp(dto);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('signin')
  async signIn(@Body() body: LoginSessionDto, @Res({ passthrough: true }) res: Response) {
    return this.authService.signIn(body, res);
  }

  @UseGuards(JwtGuard)
  @Post('logout')
  async signOut(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.authService.signOut(req, res);
  }

  @Post('verify-email')
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  // ⭐ RENOMEADO: Rota para o frontend chamar no modal (ForgotPasswordModal)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  async requestChange(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordChange(dto.email);
  }

  // ⭐ RENOMEADO: Rota para o frontend chamar na tela de redefinição (ResetPasswordPage)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('reset-password')
  async confirmChange(@Body() body: ResetPasswordDto) {
    return this.authService.confirmPasswordChange(body);
  }
}