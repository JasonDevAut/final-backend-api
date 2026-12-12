import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ErrorDeNegocio } from '../../shared/errors/error-de-negocio';

/**
 * Formato uniforme de error: { statusCode, message, timestamp }.
 * Los errores no controlados responden 500 sin exponer detalles internos.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Error interno del servidor';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      message = this.extraerMensaje(exception);
    } else if (exception instanceof ErrorDeNegocio) {
      statusCode = exception.statusCode;
      message = exception.message;
    } else {
      this.logger.error(
        `Error no controlado en ${request.method} ${request.originalUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(statusCode).json({
      statusCode,
      message,
      timestamp: new Date().toISOString(),
    });
  }

  private extraerMensaje(exception: HttpException): string | string[] {
    const cuerpo = exception.getResponse();

    if (typeof cuerpo === 'string') {
      return cuerpo;
    }

    if (typeof cuerpo === 'object' && cuerpo !== null && 'message' in cuerpo) {
      const mensaje = (cuerpo as { message: unknown }).message;
      if (typeof mensaje === 'string' || Array.isArray(mensaje)) {
        return mensaje as string | string[];
      }
    }

    return exception.message;
  }
}
