import {
  File, FileImage, FileSpreadsheet, FileText, Presentation,
} from 'lucide-react';
import { fechaCorta } from './formato';

// Utilidades compartidas por las vistas de planificaciones (docente y administrador).

export function extension(nombre = '') {
  return nombre.includes('.') ? nombre.split('.').pop().toLowerCase() : '';
}

export function iconoArchivo(nombre) {
  const ext = extension(nombre);
  if (['xls', 'xlsx', 'ods'].includes(ext)) return { icono: FileSpreadsheet, color: '#10B981' };
  if (['ppt', 'pptx', 'odp'].includes(ext)) return { icono: Presentation, color: '#F59E0B' };
  if (['jpg', 'jpeg', 'png'].includes(ext)) return { icono: FileImage, color: '#60A5FA' };
  if (ext === 'pdf') return { icono: FileText, color: '#EF4444' };
  if (['doc', 'docx', 'odt', 'rtf', 'txt'].includes(ext)) return { icono: FileText, color: '#A78BFA' };
  return { icono: File, color: '#9CA3AF' };
}

// El tamaño lo calcula el servidor desde el archivo; es null si el archivo ya no existe.
export function tamano(bytes) {
  if (bytes === null || bytes === undefined) return '';
  const valor = Number(bytes);
  if (valor < 1024) return `${valor} B`;
  if (valor < 1024 * 1024) return `${(valor / 1024).toFixed(0)} KB`;
  return `${(valor / (1024 * 1024)).toFixed(1)} MB`;
}

export function rango(p) {
  const inicio = String(p.fecha_inicio).slice(0, 10);
  const fin = p.fecha_fin ? String(p.fecha_fin).slice(0, 10) : null;
  return fin && fin !== inicio ? `${fechaCorta(inicio)} — ${fechaCorta(fin)}` : fechaCorta(inicio);
}

// Entregas de planificaciones. El administrador define cuántas son y sus fechas por ciclo y nivel
// (GET /entregas-planificacion → `rangos`, que ya incluye las de por defecto).
export const NIVELES = [
  { id: 'general', nombre: 'Parvularia y Básica' },
  { id: 'bachillerato', nombre: 'Bachillerato' },
];
export const MAXIMO_ENTREGAS = 10;
const DIA_MS = 86400000;

// Mismo criterio que App\Support\EntregasPlanificacion::nivelDeGrado().
export function nivelDeGrado(grado) {
  return /bach/i.test(grado || '') ? 'bachillerato' : 'general';
}

export function nombreEntrega(entrega) {
  return `${entrega}.ª entrega`;
}

// Entregas del nivel en el ciclo, en orden: [{ entrega, inicio, fin, personalizada }].
export function entregasDe(ciclo, nivel, rangos) {
  if (!ciclo) return [];
  return rangos
    .filter((r) => r.id_ciclo === ciclo.id && r.nivel === nivel)
    .map((r) => ({
      entrega: r.entrega,
      inicio: String(r.fecha_inicio).slice(0, 10),
      fin: String(r.fecha_fin).slice(0, 10),
      personalizada: r.personalizada,
    }))
    .sort((a, b) => a.entrega - b.entrega);
}

// Número de la entrega que corresponde a una fecha: la primera que aún no termina, o la última.
export function entregaDeFecha(entregas, fecha) {
  const dia = String(fecha).slice(0, 10);
  return (entregas.find((e) => dia <= e.fin) || entregas[entregas.length - 1])?.entrega;
}

// Reparte los días del ciclo en partes iguales; mismo cálculo que EntregasPlanificacion::repartir().
export function repartirCiclo(ciclo, cantidad) {
  const aUtc = (fecha) => Date.parse(`${String(fecha).slice(0, 10)}T00:00:00Z`);
  const inicio = aUtc(ciclo.fecha_inicio);
  const dias = Math.round((aUtc(ciclo.fecha_fin) - inicio) / DIA_MS) + 1;
  const dia = (n) => new Date(inicio + n * DIA_MS).toISOString().slice(0, 10);
  return Array.from({ length: cantidad }, (_, i) => ({
    inicio: dia(Math.floor((dias * i) / cantidad)),
    fin: dia(Math.floor((dias * (i + 1)) / cantidad) - 1),
  }));
}

// Vigente: la fecha de hoy está dentro del rango (o es el día de inicio cuando no hay fecha final).
export function estadoRango(p, hoy) {
  const inicio = String(p.fecha_inicio).slice(0, 10);
  const fin = p.fecha_fin ? String(p.fecha_fin).slice(0, 10) : inicio;
  if (hoy < inicio) return { texto: 'Próxima', color: '#60A5FA' };
  if (hoy > fin) return { texto: 'Impartida', color: '#9CA3AF' };
  return { texto: 'En curso', color: '#10B981' };
}
