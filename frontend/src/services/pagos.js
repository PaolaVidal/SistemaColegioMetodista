import api from './api';
import { obtenerCicloActivo, obtenerSeccionesConGrado } from './catalogos';
import { crear, obtenerTodos } from './recursos';

function redondear(valor) {
  return Math.round(valor * 100) / 100;
}

// Estado visible: la base guarda pendiente/pagado/vencido/cancelado; "parcial" es una cuenta pendiente con abonos.
export function estadoVisible(cuenta, abonado) {
  if (cuenta.estado !== 'pendiente') return cuenta.estado;
  return abonado > 0 ? 'parcial' : 'pendiente';
}

// Las pagadas y las canceladas (de un arancel desactivado) ya no se cobran.
export function porCobrar(cuenta) {
  return cuenta.estado === 'pendiente' || cuenta.estado === 'vencido';
}

// Lo que compromete una cuenta: su total o, si se canceló, solo lo que se alcanzó a pagar.
export function comprometido(cuenta) {
  return cuenta.estado === 'cancelado' ? cuenta.abonado : cuenta.total;
}

export async function cargarFinanzas() {
  const { activo: ciclo } = await obtenerCicloActivo();
  const [cuentas, pagos, estudiantes, matriculas, { secciones }, aranceles] = await Promise.all([
    obtenerTodos('cuentas-por-cobrar'),
    obtenerTodos('pagos'),
    obtenerTodos('estudiantes'),
    ciclo ? obtenerTodos('matriculas', { id_ciclo: ciclo.id }) : [],
    obtenerSeccionesConGrado(ciclo?.id),
    obtenerTodos('aranceles-base'),
  ]);
  const arancelPorId = Object.fromEntries(aranceles.map((a) => [a.id, a]));

  const seccionPorId = Object.fromEntries(secciones.map((s) => [s.id, s]));
  const ubicacionPorEstudiante = Object.fromEntries(matriculas.map((m) => {
    const seccion = seccionPorId[m.id_seccion];
    return [m.id_estudiante, {
      grado: seccion?.grado || null, idGrado: seccion?.id_grado || null, seccion: seccion?.nombre?.trim(),
    }];
  }));
  const estudiantesDetalle = estudiantes.map((e) => ({ ...e, ...(ubicacionPorEstudiante[e.id] || {}) }));
  const estudiantePorId = Object.fromEntries(estudiantesDetalle.map((e) => [e.id, e]));

  const abonadoPorCuenta = pagos.reduce((acc, p) => ({
    ...acc, [p.id_cuenta_cobrar]: (acc[p.id_cuenta_cobrar] || 0) + Number(p.monto_pago),
  }), {});

  const listaCuentas = cuentas.map((c) => {
    const abonado = redondear(abonadoPorCuenta[c.id] || 0);
    return {
      ...c,
      estudiante: estudiantePorId[c.id_estudiante] || null,
      total: redondear(Number(c.monto_original) + Number(c.monto_mora || 0)),
      abonado,
      saldo: Number(c.saldo_pendiente),
      // Cobrada por debajo del monto del arancel: tiene un descuento o beca aplicada.
      conDescuento: Number(c.monto_original) < Number(arancelPorId[c.id_arancel]?.monto_estandar || 0),
      estadoVisible: estadoVisible(c, abonado),
    };
  });
  const cuentaPorId = Object.fromEntries(listaCuentas.map((c) => [c.id, c]));

  return {
    estudiantes: estudiantesDetalle,
    cuentas: listaCuentas,
    pagos: pagos.map((p) => ({
      ...p,
      cuenta: cuentaPorId[p.id_cuenta_cobrar] || null,
      estudiante: cuentaPorId[p.id_cuenta_cobrar]?.estudiante || null,
    })),
  };
}

// El servidor asigna el número de comprobante (REC-AAAAMMDD-0001) y lo devuelve en la respuesta.
export function registrarPago({
  idCuenta, monto, fecha, concepto,
}) {
  return crear('pagos', {
    id_cuenta_cobrar: idCuenta,
    monto_pago: monto,
    fecha_pago: fecha,
    concepto,
  });
}

// Quita al estudiante un cobro sin pagos; con `todas`, también las demás cuotas sin pagar del mismo arancel.
export async function quitarCobro(idCuenta, todas = false) {
  const { data } = await api.post(`/api/cuentas-por-cobrar/${idCuenta}/quitar`, { todas });
  return data;
}

// Nueva fecha de vencimiento: `dias` a partir de hoy o de su vencimiento, si aún no llega.
export async function reagendarCobro(idCuenta, dias) {
  const { data } = await api.post(`/api/cuentas-por-cobrar/${idCuenta}/reagendar`, { dias });
  return data;
}

// El servidor devuelve el monto al saldo de la cuota y guarda una copia en el historial.
export async function eliminarPago(id, motivo) {
  await api.delete(`/api/pagos/${id}`, { data: { motivo: motivo || null } });
}

// Pagos eliminados, del más reciente al más antiguo.
export async function cargarPagosEliminados() {
  return (await obtenerTodos('pagos-eliminados')).reverse();
}

export function diasVencido(fechaVencimiento) {
  const vence = new Date(`${String(fechaVencimiento).slice(0, 10)}T00:00:00`);
  return Math.max(0, Math.floor((Date.now() - vence.getTime()) / 86400000));
}
