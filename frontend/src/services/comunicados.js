import api from './api';
import {
  actualizar, crear, eliminar, obtenerTodos,
} from './recursos';

// "Programado" = fecha de publicación futura; la tabla no guarda otro estado.
export function estadoAnuncio(anuncio) {
  return new Date(anuncio.fecha_publicacion) > new Date() ? 'programado' : 'publicado';
}

// Roles a los que se puede dirigir un anuncio ("todos" = toda la comunidad).
export const ROLES_ANUNCIO = [
  ['secretaria', 'Secretaría'],
  ['docente', 'Docentes'],
  ['estudiante', 'Estudiantes'],
  ['responsable', 'Encargados'],
];

export function rolesDeAnuncio(anuncio) {
  const valor = anuncio?.destinatarios || 'todos';
  return valor === 'todos' ? ROLES_ANUNCIO.map(([clave]) => clave) : valor.split(',');
}

export function textoDestinatarios(anuncio) {
  const roles = rolesDeAnuncio(anuncio);
  if (roles.length === ROLES_ANUNCIO.length) return 'Todos';
  return ROLES_ANUNCIO.filter(([clave]) => roles.includes(clave)).map(([, nombre]) => nombre).join(', ');
}

export async function cargarComunicados() {
  const [anuncios, usuarios, notificaciones, enterados] = await Promise.all([
    obtenerTodos('anuncios'),
    obtenerTodos('usuarios'),
    obtenerTodos('notificaciones'),
    api.get('/api/anuncios/enterados').then((r) => r.data),
  ]);
  const usuarioPorId = Object.fromEntries(usuarios.map((u) => [u.id, u]));

  return {
    anuncios: anuncios
      .map((a) => ({
        ...a,
        autor: usuarioPorId[a.autor_id]?.nombre_usuario || 'Usuario eliminado',
        estado: estadoAnuncio(a),
        // { enterados, total } si el anuncio llega a los docentes.
        enterados: enterados[a.id] || null,
      }))
      .sort((a, b) => String(b.fecha_publicacion).localeCompare(String(a.fecha_publicacion))),
    notificaciones: notificaciones
      .map((n) => ({ ...n, destinatario: usuarioPorId[n.id_usuario_destino] || null }))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.id - a.id),
  };
}

export function guardarAnuncio(id, datos) {
  return id ? actualizar('anuncios', id, datos) : crear('anuncios', datos);
}

export function eliminarAnuncio(id) {
  return eliminar('anuncios', id);
}

// --- "Estoy enterado" de los docentes ---
export async function obtenerMisEnterados() {
  const { data } = await api.get('/api/anuncios/mis-enterados');
  return data;
}

export async function marcarEnterado(id) {
  const { data } = await api.post(`/api/anuncios/${id}/enterado`);
  return data.enterado_en;
}

export async function obtenerEnteradosDeAnuncio(id) {
  const { data } = await api.get(`/api/anuncios/${id}/enterados`);
  return data;
}
