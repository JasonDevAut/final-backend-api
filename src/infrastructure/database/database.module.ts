import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql';
import { SQL_CIERRE, SQL_POOL } from './database.constants';

/**
 * Crea el pool de SQL Server con un factory provider.
 * La conexión se establece al arrancar: si falla, la aplicación no inicia.
 */
@Module({
  providers: [
    {
      provide: SQL_POOL,
      inject: [ConfigService],
      useFactory: async (config: ConfigService): Promise<sql.ConnectionPool> => {
        const pool = new sql.ConnectionPool({
          server: config.getOrThrow<string>('SQL_SERVER_HOST'),
          port: config.getOrThrow<number>('SQL_SERVER_PORT'),
          database: config.getOrThrow<string>('SQL_SERVER_DATABASE'),
          user: config.getOrThrow<string>('SQL_SERVER_USER'),
          password: config.getOrThrow<string>('SQL_SERVER_PASSWORD'),
          options: {
            encrypt: true,
            trustServerCertificate:
              config.get<string>('SQL_SERVER_TRUST_SERVER_CERTIFICATE') === 'true',
          },
          pool: {
            max: 10,
            min: 0,
            idleTimeoutMillis: 30000,
          },
        });

        return pool.connect();
      },
    },
    {
      provide: SQL_CIERRE,
      inject: [SQL_POOL],
      useFactory: (pool: sql.ConnectionPool) => ({
        onModuleDestroy: async (): Promise<void> => {
          await pool.close();
        },
      }),
    },
  ],
  exports: [SQL_POOL],
})
export class DatabaseModule {}
