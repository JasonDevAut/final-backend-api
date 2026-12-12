import { INestApplication, ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from './infrastructure/http/http-exception.filter';

/** Configuración común de la aplicación: prefijo /api, validación global y formato de errores. */
export function configurarApp(app: INestApplication): void {
  app.setGlobalPrefix('api', { exclude: ['health'] });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());
}
