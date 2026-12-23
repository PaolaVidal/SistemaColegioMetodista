import api from './api';
import { obtenerCicloActivo } from './catalogos';
import {
  actualizar, crear, eliminar, obtenerRecientes, obtenerTodos,
} from './recursos';
import {
  EXAMEN, PERIODOS_POR_DEFECTO, RECUPERACION, promedioPonderado,
} from '../utils/notas';

// La API limita cada recurso a las asignaciones del docente con sesión iniciada
// (ver ResourcePolicy::aplicarAlcance), así que aquí solo se combinan los datos.

export const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
const DIAS_JS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function diaDeFecha(fecha) {
  return DIAS_JS[new Date(`${fecha}T00:00:00`).getDay()];
}

export function hoyISO() {
  const ahora = new Date();
  const local = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function hora(valor) {
  return String(valor || '').slice(0, 5);
}

function porId(lista) {
  return Object.fromEntries(lista.map((x) => [x.id, x]));
}

function ordenarHorarios(lista) {
  return [...lista].sort((a, b) => DIAS_SEMANA.indexOf(a.dia) - DIAS_SEMANA.indexOf(b.dia)
    || a.inicio.localeCompare(b.inicio));
}

// Perfil del docente, ciclos, clases (asignaciones), secciones y estudiantes matriculados en ellas.
export async function cargarContextoDocente() {
  const [
    { ciclos, activo }, perfiles, asignaciones, asignaturas, secciones, grados, matriculas, estudiantes, horarios,
    periodosGrado,
  ] = await Promise.all([
    obtenerCicloActivo(),
    obtenerTodos('docentes'),
    obtenerTodos('asignaciones-cursos'),
    obtenerTodos('asignaturas'),
    obtenerTodos('secciones'),
    obtenerTodos('grados'),
    obtenerTodos('matriculas', { estado: true }),
    obtenerTodos('estudiantes'),
    obtenerTodos('horarios'),
    obtenerTodos('periodos-grado'),
  ]);

  // Períodos configurados por el administrador para cada grado en cada ciclo.
  const periodosDe = (idCiclo, idGrado) => periodosGrado
    .find((p) => p.id_ciclo === idCiclo && p.id_grado === idGrado)?.cantidad_periodos ?? PERIODOS_POR_DEFECTO;

  const asignaturaPorId = porId(asignaturas);
  const gradoPorId = porId(grados);
  const estudiantePorId = porId(estudiantes);
  const cicloPorId = porId(ciclos);

  const matriculasPorSeccion = matriculas.reduce((acc, m) => {
    const llave = `${m.id_ciclo}|${m.id_seccion}`;
    (acc[llave] = acc[llave] || []).push(m);
    return acc;
  }, {});

  const alumnosDe = (idCiclo, idSeccion) => (matriculasPorSeccion[`${idCiclo}|${idSeccion}`] || [])
    .map((m) => ({ ...estudiantePorId[m.id_estudiante], idMatricula: m.id }))
    .filter((e) => e.id)
    .sort((a, b) => a.apellidos.localeCompare(b.apellidos) || a.nombres.localeCompare(b.nombres));

  const seccionPorId = Object.fromEntries(secciones.map((s) => [s.id, {
    id: s.id,
    nombre: String(s.nombre).trim(),
    idGrado: s.id_grado,
    grado: gradoPorId[s.id_grado]?.nombre || '—',
    idCiclo: s.id_ciclo,
    capacidad: s.capacidad,
  }]));

  const clases = asignaciones.map((a) => {
    const seccion = seccionPorId[a.id_seccion] || { nombre: '—', grado: '—' };
    const asignatura = asignaturaPorId[a.id_asignatura] || { nombre: '—', codigo: '' };
    return {
      id: a.id,
      idCiclo: a.id_ciclo,
      idSeccion: a.id_seccion,
      idGrado: seccion.idGrado,
      asignatura,
      grado: seccion.grado,
      seccion: seccion.nombre,
      etiqueta: `${asignatura.nombre} · ${seccion.grado} ${seccion.nombre}`,
      periodos: periodosDe(a.id_ciclo, seccion.idGrado),
      horarios: ordenarHorarios(horarios.filter((h) => h.id_asignacion_curso === a.id).map((h) => ({
        id: h.id, dia: h.dia_semana, inicio: hora(h.hora_inicio), fin: hora(h.hora_fin),
      }))),
      estudiantes: alumnosDe(a.id_ciclo, a.id_seccion),
    };
  }).sort((a, b) => (a.idGrado || 0) - (b.idGrado || 0) || a.seccion.localeCompare(b.seccion)
    || a.asignatura.nombre.localeCompare(b.asignatura.nombre));

  const seccionesDocente = Object.values(seccionPorId).map((s) => ({
    ...s,
    ciclo: cicloPorId[s.idCiclo] || null,
    clases: clases.filter((c) => c.idSeccion === s.id),
    estudiantes: alumnosDe(s.idCiclo, s.id),
  })).filter((s) => s.clases.length > 0)
    .sort((a, b) => a.idGrado - b.idGrado || a.nombre.localeCompare(b.nombre));

  return {
    docente: perfiles[0] || null,
    ciclos,
    cicloActivo: activo,
    clases,
    secciones: seccionesDocente,
  };
}

// Asistencias, evaluaciones y calificaciones de las clases del docente, con promedios ya calculados.
export async function cargarRendimientoDocente() {
  const [asistencias, evaluaciones, calificaciones] = await Promise.all([
    obtenerTodos('asistencias'),
    obtenerTodos('evaluaciones'),
    obtenerTodos('calificaciones'),
  ]);
  const evaluacionPorId = porId(evaluaciones);

  const notas = calificaciones.map((c) => {
    const evaluacion = evaluacionPorId[c.id_evaluacion];
    return {
      idMatricula: c.id_matricula,
      idClase: evaluacion?.id_asignacion_curso,
      periodo: evaluacion?.periodo,
      bloque: Number(evaluacion?.bloque || 1),
      nota: Number(c.nota),
      ponderacion: Number(evaluacion?.ponderacion || 0),
    };
  }).filter((n) => n.idClase);

  return {
    asistencias: asistencias.map((a) => ({
      id: a.id,
      idMatricula: a.id_matricula,
      idClase: a.id_asignacion_curso,
      fecha: String(a.fecha).slice(0, 10),
      estado: a.estado,
    })),
    evaluaciones,
    notas,
  };
}

// Promedio de una matrícula en una clase: media de los promedios ponderados de cada período con notas.
export function promedioEnClase(notas, idMatricula, idClase) {
  const propias = notas.filter((n) => n.idMatricula === idMatricula && n.idClase === idClase);
  const periodos = [...new Set(propias.map((n) => n.periodo))];
  const valores = periodos
    .map((p) => promedioPonderado(propias.filter((n) => n.periodo === p)))
    .filter((v) => v !== null);
  if (!valores.length) return null;
  return Math.round((valores.reduce((a, b) => a + b, 0) / valores.length) * 100) / 100;
}

// Grados donde el docente es encargado (lo asigna el administrador), con todo su rendimiento.
export async function cargarGradosACargo() {
  const { data } = await api.get('/api/docente/grados-a-cargo');
  return data.map((g) => ({
    ...g,
    notas: g.calificaciones.map((c) => {
      const evaluacion = g.evaluaciones.find((e) => e.id === c.id_evaluacion);
      return {
        idMatricula: c.id_matricula,
        idClase: evaluacion?.id_asignacion_curso,
        periodo: evaluacion?.periodo,
        bloque: Number(evaluacion?.bloque || 1),
        nota: Number(c.nota),
        ponderacion: Number(evaluacion?.ponderacion || 0),
      };
    }),
  }));
}

export async function obtenerAnunciosRecientes(cantidad = 3) {
  return obtenerRecientes('anuncios', cantidad, {}, 'fecha_publicacion');
}

export async function obtenerFichaEstudiante(idEstudiante) {
  const [ficha] = await obtenerTodos('fichas-estudiantes', { id_estudiante: idEstudiante });
  return ficha || null;
}

// --- Asistencia por clase y fecha ---
export async function obtenerListaAsistencia(idClase, fecha) {
  const { data } = await api.get(`/api/asignaciones/${idClase}/asistencias`, { params: { fecha } });
  return data.estudiantes;
}

export async function guardarAsistencia(idClase, fecha, registros) {
  const { data } = await api.put(`/api/asignaciones/${idClase}/asistencias/${fecha}`, { asistencias: registros });
  return data.estudiantes;
}

export async function obtenerFechasAsistencia(idClase) {
  return obtenerTodos('asistencias', { id_asignacion_curso: idClase });
}

// --- Evaluaciones y calificaciones ---
export async function obtenerEvaluaciones(idClase) {
  const { data } = await api.get(`/api/asignaciones/${idClase}/evaluaciones`);
  return data.map((e) => ({ ...e, ponderacion: Number(e.ponderacion), bloque: Number(e.bloque || 1) }));
}

export async function obtenerNotasEvaluacion(idEvaluacion) {
  const { data } = await api.get(`/api/evaluaciones/${idEvaluacion}/calificaciones`);
  return data.calificaciones;
}

export async function guardarNotasEvaluacion(idEvaluacion, calificaciones) {
  const { data } = await api.put(`/api/evaluaciones/${idEvaluacion}/calificaciones`, { calificaciones });
  return data.calificaciones;
}

// Actividades de los bloques 1 y 2: nombre, ponderación, período y bloque. Del examen y de la recuperación
// (30 % fijo) solo se envía el nombre al editarlos; al crearlos el servidor les asigna el 30 %.
export function guardarEvaluacion(evaluacion) {
  const fija = [EXAMEN, RECUPERACION].includes(Number(evaluacion.bloque));
  const datos = fija ? { nombre: evaluacion.nombre.trim() } : {
    nombre: evaluacion.nombre.trim(),
    ponderacion: Number(evaluacion.ponderacion),
    periodo: Number(evaluacion.periodo),
    bloque: Number(evaluacion.bloque),
  };
  if (evaluacion.id) return actualizar('evaluaciones', evaluacion.id, datos);
  return crear('evaluaciones', {
    ...datos,
    periodo: Number(evaluacion.periodo),
    bloque: Number(evaluacion.bloque),
    id_asignacion_curso: evaluacion.idClase,
  });
}

export function eliminarEvaluacion(id) {
  return eliminar('evaluaciones', id);
}

// --- Tareas (avisos de entrega; no reciben archivos) ---
// Las fechas son "timestamp without time zone": se tratan como hora local.
export function aFecha(valor) {
  return valor ? new Date(String(valor).replace(' ', 'T')) : null;
}

export async function obtenerTareas() {
  const tareas = await obtenerTodos('tareas');
  return tareas.map((t) => ({ ...t, entrega: aFecha(t.fecha_entrega), publicacion: aFecha(t.fecha_publicacion) }));
}

export function guardarTarea(tarea) {
  const datos = {
    id_asignacion_curso: Number(tarea.idClase),
    titulo: tarea.titulo.trim(),
    descripcion: tarea.descripcion.trim() || null,
    fecha_publicacion: `${tarea.fechaPublicacion} ${tarea.horaPublicacion}:00`,
    fecha_entrega: `${tarea.fechaEntrega} ${tarea.horaEntrega}:00`,
    estado: tarea.estado,
  };
  return tarea.id ? actualizar('tareas', tarea.id, datos) : crear('tareas', datos);
}

export function cambiarEstadoTarea(id, estado) {
  return actualizar('tareas', id, { estado });
}

export function eliminarTarea(id) {
  return eliminar('tareas', id);
}

// --- Planificaciones (documentos de clase) ---
export const MAXIMO_ARCHIVO_MB = 10;
export const EXTENSIONES_PLANIFICACION = [
  'pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'odp', 'jpg', 'jpeg', 'png',
];

export async function obtenerPlanificaciones() {
  const { data } = await api.get('/api/planificaciones');
  return data;
}

export async function guardarPlanificacion(planificacion) {
  const datos = new FormData();
  // Al crear, el mismo documento puede aplicarse a varias clases; al editar se cambia una sola.
  if (planificacion.id) datos.append('id_asignacion_curso', planificacion.idClase);
  else planificacion.clases.forEach((id) => datos.append('clases[]', id));
  datos.append('titulo', planificacion.titulo.trim());
  datos.append('descripcion', planificacion.descripcion.trim());
  // Las fechas las calcula el servidor según la entrega y el nivel de la clase.
  datos.append('entrega', planificacion.entrega);
  if (planificacion.archivo) datos.append('archivo', planificacion.archivo);
  const url = planificacion.id ? `/api/planificaciones/${planificacion.id}` : '/api/planificaciones';
  const { data } = await api.post(url, datos);
  return data;
}

export async function eliminarPlanificacion(id) {
  await api.delete(`/api/planificaciones/${id}`);
}

// Entregas de planificaciones de cada ciclo y nivel (las define el administrador).
export async function obtenerRangosEntregas() {
  const { data } = await api.get('/api/entregas-planificacion');
  return data;
}

export async function guardarRangosEntregas(idCiclo, nivel, entregas) {
  const { data } = await api.put(`/api/entregas-planificacion/${idCiclo}`, { nivel, entregas });
  return data;
}

// Descarga el documento con la sesión actual (cookies) y lo entrega al navegador con su nombre original.
export async function descargarPlanificacion(planificacion) {
  const { data } = await api.get(`/api/planificaciones/${planificacion.id}/archivo`, { responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = planificacion.nombre_archivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}
