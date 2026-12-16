import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../../auth/presentation/decorators';
import { ROLE_ADMIN, UsuarioAutenticado } from '../../auth/domain/auth.types';
import { UsuariosService } from '../../usuarios/application/usuarios.service';
import { ConsultarReservasQueryDto, CrearReservaDto } from './dto/reservas.dto';
import { ReservasService } from '../application/reservas.service';

@Controller('reservas')
export class ReservasController {
  constructor(
    private readonly reservasService: ReservasService,
    private readonly usuariosService: UsuariosService,
  ) {}

  @Post()
  async crear(
    @CurrentUser() identidad: UsuarioAutenticado,
    @Body() dto: CrearReservaDto,
  ) {
    const usuario = await this.usuariosService.obtenerOCrear(identidad);
    return this.reservasService.crear(dto, usuario);
  }

  /** Declarada antes de ':id' para que 'mias' no se interprete como identificador. */
  @Get('mias')
  async misReservas(@CurrentUser() identidad: UsuarioAutenticado) {
    const usuario = await this.usuariosService.obtenerOCrear(identidad);
    return this.reservasService.listarMias(usuario);
  }

  @Get()
  @Roles(ROLE_ADMIN)
  listar(@Query() query: ConsultarReservasQueryDto) {
    return this.reservasService.listar(query);
  }

  @Get(':id')
  async obtener(
    @CurrentUser() identidad: UsuarioAutenticado,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const usuario = await this.usuariosService.obtenerOCrear(identidad);
    return this.reservasService.obtener(id, usuario, this.esAdmin(identidad));
  }

  @Patch(':id/cancelar')
  async cancelar(
    @CurrentUser() identidad: UsuarioAutenticado,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const usuario = await this.usuariosService.obtenerOCrear(identidad);
    return this.reservasService.cancelar(id, usuario, this.esAdmin(identidad));
  }

  private esAdmin(identidad: UsuarioAutenticado): boolean {
    return identidad.roles.includes(ROLE_ADMIN);
  }
}
