const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function iniciales(nombres = '', apellidos = '') {
  return `${nombres.trim()[0] || ''}${apellidos.trim()[0] || ''}`.toUpperCase();
}

export function nombreCompleto(persona) {
  return `${persona?.nombres || ''} ${persona?.apellidos || ''}`.trim();
}

export function fechaCorta(valor) {
  if (!valor) return '—';
  const [anio, mes, dia] = String(valor).slice(0, 10).split('-');
  return `${dia} ${MESES[Number(mes) - 1]} ${anio}`;
}

// Fecha de un instante que la base guarda en UTC, según la hora de El Salvador.
export function fechaDeInstante(valor) {
  if (!valor) return '—';
  const instante = new Date(`${String(valor).slice(0, 19).replace(' ', 'T')}Z`);
  return fechaCorta(instante.toLocaleDateString('en-CA', { timeZone: 'America/El_Salvador' }));
}

// Fecha local en formato AAAA-MM-DD.
export function fechaIso(fecha) {
  return [fecha.getFullYear(), String(fecha.getMonth() + 1).padStart(2, '0'), String(fecha.getDate()).padStart(2, '0')].join('-');
}

export function fechaLarga(fecha = new Date()) {
  const texto = fecha.toLocaleDateString('es-SV', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function edad(fechaNacimiento) {
  if (!fechaNacimiento) return null;
  const nacimiento = new Date(`${String(fechaNacimiento).slice(0, 10)}T00:00:00`);
  const hoy = new Date();
  let anios = hoy.getFullYear() - nacimiento.getFullYear();
  const mes = hoy.getMonth() - nacimiento.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < nacimiento.getDate())) anios -= 1;
  return anios;
}

export function dinero(valor) {
  return Number(valor || 0).toLocaleString('es-SV', { style: 'currency', currency: 'USD' });
}

export function porcentaje(parte, total) {
  if (!total) return 0;
  return Math.round((parte / total) * 1000) / 10;
}

export function nombreCiclo(ciclo) {
  if (!ciclo) return '—';
  return `Año escolar ${String(ciclo.fecha_inicio).slice(0, 4)}`;
}

// Formatos de documento salvadoreños; el guion se agrega solo mientras se escribe.
export const PATRON_DUI = /^\d{8}-\d$/;
export const PATRON_TELEFONO = /^\d{4}-\d{4}$/;

export function formatoDui(valor = '') {
  const digitos = String(valor).replace(/\D/g, '').slice(0, 9);
  return digitos.length > 8 ? `${digitos.slice(0, 8)}-${digitos.slice(8)}` : digitos;
}

export function formatoTelefono(valor = '') {
  const digitos = String(valor).replace(/\D/g, '').slice(0, 8);
  return digitos.length > 4 ? `${digitos.slice(0, 4)}-${digitos.slice(4)}` : digitos;
}

// NIP del docente: 9 letras, números o guiones, igual que App\Support\Formatos.
export const PATRON_NIP = /^[A-Z0-9-]{9}$/;

export function formatoNip(valor = '') {
  return String(valor).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9);
}

export const MASCARAS = { dui: formatoDui, telefono: formatoTelefono, nip: formatoNip };

// Texto sin tildes, mayúsculas ni espacios de más, para saber si dos nombres son el mismo.
export function claveTexto(texto) {
  return String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}
