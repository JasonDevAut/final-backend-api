import {
  aHoraLocal,
  esFechaValida,
  formatearLocal,
  parsearLocal,
} from './zona-horaria.util';

describe('zona horaria del coworking', () => {
  it('convierte 15:00 UTC a 10:00 en America/Lima (UTC-5, sin horario de verano)', () => {
    const local = aHoraLocal(new Date('2026-12-14T15:00:00Z'), 'America/Lima');

    expect(formatearLocal(local)).toBe('2026-12-14T10:00:00');
  });

  it('maneja un offset explícito de la API al convertir a hora local', () => {
    const local = aHoraLocal(new Date('2027-01-18T10:00:00-05:00'), 'America/Lima');

    expect(formatearLocal(local)).toBe('2027-01-18T10:00:00');
  });

  it('parsea y formatea sin alterar la hora', () => {
    expect(formatearLocal(parsearLocal('2027-01-18T09:30:00'))).toBe('2027-01-18T09:30:00');
  });
});

describe('esFechaValida', () => {
  it('acepta fechas reales en formato YYYY-MM-DD', () => {
    expect(esFechaValida('2026-12-14')).toBe(true);
  });

  it('rechaza formatos distintos', () => {
    expect(esFechaValida('14-12-2026')).toBe(false);
  });

  it('rechaza fechas inexistentes', () => {
    expect(esFechaValida('2026-02-30')).toBe(false);
  });
});
