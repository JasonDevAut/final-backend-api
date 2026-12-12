/**
 * Error de negocio con código HTTP asociado.
 * Lo lanzan los repositorios al traducir errores de la base de datos
 * (por ejemplo, código 409 del stored procedure) y el filtro lo convierte en respuesta.
 */
export class ErrorDeNegocio extends Error {
  constructor(
    readonly statusCode: number,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorDeNegocio';
  }
}
