import { describe, expect, it } from 'vitest';
import { EXAMEN, RECUPERACION, promedioPonderado } from './notas';

const periodo = (examen, recuperacion) => [
  { nota: 4, ponderacion: 35, bloque: 1 },
  { nota: 4, ponderacion: 35, bloque: 2 },
  { nota: examen, ponderacion: 30, bloque: EXAMEN },
  ...(recuperacion === undefined ? [] : [{ nota: recuperacion, ponderacion: 30, bloque: RECUPERACION }]),
];

describe('promedioPonderado con recuperación', () => {
  it('sin recuperación pondera los tres bloques', () => {
    // (4 × 35 + 4 × 35 + 3 × 30) / 100 = 3.7
    expect(promedioPonderado(periodo(3))).toBe(3.7);
  });

  it('la recuperación se promedia con el examen y no suma peso propio', () => {
    // Examen efectivo (3 + 9) / 2 = 6 → (4 × 35 + 4 × 35 + 6 × 30) / 100 = 4.6
    expect(promedioPonderado(periodo(3, 9))).toBe(4.6);
  });

  it('una recuperación sin examen no cuenta', () => {
    const registros = [{ nota: 4, ponderacion: 35, bloque: 1 }, { nota: 9, ponderacion: 30, bloque: RECUPERACION }];
    expect(promedioPonderado(registros)).toBe(4);
  });
});
