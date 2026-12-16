import { CambiosSala, IntervaloOcupado, NuevaSala, Sala } from './sala';

/** Puerto de persistencia de salas y de la consulta de disponibilidad. */
export interface ISalasRepository {
  listar(incluirInactivas: boolean): Promise<Sala[]>;
  buscarPorId(id: number): Promise<Sala | null>;
  crear(datos: NuevaSala): Promise<Sala>;
  actualizar(id: number, cambios: CambiosSala): Promise<Sala>;
  desactivar(id: number): Promise<void>;
  listarOcupados(salaId: number, inicioDia: Date, finDia: Date): Promise<IntervaloOcupado[]>;
}

export const SALAS_REPOSITORY = 'SALAS_REPOSITORY';
