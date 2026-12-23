import { useState } from 'react';
import { ordenarLista } from '../utils/orden';

const SIGUIENTE = { asc: 'desc', desc: null };

// Orden elegido en una tabla. Cada clic en el mismo título alterna: ascendente, descendente y orden original.
// `alCambiar` se usa para volver a la primera página.
export default function useOrden(alCambiar) {
  const [orden, setOrden] = useState(null); // { columna, direccion }

  return {
    orden,
    alternar(columna) {
      const direccion = orden?.columna === columna ? SIGUIENTE[orden.direccion] : 'asc';
      setOrden(direccion && { columna, direccion });
      alCambiar?.();
    },
    // `valores`: { columna: (fila) => valor por el que se ordena }.
    ordenar(lista, valores) {
      const valor = orden && valores[orden.columna];
      return valor ? ordenarLista(lista, valor, orden.direccion) : lista;
    },
  };
}
