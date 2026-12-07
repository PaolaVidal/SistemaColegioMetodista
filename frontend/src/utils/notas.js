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

// Promedio ponderado igual al que calcula el backend: Σ(nota × ponderación) / Σ ponderación.
export function promedioPonderado(registros) {
  const pesos = registros.reduce((s, r) => s + r.ponderacion, 0);
  if (!pesos) return null;
  return Math.round((registros.reduce((s, r) => s + r.nota * r.ponderacion, 0) / pesos) * 100) / 100;
}

// Cada grado puede tener de 1 a 6 períodos por ciclo (tabla periodos_grado; sin configurar = 3).
export const PERIODOS_POR_DEFECTO = 3;
export const MAXIMO_PERIODOS = 6;
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

// Nombres genéricos para filtros que mezclan grados (3 o menos = trimestres, como antes).
export const PERIODOS = {
  1: 'I Trimestre', 2: 'II Trimestre', 3: 'III Trimestre', 4: 'Período IV', 5: 'Período V', 6: 'Período VI',
};

export function tipoPeriodo(total) {
  return { 2: 'Semestre', 3: 'Trimestre' }[total] || 'Período';
}

// Con `total` (períodos del grado) el nombre se ajusta: semestres, trimestres o períodos.
export function nombrePeriodo(periodo, total) {
  if (!total) return PERIODOS[periodo] || `Período ${periodo}`;
  const romano = ROMANOS[periodo - 1] || periodo;
  return [2, 3].includes(Number(total)) ? `${romano} ${tipoPeriodo(Number(total))}` : `Período ${romano}`;
}
