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

// Dos entregas por ciclo. El administrador define sus fechas (GET /entregas-planificacion → `rangos`);
// sin configuración, cada una cubre su mitad del ciclo (mismo cálculo que App\Support\EntregasPlanificacion):
// mitad = inicio + floor(días del ciclo / 2).
export const ENTREGAS = [1, 2];
const DIA_MS = 86400000;

function aUtc(fecha) {
  const [a, m, d] = String(fecha).slice(0, 10).split('-').map(Number);
  return Date.UTC(a, m - 1, d);
}

function aTexto(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function nombreEntrega(entrega) {
  return `${entrega}.ª entrega`;
}

export function rangoEntrega(ciclo, entrega, rangos = []) {
  if (!ciclo) return null;
  const configurado = rangos.find((r) => r.id_ciclo === ciclo.id && r.entrega === Number(entrega));
  if (configurado) {
    return {
      inicio: String(configurado.fecha_inicio).slice(0, 10),
      fin: String(configurado.fecha_fin).slice(0, 10),
      personalizada: configurado.personalizada,
    };
  }
  const inicio = aUtc(ciclo.fecha_inicio);
  const fin = aUtc(ciclo.fecha_fin);
  const mitad = inicio + Math.floor((fin - inicio) / DIA_MS / 2) * DIA_MS;
  return Number(entrega) === 1
    ? { inicio: aTexto(inicio), fin: aTexto(mitad) }
    : { inicio: aTexto(mitad + DIA_MS), fin: aTexto(fin) };
}

// Entrega que corresponde a una fecha: la 2.ª una vez terminada la 1.ª.
export function entregaDeFecha(ciclo, fecha, rangos = []) {
  const primera = rangoEntrega(ciclo, 1, rangos);
  return primera && String(fecha).slice(0, 10) > primera.fin ? 2 : 1;
}

// Vigente: la fecha de hoy está dentro del rango (o es el día de inicio cuando no hay fecha final).
export function estadoRango(p, hoy) {
  const inicio = String(p.fecha_inicio).slice(0, 10);
  const fin = p.fecha_fin ? String(p.fecha_fin).slice(0, 10) : inicio;
  if (hoy < inicio) return { texto: 'Próxima', color: '#60A5FA' };
  if (hoy > fin) return { texto: 'Impartida', color: '#9CA3AF' };
  return { texto: 'En curso', color: '#10B981' };
}
