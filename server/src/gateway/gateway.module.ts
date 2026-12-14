import { forwardRef, Module } from '@nestjs/common';
import { AppGateway } from './app.gateway';
import { AuthModule } from '../modules/auth/auth.module';
import { ChatModule } from 'src/modules/chat/chat.module';
import { PrismaModule } from 'src/prisma/prisma.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    forwardRef(() => ChatModule),
  ],
  providers: [AppGateway],
  exports: [AppGateway], 
})
export class GatewayModule {}