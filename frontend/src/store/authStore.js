import { create } from 'zustand';
import { registrarPerdidaDeAcceso } from '../services/api';
import * as authService from '../services/auth';

// estado: 'verificando' | 'autenticado' | 'invitado'
const useAuthStore = create((set) => ({
  usuario: null,
  estado: 'verificando',
  // Razón por la que se cerró la sesión (cuenta desactivada o docente inactivo).
  motivoSalida: '',

  verificarSesion: async () => {
    try {
      const usuario = await authService.obtenerUsuarioActual();
      set({ usuario, estado: 'autenticado' });
    } catch {
      set({ usuario: null, estado: 'invitado' });
    }
  },

  iniciarSesion: async (identificador, contrasena) => {
    const usuario = await authService.iniciarSesion(identificador, contrasena);
    set({ usuario, estado: 'autenticado', motivoSalida: '' });
    return usuario;
  },

  cerrarSesion: async () => {
    try {
      await authService.cerrarSesion();
    } finally {
      set({ usuario: null, estado: 'invitado' });
    }
  },

  perderAcceso: (motivo) => set({ usuario: null, estado: 'invitado', motivoSalida: motivo }),
}));

registrarPerdidaDeAcceso((motivo) => useAuthStore.getState().perderAcceso(motivo));

export default useAuthStore;
