// API entrypoint for frontend
// La API está en el mismo dominio que la interfaz (en desarrollo la reenvía Vite). VITE_API_URL permite indicar otro.

const BASE_URL = import.meta.env.VITE_API_URL ?? '';

export default BASE_URL;
