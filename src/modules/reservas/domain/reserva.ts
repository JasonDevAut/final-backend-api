export type EstadoReserva = 'Activa' | 'Cancelada';

/** Reserva con fechas en hora local del coworking, 'YYYY-MM-DDTHH:mm:ss'. */
export interface Reserva {
  id: number;
  salaId: number;
  usuarioId: number;
  fechaInicio: string;
  fechaFin: string;
  proposito: string | null;
  estado: EstadoReserva;
  creadoEn: string;
  canceladaEn: string | null;
}

export interface NuevaReservaDatos {
  salaId: number;
  usuarioId: number;
  inicio: Date;
  fin: Date;
  proposito: string | null;
}

export interface FiltrosReservas {
  salaId?: number;
  desde?: Date;
  hastaExclusivo?: Date;
}
