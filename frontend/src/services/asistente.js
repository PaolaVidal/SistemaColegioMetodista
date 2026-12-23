import api from './api';

// Roles que pueden usar el asistente virtual (el backend también lo valida).
export const ROLES_ASISTENTE = ['administrador', 'docente', 'secretaria'];

export const SUGERENCIAS = {
  administrador: [
    '¿Cuántos estudiantes hay por grado?',
    '¿Qué estudiantes están en riesgo en Precálculo?',
    '¿Quién es el encargado de 3ro Básico?',
    '¿Cómo registro una matrícula?',
  ],
  secretaria: [
    '¿Qué cuentas están vencidas?',
    '¿Cuánto se ha cobrado este mes?',
    '¿Cómo registro un pago?',
    '¿Cuántos estudiantes hay por grado?',
  ],
  docente: [
    '¿Qué clases tengo este año?',
    '¿Cuál es mi horario del lunes?',
    '¿Qué estudiantes tienen más ausencias?',
    '¿Cómo registro una recuperación?',
  ],
};

export async function estadoAsistente() {
  const { data } = await api.get('/api/asistente/estado');
  return data;
}

// `mensajes`: [{ rol: 'usuario' | 'asistente', contenido }], con la pregunta nueva al final.
// Con `esperar` en false, si la consulta va a tardar responde enseguida con `pendiente: true` y un aviso;
// se repite con true para obtener la respuesta.
export async function preguntarAsistente(mensajes, esperar) {
  const { data } = await api.post('/api/asistente/chat', { mensajes, esperar });
  return data;
}
