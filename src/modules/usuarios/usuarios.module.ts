import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { UsuariosController } from './presentation/usuarios.controller';
import { UsuariosService } from './application/usuarios.service';
import { USUARIOS_REPOSITORY } from './domain/usuario';
import { SqlUsuariosRepository } from './infrastructure/sql-usuarios.repository';

@Module({
  imports: [DatabaseModule],
  controllers: [UsuariosController],
  providers: [
    UsuariosService,
    { provide: USUARIOS_REPOSITORY, useClass: SqlUsuariosRepository },
  ],
  exports: [UsuariosService],
})
export class UsuariosModule {}
