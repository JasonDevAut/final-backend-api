import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CacheModule } from '../../infrastructure/cache/cache.module';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { ZONA_HORARIA } from '../../shared/time/zona-horaria.util';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { ReservasService } from './application/reservas.service';
import { RESERVAS_REPOSITORY } from './domain/reservas.repository';
import { ReservasController } from './presentation/reservas.controller';
import { SqlReservasRepository } from './infrastructure/sql-reservas.repository';

@Module({
  imports: [DatabaseModule, CacheModule, UsuariosModule],
  controllers: [ReservasController],
  providers: [
    ReservasService,
    { provide: RESERVAS_REPOSITORY, useClass: SqlReservasRepository },
    {
      provide: ZONA_HORARIA,
      inject: [ConfigService],
      useFactory: (config: ConfigService): string => config.getOrThrow<string>('ZONA_HORARIA'),
    },
  ],
})
export class ReservasModule {}
