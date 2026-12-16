import { ErrorDeNegocio } from '../../../shared/errors/error-de-negocio';
import { fechaDeDia } from '../../../shared/time/zona-horaria.util';

export const DURACION_MINIMA_MINUTOS = 30;
export const DURACION_MAXIMA_MINUTOS = 240;
export const HORA_APERTURA_MINUTOS = 7 * 60; // 07:00
export const HORA_CIERRE_MINUTOS = 22 * 60; // 22:00
export const ANTICIPACION_CANCELACION_MINUTOS = 60;

function minutosDelDia(fecha: Date): number {
  return fecha.getUTCHours() * 60 + fecha.getUTCMinutes();
}

/**
 * Valida el horario de una reserva. Las fechas son horas locales del coworking.
 * Lanza ErrorDeNegocio (400) con el primer motivo incumplido.
 */
export function validarHorarioReserva(inicio: Date, fin: Date, ahora: Date): void {
  if (fin.getTime() <= inicio.getTime()) {
    throw new ErrorDeNegocio(400, 'La fecha de fin debe ser posterior a la de inicio');
  }

  const duracion = (fin.getTime() - inicio.getTime()) / 60_000;
  if (duracion < DURACION_MINIMA_MINUTOS) {
    throw new ErrorDeNegocio(400, 'La duración mínima de una reserva es de 30 minutos');
  }
  if (duracion > DURACION_MAXIMA_MINUTOS) {
    throw new ErrorDeNegocio(400, 'La duración máxima 4 horas por reserva');
  }

  if (fechaDeDia(inicio) !== fechaDeDia(fin)) {
    throw new ErrorDeNegocio(400, 'La reserva debe estar dentro de un mismo día');
  }

  if (inicio.getTime() < ahora.getTime()) {
    throw new ErrorDeNegocio(400, 'La reserva no puede empezar en el pasado');
  }

  if (
    minutosDelDia(inicio) < HORA_APERTURA_MINUTOS ||
    minutosDelDia(fin) > HORA_CIERRE_MINUTOS
  ) {
    throw new ErrorDeNegocio(400, 'La reserva está fuera de horario de operación (07:00 a 22:00)');
  }
}

/**
 * Un usuario puede cancelar hasta 1 hora antes del inicio.
 * Un Admin no tiene esta restricción.
 */
export function validarVentanaCancelacion(inicio: Date, ahora: Date): void {
  const minutosHastaInicio = (inicio.getTime() - ahora.getTime()) / 60_000;
  if (minutosHastaInicio < ANTICIPACION_CANCELACION_MINUTOS) {
    throw new ErrorDeNegocio(
      409,
      'La reserva está fuera de plazo de cancelación (mínimo 1 hora antes)',
    );
  }
}
