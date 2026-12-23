import { Suspense, useEffect, useState } from 'react';
import {
  NavLink, Outlet, useLocation, useNavigate,
} from 'react-router-dom';
import {
  ChevronRight, LogOut, Menu, X,
} from 'lucide-react';
import AsistenteVirtual from '../components/asistente/AsistenteVirtual';
import Cargando from '../components/ui/Cargando';
import LogoColegio from '../components/ui/LogoColegio';
import navegacionAdmin, { buscarSeccion } from '../config/navegacion';
import { nombreRol } from '../config/roles';
import { precargarPagina } from '../routes/paginas';
import { ROLES_ASISTENTE } from '../services/asistente';
import useAuthStore from '../store/authStore';

function claseEnlace({ isActive }) {
  const base = 'mb-0.5 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-all duration-100';
  return isActive ? `${base} bg-brand/10 text-brand-soft` : `${base} text-gray-400 hover:bg-card hover:text-gray-200`;
}

// Diseño común de todos los paneles; cambia el menú. `cabecera` agrega un elemento a la derecha del
// encabezado (p. ej. el selector de hijo del encargado) y `claveContenido` vuelve a montar la página al cambiar.
// En pantallas grandes el menú es una columna fija que se puede ocultar; en móviles y tabletas
// es un panel que se superpone al contenido, empieza cerrado y se cierra al navegar.
const CONSULTA_ESCRITORIO = '(min-width: 1024px)';

function useEsEscritorio() {
  const [esEscritorio, setEsEscritorio] = useState(() => window.matchMedia?.(CONSULTA_ESCRITORIO).matches ?? true);
  useEffect(() => {
    const consulta = window.matchMedia?.(CONSULTA_ESCRITORIO);
    if (!consulta) return undefined;
    const alCambiar = (e) => setEsEscritorio(e.matches);
    consulta.addEventListener('change', alCambiar);
    return () => consulta.removeEventListener('change', alCambiar);
  }, []);
  return esEscritorio;
}

export default function AdminLayout({ menu = navegacionAdmin, cabecera = null, claveContenido = '' }) {
  const esEscritorio = useEsEscritorio();
  const [abiertoEscritorio, setAbiertoEscritorio] = useState(true);
  const [abiertoMovil, setAbiertoMovil] = useState(false);
  const menuAbierto = esEscritorio ? abiertoEscritorio : abiertoMovil;
  const { usuario, cerrarSesion } = useAuthStore();
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const seccion = buscarSeccion(pathname, menu);

  // En móvil el menú se cierra al cambiar de página y con Escape.
  useEffect(() => { setAbiertoMovil(false); }, [pathname]);
  useEffect(() => {
    if (esEscritorio || !abiertoMovil) return undefined;
    const alPresionar = (e) => { if (e.key === 'Escape') setAbiertoMovil(false); };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [esEscritorio, abiertoMovil]);

  function alternarMenu() {
    if (esEscritorio) setAbiertoEscritorio(!abiertoEscritorio);
    else setAbiertoMovil(!abiertoMovil);
  }

  async function salir() {
    await cerrarSesion();
    navegar('/login', { replace: true });
  }

  const claseMenu = esEscritorio
    ? `h-full flex-shrink-0 transition-all duration-200 ${menuAbierto ? 'w-64 border-r' : 'w-0'}`
    : `fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw] border-r shadow-2xl shadow-black/60 transition-transform duration-200
      ${menuAbierto ? 'translate-x-0' : '-translate-x-full'}`;

  return (
    <div className="flex h-full overflow-hidden bg-base">
      {!esEscritorio && menuAbierto && (
        <div className="fixed inset-0 z-30 bg-black/60" aria-hidden="true" onClick={() => setAbiertoMovil(false)} />
      )}
      <aside
        className={`flex flex-col overflow-hidden border-line bg-panel ${claseMenu}`}
        inert={!menuAbierto}
      >
        <div className="flex items-center gap-2.5 border-b border-line px-5 py-5">
          <LogoColegio tamano={36} className="bg-white" />
          <div>
            <p className="font-display text-sm leading-tight font-bold text-white">Colegio Metodista</p>
            <p className="text-[10px] text-gray-500">Sistema Escolar</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Menú principal">
          <p className="mb-2 px-2 text-[10px] font-semibold tracking-widest text-gray-600 uppercase">Menú principal</p>
          {menu.map((item) => (
            <NavLink
              key={item.ruta}
              to={item.ruta}
              end={item.ruta === menu[0].ruta}
              className={claseEnlace}
              onMouseEnter={() => precargarPagina(item.ruta)}
              onFocus={() => precargarPagina(item.ruta)}
            >
              {({ isActive }) => (
                <>
                  <item.icono size={16} />
                  <span className="font-display text-xs font-medium">{item.etiqueta}</span>
                  {isActive && <ChevronRight size={12} className="ml-auto" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-line px-3 py-4">
          <div className="flex items-center gap-3 rounded-lg bg-card px-2 py-2">
            <NavLink
              to={`${menu[0].ruta}/perfil`}
              title="Ver mi perfil"
              className="group flex min-w-0 flex-1 items-center gap-3 rounded-md"
            >
              <span className="bg-brand-gradient flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">
                {(usuario?.nombre_usuario || '?').slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-xs font-semibold text-white group-hover:text-brand-soft">
                  {usuario?.nombre_usuario}
                </span>
                <span className="block text-[10px] text-gray-500">{`${nombreRol(usuario?.rol)} · Mi perfil`}</span>
              </span>
            </NavLink>
            <button
              type="button"
              onClick={salir}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="p-1 text-gray-500 transition-colors hover:text-gray-200"
            >
              <LogOut size={13} />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header
          className="flex flex-shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-panel px-4 py-3
            sm:px-6 sm:py-4 xl:px-8"
        >
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={alternarMenu}
              aria-label={menuAbierto ? 'Ocultar menú' : 'Mostrar menú'}
              aria-expanded={menuAbierto}
              className="-ml-1 flex-shrink-0 rounded-lg p-1 text-gray-400 transition-colors hover:text-white"
            >
              {menuAbierto ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-sm font-bold text-white sm:text-[1rem]">{seccion.titulo}</h1>
              <p className="hidden truncate text-xs text-gray-500 sm:block">{seccion.subtitulo}</p>
            </div>
          </div>
          {cabecera}
        </header>

        <main className="min-w-0 flex-1 overflow-y-auto p-3 sm:p-6 xl:p-8">
          <Suspense fallback={<Cargando />}>
            <Outlet key={claveContenido} />
          </Suspense>
        </main>
      </div>
      {ROLES_ASISTENTE.includes(usuario?.rol) && <AsistenteVirtual key={usuario.id} usuario={usuario} />}
    </div>
  );
}
