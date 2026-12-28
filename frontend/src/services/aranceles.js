import { fechaIso } from '../utils/formato';
import api from './api';
import { obtenerCicloActivo, obtenerSeccionesConGrado } from './catalogos';
import {
  actualizar, crear, eliminar, obtenerTodos,
} from './recursos';

export const TIPOS_COBRO = {
  unico: 'Pago único',
  mensual: 'Mensual',
};

export const MOTIVOS_DESCUENTO = [
  'Beca académica', 'Beca deportiva', 'Beca socioeconómica', 'Descuento por hermanos',
  'Hijo de personal del colegio', 'Convenio institucional',
];

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre',
  'noviembre', 'diciembre'];

function redondear(valor) {
  return Math.round(Number(valor) * 100) / 100;
}

function fechaLocal(texto) {
  return new Date(`${String(texto).slice(0, 10)}T00:00:00`);
}

export function sumarDias(texto, dias) {
  const fecha = fechaLocal(texto);
  fecha.setDate(fecha.getDate() + dias);
  return fechaIso(fecha);
}

// Fecha en que vencería un arancel único para quien se matricule hoy (misma regla que el servidor):
// su fecha límite o, si ya pasó, los días de plazo a partir de hoy.
export function vencimientoUnico(arancel) {
  const hoy = fechaIso(new Date());
  const limite = String(arancel.fecha_vencimiento || '').slice(0, 10);
  return limite >= hoy ? limite : sumarDias(hoy, Number(arancel.dias_plazo) || 0);
}

// Meses que se cobrarán de un arancel mensual (misma regla que el servidor):
// si el ciclo está en curso, desde el mes actual; si no, desde el inicio del ciclo.
export function mesesACobrar(arancel, ciclo) {
  if (!ciclo) return [];
  const inicio = fechaLocal(ciclo.fecha_inicio);
  const fin = fechaLocal(ciclo.fecha_fin);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const desde = hoy >= inicio && hoy <= fin
    ? new Date(hoy.getFullYear(), hoy.getMonth(), 1)
    : new Date(inicio.getFullYear(), inicio.getMonth(), 1);
  if (arancel.tipo_cobro !== 'mensual') return [`${arancel.nombre_concepto} ${inicio.getFullYear()}`];
  const meses = [];
  for (let mes = new Date(desde); mes <= fin; mes = new Date(mes.getFullYear(), mes.getMonth() + 1, 1)) {
    meses.push(`${MESES[mes.getMonth()]} ${mes.getFullYear()}`);
  }
  return meses;
}

// Meses entre el inicio y el fin del ciclo, y el que corresponde a hoy (o el más cercano dentro del ciclo).
export function mesesDelCiclo(ciclo) {
  if (!ciclo) return { meses: [], actual: '' };
  const inicio = fechaLocal(ciclo.fecha_inicio);
  const fin = fechaLocal(ciclo.fecha_fin);
  const meses = [];
  for (let mes = new Date(inicio.getFullYear(), inicio.getMonth(), 1); mes <= fin;
    mes = new Date(mes.getFullYear(), mes.getMonth() + 1, 1)) {
    meses.push({ valor: fechaIso(mes).slice(0, 7), texto: `${MESES[mes.getMonth()]} ${mes.getFullYear()}` });
  }
  const hoy = fechaIso(new Date()).slice(0, 7);
  const pasados = meses.filter((m) => m.valor <= hoy);
  return { meses, actual: (pasados[pasados.length - 1] || meses[0])?.valor || '' };
}

// Monto con descuento a partir de un porcentaje o de un monto final.
export function calcularDescuento(estandar, { modo, valor }) {
  const base = Number(estandar);
  const numero = Number(valor);
  if (modo === 'monto') {
    const monto = Math.min(base, Math.max(0, numero));
    return { monto: redondear(monto), porcentaje: base > 0 ? redondear((1 - monto / base) * 100) : 0 };
  }
  const porcentaje = Math.min(100, Math.max(0, numero));
  return { porcentaje: redondear(porcentaje), monto: redondear(base * (1 - porcentaje / 100)) };
}

export async function cargarAranceles() {
  const { ciclos, activo } = await obtenerCicloActivo();
  const [aranceles, descuentos, estudiantes, cuentas, pagos] = await Promise.all([
    obtenerTodos('aranceles-base'),
    obtenerTodos('descuentos-alumnos'),
    obtenerTodos('estudiantes'),
    obtenerTodos('cuentas-por-cobrar'),
    obtenerTodos('pagos'),
  ]);
  const cicloPorId = Object.fromEntries(ciclos.map((c) => [c.id, c]));
  const estudiantePorId = Object.fromEntries(estudiantes.map((e) => [e.id, e]));
  const contarPor = (lista, clave) => lista.reduce((acc, x) => ({ ...acc, [clave(x)]: (acc[clave(x)] || 0) + 1 }), {});
  const cuentasPorArancel = contarPor(cuentas, (c) => c.id_arancel);
  const arancelPorCuenta = Object.fromEntries(cuentas.map((c) => [c.id, c.id_arancel]));
  const pagosPorArancel = contarPor(pagos, (p) => arancelPorCuenta[p.id_cuenta_cobrar]);
  const sinPagar = cuentas.filter((c) => c.estado === 'pendiente' || c.estado === 'vencido');
  const sinPagarPorArancel = contarPor(sinPagar, (c) => c.id_arancel);
  const canceladasPorArancel = contarPor(cuentas.filter((c) => c.estado === 'cancelado'), (c) => c.id_arancel);
  const descuentosPorArancel = contarPor(descuentos, (d) => d.id_arancel);

  const listaAranceles = aranceles.map((a) => ({
    ...a,
    ciclo: cicloPorId[a.id_ciclo] || null,
    cuentas: cuentasPorArancel[a.id] || 0,
    descuentos: descuentosPorArancel[a.id] || 0,
    pagos: pagosPorArancel[a.id] || 0,
    sinPagar: sinPagarPorArancel[a.id] || 0,
    canceladas: canceladasPorArancel[a.id] || 0,
  })).sort((a, b) => String(b.ciclo?.fecha_inicio).localeCompare(String(a.ciclo?.fecha_inicio))
    || a.nombre_concepto.localeCompare(b.nombre_concepto));
  const arancelPorId = Object.fromEntries(listaAranceles.map((a) => [a.id, a]));

  // Cuotas aún no pagadas por estudiante y arancel (las que un descuento modificaría).
  const pendientes = contarPor(sinPagar, (c) => `${c.id_estudiante}-${c.id_arancel}`);

  return {
    ciclos,
    cicloActivo: activo,
    pendientes,
    aranceles: listaAranceles,
    estudiantes: [...estudiantes].sort((a, b) => a.apellidos.localeCompare(b.apellidos)
      || a.nombres.localeCompare(b.nombres)),
    descuentos: descuentos.map((d) => ({
      ...d,
      estudiante: estudiantePorId[d.id_estudiante] || null,
      arancel: arancelPorId[d.id_arancel] || null,
    })),
  };
}

export function guardarArancel(id, datos) {
  return id ? actualizar('aranceles-base', id, datos) : crear('aranceles-base', datos);
}

// Desactivar cancela los cobros sin pagar; activar los vuelve a cobrar. Devuelve cuántos cambiaron.
export async function cambiarEstadoArancel(id, activo) {
  const { data } = await api.patch(`/api/aranceles-base/${id}/estado`, { activo });
  return data;
}

// Estudiantes activos con matrícula activa en el ciclo, y sus grados y secciones con la cantidad de estudiantes.
export async function cargarMatriculados(idCiclo) {
  const [matriculas, estudiantes, { secciones }] = await Promise.all([
    obtenerTodos('matriculas', { id_ciclo: idCiclo, estado: true }),
    obtenerTodos('estudiantes', { activo: true }),
    obtenerSeccionesConGrado(idCiclo),
  ]);
  const estudiantePorId = Object.fromEntries(estudiantes.map((e) => [e.id, e]));
  const conteo = matriculas.filter((m) => estudiantePorId[m.id_estudiante])
    .reduce((acc, m) => ({ ...acc, [m.id_seccion]: (acc[m.id_seccion] || 0) + 1 }), {});
  const lista = secciones.filter((s) => conteo[s.id])
    .map((s) => ({
      id: s.id, idGrado: s.id_grado, grado: s.grado, nombre: `${s.grado} — ${s.nombre.trim()}`, total: conteo[s.id],
    }))
    .sort((a, b) => a.idGrado - b.idGrado || a.nombre.localeCompare(b.nombre));
  const nombreSeccion = Object.fromEntries(lista.map((s) => [s.id, s.nombre]));
  const grados = [...new Set(lista.map((s) => s.idGrado))].map((id) => {
    const suyas = lista.filter((s) => s.idGrado === id);
    return { id, nombre: suyas[0].grado, total: suyas.reduce((suma, s) => suma + s.total, 0) };
  });
  return {
    grados,
    secciones: lista,
    estudiantes: matriculas.filter((m) => estudiantePorId[m.id_estudiante])
      .map((m) => ({ ...estudiantePorId[m.id_estudiante], seccion: nombreSeccion[m.id_seccion] || '' }))
      .sort((a, b) => a.apellidos.localeCompare(b.apellidos) || a.nombres.localeCompare(b.nombres)),
  };
}

// `datos`: { alcance: 'todos' | 'grados' | 'secciones' | 'estudiantes', ids, desde: 'AAAA-MM' (solo mensuales) }.
export async function asignarArancel(id, datos) {
  const { data } = await api.post(`/api/aranceles-base/${id}/asignar`, datos);
  return data;
}

// Lo que se crearía al asignar, sin guardar nada.
export function simularAsignacion(id, datos) {
  return asignarArancel(id, { ...datos, simular: true });
}

// Si el arancel tiene pagos, el servidor responde 409 con la cantidad y no elimina nada.
export function eliminarArancel(id) {
  return eliminar('aranceles-base', id);
}

export function guardarDescuento(id, datos) {
  return id ? actualizar('descuentos-alumnos', id, datos) : crear('descuentos-alumnos', datos);
}

export function eliminarDescuento(id) {
  return eliminar('descuentos-alumnos', id);
}

// Matrícula con sus aranceles: crea la matrícula, los descuentos y las cuentas por cobrar.
export async function inscribir(datos) {
  const { data } = await api.post('/api/inscripciones', datos);
  return data;
}
