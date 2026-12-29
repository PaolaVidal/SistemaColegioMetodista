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

// Los instantes que registra el servidor (creado el, último acceso, enterado el…) se guardan en UTC y se
// muestran en la hora de El Salvador. Las fechas que escribe una persona ya están en hora local: use fechaCorta.
const ZONA = 'America/El_Salvador';

function instante(valor) {
  return new Date(`${String(valor).slice(0, 19).replace(' ', 'T')}Z`);
}

export function fechaDeInstante(valor) {
  if (!valor) return '—';
  return fechaCorta(instante(valor).toLocaleDateString('en-CA', { timeZone: ZONA }));
}

export function fechaHoraDeInstante(valor, opciones = {}) {
  if (!valor) return '—';
  return instante(valor).toLocaleString('es-SV', {
    timeZone: ZONA, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', ...opciones,
  });
}

// Fecha local en formato AAAA-MM-DD.
export function fechaIso(fecha) {
  return [fecha.getFullYear(), String(fecha.getMonth() + 1).padStart(2, '0'), String(fecha.getDate()).padStart(2, '0')].join('-');
}

// Días de calendario que faltan: una entrega de mañana está a 1 día aunque falten menos de 24 horas.
export function diasHasta(fecha, ahora = new Date()) {
  const dia = (f) => Date.UTC(f.getFullYear(), f.getMonth(), f.getDate());
  return Math.round((dia(fecha) - dia(ahora)) / 86400000);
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
