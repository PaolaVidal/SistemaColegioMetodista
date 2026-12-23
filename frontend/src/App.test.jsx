import {
  fireEvent, render, screen, waitFor,
} from '@testing-library/react';
import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';
import App from './App';
import { obtenerUsuarioActual } from './services/auth';
import useAuthStore from './store/authStore';

import './index.css';

vi.mock('./services/auth', () => ({
  obtenerUsuarioActual: vi.fn(),
  iniciarSesion: vi.fn(),
  cerrarSesion: vi.fn(),
}));

describe('App', () => {
  beforeEach(() => {
    useAuthStore.setState({ usuario: null, estado: 'verificando' });
  });

  it('shows the welcome screen first and then the login page when there is no active session', async () => {
    obtenerUsuarioActual.mockRejectedValue(new Error('401'));
    window.history.pushState({}, '', '/');

    render(<App />);

    expect(await screen.findByText('Proverbios 22:6')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: /Ingresar al sistema/ }));

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.getByLabelText('Correo o nombre de usuario')).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument();
  });

  it('sends roles without a panel yet to the pending portal', async () => {
    obtenerUsuarioActual.mockResolvedValue({ id: 1, nombre_usuario: 'invitado1', rol: '' });
    window.history.pushState({}, '', '/admin');

    render(<App />);

    expect(await screen.findByText(/El portal para su rol estará disponible/i)).toBeInTheDocument();
  });

  it('sends guardians to the guardian panel', async () => {
    obtenerUsuarioActual.mockResolvedValue({ id: 1, nombre_usuario: 'encargado1', rol: 'responsable' });
    window.history.pushState({}, '', '/estudiante');

    render(<App />);

    await waitFor(() => expect(window.location.pathname).toBe('/encargado'));
  });

  it('sends students to the student panel', async () => {
    obtenerUsuarioActual.mockResolvedValue({ id: 1, nombre_usuario: 'estudiante1', rol: 'estudiante' });
    window.history.pushState({}, '', '/docente');

    render(<App />);

    expect(await screen.findByRole('link', { name: 'Estado de cuenta' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/estudiante');
  });

  it('sends teachers to the teacher panel', async () => {
    obtenerUsuarioActual.mockResolvedValue({ id: 1, nombre_usuario: 'docente1', rol: 'docente' });
    window.history.pushState({}, '', '/admin');

    render(<App />);

    expect(await screen.findByRole('link', { name: 'Calificaciones' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/docente');
  });
});
