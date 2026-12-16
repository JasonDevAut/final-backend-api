/** Puerto de caché: la capa de aplicación depende de esta interfaz, no de Redis. */
export interface CachePort {
  leer<T>(clave: string): Promise<T | null>;
  guardar(clave: string, valor: unknown, ttlSegundos: number): Promise<void>;
  invalidar(clave: string): Promise<void>;
}

export const CACHE_PORT = 'CACHE_PORT';

/** TTL de la caché de disponibilidad, en segundos. */
export const TTL_DISPONIBILIDAD_SEGUNDOS = 300;

/** Clave de caché de la disponibilidad de una sala en una fecha. */
export function claveDisponibilidad(salaId: number, fecha: string): string {
  return `disponibilidad:${salaId}:${fecha}`;
}
