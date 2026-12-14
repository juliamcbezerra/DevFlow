import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message = 'Erro interno ao processar operação no banco de dados.';

    switch (exception.code) {
      case 'P2002':
        status = HttpStatus.CONFLICT;
        error = 'Conflict';
        message = 'Registro duplicado: um valor único já está em uso.';
        break;
      case 'P2025':
        status = HttpStatus.NOT_FOUND;
        error = 'Not Found';
        message = 'Registro não encontrado.';
        break;
      case 'P2003':
      case 'P2014':
        status = HttpStatus.BAD_REQUEST;
        error = 'Bad Request';
        message = 'Referência inválida ou violação de integridade relacional.';
        break;
      default:
        this.logger.error(`Erro Prisma não mapeado (${exception.code}): ${exception.message}`);
        break;
    }

    response.status(status).json({
      statusCode: status,
      error,
      message,
    });
  }
}
