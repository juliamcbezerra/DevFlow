import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaExceptionFilter } from './prisma-exception.filter';

describe('PrismaExceptionFilter', () => {
  let filter: PrismaExceptionFilter;

  const createHost = () => {
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
      }),
    } as any;
    return { host, status, json };
  };

  const makePrismaError = (code: string) =>
    new Prisma.PrismaClientKnownRequestError(`Error ${code}`, {
      code,
      clientVersion: '6.19.0',
    });

  beforeEach(() => {
    filter = new PrismaExceptionFilter();
  });

  it('should map P2002 to 409 Conflict', () => {
    const { host, status, json } = createHost();
    filter.catch(makePrismaError('P2002'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 409, error: 'Conflict' }));
  });

  it('should map P2025 to 404 Not Found', () => {
    const { host, status, json } = createHost();
    filter.catch(makePrismaError('P2025'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404, error: 'Not Found' }));
  });

  it('should map P2003 to 400 Bad Request', () => {
    const { host, status, json } = createHost();
    filter.catch(makePrismaError('P2003'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400, error: 'Bad Request' }));
  });

  it('should map unknown codes to 500 Internal Server Error', () => {
    const { host, status, json } = createHost();
    filter.catch(makePrismaError('P9999'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 500, error: 'Internal Server Error' }),
    );
  });
});
