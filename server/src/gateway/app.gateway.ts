import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayInit,
} from '@nestjs/websockets';
import { ConfigService } from '@nestjs/config';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ChatService } from '../modules/chat/chat.service';
import { PrismaService } from '../prisma/prisma.service';
import { Inject, Logger, forwardRef } from '@nestjs/common';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
      : false,
    credentials: true,
  },
  transports: ['websocket'],
})
export class AppGateway implements OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(AppGateway.name);

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private prisma: PrismaService,
    @Inject(forwardRef(() => ChatService))
    private chatService: ChatService,
  ) {}

  afterInit() {
    this.logger.log('WebSocket Gateway iniciado');
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    const headerAuth = client.handshake.headers?.authorization;
    const rawCookie = client.handshake.headers?.cookie;

    let token = authToken || headerAuth;

    if (!token && typeof rawCookie === 'string') {
      const match = rawCookie
        .split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith('access_token='));
      if (match) {
        token = decodeURIComponent(match.slice('access_token='.length));
      }
    }

    if (!token) return null;
    const clean = token.toString().replace(/^Bearer\s+/i, '').replace(/['"]+/g, '').trim();
    return clean || null;
  }

  private async authenticateSocket(client: Socket): Promise<string | null> {
    try {
      const cleanToken = this.extractToken(client);
      if (!cleanToken) return null;

      const secret = this.configService.getOrThrow<string>('JWT_SECRET');
      const payload = this.jwtService.verify<{ sub?: string }>(cleanToken, { secret });
      if (!payload?.sub || typeof payload.sub !== 'string') return null;

      const session = await this.prisma.session.findUnique({
        where: { sessionToken: cleanToken },
        select: {
          userId: true,
          expires: true,
          user: { select: { isVerified: true } },
        },
      });

      if (
        !session ||
        session.userId !== payload.sub ||
        session.expires <= new Date() ||
        !session.user?.isVerified
      ) {
        return null;
      }

      return payload.sub;
    } catch {
      return null;
    }
  }

  async handleConnection(client: Socket) {
    const userId = await this.authenticateSocket(client);
    if (!userId) {
      client.disconnect();
      return;
    }

    client.data.userId = userId;
    await client.join(`user_${userId}`);
  }

  handleDisconnect(client: Socket) {
    delete client.data.userId;
  }

  @SubscribeMessage('sendMessage')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { receiverId?: string; content?: string },
  ) {
    let senderId: string | undefined = client.data.userId;

    if (!senderId) {
      const authenticatedId = await this.authenticateSocket(client);
      if (!authenticatedId) {
        client.disconnect();
        return;
      }
      senderId = authenticatedId;
      client.data.userId = senderId;
      await client.join(`user_${senderId}`);
    }

    if (
      !payload ||
      typeof payload.receiverId !== 'string' ||
      !payload.receiverId.trim() ||
      payload.receiverId === senderId ||
      typeof payload.content !== 'string'
    ) {
      return;
    }

    const trimmedContent = payload.content.trim();
    if (!trimmedContent || trimmedContent.length > 4000) {
      return;
    }

    try {
      const savedMessage = await this.chatService.saveMessage(
        senderId,
        payload.receiverId,
        trimmedContent,
      );

      this.server.to(`user_${payload.receiverId}`).emit('receiveMessage', savedMessage);
      client.emit('receiveMessage', savedMessage);
    } catch (error) {
      this.logger.error('Erro ao enviar mensagem no Chat', error);
    }
  }
}