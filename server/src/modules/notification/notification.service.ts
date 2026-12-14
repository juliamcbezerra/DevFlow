import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AppGateway } from '../../gateway/app.gateway';
import { NotificationType, Role } from '@prisma/client';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private prisma: PrismaService,
    private appGateway: AppGateway
  ) {}

  async createAndSend(
    userId: string, 
    content: string, 
    type: NotificationType,
    triggerUserId?: string,
    projectId?: string,    
    inviteRole?: Role,
    postId?: string,
  ) {
    // 1. Salva no Banco
    const notification = await this.prisma.notification.create({
      data: { 
        userId, 
        content, 
        type, 
        triggerUserId,
        projectId,
        inviteRole,
        postId,
      },
      include: { 
          triggerUser: { select: { name: true, avatarUrl: true, username: true } },
          project: { select: { id: true, name: true, slug: true } } 
      }
    });

    // 2. Envia via Socket (falha de WS não deve derrubar a operação principal)
    try {
      this.appGateway.server?.to(`user_${userId}`).emit('notification', notification);
    } catch (error) {
      this.logger.warn(`Falha ao emitir notificação WS para user_${userId}`, error as Error);
    }

    return notification;
  }

  async findAll(userId: string, options?: { cursor?: string; limit?: number | string }) {
    const safeLimit = Math.min(Math.max(Number(options?.limit) || 20, 1), 50);

    const rows = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: safeLimit + 1,
      ...(options?.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
      include: {
        triggerUser: { select: { name: true, avatarUrl: true, username: true } },
        project: { select: { id: true, name: true, slug: true } },
      }
    });

    const hasMore = rows.length > safeLimit;
    const items = hasMore ? rows.slice(0, safeLimit) : rows;
    const nextCursor = hasMore ? items[items.length - 1].id : null;

    return { items, nextCursor };
  }

  async markAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true }
    });
    return { success: true };
  }

  async markOneAsRead(userId: string, notificationId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { read: true }
    });
    if (result.count === 0) {
      throw new NotFoundException('Notificação não encontrada');
    }
    return { success: true };
  }

  async remove(userId: string, notificationId: string) {
    const result = await this.prisma.notification.deleteMany({
      where: { id: notificationId, userId }
    });
    if (result.count === 0) {
      throw new NotFoundException('Notificação não encontrada');
    }
    return { success: true };
  }
}