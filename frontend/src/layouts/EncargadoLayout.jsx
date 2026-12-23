import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, UserRound, Users } from 'lucide-react';
import { navegacionEncargado } from '../config/navegacion';
import { ProveedorHijo, SelectorHijo, useHijo } from '../pages/estudiante/contextoHijo';
import useAuthStore from '../store/authStore';
import AdminLayout from './AdminLayout';

function SinHijos() {
  const { usuario, cerrarSesion } = useAuthStore();
  const navegar = useNavigate();
  return (
    <div className="flex min-h-full items-center justify-center bg-base px-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-panel p-8 text-center">
        <div className="bg-brand-gradient mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl">
          <Users size={26} className="text-white" />
        </div>
        <h1 className="font-display text-lg font-bold text-white">{`Hola, ${usuario?.nombre_usuario}`}</h1>
        <p className="mt-4 text-sm text-gray-400">
          Su cuenta aún no tiene estudiantes vinculados.
          Solicite a secretaría que lo asocie como encargado de sus hijos.
        </p>
        <Link
          to="/encargado/perfil"
          className="mx-auto mt-6 flex w-fit items-center gap-2 rounded-lg border border-line px-4 py-2 font-display text-xs
            font-semibold text-gray-300 transition-colors hover:bg-line hover:text-white"
        >
          <UserRound size={14} /> Mi perfil
        </Link>
        <button
          type="button"
          onClick={async () => { await cerrarSesion(); navegar('/login', { replace: true }); }}
          className="mx-auto mt-3 flex items-center gap-2 rounded-lg border border-line px-4 py-2 font-display text-xs
            font-semibold text-gray-300 transition-colors hover:bg-line hover:text-white"
        >
          <LogOut size={14} /> Cerrar sesión
        </button>
      </div>
    </div>
  );
}

function Panel() {
  const { hijo, idHijo } = useHijo();
  const { pathname } = useLocation();
  // Sin estudiantes vinculados solo puede consultar su perfil.
  if (!hijo) {
    return pathname === '/encargado/perfil' ? <AdminLayout menu={navegacionEncargado.slice(0, 1)} /> : <SinHijos />;
  }
  // Al cambiar de hijo, la página se vuelve a montar con los datos del nuevo estudiante.
  return <AdminLayout menu={navegacionEncargado} cabecera={<SelectorHijo />} claveContenido={idHijo} />;
}

// Panel del encargado: las mismas páginas del estudiante, para el hijo que elija en la cabecera.
export default function EncargadoLayout() {
  return (
    <ProveedorHijo>
      <Panel />
    </ProveedorHijo>
  );
}
