import { Module } from '@nestjs/common';
import { CacheModule } from '../../infrastructure/cache/cache.module';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { SalasService } from './application/salas.service';
import { SALAS_REPOSITORY } from './domain/salas.repository';
import { SalasController } from './presentation/salas.controller';
import { SqlSalasRepository } from './infrastructure/sql-salas.repository';

@Module({
  imports: [DatabaseModule, CacheModule],
  controllers: [SalasController],
  providers: [
    SalasService,
    { provide: SALAS_REPOSITORY, useClass: SqlSalasRepository },
  ],
  exports: [SalasService],
})
export class SalasModule {}
