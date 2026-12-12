import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_CIERRE, REDIS_CLIENT } from './redis.constants';

/**
 * Crea el cliente de Redis con un factory provider.
 * No espera a la conexión ni falla al arrancar: si Redis no está disponible,
 * los comandos fallan rápido (sin cola offline) y la capa de caché sigue con SQL Server.
 */
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Redis => {
        const logger = new Logger('Redis');
        const client = new Redis(config.getOrThrow<string>('REDIS_URL'), {
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
        });

        client.on('error', (error: Error) => {
          logger.warn(`Redis no disponible: ${error.message}`);
        });

        return client;
      },
    },
    {
      provide: REDIS_CIERRE,
      inject: [REDIS_CLIENT],
      useFactory: (client: Redis) => ({
        onModuleDestroy: async (): Promise<void> => {
          await client.quit().catch(() => client.disconnect());
        },
      }),
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
