import {
  BarChart2, Bell, BookMarked, BookOpen, Briefcase, Calendar, CalendarClock, ClipboardList, Contact, Megaphone,
  DollarSign, FileText, FolderOpen, GraduationCap, LayoutDashboard, Layers, Shield, ShieldAlert, UserCheck, Users,
} from 'lucide-react';

// Menú del administrador. Las secciones sin `disponible` muestran la página "en construcción".
const navegacionAdmin = [
  {
    etiqueta: 'Dashboard',
    icono: LayoutDashboard,
    ruta: '/admin',
    titulo: 'Dashboard Administrador',
    subtitulo: 'Visión general del estado del colegio',
    disponible: true,
  },
  {
    etiqueta: 'Estudiantes',
    icono: GraduationCap,
    ruta: '/admin/estudiantes',
    titulo: 'Gestión de Estudiantes',
    subtitulo: 'Registro y administración de estudiantes',
    disponible: true,
  },
  {
    etiqueta: 'Responsables',
    icono: Contact,
    ruta: '/admin/responsables',
    titulo: 'Gestión de Responsables',
    subtitulo: 'Padres, madres y encargados con los estudiantes a su cargo',
    disponible: true,
  },
  {
    etiqueta: 'Matrículas',
    icono: ClipboardList,
    ruta: '/admin/matriculas',
    titulo: 'Matrículas',
    subtitulo: 'Administra las matrículas de los estudiantes',
    disponible: true,
  },
  {
    etiqueta: 'Docentes',
    icono: Briefcase,
    ruta: '/admin/docentes',
    titulo: 'Gestión de Docentes',
    subtitulo: 'Visualización, edición y administración del cuerpo docente',
    disponible: true,
  },
  {
    etiqueta: 'Usuarios',
    icono: Users,
    ruta: '/admin/usuarios',
    titulo: 'Gestión de Usuarios',
    subtitulo: 'Administra las cuentas de acceso al sistema',
    disponible: true,
  },
  {
    etiqueta: 'Pagos',
    icono: DollarSign,
    ruta: '/admin/pagos',
    titulo: 'Gestión Financiera',
    subtitulo: 'Supervisión de pagos, estados de cuenta y saldos pendientes',
    disponible: true,
  },
  {
    etiqueta: 'Asistencia',
    icono: Calendar,
    ruta: '/admin/asistencia',
    titulo: 'Asistencia',
    subtitulo: 'Supervisión de la asistencia registrada por los docentes',
    disponible: true,
  },
  {
    etiqueta: 'Académico',
    icono: BookMarked,
    ruta: '/admin/academico',
    titulo: 'Gestión Académica',
    subtitulo: 'Ciclos, grados, secciones y asignaturas',
    disponible: true,
  },
  {
    etiqueta: 'Calificaciones',
    icono: FileText,
    ruta: '/admin/calificaciones',
    titulo: 'Calificaciones y rendimiento',
    subtitulo: 'Consulta de calificaciones y promedios',
    disponible: true,
  },
  {
    etiqueta: 'Deméritos',
    icono: ShieldAlert,
    ruta: '/admin/demeritos',
    titulo: 'Deméritos',
    subtitulo: 'Faltas de conducta registradas a los estudiantes',
    disponible: true,
  },
  {
    etiqueta: 'Horarios',
    icono: CalendarClock,
    ruta: '/admin/horarios',
    titulo: 'Horarios',
    subtitulo: 'Distribución semanal de clases y semana de evaluaciones',
    disponible: true,
  },
  {
    etiqueta: 'Planificaciones',
    icono: FolderOpen,
    ruta: '/admin/planificaciones',
    titulo: 'Planificaciones Docentes',
    subtitulo: 'Documentos de clase subidos por los docentes y su cobertura',
    disponible: true,
  },
  {
    etiqueta: 'Comunicados',
    icono: Bell,
    ruta: '/admin/comunicados',
    titulo: 'Anuncios y Comunicaciones',
    subtitulo: 'Comunicados institucionales para la comunidad educativa',
    disponible: true,
  },
  {
    etiqueta: 'Reportes',
    icono: BarChart2,
    ruta: '/admin/reportes',
    titulo: 'Reportes',
    subtitulo: 'Información consolidada del sistema',
    disponible: true,
  },
  {
    etiqueta: 'Auditoría',
    icono: Shield,
    ruta: '/admin/auditoria',
    titulo: 'Auditoría del Sistema',
    subtitulo: 'Registro de acciones realizadas dentro de la plataforma',
    disponible: true,
  },
];

// Menú de secretaría: finanzas, reportes y lectura de anuncios. Mismo diseño que el del administrador.
export const navegacionSecretaria = [
  {
    etiqueta: 'Dashboard',
    icono: LayoutDashboard,
    ruta: '/secretaria',
    titulo: 'Dashboard de Secretaría',
    subtitulo: 'Resumen de cobros, pagos y cuentas pendientes',
    disponible: true,
  },
  {
    etiqueta: 'Pagos',
    icono: DollarSign,
    ruta: '/secretaria/pagos',
    titulo: 'Gestión Financiera',
    subtitulo: 'Registro de pagos, estados de cuenta, aranceles y descuentos',
    disponible: true,
  },
  {
    etiqueta: 'Reportes',
    icono: BarChart2,
    ruta: '/secretaria/reportes',
    titulo: 'Reportes',
    subtitulo: 'Información consolidada del sistema',
    disponible: true,
  },
  {
    etiqueta: 'Anuncios',
    icono: Megaphone,
    ruta: '/secretaria/anuncios',
    titulo: 'Anuncios',
    subtitulo: 'Comunicados publicados por la administración',
    disponible: true,
  },
];

// Menú del docente: sus clases, estudiantes, asistencia y calificaciones. Mismo diseño que los demás paneles.
export const navegacionDocente = [
  {
    etiqueta: 'Dashboard',
    icono: LayoutDashboard,
    ruta: '/docente',
    titulo: 'Dashboard Docente',
    subtitulo: 'Resumen de sus clases, asistencia y rendimiento',
    disponible: true,
  },
  {
    etiqueta: 'Asignaturas',
    icono: BookOpen,
    ruta: '/docente/asignaturas',
    titulo: 'Mis Asignaturas',
    subtitulo: 'Asignaturas que imparte, con su grado, sección y horario',
    disponible: true,
  },
  {
    etiqueta: 'Estudiantes',
    icono: GraduationCap,
    ruta: '/docente/estudiantes',
    titulo: 'Mis Estudiantes',
    subtitulo: 'Estudiantes matriculados en las secciones donde imparte clases',
    disponible: true,
  },
  {
    etiqueta: 'Secciones',
    icono: Layers,
    ruta: '/docente/secciones',
    titulo: 'Mis Secciones',
    subtitulo: 'Grupos a su cargo y sus listas de estudiantes',
    disponible: true,
  },
  {
    etiqueta: 'Mi grado',
    icono: UserCheck,
    ruta: '/docente/mi-grado',
    titulo: 'Grado a mi cargo',
    subtitulo: 'Rendimiento y asistencia de todo el grado del que es docente encargado',
    disponible: true,
  },
  {
    etiqueta: 'Horario',
    icono: CalendarClock,
    ruta: '/docente/horario',
    titulo: 'Mi Horario',
    subtitulo: 'Distribución semanal de sus clases',
    disponible: true,
  },
  {
    etiqueta: 'Asistencias',
    icono: Calendar,
    ruta: '/docente/asistencias',
    titulo: 'Registro de Asistencia',
    subtitulo: 'Tome y corrija la asistencia de sus clases',
    disponible: true,
  },
  {
    etiqueta: 'Calificaciones',
    icono: FileText,
    ruta: '/docente/calificaciones',
    titulo: 'Calificaciones',
    subtitulo: 'Evaluaciones y notas por período',
    disponible: true,
  },
  {
    etiqueta: 'Tareas',
    icono: ClipboardList,
    ruta: '/docente/tareas',
    titulo: 'Tareas',
    subtitulo: 'Publique qué deben entregar sus estudiantes y para cuándo',
    disponible: true,
  },
  {
    etiqueta: 'Deméritos',
    icono: ShieldAlert,
    ruta: '/docente/demeritos',
    titulo: 'Deméritos',
    subtitulo: 'Faltas de conducta de los estudiantes de sus secciones',
    disponible: true,
  },
  {
    etiqueta: 'Planificaciones',
    icono: FolderOpen,
    ruta: '/docente/planificaciones',
    titulo: 'Planificaciones',
    subtitulo: 'Documentos con las clases que realizará',
    disponible: true,
  },
  {
    etiqueta: 'Anuncios',
    icono: Megaphone,
    ruta: '/docente/anuncios',
    titulo: 'Anuncios',
    subtitulo: 'Comunicados publicados por la administración',
    disponible: true,
  },
  {
    etiqueta: 'Reportes',
    icono: BarChart2,
    ruta: '/docente/reportes',
    titulo: 'Reportes',
    subtitulo: 'Notas, asistencia y seguimiento de sus clases',
    disponible: true,
  },
];

// Menú del estudiante: solo consulta de su información. Mismo diseño que los demás paneles.
export const navegacionEstudiante = [
  {
    etiqueta: 'Dashboard',
    icono: LayoutDashboard,
    ruta: '/estudiante',
    titulo: 'Mi Portal',
    subtitulo: 'Resumen de sus clases, notas, tareas y pagos',
    disponible: true,
  },
  {
    etiqueta: 'Mis calificaciones',
    icono: BookOpen,
    ruta: '/estudiante/calificaciones',
    titulo: 'Mis Calificaciones',
    subtitulo: 'Promedio por asignatura y período',
    disponible: true,
  },
  {
    etiqueta: 'Asistencia',
    icono: Calendar,
    ruta: '/estudiante/asistencia',
    titulo: 'Mi Asistencia',
    subtitulo: 'Registro de asistencia en sus clases',
    disponible: true,
  },
  {
    etiqueta: 'Tareas',
    icono: ClipboardList,
    ruta: '/estudiante/tareas',
    titulo: 'Tareas',
    subtitulo: 'Tareas publicadas por sus docentes y su fecha de entrega',
    disponible: true,
  },
  {
    etiqueta: 'Horario',
    icono: CalendarClock,
    ruta: '/estudiante/horario',
    titulo: 'Mi Horario',
    subtitulo: 'Clases de la semana y sus docentes',
    disponible: true,
  },
  {
    etiqueta: 'Evaluaciones',
    icono: FileText,
    ruta: '/estudiante/evaluaciones',
    titulo: 'Evaluaciones',
    subtitulo: 'Evaluaciones de cada asignatura y sus notas',
    disponible: true,
  },
  {
    etiqueta: 'Deméritos',
    icono: ShieldAlert,
    ruta: '/estudiante/demeritos',
    titulo: 'Deméritos',
    subtitulo: 'Faltas de conducta registradas por docentes y administración',
    disponible: true,
  },
  {
    etiqueta: 'Estado de cuenta',
    icono: DollarSign,
    ruta: '/estudiante/estado-cuenta',
    titulo: 'Estado de Cuenta',
    subtitulo: 'Cuotas, saldos y pagos registrados',
    disponible: true,
  },
  {
    etiqueta: 'Comunicados',
    icono: Megaphone,
    ruta: '/estudiante/comunicados',
    titulo: 'Comunicados',
    subtitulo: 'Comunicados publicados por la administración',
    disponible: true,
  },
];

// Menú del encargado: las mismas secciones del estudiante, referidas al hijo elegido en la cabecera.
const TEXTOS_ENCARGADO = {
  '/estudiante': ['Portal del Encargado', 'Resumen de clases, notas, tareas y pagos de su hijo'],
  '/estudiante/calificaciones': ['Calificaciones', 'Promedio de su hijo por asignatura y período'],
  '/estudiante/asistencia': ['Asistencia', 'Registro de asistencia de su hijo en cada clase'],
  '/estudiante/tareas': ['Tareas', 'Tareas asignadas a su hijo y su fecha de entrega'],
  '/estudiante/horario': ['Horario', 'Clases de la semana de su hijo y sus docentes'],
  '/estudiante/demeritos': ['Deméritos', 'Faltas de conducta de su hijo registradas por el colegio'],
};

export const navegacionEncargado = navegacionEstudiante.map((item) => {
  const [titulo, subtitulo] = TEXTOS_ENCARGADO[item.ruta] || [item.titulo, item.subtitulo];
  return {
    ...item,
    etiqueta: item.etiqueta === 'Mis calificaciones' ? 'Calificaciones' : item.etiqueta,
    ruta: item.ruta.replace('/estudiante', '/encargado'),
    titulo,
    subtitulo,
  };
});

// El perfil no está en el menú: se abre desde el nombre del usuario, abajo a la izquierda.
const SECCION_PERFIL = { titulo: 'Mi perfil', subtitulo: 'Sus datos y la contraseña de su cuenta' };

// Sección del menú que corresponde a la ruta actual (la raíz del menú solo coincide exactamente).
export function buscarSeccion(pathname, menu = navegacionAdmin) {
  if (pathname === `${menu[0].ruta}/perfil`) return SECCION_PERFIL;
  return menu.find((item) => item.ruta === pathname)
    || menu.find((item) => item.ruta !== menu[0].ruta && pathname.startsWith(item.ruta))
    || menu[0];
}

export default navegacionAdmin;
