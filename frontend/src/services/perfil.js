import api from './api';

// Datos del usuario en sesión: { nombre, secciones: [{ titulo, datos: [{ etiqueta, valor }] }] }.
export async function obtenerPerfil() {
  const { data } = await api.get('/api/perfil');
  return data;
}

// Mantiene abierta esta sesión y cierra las demás del usuario.
export async function cambiarContrasena({ actual, nueva, confirmacion }) {
  await api.put('/api/perfil/contrasena', {
    contrasena_actual: actual, contrasena: nueva, contrasena_confirmation: confirmacion,
  });
}
