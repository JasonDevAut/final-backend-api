import { FiltrosReservas, NuevaReservaDatos, Reserva } from './reserva';

/** Puerto de persistencia de reservas. */
export interface IReservasRepository {
  /** Registra la reserva aplicando las reglas de la base de datos. Devuelve su identificador. */
  registrar(datos: NuevaReservaDatos): Promise<number>;
  buscarPorId(id: number): Promise<Reserva | null>;
  listarPorUsuario(usuarioId: number): Promise<Reserva[]>;
  listar(filtros: FiltrosReservas): Promise<Reserva[]>;
  /** Marca la reserva como cancelada. Devuelve false si ya no estaba activa. */
  cancelar(id: number, canceladaEn: Date): Promise<boolean>;
}

export const RESERVAS_REPOSITORY = 'RESERVAS_REPOSITORY';
