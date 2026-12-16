import { Controller, Get } from '@nestjs/common';
import { CurrentUser, Roles } from '../../auth/presentation/decorators';
import { ROLE_ADMIN, UsuarioAutenticado } from '../../auth/domain/auth.types';
import { UsuariosService } from '../application/usuarios.service';

@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Get('me')
  perfil(@CurrentUser() identidad: UsuarioAutenticado) {
    return this.usuariosService.obtenerOCrear(identidad);
  }

  @Get()
  @Roles(ROLE_ADMIN)
  listar() {
    return this.usuariosService.listar();
  }
}
