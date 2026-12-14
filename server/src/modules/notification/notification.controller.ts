import { Controller, Get, Patch, Delete, Param, ParseUUIDPipe, UseGuards, Req, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { JwtGuard } from '../jwt/jwt.guard';
import { NotificationService } from './notification.service';

@UseGuards(JwtGuard)
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  async findAll(
    @Req() req: any,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const { items, nextCursor } = await this.notificationService.findAll(req.user.id, { cursor, limit });
    if (nextCursor && res) res.setHeader('X-Next-Cursor', nextCursor);
    return items;
  }

  @Patch('read') // Marca TODAS como lidas
  markAllRead(@Req() req: any) {
    return this.notificationService.markAsRead(req.user.id);
  }

  @Patch(':id/read') // Marca UMA como lida
  markOneRead(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.notificationService.markOneAsRead(req.user.id, id);
  }

  @Delete(':id') // Exclui UMA
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.notificationService.remove(req.user.id, id);
  }
}