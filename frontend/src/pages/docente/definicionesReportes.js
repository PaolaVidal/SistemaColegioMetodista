import {
  AlertTriangle, BookOpen, Calendar, ClipboardList, FileText, ListChecks, UserCheck, Users,
} from 'lucide-react';
import {
  cargarGradosACargo, cargarRendimientoDocente, obtenerEvaluaciones, obtenerFechasAsistencia, obtenerNotasEvaluacion,
  obtenerPlanificaciones, obtenerTareas, promedioEnClase,
} from '../../services/portalDocente';
import { nombreCiclo, nombreCompleto } from '../../utils/formato';
import {
  NIVELES_NOTA, NOTA_MINIMA, formatoNota, nivelNota, nombrePeriodo, promedio, promedioPonderado,
} from '../../utils/notas';
import { porcentajeAsistencia } from '../admin/asistencia/estados';
import { COLOR_ASISTENCIA } from '../admin/dashboard/colores';

// Reportes del docente. Igual que en el panel administrativo, cada reporte declara sus filtros y
// una función `generar(filtros, catalogo)` que devuelve KPIs, gráfico y tabla (para ver, imprimir o CSV).
// El catálogo es el contexto del docente: solo contiene sus clases, secciones y estudiantes.

const ESTADOS_TAREA = { borrador: 'Borrador', publicada: 'Publicada', finalizada: 'Finalizada' };

const clasesDelCiclo = (c, f) => c.clases.filter((x) => !f.ciclo || String(x.idCiclo) === f.ciclo);
const opcionesCiclo = (c) => c.ciclos.map((x) => [String(x.id), nombreCiclo(x)]);
const opcionesClase = (c, f = {}) => clasesDelCiclo(c, f)
  .map((x) => [String(x.id), `${x.asignatura.nombre} — ${x.grado} ${x.seccion}`]);

const filtroCiclo = {
  id: 'ciclo', etiqueta: 'Ciclo', opciones: opcionesCiclo, inicial: (c) => String(c.cicloActivo?.id || ''),
};
const filtroClaseRequerida = {
  id: 'clase', etiqueta: 'Clase', requerido: true, dependeDe: ['ciclo'], opciones: opcionesClase,
};
const filtroClase = { ...filtroClaseRequerida, requerido: false };
const filtroPeriodo = {
  id: 'periodo',
  etiqueta: 'Período',
  dependeDe: ['clase'],
  vacio: 'Todo el ciclo',
  opciones: (c, f) => {
    const clase = c.clases.find((x) => String(x.id) === f.clase);
    const total = clase?.periodos || 0;
    return Array.from({ length: total }, (_, i) => [String(i + 1), nombrePeriodo(i + 1)]);
  },
};

function claseElegida(c, f) {
  return c.clases.find((x) => String(x.id) === f.clase);
}

function porcentajeTexto(valor) {
  return valor === null || valor === undefined ? '—' : `${Math.round(valor * 10) / 10}%`;
}

function distribucionNiveles(valores) {
  return NIVELES_NOTA.map((n) => ({
    nombre: n.etiqueta, color: n.color, valor: valores.filter((v) => nivelNota(v).clave === n.clave).length,
  })).filter((d) => d.valor > 0);
}

async function reporteNotasClase(f, c) {
  const clase = claseElegida(c, f);
  const evaluaciones = (await obtenerEvaluaciones(clase.id))
    .filter((e) => !f.periodo || String(e.periodo) === f.periodo);
  const listas = await Promise.all(evaluaciones.map((e) => obtenerNotasEvaluacion(e.id)));
  const notaDe = Object.fromEntries(evaluaciones.map((e, i) => [
    e.id, Object.fromEntries(listas[i].filter((n) => n.nota !== null).map((n) => [n.id_matricula, Number(n.nota)])),
  ]));
  const notas = evaluaciones.flatMap((e) => Object.entries(notaDe[e.id]).map(([idMatricula, nota]) => ({
    idMatricula: Number(idMatricula),
    idClase: clase.id,
    periodo: e.periodo,
    bloque: e.bloque,
    nota,
    ponderacion: e.ponderacion,
  })));
  const filas = clase.estudiantes.map((e) => ({
    e,
    notas: evaluaciones.map((ev) => notaDe[ev.id][e.idMatricula]),
    promedio: f.periodo
      ? promedioPonderado(notas.filter((n) => n.idMatricula === e.idMatricula))
      : promedioEnClase(notas, e.idMatricula, clase.id),
  }));
  const conNota = filas.filter((x) => x.promedio !== null);
  const etiquetaEval = (ev) => (f.periodo ? ev.nombre : `${ev.nombre} (P${ev.periodo})`);
  return {
    kpis: [
      { etiqueta: 'Promedio de la clase', valor: formatoNota(promedio(conNota.map((x) => x.promedio))), detalle: 'Promedio ponderado' },
      { etiqueta: 'Aprobados', valor: conNota.filter((x) => x.promedio >= NOTA_MINIMA).length, detalle: `Promedio ≥ ${NOTA_MINIMA}` },
      { etiqueta: 'En riesgo', valor: conNota.filter((x) => x.promedio < NOTA_MINIMA).length, detalle: `Promedio < ${NOTA_MINIMA}` },
      { etiqueta: 'Evaluaciones', valor: evaluaciones.length, detalle: f.periodo ? nombrePeriodo(Number(f.periodo), clase.periodos) : 'Todo el ciclo' },
    ],
    grafico: { tipo: 'pastel', titulo: 'Estudiantes por nivel', datos: distribucionNiveles(conNota.map((x) => x.promedio)) },
    columnas: ['N.º', 'Estudiante', 'NIE', ...evaluaciones.map(etiquetaEval), 'Promedio', 'Nivel'],
    filas: filas.map((x, i) => [i + 1, `${x.e.apellidos}, ${x.e.nombres}`, x.e.codigo_nie,
      ...x.notas.map(formatoNota), formatoNota(x.promedio), x.promedio === null ? 'Sin notas' : nivelNota(x.promedio).etiqueta]),
  };
}

async function reporteAsistenciaClase(f, c) {
  const clase = claseElegida(c, f);
  const registros = (await obtenerFechasAsistencia(clase.id))
    .map((r) => ({ ...r, fecha: String(r.fecha).slice(0, 10) }))
    .filter((r) => (!f.desde || r.fecha >= f.desde) && (!f.hasta || r.fecha <= f.hasta));
  const filas = clase.estudiantes.map((e) => {
    const propios = registros.filter((r) => r.id_matricula === e.idMatricula);
    const contar = (estado) => propios.filter((r) => r.estado === estado).length;
    return {
      e,
      Presente: contar('Presente'),
      Ausente: contar('Ausente'),
      Tardanza: contar('Tardanza'),
      Justificado: contar('Justificado'),
      porcentaje: porcentajeAsistencia(propios),
    };
  }).sort((a, b) => (a.porcentaje ?? 101) - (b.porcentaje ?? 101));
  const fechas = new Set(registros.map((r) => r.fecha));
  return {
    kpis: [
      { etiqueta: 'Asistencia de la clase', valor: porcentajeTexto(porcentajeAsistencia(registros)), detalle: 'Presentes, tardanzas y justificados' },
      { etiqueta: 'Días registrados', valor: fechas.size, detalle: 'Fechas con lista tomada' },
      { etiqueta: 'Ausencias', valor: registros.filter((r) => r.estado === 'Ausente').length, detalle: 'Total de la clase' },
      { etiqueta: 'Con 3+ ausencias', valor: filas.filter((x) => x.Ausente >= 3).length, detalle: 'Estudiantes a seguir' },
    ],
    grafico: {
      tipo: 'pastel',
      titulo: 'Registros por estado',
      datos: Object.entries(COLOR_ASISTENCIA).map(([nombre, color]) => ({
        nombre, color, valor: registros.filter((r) => r.estado === nombre).length,
      })).filter((d) => d.valor > 0),
    },
    columnas: ['Estudiante', 'NIE', 'Presentes', 'Ausencias', 'Tardanzas', 'Justificadas', '% Asistencia'],
    filas: filas.map((x) => [`${x.e.apellidos}, ${x.e.nombres}`, x.e.codigo_nie, x.Presente, x.Ausente, x.Tardanza,
      x.Justificado, porcentajeTexto(x.porcentaje)]),
  };
}

async function reporteRiesgo(f, c) {
  const { notas } = await cargarRendimientoDocente();
  const clases = clasesDelCiclo(c, f).filter((x) => !f.clase || String(x.id) === f.clase);
  const filas = clases.flatMap((clase) => clase.estudiantes.flatMap((e) => {
    const propias = notas.filter((n) => n.idClase === clase.id && n.idMatricula === e.idMatricula);
    return [...new Set(propias.map((n) => n.periodo))].map((periodo) => ({
      e, clase, periodo, promedio: promedioPonderado(propias.filter((n) => n.periodo === periodo)),
    }));
  })).filter((x) => x.promedio !== null && x.promedio < NOTA_MINIMA)
    .sort((a, b) => a.promedio - b.promedio);
  const porAsignatura = Object.entries(filas.reduce((acc, x) => ({
    ...acc, [x.clase.asignatura.nombre]: (acc[x.clase.asignatura.nombre] || 0) + 1,
  }), {})).map(([nombre, valor]) => ({ nombre, valor }));
  return {
    kpis: [
      { etiqueta: 'Casos en riesgo', valor: filas.length, detalle: `Promedio del período < ${NOTA_MINIMA}` },
      { etiqueta: 'Estudiantes', valor: new Set(filas.map((x) => x.e.id)).size, detalle: 'Con al menos un caso' },
      { etiqueta: 'Clases afectadas', valor: new Set(filas.map((x) => x.clase.id)).size, detalle: `De ${clases.length} clase(s)` },
      { etiqueta: 'Promedio más bajo', valor: filas.length ? formatoNota(filas[0].promedio) : '—', detalle: 'Escala 0–10' },
    ],
    grafico: { tipo: 'barras', titulo: 'Casos por asignatura', datos: porAsignatura },
    columnas: ['Estudiante', 'NIE', 'Grado', 'Sección', 'Asignatura', 'Período', 'Promedio'],
    filas: filas.map((x) => [
      nombreCompleto(x.e), x.e.codigo_nie, x.clase.grado, x.clase.seccion, x.clase.asignatura.nombre,
      nombrePeriodo(x.periodo), formatoNota(x.promedio)]),
  };
}

async function reporteListaClase(f, c) {
  const clase = claseElegida(c, f);
  return {
    kpis: [
      { etiqueta: 'Estudiantes', valor: clase.estudiantes.length, detalle: 'Matrícula activa' },
      { etiqueta: 'Asignatura', valor: clase.asignatura.codigo || '—', detalle: clase.asignatura.nombre },
      { etiqueta: 'Grado', valor: clase.seccion, detalle: clase.grado },
      { etiqueta: 'Clases por semana', valor: clase.horarios.length, detalle: clase.horarios.map((h) => h.dia.slice(0, 3)).join(', ') || 'Sin horario' },
    ],
    grafico: null,
    columnas: ['N.º', 'NIE', 'Apellidos', 'Nombres', 'Correo'],
    filas: clase.estudiantes.map((e, i) => [i + 1, e.codigo_nie, e.apellidos, e.nombres, e.correo || '—']),
  };
}

async function reporteTareas(f, c) {
  const clases = clasesDelCiclo(c, f);
  const clasePorId = Object.fromEntries(clases.map((x) => [x.id, x]));
  const tareas = (await obtenerTareas())
    .filter((t) => clasePorId[t.id_asignacion_curso] && (!f.clase || String(t.id_asignacion_curso) === f.clase)
      && (!f.estado || t.estado === f.estado))
    .sort((a, b) => a.entrega - b.entrega);
  const fecha = (d) => (d ? d.toLocaleString('es-SV', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) : '—');
  const ahora = new Date();
  return {
    kpis: [
      { etiqueta: 'Tareas', valor: tareas.length, detalle: 'Según los filtros' },
      { etiqueta: 'Activas', valor: tareas.filter((t) => t.estado === 'publicada' && t.entrega >= ahora).length, detalle: 'Publicadas y en plazo' },
      { etiqueta: 'Finalizadas', valor: tareas.filter((t) => t.estado === 'finalizada').length, detalle: 'Plazo cerrado' },
      { etiqueta: 'Borradores', valor: tareas.filter((t) => t.estado === 'borrador').length, detalle: 'Sin publicar' },
    ],
    grafico: {
      tipo: 'barras',
      titulo: 'Tareas por clase',
      datos: Object.entries(tareas.reduce((acc, t) => {
        const x = clasePorId[t.id_asignacion_curso];
        const nombre = `${x.asignatura.codigo || x.asignatura.nombre} ${x.grado.split(' ')[0]}${x.seccion}`;
        return { ...acc, [nombre]: (acc[nombre] || 0) + 1 };
      }, {})).map(([nombre, valor]) => ({ nombre, valor })),
    },
    columnas: ['Título', 'Asignatura', 'Grado', 'Sección', 'Publicación', 'Entrega', 'Estado'],
    filas: tareas.map((t) => {
      const x = clasePorId[t.id_asignacion_curso];
      return [
        t.titulo, x.asignatura.nombre, x.grado, x.seccion, fecha(t.publicacion), fecha(t.entrega),
        ESTADOS_TAREA[t.estado] || t.estado,
      ];
    }),
  };
}

async function reporteResumenClases(f, c) {
  const [{ notas, asistencias, evaluaciones }, tareas, planificaciones] = await Promise.all([
    cargarRendimientoDocente(), obtenerTareas(), obtenerPlanificaciones(),
  ]);
  const clases = clasesDelCiclo(c, f);
  const filas = clases.map((clase) => {
    const valores = clase.estudiantes
      .map((e) => promedioEnClase(notas, e.idMatricula, clase.id))
      .filter((v) => v !== null);
    return {
      clase,
      promedio: promedio(valores),
      riesgo: valores.filter((v) => v < NOTA_MINIMA).length,
      asistencia: porcentajeAsistencia(asistencias.filter((a) => a.idClase === clase.id)),
      evaluaciones: evaluaciones.filter((e) => e.id_asignacion_curso === clase.id).length,
      tareas: tareas.filter((t) => t.id_asignacion_curso === clase.id).length,
      planificaciones: planificaciones.filter((p) => p.id_asignacion_curso === clase.id).length,
    };
  });
  return {
    kpis: [
      { etiqueta: 'Clases', valor: clases.length, detalle: 'En el ciclo' },
      { etiqueta: 'Estudiantes', valor: new Set(clases.flatMap((x) => x.estudiantes.map((e) => e.id))).size, detalle: 'Atendidos' },
      { etiqueta: 'Promedio general', valor: formatoNota(promedio(filas.map((x) => x.promedio).filter((v) => v !== null))), detalle: 'De todas sus clases' },
      { etiqueta: 'Asistencia general', valor: porcentajeTexto(promedio(filas.map((x) => x.asistencia).filter((v) => v !== null))), detalle: 'Promedio de clases' },
    ],
    grafico: {
      tipo: 'barras',
      titulo: 'Promedio por clase',
      maximo: 10,
      datos: filas.map((x) => ({
        nombre: `${x.clase.asignatura.codigo || x.clase.asignatura.nombre} ${x.clase.grado.split(' ')[0]}${x.clase.seccion}`,
        valor: x.promedio ?? 0,
      })),
    },
    columnas: ['Asignatura', 'Grado', 'Sección', 'Estudiantes', 'Promedio', 'En riesgo', '% Asistencia', 'Evaluaciones', 'Tareas', 'Planificaciones'],
    filas: filas.map((x) => [x.clase.asignatura.nombre, x.clase.grado, x.clase.seccion, x.clase.estudiantes.length,
      formatoNota(x.promedio), x.riesgo, porcentajeTexto(x.asistencia), x.evaluaciones, x.tareas, x.planificaciones]),
  };
}

async function reporteGradoACargo(f) {
  const encargos = await cargarGradosACargo();
  const encargo = encargos.find((g) => String(g.id) === f.encargo);
  if (!encargo) throw new Error('No tiene asignado ese grado.');
  const notas = f.periodo ? encargo.notas.filter((n) => String(n.periodo) === f.periodo) : encargo.notas;
  const asignaturas = [...new Map(encargo.asignaciones.map((a) => [a.id_asignatura, a])).values()]
    .sort((a, b) => a.asignatura.localeCompare(b.asignatura));
  const seccion = Object.fromEntries(encargo.secciones.map((s) => [s.id, s.nombre]));
  const filas = encargo.estudiantes.map((e) => {
    const materias = asignaturas.map((a) => {
      const clase = encargo.asignaciones
        .find((x) => x.id_seccion === e.id_seccion && x.id_asignatura === a.id_asignatura);
      return clase ? promedioEnClase(notas, e.id_matricula, clase.id) : null;
    });
    const conteos = encargo.asistencias.filter((x) => x.id_matricula === e.id_matricula);
    const total = conteos.reduce((s, x) => s + Number(x.total), 0);
    const asistidos = conteos.filter((x) => x.estado !== 'Ausente').reduce((s, x) => s + Number(x.total), 0);
    return {
      e,
      materias,
      promedio: promedio(materias.filter((v) => v !== null)),
      asistencia: total ? Math.round((asistidos / total) * 1000) / 10 : null,
    };
  });
  const generales = filas.map((x) => x.promedio).filter((v) => v !== null);
  return {
    kpis: [
      { etiqueta: 'Estudiantes', valor: filas.length, detalle: `${encargo.grado} · ${nombreCiclo(encargo.ciclo)}` },
      { etiqueta: 'Promedio del grado', valor: formatoNota(promedio(generales)), detalle: f.periodo ? nombrePeriodo(Number(f.periodo), encargo.periodos) : 'Todo el ciclo' },
      { etiqueta: 'Con materias en riesgo', valor: filas.filter((x) => x.materias.some((v) => v !== null && v < NOTA_MINIMA)).length, detalle: `Alguna < ${NOTA_MINIMA}` },
      { etiqueta: 'Asistencia del grado', valor: porcentajeTexto(promedio(filas.map((x) => x.asistencia).filter((v) => v !== null))), detalle: 'Todo el ciclo' },
    ],
    grafico: {
      tipo: 'barras',
      titulo: 'Promedio por asignatura',
      maximo: 10,
      datos: asignaturas.map((a, i) => ({
        nombre: a.codigo || a.asignatura,
        valor: promedio(filas.map((x) => x.materias[i]).filter((v) => v !== null)) ?? 0,
      })),
    },
    columnas: ['Estudiante', 'NIE', 'Sección', ...asignaturas.map((a) => a.codigo || a.asignatura), 'Promedio', '% Asistencia'],
    filas: filas.map((x) => [`${x.e.apellidos}, ${x.e.nombres}`, x.e.codigo_nie, seccion[x.e.id_seccion],
      ...x.materias.map(formatoNota), formatoNota(x.promedio), porcentajeTexto(x.asistencia)]),
  };
}

const REPORTES_DOCENTE = [
  {
    id: 'notas-clase',
    etiqueta: 'Consolidado de notas',
    descripcion: 'Notas de cada evaluación y promedio por estudiante',
    icono: FileText,
    color: '#c2416b',
    categoria: 'clases',
    filtros: [filtroCiclo, filtroClaseRequerida, filtroPeriodo],
    generar: reporteNotasClase,
  },
  {
    id: 'asistencia-clase',
    etiqueta: 'Asistencia por clase',
    descripcion: 'Presentes, ausencias y % de cada estudiante',
    icono: Calendar,
    color: '#10B981',
    categoria: 'clases',
    filtros: [filtroCiclo, filtroClaseRequerida, { id: 'desde', etiqueta: 'Desde', tipo: 'fecha' }, { id: 'hasta', etiqueta: 'Hasta', tipo: 'fecha' }],
    generar: reporteAsistenciaClase,
  },
  {
    id: 'lista-clase',
    etiqueta: 'Lista de estudiantes',
    descripcion: 'Nómina de la clase para pasar lista o imprimir',
    icono: ListChecks,
    color: '#60A5FA',
    categoria: 'clases',
    filtros: [filtroCiclo, filtroClaseRequerida],
    generar: reporteListaClase,
  },
  {
    id: 'riesgo',
    etiqueta: 'Estudiantes en riesgo',
    descripcion: `Promedios de período menores que ${NOTA_MINIMA}`,
    icono: AlertTriangle,
    color: '#EF4444',
    categoria: 'seguimiento',
    filtros: [filtroCiclo, filtroClase],
    generar: reporteRiesgo,
  },
  {
    id: 'resumen-clases',
    etiqueta: 'Resumen de mis clases',
    descripcion: 'Promedio, asistencia, tareas y planificaciones por clase',
    icono: BookOpen,
    color: '#8B5CF6',
    categoria: 'seguimiento',
    filtros: [filtroCiclo],
    generar: reporteResumenClases,
  },
  {
    id: 'tareas',
    etiqueta: 'Tareas asignadas',
    descripcion: 'Tareas publicadas con fecha de entrega y estado',
    icono: ClipboardList,
    color: '#F59E0B',
    categoria: 'seguimiento',
    filtros: [filtroCiclo, filtroClase, {
      id: 'estado', etiqueta: 'Estado', opciones: () => Object.entries(ESTADOS_TAREA),
    }],
    generar: reporteTareas,
  },
  {
    id: 'grado-a-cargo',
    etiqueta: 'Rendimiento del grado a cargo',
    descripcion: 'Promedio de cada estudiante en todas las asignaturas',
    icono: UserCheck,
    color: '#EC4899',
    categoria: 'grado',
    filtros: [
      {
        id: 'encargo',
        etiqueta: 'Grado a cargo',
        requerido: true,
        opciones: (c) => c.encargos.map((g) => [String(g.id), `${g.grado} — ${nombreCiclo(g.ciclo)}`]),
        inicial: (c) => String((c.encargos.find((g) => g.ciclo.activo) || c.encargos[0])?.id || ''),
      },
      {
        id: 'periodo',
        etiqueta: 'Período',
        dependeDe: ['encargo'],
        vacio: 'Todo el ciclo',
        opciones: (c, f) => {
          const total = c.encargos.find((g) => String(g.id) === f.encargo)?.periodos || 0;
          return Array.from({ length: total }, (_, i) => [String(i + 1), nombrePeriodo(i + 1)]);
        },
      },
    ],
    generar: reporteGradoACargo,
  },
];

export const GRUPOS_REPORTES = [
  { id: 'clases', titulo: 'Mis clases', icono: Users },
  { id: 'seguimiento', titulo: 'Seguimiento', icono: AlertTriangle },
  { id: 'grado', titulo: 'Docente encargado', icono: UserCheck },
];

export default REPORTES_DOCENTE;
