import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../../auth/presentation/decorators';
import { ROLE_ADMIN, UsuarioAutenticado } from '../../auth/domain/auth.types';
import {
  ActualizarSalaDto,
  ConsultarSalasQueryDto,
  CrearSalaDto,
  DisponibilidadQueryDto,
} from './dto/salas.dto';
import { SalasService } from '../application/salas.service';

@Controller('salas')
export class SalasController {
  constructor(private readonly salasService: SalasService) {}

  @Post()
  @Roles(ROLE_ADMIN)
  crear(@Body() dto: CrearSalaDto) {
    return this.salasService.crear(dto);
  }

  @Get()
  listar(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query() query: ConsultarSalasQueryDto,
  ) {
    const esAdmin = usuario.roles.includes(ROLE_ADMIN);
    return this.salasService.listar(esAdmin, query.incluirInactivas ?? false);
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.salasService.obtener(id);
  }

  @Patch(':id')
  @Roles(ROLE_ADMIN)
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarSalaDto,
  ) {
    return this.salasService.actualizar(id, dto);
  }

  @Delete(':id')
  @Roles(ROLE_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  desactivar(@Param('id', ParseIntPipe) id: number) {
    return this.salasService.desactivar(id);
  }

  @Get(':id/disponibilidad')
  disponibilidad(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: DisponibilidadQueryDto,
  ) {
    return this.salasService.disponibilidad(id, query.fecha);
  }
}
