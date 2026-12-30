import { describe, expect, it } from 'vitest';
import {
  colocar, diasVacios, generar, nombreSemana, primerLunes, quitar, semanasDisponibles,
} from './semanaEvaluaciones';

const dias = (cambios) => ({ ...diasVacios(), ...cambios });

describe('semana de evaluaciones', () => {
  it('ofrece la semana en curso y, en fin de semana, la siguiente', () => {
    expect(primerLunes(new Date(2026, 9, 5))).toBe('2026-10-05');
    expect(primerLunes(new Date(2026, 9, 9))).toBe('2026-10-05');
    expect(primerLunes(new Date(2026, 9, 10))).toBe('2026-10-12');
    expect(primerLunes(new Date(2026, 9, 11))).toBe('2026-10-12');
  });

  it('nombra la semana de lunes a viernes, también entre dos años', () => {
    expect(nombreSemana('2026-12-28')).toBe('Semana del 28 dic 2026 al 01 ene 2027');
  });

  it('conserva en la lista una semana guardada que ya no se ofrece', () => {
    const lista = semanasDisponibles('2028-01-03', new Date(2026, 9, 5));
    expect(lista[0]).toBe('2026-10-05');
    expect(lista[1]).toBe('2026-10-12');
    expect(lista.at(-1)).toBe('2028-01-03');
  });

  it('coloca, reordena en el mismo día y mueve entre días', () => {
    const inicial = dias({ Lunes: [1, 2, 3] });
    expect(colocar(inicial, 9, 'Lunes', 1).Lunes).toEqual([1, 9, 2, 3]);
    expect(colocar(inicial, 1, 'Lunes', 3).Lunes).toEqual([2, 3, 1]);
    expect(colocar(inicial, 3, 'Lunes', 0).Lunes).toEqual([3, 1, 2]);
    expect(colocar(inicial, 1, 'Lunes', 1).Lunes).toEqual([1, 2, 3]);
    expect(colocar(inicial, 2, 'Martes', 0)).toEqual(dias({ Lunes: [1, 3], Martes: [2] }));
    expect(quitar(inicial, 2).Lunes).toEqual([1, 3]);
  });

  it('genera un reparto parejo con todas las asignaturas una sola vez', () => {
    const ids = Array.from({ length: 12 }, (_, i) => i + 1);
    const generado = generar(ids);
    expect(Object.values(generado).map((d) => d.length)).toEqual([3, 3, 2, 2, 2]);
    expect(Object.values(generado).flat().sort((a, b) => a - b)).toEqual(ids);
    expect(generar([])).toEqual(diasVacios());
  });
});
