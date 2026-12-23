// Orden de las filas de una tabla al pulsar el título de una columna.

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function vacio(valor) {
  return valor === null || valor === undefined || valor === '' || valor === '—' || Number.isNaN(valor);
}

function compararSimple(a, b) {
  if (typeof a === 'string' || typeof b === 'string') {
    return String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' });
  }
  return Number(a) - Number(b);
}

// Los valores pueden ser número, texto, fecha ISO, booleano o una lista (primer criterio, segundo...).
export function comparar(a, b) {
  if (!Array.isArray(a)) return compararSimple(a, b);
  for (let i = 0; i < a.length; i += 1) {
    const resultado = compararSimple(a[i] ?? '', b[i] ?? '');
    if (resultado !== 0) return resultado;
  }
  return 0;
}

// Copia ordenada de la lista. Las filas sin valor quedan al final en ambas direcciones.
export function ordenarLista(lista, valor, direccion = 'asc') {
  const signo = direccion === 'desc' ? -1 : 1;
  const filas = lista.map((fila) => ({ fila, valor: valor(fila) }));
  const conValor = filas.filter((f) => !vacio(f.valor)).sort((a, b) => signo * comparar(a.valor, b.valor));
  return [...conValor, ...filas.filter((f) => vacio(f.valor))].map((f) => f.fila);
}

// Interpreta una celda ya formateada ("$1,250.00", "95.5%", "12 Mar 2026") para ordenarla por su valor real.
export function valorCelda(celda) {
  if (typeof celda !== 'string') return celda;
  const texto = celda.trim();
  if (/^-?\$?-?[\d,]+(\.\d+)?\s?%?$/.test(texto)) return Number(texto.replace(/[$,%\s]/g, ''));
  const fecha = texto.match(/^(\d{1,2}) (\p{L}{3})\p{L}*\.? (\d{4})$/u);
  const mes = fecha ? MESES.indexOf(fecha[2].toLowerCase()) : -1;
  if (mes >= 0) return `${fecha[3]}-${String(mes + 1).padStart(2, '0')}-${fecha[1].padStart(2, '0')}`;
  return texto;
}

// Accesores para tablas cuyas filas son listas de celdas; la clave es "título-posición".
export function claveCelda(columna, indice) {
  return `${columna}-${indice}`;
}

export function valoresDeCeldas(columnas) {
  return Object.fromEntries(columnas.map((c, i) => [claveCelda(c, i), (fila) => valorCelda(fila[i])]));
}
