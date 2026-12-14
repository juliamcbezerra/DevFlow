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

  async findAll(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        triggerUser: { select: { name: true, avatarUrl: true, username: true } },
        project: { select: { id: true, name: true, slug: true } },
      }
    });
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