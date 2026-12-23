import { describe, expect, it } from 'vitest';
import { entregaDeFecha, nivelDeGrado, repartirCiclo } from './planificaciones';

describe('entregas de planificaciones', () => {
  const ciclo = { fecha_inicio: '2026-01-01', fecha_fin: '2026-11-30' };

  it('reparte el ciclo completo sin huecos', () => {
    const entregas = repartirCiclo(ciclo, 4);
    expect(entregas).toHaveLength(4);
    expect(entregas[0].inicio).toBe('2026-01-01');
    expect(entregas[3].fin).toBe('2026-11-30');
    entregas.slice(1).forEach((e, i) => {
      expect(Date.parse(e.inicio) - Date.parse(entregas[i].fin)).toBe(86400000);
    });
  });

  it('elige la entrega de la fecha, o la última si el ciclo terminó', () => {
    const entregas = repartirCiclo(ciclo, 3).map((e, i) => ({ ...e, entrega: i + 1 }));
    expect(entregaDeFecha(entregas, '2026-01-01')).toBe(1);
    expect(entregaDeFecha(entregas, '2026-06-15')).toBe(2);
    expect(entregaDeFecha(entregas, '2026-12-20')).toBe(3);
  });

  it('distingue bachillerato de los demás grados', () => {
    expect(nivelDeGrado('1 Bachillerato')).toBe('bachillerato');
    expect(nivelDeGrado('5to Básico')).toBe('general');
  });
});
