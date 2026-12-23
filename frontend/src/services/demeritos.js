import api from './api';
import { enCache } from './cache';
import {
  actualizar, crear, eliminar, obtenerTodos,
} from './recursos';

// La API ya limita los datos según el rol: el docente solo recibe a los estudiantes de sus secciones
// y sus deméritos; el administrador, a todos. `puede_editar` indica si el usuario puede modificar cada uno.

export function obtenerDemeritos() {
  return obtenerTodos('demeritos');
}

// Deméritos de un estudiante (vigentes y anulados), con el formato de ListaDemeritos.
export async function obtenerDemeritosDe(idEstudiante) {
  const lista = await obtenerTodos('demeritos', { id_estudiante: idEstudiante });
  return lista.map((d) => ({
    id: d.id, motivo: d.motivo, fecha: d.created_at, estado: d.estado, registrado_por: d.registrado_por_nombre,
  }));
}

// Estudiantes a los que el usuario puede asignar un demérito, con su grado y sección actuales.
export function obtenerEstudiantesDemeritos() {
  return enCache('demeritos/estudiantes', async () => {
    const { data } = await api.get('/api/demeritos/estudiantes');
    return data;
  });
}

export function guardarDemerito({
  id, idEstudiante, motivo, estado,
}) {
  const datos = { id_estudiante: Number(idEstudiante), motivo: motivo.trim() };
  if (id) return actualizar('demeritos', id, { ...datos, estado });
  return crear('demeritos', datos);
}

export function cambiarEstadoDemerito(id, estado) {
  return actualizar('demeritos', id, { estado });
}

export function eliminarDemerito(id) {
  return eliminar('demeritos', id);
}
