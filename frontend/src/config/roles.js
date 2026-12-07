// Roles normalizados que devuelve la API en `usuario.rol`.
export const ROLES = {
  administrador: { nombre: 'Administrador', inicio: '/admin' },
  secretaria: { nombre: 'Secretaría', inicio: '/secretaria' },
  docente: { nombre: 'Docente', inicio: '/docente' },
  estudiante: { nombre: 'Estudiante', inicio: '/estudiante' },
  responsable: { nombre: 'Encargado', inicio: '/encargado' },
};

export function rutaInicio(usuario) {
  return ROLES[usuario?.rol]?.inicio || '/portal';
}

export function nombreRol(rol) {
  return ROLES[rol]?.nombre || 'Usuario';
}
