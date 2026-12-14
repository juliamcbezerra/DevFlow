// server/src/modules/auth/jwt/jwt.strategy.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private prisma: PrismaService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => {
          return req?.cookies?.access_token || null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: { sub?: string; email?: string }) {
    if (!payload?.sub || typeof payload.sub !== 'string') {
      throw new UnauthorizedException('Token inválido');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, isVerified: true },
    });

    if (!user || !user.isVerified) {
      throw new UnauthorizedException('Utilizador não encontrado ou não verificado');
    }

    const accessToken = req.cookies?.access_token;
    if (!accessToken || typeof accessToken !== 'string') {
      throw new UnauthorizedException('Sessão ausente');
    }

    const session = await this.prisma.session.findUnique({
      where: {
        sessionToken: accessToken,
      },
    });

    if (!session || session.userId !== user.id) {
      throw new UnauthorizedException('Sessão inválida ou expirada');
    }

    if (session.expires <= new Date()) {
      await this.prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      throw new UnauthorizedException('Sessão expirada');
    }

    return { id: user.id, email: user.email, sub: user.id };
  }
}