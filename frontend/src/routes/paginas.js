import { lazy } from 'react';

// Cada pantalla se descarga solo al visitarla. `precargar` permite adelantar la descarga
// (por ejemplo al pasar el cursor sobre el menú) para que la navegación sea inmediata.
function perezosa(importar) {
  const Componente = lazy(importar);
  Componente.precargar = importar;
  return Componente;
}

export const Perfil = perezosa(() => import('../pages/perfil/Perfil'));
export const Dashboard = perezosa(() => import('../pages/admin/dashboard/Dashboard'));
export const Estudiantes = perezosa(() => import('../pages/admin/estudiantes/Estudiantes'));
export const Responsables = perezosa(() => import('../pages/admin/responsables/Responsables'));
export const Docentes = perezosa(() => import('../pages/admin/docentes/Docentes'));
export const Usuarios = perezosa(() => import('../pages/admin/usuarios/Usuarios'));
export const Matriculas = perezosa(() => import('../pages/admin/matriculas/Matriculas'));
export const Pagos = perezosa(() => import('../pages/admin/pagos/Pagos'));
export const Asistencia = perezosa(() => import('../pages/admin/asistencia/Asistencia'));
export const Academico = perezosa(() => import('../pages/admin/academico/Academico'));
export const Calificaciones = perezosa(() => import('../pages/admin/calificaciones/Calificaciones'));
export const Horarios = perezosa(() => import('../pages/admin/horarios/PaginaHorarios'));
export const Planificaciones = perezosa(() => import('../pages/admin/planificaciones/Planificaciones'));
export const Demeritos = perezosa(() => import('../pages/admin/demeritos/Demeritos'));
export const Comunicados = perezosa(() => import('../pages/admin/comunicados/Comunicados'));
export const Reportes = perezosa(() => import('../pages/admin/reportes/Reportes'));
export const Auditoria = perezosa(() => import('../pages/admin/auditoria/Auditoria'));

export const DashboardSecretaria = perezosa(() => import('../pages/secretaria/DashboardSecretaria'));
export const AnunciosSecretaria = perezosa(() => import('../pages/secretaria/Anuncios'));

export const PAGINAS_ADMIN = [
  { ruta: '/admin', componente: Dashboard },
  { ruta: '/admin/estudiantes', componente: Estudiantes },
  { ruta: '/admin/responsables', componente: Responsables },
  { ruta: '/admin/docentes', componente: Docentes },
  { ruta: '/admin/usuarios', componente: Usuarios },
  { ruta: '/admin/matriculas', componente: Matriculas },
  { ruta: '/admin/pagos', componente: Pagos },
  { ruta: '/admin/asistencia', componente: Asistencia },
  { ruta: '/admin/academico', componente: Academico },
  { ruta: '/admin/calificaciones', componente: Calificaciones },
  { ruta: '/admin/demeritos', componente: Demeritos },
  { ruta: '/admin/horarios', componente: Horarios },
  { ruta: '/admin/planificaciones', componente: Planificaciones },
  { ruta: '/admin/comunicados', componente: Comunicados },
  { ruta: '/admin/reportes', componente: Reportes },
  { ruta: '/admin/auditoria', componente: Auditoria },
];

// Secretaría reutiliza las páginas de pagos y reportes del administrador.
export const PAGINAS_SECRETARIA = [
  { ruta: '/secretaria', componente: DashboardSecretaria },
  { ruta: '/secretaria/pagos', componente: Pagos },
  { ruta: '/secretaria/reportes', componente: Reportes },
  { ruta: '/secretaria/anuncios', componente: AnunciosSecretaria },
];

export const DashboardDocente = perezosa(() => import('../pages/docente/DashboardDocente'));
export const AsignaturasDocente = perezosa(() => import('../pages/docente/AsignaturasDocente'));
export const EstudiantesDocente = perezosa(() => import('../pages/docente/EstudiantesDocente'));
export const SeccionesDocente = perezosa(() => import('../pages/docente/SeccionesDocente'));
export const GradoACargo = perezosa(() => import('../pages/docente/GradoACargo'));
export const HorarioDocente = perezosa(() => import('../pages/docente/HorarioDocente'));
export const TareasDocente = perezosa(() => import('../pages/docente/TareasDocente'));
export const PlanificacionesDocente = perezosa(() => import('../pages/docente/PlanificacionesDocente'));
export const ReportesDocente = perezosa(() => import('../pages/docente/ReportesDocente'));
export const AsistenciasDocente = perezosa(() => import('../pages/docente/AsistenciasDocente'));
export const CalificacionesDocente = perezosa(() => import('../pages/docente/CalificacionesDocente'));

export const PAGINAS_DOCENTE = [
  { ruta: '/docente', componente: DashboardDocente },
  { ruta: '/docente/asignaturas', componente: AsignaturasDocente },
  { ruta: '/docente/estudiantes', componente: EstudiantesDocente },
  { ruta: '/docente/secciones', componente: SeccionesDocente },
  { ruta: '/docente/mi-grado', componente: GradoACargo },
  { ruta: '/docente/horario', componente: HorarioDocente },
  { ruta: '/docente/asistencias', componente: AsistenciasDocente },
  { ruta: '/docente/calificaciones', componente: CalificacionesDocente },
  { ruta: '/docente/tareas', componente: TareasDocente },
  // Misma pantalla que el administrador; la API limita los datos a sus estudiantes.
  { ruta: '/docente/demeritos', componente: Demeritos },
  { ruta: '/docente/planificaciones', componente: PlanificacionesDocente },
  // Docentes y secretaría leen los mismos anuncios de la administración.
  { ruta: '/docente/anuncios', componente: AnunciosSecretaria },
  { ruta: '/docente/reportes', componente: ReportesDocente },
];

export const DashboardEstudiante = perezosa(() => import('../pages/estudiante/DashboardEstudiante'));
export const CalificacionesEstudiante = perezosa(() => import('../pages/estudiante/CalificacionesEstudiante'));
export const AsistenciaEstudiante = perezosa(() => import('../pages/estudiante/AsistenciaEstudiante'));
export const TareasEstudiante = perezosa(() => import('../pages/estudiante/TareasEstudiante'));
export const HorarioEstudiante = perezosa(() => import('../pages/estudiante/HorarioEstudiante'));
export const EvaluacionesEstudiante = perezosa(() => import('../pages/estudiante/EvaluacionesEstudiante'));
export const DemeritosEstudiante = perezosa(() => import('../pages/estudiante/DemeritosEstudiante'));
export const EstadoCuentaEstudiante = perezosa(() => import('../pages/estudiante/EstadoCuentaEstudiante'));

export const PAGINAS_ESTUDIANTE = [
  { ruta: '/estudiante', componente: DashboardEstudiante },
  { ruta: '/estudiante/calificaciones', componente: CalificacionesEstudiante },
  { ruta: '/estudiante/asistencia', componente: AsistenciaEstudiante },
  { ruta: '/estudiante/tareas', componente: TareasEstudiante },
  { ruta: '/estudiante/horario', componente: HorarioEstudiante },
  { ruta: '/estudiante/evaluaciones', componente: EvaluacionesEstudiante },
  { ruta: '/estudiante/demeritos', componente: DemeritosEstudiante },
  { ruta: '/estudiante/estado-cuenta', componente: EstadoCuentaEstudiante },
  { ruta: '/estudiante/comunicados', componente: AnunciosSecretaria },
];

// El encargado usa las mismas páginas del estudiante para el hijo que elija.
export const PAGINAS_ENCARGADO = PAGINAS_ESTUDIANTE.map((p) => ({ ...p, ruta: p.ruta.replace('/estudiante', '/encargado') }));

export function precargarPagina(ruta) {
  [...PAGINAS_ADMIN, ...PAGINAS_SECRETARIA, ...PAGINAS_DOCENTE, ...PAGINAS_ESTUDIANTE, ...PAGINAS_ENCARGADO]
    .find((p) => p.ruta === ruta)?.componente.precargar().catch(() => {});
}
