import { describe, expect, it } from 'vitest';
import { ordenarLista, valorCelda } from './orden';

const nombres = (lista) => lista.map((x) => x.n);

describe('orden de tablas', () => {
  it('ordena textos en español y con números dentro', () => {
    const lista = [{ n: 'Parvularia 10' }, { n: 'ñu' }, { n: 'Parvularia 9' }, { n: 'Álgebra' }];
    expect(nombres(ordenarLista(lista, (x) => x.n))).toEqual(['Álgebra', 'ñu', 'Parvularia 9', 'Parvularia 10']);
  });

  it('deja las filas sin valor al final en ambas direcciones', () => {
    const lista = [{ n: null }, { n: 2 }, { n: 10 }, { n: 0 }];
    expect(nombres(ordenarLista(lista, (x) => x.n))).toEqual([0, 2, 10, null]);
    expect(nombres(ordenarLista(lista, (x) => x.n, 'desc'))).toEqual([10, 2, 0, null]);
  });

  it('desempata con el segundo criterio', () => {
    const lista = [{ n: 'b', g: 1 }, { n: 'a', g: 2 }, { n: 'a', g: 1 }];
    expect(ordenarLista(lista, (x) => [x.g, x.n]).map((x) => `${x.g}${x.n}`)).toEqual(['1a', '1b', '2a']);
  });

  it('interpreta montos, porcentajes y fechas ya formateados', () => {
    expect(valorCelda('$1,250.50')).toBe(1250.5);
    expect(valorCelda('95.5%')).toBe(95.5);
    expect(valorCelda('02 Mar 2026')).toBe('2026-03-02');
    expect(valorCelda('Ana López')).toBe('Ana López');
  });
});
