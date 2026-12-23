// Escala de 0 a 10. El backend marca "en riesgo" un promedio ponderado menor que 5.
export const NOTA_MINIMA = 5;

export const NIVELES_NOTA = [
  {
    clave: 'excelente', etiqueta: 'Excelente', rango: '9–10', minimo: 9, color: '#A78BFA',
  },
  {
    clave: 'muy-bueno', etiqueta: 'Muy bueno', rango: '7–8.9', minimo: 7, color: '#10B981',
  },
  {
    clave: 'bueno', etiqueta: 'Bueno', rango: '5–6.9', minimo: NOTA_MINIMA, color: '#F59E0B',
  },
  {
    clave: 'riesgo', etiqueta: 'En riesgo', rango: '<5', minimo: -Infinity, color: '#EF4444',
  },
];

export function nivelNota(nota) {
  return NIVELES_NOTA.find((n) => Number(nota) >= n.minimo);
}

export function colorNota(nota) {
  if (nota === null || nota === undefined || Number.isNaN(Number(nota))) return '#9CA3AF';
  return nivelNota(nota).color;
}

export function formatoNota(nota) {
  if (nota === null || nota === undefined) return '—';
  return Number(nota).toFixed(1);
}

export function promedio(valores) {
  if (!valores.length) return null;
  return Math.round((valores.reduce((a, b) => a + b, 0) / valores.length) * 100) / 100;
}

// Bloques de cada período (ver BLOQUES más abajo): 3 = examen, 4 = recuperación.
export const EXAMEN = 3;
export const NOMBRE_EXAMEN = 'Examen del período';
// Recuperación: solo para quienes reprobaron el período; equivale a otro 30 % que se promedia con el examen.
export const RECUPERACION = 4;
export const NOMBRE_RECUPERACION = 'Recuperación';

// Recuperación: (nota del examen + nota de recuperación) / 2 reemplaza la nota del examen (el 30 %).
export function notaConRecuperacion(examen, recuperacion) {
  return Math.round(((examen + recuperacion) / 2) * 100) / 100;
}

// Promedio ponderado igual al que calcula el backend: Σ(nota × ponderación) / Σ ponderación.
// Recibe las notas de un estudiante en una clase y un período. Si los registros traen `bloque` y hay nota
// de recuperación, esta no suma peso propio: se promedia con el examen (vista calificaciones_efectivas).
export function promedioPonderado(registros) {
  const recuperacion = registros.find((r) => r.bloque === RECUPERACION);
  const efectivos = registros.filter((r) => r.bloque !== RECUPERACION).map((r) => (
    recuperacion && r.bloque === EXAMEN ? { ...r, nota: notaConRecuperacion(r.nota, recuperacion.nota) } : r));
  const pesos = efectivos.reduce((s, r) => s + r.ponderacion, 0);
  if (!pesos) return null;
  return Math.round((efectivos.reduce((s, r) => s + r.nota * r.ponderacion, 0) / pesos) * 100) / 100;
}

// Cada grado puede tener de 1 a 6 períodos por ciclo (tabla periodos_grado; sin configurar = 3).
export const PERIODOS_POR_DEFECTO = 3;
export const MAXIMO_PERIODOS = 6;
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

// La evaluación se organiza siempre en períodos (Período I, II, III…), sea cual sea su cantidad.
export const PERIODOS = Object.fromEntries(ROMANOS.map((romano, i) => [i + 1, `Período ${romano}`]));

export function nombrePeriodo(periodo) {
  return PERIODOS[periodo] || `Período ${periodo}`;
}

// Cada período: dos bloques de actividades libres (35 % cada uno) y un examen único y fijo de 30 %.
export const BLOQUES = [
  { id: 1, nombre: 'Primer 35 %', peso: 35 },
  { id: 2, nombre: 'Segundo 35 %', peso: 35 },
  { id: EXAMEN, nombre: 'Examen 30 %', peso: 30 },
];
