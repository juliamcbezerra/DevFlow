import { IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Role } from '@prisma/client';

export class InviteUserDto {
  @IsString()
  @IsNotEmpty()
  username: string;

  @IsEnum(Role)
  @IsIn([Role.ADMIN, Role.MEMBER], {
    message: 'Cargo inválido. Apenas ADMIN ou MEMBER podem ser convidados.',
  })
  role: Role;
}

export class AcceptInviteDto {
  @IsOptional()
  @IsUUID()
  notificationId?: string;
}
