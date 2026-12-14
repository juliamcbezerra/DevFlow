// server/src/auth/dto/create-user.dto.ts
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  MaxLength,
  IsOptional,
  IsUrl,
  IsDateString, 
  IsBoolean,
  Matches,
  Length,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'; 

export interface UserDto {
  id: string;
  email: string;
  name: string | null;
  password: string;
  createdAt: Date;
  profilePic: string | null;
}

export class CreateUserDto {
  @ApiProperty({
    description: 'Email do usuário (deve ser único)',
    example: 'millena@devflow.com',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    description: 'Nome completo do usuário',
    example: 'Millena UI Lead',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    description: 'Nome de usuário único (slug). Se não enviado, será gerado automaticamente.',
    example: 'millena_dev',
    required: false, 
  })
  @IsOptional() 
  @IsString()
  @Matches(/^[a-zA-Z0-9_.-]{3,30}$/, {
    message: 'Username deve ter entre 3 e 30 caracteres (letras, números, _, . ou -)',
  })
  username?: string;

  @ApiProperty({
    description: 'Senha segura (mínimo 8 caracteres)',
    example: 'senhaSegura123!',
    minLength: 8,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'A senha deve ter pelo menos 8 caracteres' })
  @MaxLength(72, { message: 'A senha deve ter no máximo 72 caracteres' })
  password: string;

  @ApiPropertyOptional({
    description: 'URL da foto de perfil (retornada pelo endpoint de upload)',
    example: 'https://meu-bucket-s3.amazonaws.com/avatar-123.jpg',
  })
  @IsOptional()
  @IsString()
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'A foto de perfil deve ser uma URL válida' },
  )
  profilePic?: string;
  
  @ApiProperty({ example: '2000-12-25', description: 'Data de nascimento (YYYY-MM-DD)' })
  @IsDateString() 
  @IsNotEmpty()
  birthDate: string;
}

export class SessionDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  userId: string;
}

export class LoginSessionDto {
  @ApiProperty({
    description: 'Email ou Nome de usuário',
    example: 'lucas@devflow.com ou lucas_dev',
  })
  @IsString()
  @IsNotEmpty()
  login: string;

  @ApiProperty({
    description: 'Senha do usuário',
    example: '12345678',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'A senha possui pelo menos 8 caracteres' })
  @MaxLength(72, { message: 'A senha deve ter no máximo 72 caracteres' })
  password: string;

  @ApiProperty({ description: 'Manter conectado por 30 dias', required: false })
  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

export class VerifyEmailDto {
  @ApiProperty({ description: 'Token de verificação enviado por e-mail' })
  @IsString()
  @IsNotEmpty()
  token: string;
}

export class ResendVerificationDto {
  @ApiProperty({ description: 'E-mail da conta não verificada', example: 'dev@devflow.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ description: 'E-mail da conta para recuperação', example: 'dev@devflow.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'E-mail da conta', example: 'dev@devflow.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ description: 'Código OTP de 6 dígitos', example: '123456' })
  @IsString()
  @Length(6, 6, { message: 'O código deve ter 6 dígitos' })
  code: string;

  @ApiProperty({ description: 'Nova senha (mínimo 8 caracteres)', minLength: 8 })
  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'A senha deve ter pelo menos 8 caracteres' })
  @MaxLength(72, { message: 'A senha deve ter no máximo 72 caracteres' })
  newPassword: string;
}