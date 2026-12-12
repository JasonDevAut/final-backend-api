/**
 * Manejo de fechas en hora local del coworking.
 *
 * La base de datos guarda fechas sin zona horaria (DATETIME2, hora local).
 * Para evitar depender de la zona del servidor, una "fecha local" se representa
 * como Date en UTC cuyos componentes (año, mes, día, hora...) son la hora local.
 */

const FORMATO_NAIVE_LENGTH = 19; // 'YYYY-MM-DDTHH:mm:ss'

/** Convierte un instante absoluto a su hora local de reloj en la zona indicada. */
export function aHoraLocal(instante: Date, zonaHoraria: string): Date {
  const formateador = new Intl.DateTimeFormat('en-US', {
    timeZone: zonaHoraria,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const partes = Object.fromEntries(
    formateador.formatToParts(instante).map((p) => [p.type, p.value]),
  );

  return new Date(
    Date.UTC(
      Number(partes.year),
      Number(partes.month) - 1,
      Number(partes.day),
      Number(partes.hour),
      Number(partes.minute),
      Number(partes.second),
    ),
  );
}

/** Hora local actual en la zona indicada. */
export function ahoraLocal(zonaHoraria: string): Date {
  return aHoraLocal(new Date(), zonaHoraria);
}

/** Inicio (00:00) de un día 'YYYY-MM-DD' en hora local. */
export function inicioDelDia(fecha: string): Date {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia));
}

/** Suma minutos a una fecha local. */
export function sumarMinutos(fecha: Date, minutos: number): Date {
  return new Date(fecha.getTime() + minutos * 60_000);
}

/** Texto 'YYYY-MM-DDTHH:mm:ss' de una fecha local (sin zona). */
export function formatearLocal(fecha: Date): string {
  return fecha.toISOString().slice(0, FORMATO_NAIVE_LENGTH);
}

/** Lee un texto 'YYYY-MM-DDTHH:mm:ss' como fecha local. */
export function parsearLocal(texto: string): Date {
  return new Date(`${texto.slice(0, FORMATO_NAIVE_LENGTH)}Z`);
}

/** Fecha 'YYYY-MM-DD' de una fecha local. */
export function fechaDeDia(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

/** Valida una fecha 'YYYY-MM-DD' real (rechaza 2026-02-30). */
export function esFechaValida(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return false;
  }
  return fechaDeDia(inicioDelDia(texto)) === texto;
}

/** Token de inyección de la zona horaria configurada (ZONA_HORARIA). */
export const ZONA_HORARIA = 'ZONA_HORARIA';
