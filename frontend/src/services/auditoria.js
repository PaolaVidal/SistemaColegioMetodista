import { dinero, fechaCorta } from '../utils/formato';
import {
  contar, obtenerPagina, obtenerTodos,
} from './recursos';

export const ACCIONES = ['Crear', 'Actualizar', 'Eliminar'];

export const MODULOS = {
  calificaciones: 'Calificaciones',
  cuentas_por_cobrar: 'Cobros',
  aranceles_base: 'Aranceles',
  pagos: 'Pagos',
  descuentos_alumnos: 'Descuentos y becas',
};

const CAMPOS = {
  nota: 'Nota',
  nombre_concepto: 'Nombre',
  concepto: 'Concepto',
  tipo_cobro: 'Tipo de cobro',
  monto_estandar: 'Monto',
  monto_original: 'Monto',
  monto_pago: 'Monto pagado',
  monto_mora: 'Recargo por mora',
  recargo_mora: 'Recargo por mora',
  saldo_pendiente: 'Saldo',
  monto_fijo_ajustado: 'Pagará',
  porcentaje_descuento: 'Descuento',
  motivo: 'Motivo',
  estado: 'Estado',
  activo: 'Activo',
  protegido: 'Arancel base',
  fecha_emision: 'Fecha de emisión',
  fecha_vencimiento: 'Vencimiento',
  dia_vencimiento_mes: 'Día de vencimiento',
  dias_plazo: 'Días de plazo',
  fecha_pago: 'Fecha de pago',
  numero_comprobante: 'Comprobante',
};
const MONTOS = ['monto_estandar', 'monto_original', 'monto_pago', 'monto_mora', 'recargo_mora', 'saldo_pendiente', 'monto_fijo_ajustado'];
const FECHAS = ['fecha_emision', 'fecha_vencimiento', 'fecha_pago'];
const VALORES = {
  pendiente: 'Pendiente', vencido: 'Vencido', pagado: 'Pagado', cancelado: 'Cancelado', unico: 'Pago único', mensual: 'Mensual',
};
// Lo que se muestra primero en la columna «Cambios», por módulo.
const PRINCIPALES = [
  'activo', 'estado', 'fecha_vencimiento', 'monto_estandar', 'monto_original', 'monto_pago', 'porcentaje_descuento', 'monto_mora', 'motivo',
];

export function nombreCampo(campo) {
  return CAMPOS[campo] || campo;
}

export function mostrarValor(campo, valor) {
  if (valor === undefined || valor === null || valor === '') return '—';
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (MONTOS.includes(campo)) return dinero(valor);
  if (FECHAS.includes(campo)) return fechaCorta(valor);
  if (campo === 'porcentaje_descuento') return `${Number(valor)}%`;
  if (['estado', 'tipo_cobro'].includes(campo)) return VALORES[valor] || String(valor);
  return typeof valor === 'object' ? JSON.stringify(valor) : String(valor);
}

// La auditoría crece sin límite: se pagina en el servidor en lugar de descargarla completa.
export async function cargarPaginaAuditoria({
  pagina, porPagina, filtros, orden = 'fecha_creacion', direccion = 'desc',
}) {
  const [resultado, usuarios] = await Promise.all([
    obtenerPagina('auditoria', {
      pagina, porPagina, filtros, orden, direccion,
    }),
    obtenerTodos('usuarios'),
  ]);
  const usuarioPorId = Object.fromEntries(usuarios.map((u) => [u.id, u]));
  return {
    total: resultado.total,
    ultimaPagina: resultado.last_page,
    registros: resultado.data.map((r) => ({ ...r, usuario: usuarioPorId[r.id_usuario] || null })),
    usuarios: [...usuarios].sort((a, b) => a.nombre_usuario.localeCompare(b.nombre_usuario, 'es', { numeric: true })),
  };
}

export async function resumenAuditoria(filtros) {
  const [total, ...porAccion] = await Promise.all([
    contar('auditoria', filtros),
    ...ACCIONES.map((accion) => contar('auditoria', { ...filtros, accion })),
  ]);
  return { total, porAccion: Object.fromEntries(ACCIONES.map((a, i) => [a, porAccion[i]])) };
}

// Lista de campos que cambiaron entre el valor anterior y el nuevo.
export function diferencias(registro) {
  const anterior = registro.valor_anterior || {};
  const nuevo = registro.valor_nuevo || {};
  return [...new Set([...Object.keys(anterior), ...Object.keys(nuevo)])]
    .filter((campo) => JSON.stringify(anterior[campo]) !== JSON.stringify(nuevo[campo]))
    // En el dinero se conocen todos los campos: los identificadores y fechas internas no aportan a quien lee.
    .filter((campo) => registro.nombre_tabla === 'calificaciones' || CAMPOS[campo])
    .map((campo) => ({ campo, anterior: anterior[campo], nuevo: nuevo[campo] }));
}

// Resumen de un evento para la tabla: hasta tres campos, con el antes y el después si es una modificación.
export function resumenCambios(registro) {
  const cambios = diferencias(registro);
  const lista = registro.nombre_tabla === 'calificaciones' ? cambios
    : PRINCIPALES.map((campo) => cambios.find((c) => c.campo === campo)).filter(Boolean);
  return (lista.length ? lista : cambios).slice(0, 3).map(({ campo, anterior, nuevo }) => {
    const antes = mostrarValor(campo, anterior);
    const despues = mostrarValor(campo, nuevo);
    if (registro.accion === 'Actualizar') return `${nombreCampo(campo)}: ${antes} → ${despues}`;
    return `${nombreCampo(campo)}: ${registro.accion === 'Eliminar' ? antes : despues}`;
  }).join(' · ');
}
