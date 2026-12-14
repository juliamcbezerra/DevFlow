// server/src/modules/project/dto/create-project.dto.ts
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

const emptyStringToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class CreateProjectDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  slug: string;

  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description?: string;
  
  @ApiProperty({
    description: 'URL do banner do projeto',
    example: 'https://meu-bucket-s3.amazonaws.com/banner-123.jpg',
    required: false,
  })
  @Transform(emptyStringToUndefined)
  @IsOptional()
  @IsString()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'A imagem do projeto deve ser uma URL válida' })
  bannerImage?: string;

  @ApiProperty({
    description: 'URL da imagem do projeto',
    example: 'https://meu-bucket-s3.amazonaws.com/project-123.jpg',
    required: false,
  })
  @Transform(emptyStringToUndefined)
  @IsOptional()
  @IsString()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'A imagem do projeto deve ser uma URL válida' })
  projectImage?: string;

  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  @MaxLength(32, { each: true })
  @IsOptional()
  tags?: string[];

  @Transform(emptyStringToUndefined)
  @IsOptional()
  @IsString()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'Avatar do projeto deve ser uma URL válida' })
  avatarUrl?: string;
  
  @Transform(emptyStringToUndefined)
  @IsOptional()
  @IsString()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'Banner do projeto deve ser uma URL válida' })
  bannerUrl?: string;

  @IsOptional()
  @IsObject()
  socialLinks?: {
    github?: string;
    discord?: string;
    website?: string;
  };

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}