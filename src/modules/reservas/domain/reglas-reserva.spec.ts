import { ErrorDeNegocio } from '../../../shared/errors/error-de-negocio';
import { parsearLocal } from '../../../shared/time/zona-horaria.util';
import { validarHorarioReserva, validarVentanaCancelacion } from './reglas-reserva';

const ahora = parsearLocal('2026-12-12T09:00:00');

describe('validarHorarioReserva', () => {
  it('acepta una reserva válida de 1 hora dentro de la franja', () => {
    expect(() =>
      validarHorarioReserva(
        parsearLocal('2026-12-14T10:00:00'),
        parsearLocal('2026-12-14T11:00:00'),
        ahora,
      ),
    ).not.toThrow();
  });

  it('rechaza un fin anterior o igual al inicio', () => {
    expect(() =>
      validarHorarioReserva(
        parsearLocal('2026-12-14T11:00:00'),
        parsearLocal('2026-12-14T10:00:00'),
        ahora,
      ),
    ).toThrow(ErrorDeNegocio);
  });

  it('rechaza una duración menor a 30 minutos', () => {
    expect(() =>
      validarHorarioReserva(
        parsearLocal('2026-12-14T10:00:00'),
        parsearLocal('2026-12-14T10:15:00'),
        ahora,
      ),
    ).toThrow(/mínima de una reserva es de 30 minutos/);
  });

  it('rechaza una duración mayor a 4 horas con el motivo "duración máxima 4 horas"', () => {
    expect(() =>
      validarHorarioReserva(
        parsearLocal('2026-12-14T08:00:00'),
        parsearLocal('2026-12-14T13:00:00'),
        ahora,
      ),
    ).toThrow('La duración máxima 4 horas por reserva');
  });

  it('rechaza una reserva que empieza en el pasado', () => {
    expect(() =>
      validarHorarioReserva(
        parsearLocal('2026-12-12T08:00:00'),
        parsearLocal('2026-12-12T09:00:00'),
        ahora,
      ),
    ).toThrow(/pasado/);
  });

  it('rechaza una reserva que termina después de las 22:00 con "fuera de horario de operación"', () => {
    expect(() =>
      validarHorarioReserva(
        parsearLocal('2026-12-14T22:00:00'),
        parsearLocal('2026-12-14T23:00:00'),
        ahora,
      ),
    ).toThrow('fuera de horario de operación');
  });

  it('rechaza una reserva que empieza antes de las 07:00', () => {
    expect(() =>
      validarHorarioReserva(
        parsearLocal('2026-12-14T06:30:00'),
        parsearLocal('2026-12-14T07:30:00'),
        ahora,
      ),
    ).toThrow('fuera de horario de operación');
  });

  it('rechaza una reserva que cruza la medianoche', () => {
    expect(() =>
      validarHorarioReserva(
        parsearLocal('2026-12-14T21:00:00'),
        parsearLocal('2026-12-15T00:30:00'),
        ahora,
      ),
    ).toThrow(/mismo día/);
  });
});

describe('validarVentanaCancelacion', () => {
  it('permite cancelar con 3 horas de anticipación', () => {
    expect(() =>
      validarVentanaCancelacion(parsearLocal('2026-12-12T12:00:00'), ahora),
    ).not.toThrow();
  });

  it('rechaza cancelar con 30 minutos de anticipación', () => {
    expect(() =>
      validarVentanaCancelacion(parsearLocal('2026-12-12T09:30:00'), ahora),
    ).toThrow(ErrorDeNegocio);
  });
});
