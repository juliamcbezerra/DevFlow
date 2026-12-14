import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService) {}

  // 1. Salvar Mensagem (Chamado pelo Gateway)
  async saveMessage(senderId: string, receiverId: string, content: string) {
    if (senderId === receiverId) {
      throw new BadRequestException('Não é possível enviar mensagem para si mesmo.');
    }

    const cleanContent = content?.trim();
    if (!cleanContent || cleanContent.length > 4000) {
      throw new BadRequestException('Mensagem inválida.');
    }

    const receiver = await this.prisma.user.findUnique({
      where: { id: receiverId },
      select: { id: true },
    });
    if (!receiver) {
      throw new NotFoundException('Destinatário não encontrado.');
    }

    return this.prisma.message.create({
      data: { senderId, receiverId, content: cleanContent },
      include: {
        sender: { select: { id: true, name: true, username: true, avatarUrl: true } },
      },
    });
  }

  // 2. Listar Conversas (Última mensagem por contato via DISTINCT ON)
  async getConversations(userId: string) {
    const rows = await this.prisma.$queryRaw<
      Array<{
        otherId: string;
        otherName: string;
        otherUsername: string;
        otherAvatarUrl: string | null;
        lastMessage: string;
        date: Date;
        read: boolean;
        senderId: string;
      }>
    >`
      SELECT
        sub."otherId",
        u.name AS "otherName",
        u.username AS "otherUsername",
        u."avatarUrl" AS "otherAvatarUrl",
        sub.content AS "lastMessage",
        sub."createdAt" AS "date",
        sub.read AS "read",
        sub."senderId" AS "senderId"
      FROM (
        SELECT DISTINCT ON (
          CASE WHEN m."senderId" = ${userId} THEN m."receiverId" ELSE m."senderId" END
        )
          CASE WHEN m."senderId" = ${userId} THEN m."receiverId" ELSE m."senderId" END AS "otherId",
          m.content,
          m."createdAt",
          m.read,
          m."senderId"
        FROM "Message" m
        WHERE m."senderId" = ${userId} OR m."receiverId" = ${userId}
        ORDER BY
          CASE WHEN m."senderId" = ${userId} THEN m."receiverId" ELSE m."senderId" END,
          m."createdAt" DESC
      ) sub
      JOIN "User" u ON u.id = sub."otherId"
      ORDER BY sub."createdAt" DESC
      LIMIT 50;
    `;

    return rows.map((row) => ({
      user: {
        id: row.otherId,
        name: row.otherName,
        username: row.otherUsername,
        avatarUrl: row.otherAvatarUrl ?? undefined,
      },
      lastMessage: row.lastMessage,
      date: row.date,
      read: row.senderId === userId ? true : row.read,
    }));
  }

  // 3. Pegar Histórico com um Usuário Específico e marcar recebidas como lidas
  async getMessages(userId: string, otherUserId: string, limit = 100) {
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);

    await this.prisma.message.updateMany({
      where: { senderId: otherUserId, receiverId: userId, read: false },
      data: { read: true },
    });

    const messages = await this.prisma.message.findMany({
      where: {
        OR: [
          { senderId: userId, receiverId: otherUserId },
          { senderId: otherUserId, receiverId: userId },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    return messages.reverse();
  }

  async markConversationRead(userId: string, otherUserId: string) {
    await this.prisma.message.updateMany({
      where: { senderId: otherUserId, receiverId: userId, read: false },
      data: { read: true },
    });
    return { success: true };
  }
}