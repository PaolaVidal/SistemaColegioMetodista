import { describe, expect, it } from 'vitest';
import {
  diasHasta, fechaDeInstante, fechaHoraDeInstante, fechaIso,
} from './formato';

describe('fechas del colegio', () => {
  it('un instante en UTC se muestra con el día y la hora de El Salvador', () => {
    expect(fechaDeInstante('2026-12-29 03:15:00')).toBe('28 dic 2026');
    expect(fechaHoraDeInstante('2026-12-28 23:45:00')).toMatch(/28 dic 2026.*0?5:45/);
    expect(fechaDeInstante(null)).toBe('—');
  });

  it('la fecha local no salta al día siguiente por la noche', () => {
    expect(fechaIso(new Date(2026, 11, 28, 22, 30))).toBe('2026-12-28');
  });

  it('cuenta días de calendario, no bloques de 24 horas', () => {
    const ahora = new Date(2026, 11, 28, 17, 0);
    expect(diasHasta(new Date(2026, 11, 28, 23, 59), ahora)).toBe(0);
    expect(diasHasta(new Date(2026, 11, 29, 8, 0), ahora)).toBe(1);
    expect(diasHasta(new Date(2027, 0, 2, 23, 59), ahora)).toBe(5);
    expect(diasHasta(new Date(2026, 11, 27, 8, 0), ahora)).toBe(-1);
  });
});
