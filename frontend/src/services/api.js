import axios from 'axios';
import BASE_URL from '../api';
import { limpiarCache } from './cache';

// La sesión del SPA usa cookies de Sanctum con protección CSRF.
const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: 'application/json' },
});

// Tras cualquier escritura (o inicio/cierre de sesión) los datos en caché dejan de ser confiables.
api.interceptors.response.use((respuesta) => {
  if (respuesta.config.method !== 'get') limpiarCache();
  return respuesta;
});

// Si el servidor indica que la cuenta ya no puede usar el sistema (desactivada o docente inactivo),
// se cierra la sesión en el navegador y se muestra la razón en el inicio de sesión.
const SIN_ACCESO = /perfil de docente está inactivo|cuenta de usuario está desactivada/;
let alPerderAcceso = () => {};
export function registrarPerdidaDeAcceso(funcion) {
  alPerderAcceso = funcion;
}

api.interceptors.response.use(undefined, (error) => {
  const mensaje = error?.response?.data?.message || '';
  const esLogin = /\/auth\/(login|sesion)$/.test(error?.config?.url || '');
  if (error?.response?.status === 403 && !esLogin && SIN_ACCESO.test(mensaje)) alPerderAcceso(mensaje);
  return Promise.reject(error);
});

export function mensajeError(error, porDefecto = 'Ocurrió un error inesperado.') {
  const datos = error?.response?.data;
  if (error?.response?.status === 429) {
    return 'Se realizaron demasiadas solicitudes en poco tiempo. Espere unos segundos e intente de nuevo.';
  }
  if (datos?.errors) {
    return Object.values(datos.errors).flat()[0];
  }
  return datos?.message || porDefecto;
}

export default api;
