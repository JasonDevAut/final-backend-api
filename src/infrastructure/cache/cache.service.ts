import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { CachePort } from '../../shared/cache/cache.port';
import { REDIS_CLIENT } from '../redis/redis.constants';

/**
 * Adaptador de Redis para el puerto de caché.
 * Cualquier fallo se registra como advertencia y se devuelve un valor neutro:
 * la API sigue funcionando con SQL Server.
 */
@Injectable()
export class RedisCacheService implements CachePort {
  private readonly logger = new Logger('Cache');

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async leer<T>(clave: string): Promise<T | null> {
    try {
      const valor = await this.redis.get(clave);
      return valor === null ? null : (JSON.parse(valor) as T);
    } catch (error: unknown) {
      this.advertir('lectura', clave, error);
      return null;
    }
  }

  async guardar(clave: string, valor: unknown, ttlSegundos: number): Promise<void> {
    try {
      await this.redis.set(clave, JSON.stringify(valor), 'EX', ttlSegundos);
    } catch (error: unknown) {
      this.advertir('escritura', clave, error);
    }
  }

  async invalidar(clave: string): Promise<void> {
    try {
      await this.redis.del(clave);
    } catch (error: unknown) {
      this.advertir('invalidación', clave, error);
    }
  }

  private advertir(operacion: string, clave: string, error: unknown): void {
    const motivo = error instanceof Error ? error.message : String(error);
    this.logger.warn(`Caché sin disponibilidad (${operacion} de ${clave}): ${motivo}`);
  }
}
