import api from './api';
import { enCache } from './cache';
import { estadoVisible } from './pagos';
import { promedio, promedioPonderado } from '../utils/notas';

// Portal del estudiante: una sola consulta de solo lectura (GET /api/estudiante/portal) con sus datos.

export const COLORES_ASIGNATURA = ['#60A5FA', '#10B981', '#8B5CF6', '#F59E0B', '#c2416b', '#14B8A6', '#F97316', '#A3E635'];
const DIAS_JS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function diaDeHoy() {
  return DIAS_JS[new Date().getDay()];
}

function aFecha(valor) {
  return valor ? new Date(String(valor).replace(' ', 'T')) : null;
}

function hora(valor) {
  return String(valor || '').slice(0, 5);
}

// Hijos vinculados al encargado con sesión iniciada.
export function obtenerHijos() {
  return enCache('encargado-hijos', async () => (await api.get('/api/encargado/hijos')).data);
}

// Sin `idHijo`: portal del estudiante con sesión. Con `idHijo`: portal de ese hijo (vista del encargado).
export function cargarPortalEstudiante(idHijo) {
  const url = idHijo ? `/api/encargado/hijos/${idHijo}/portal` : '/api/estudiante/portal';
  return enCache(`portal-estudiante-${idHijo || 'propio'}`, async () => {
    const { data } = await api.get(url);
    const nombresAsignaturas = [...new Set(data.clases.map((c) => c.asignatura))].sort();
    const color = (nombre) => COLORES_ASIGNATURA[nombresAsignaturas.indexOf(nombre) % COLORES_ASIGNATURA.length];
    const evaluacionPorId = Object.fromEntries(data.evaluaciones.map((e) => [e.id, e]));

    const clases = data.clases.map((c) => ({
      id: c.id,
      idCiclo: c.id_ciclo,
      asignatura: c.asignatura,
      codigo: c.codigo,
      descripcion: c.descripcion,
      docente: c.docente,
      color: color(c.asignatura),
      horarios: data.horarios.filter((h) => h.id_asignacion_curso === c.id)
        .map((h) => ({
          id: h.id, dia: h.dia_semana, inicio: hora(h.hora_inicio), fin: hora(h.hora_fin),
        })),
    }));

    const pagosPorCuenta = data.pagos.reduce((acc, p) => {
      (acc[p.id_cuenta_cobrar] = acc[p.id_cuenta_cobrar] || []).push(p);
      return acc;
    }, {});

    return {
      estudiante: data.estudiante,
      matriculas: data.matriculas,
      clases,
      // Orden de la semana de evaluaciones, o null si no hay una vigente para su grado.
      semanaEvaluaciones: data.semana_evaluaciones && {
        ...data.semana_evaluaciones,
        bloques: data.semana_evaluaciones.bloques.map((b) => ({
          ...b, color: nombresAsignaturas.includes(b.asignatura) ? color(b.asignatura) : '#949bab',
        })),
      },
      evaluaciones: data.evaluaciones.map((e) => ({
        ...e, ponderacion: Number(e.ponderacion), bloque: Number(e.bloque || 1),
      })),
      notas: data.calificaciones.map((c) => {
        const e = evaluacionPorId[c.id_evaluacion];
        return {
          idEvaluacion: c.id_evaluacion,
          idMatricula: c.id_matricula,
          idClase: e?.id_asignacion_curso,
          periodo: e?.periodo,
          bloque: Number(e?.bloque || 1),
          nota: Number(c.nota),
          ponderacion: Number(e?.ponderacion || 0),
        };
      }).filter((n) => n.idClase),
      asistencias: data.asistencias.map((a) => ({
        id: a.id,
        idMatricula: a.id_matricula,
        idClase: a.id_asignacion_curso,
        fecha: String(a.fecha).slice(0, 10),
        estado: a.estado,
      })),
      tareas: data.tareas.map((t) => ({
        ...t, entrega: aFecha(t.fecha_entrega), publicacion: aFecha(t.fecha_publicacion),
      })),
      cuentas: data.cuentas.map((c) => {
        const pagos = pagosPorCuenta[c.id] || [];
        const abonado = pagos.reduce((s, p) => s + Number(p.monto_pago), 0);
        const total = Number(c.monto_original) + Number(c.monto_mora || 0);
        return {
          ...c, pagos, abonado, total, saldo: Number(c.saldo_pendiente), estadoVisible: estadoVisible(c, abonado),
        };
      }),
      pagos: data.pagos,
      // Historial completo (vigentes y anulados), del más reciente al más antiguo.
      demeritos: data.demeritos || [],
    };
  });
}

// Datos del ciclo elegido: la matrícula, sus clases y lo que les corresponde.
export function datosDelCiclo(datos, idCiclo) {
  const matricula = datos.matriculas.find((m) => String(m.id_ciclo) === String(idCiclo)) || datos.matriculas[0] || null;
  if (!matricula) {
    return {
      matricula: null, clases: [], evaluaciones: [], notas: [], asistencias: [], tareas: [],
    };
  }
  const clases = datos.clases.filter((c) => c.idCiclo === matricula.id_ciclo);
  const ids = new Set(clases.map((c) => c.id));
  return {
    matricula,
    clases,
    evaluaciones: datos.evaluaciones.filter((e) => ids.has(e.id_asignacion_curso)),
    notas: datos.notas.filter((n) => n.idMatricula === matricula.id_matricula),
    asistencias: datos.asistencias.filter((a) => a.idMatricula === matricula.id_matricula),
    tareas: datos.tareas.filter((t) => ids.has(t.id_asignacion_curso)),
  };
}

// Promedio de una asignatura: ponderado por período (o solo el período indicado) y luego la media.
export function promedioAsignatura(notas, idClase, periodo) {
  const propias = notas.filter((n) => n.idClase === idClase && (!periodo || String(n.periodo) === String(periodo)));
  const periodos = [...new Set(propias.map((n) => n.periodo))];
  const valores = periodos
    .map((p) => promedioPonderado(propias.filter((n) => n.periodo === p)))
    .filter((v) => v !== null);
  return promedio(valores);
}

// Pendiente = publicada y con plazo vigente; vencida = publicada con plazo pasado; finalizada = cerrada por el docente.
export function estadoTarea(tarea, ahora = new Date()) {
  if (tarea.estado === 'finalizada') return 'finalizada';
  return tarea.entrega && tarea.entrega < ahora ? 'vencida' : 'pendiente';
}
