import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/**
 * Registra cada petición con método, ruta, código de estado y duración en ms.
 * Nivel: 5xx como error, 4xx como warn, el resto como log.
 */
@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    const inicio = Date.now();
    const { method, originalUrl } = req;

    res.on('finish', () => {
      const duracion = Date.now() - inicio;
      const mensaje = `${method} ${originalUrl} ${res.statusCode} ${duracion}ms`;

      if (res.statusCode >= 500) {
        this.logger.error(mensaje);
      } else if (res.statusCode >= 400) {
        this.logger.warn(mensaje);
      } else {
        this.logger.log(mensaje);
      }
    });

    next();
  }
}
