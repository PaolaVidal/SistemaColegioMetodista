import { useEffect } from 'react';
import {
  BrowserRouter, Navigate, Route, Routes,
} from 'react-router-dom';
import AdminLayout from '../layouts/AdminLayout';
import EncargadoLayout from '../layouts/EncargadoLayout';
import EnConstruccion from '../pages/admin/EnConstruccion';
import Login from '../pages/auth/Login';
import PortalPendiente from '../pages/portal/PortalPendiente';
import { navegacionDocente, navegacionEstudiante, navegacionSecretaria } from '../config/navegacion';
import { rutaInicio } from '../config/roles';
import useAuthStore from '../store/authStore';
import {
  PAGINAS_ADMIN, PAGINAS_DOCENTE, PAGINAS_ENCARGADO, PAGINAS_ESTUDIANTE, PAGINAS_SECRETARIA,
} from './paginas';
import RutaProtegida from './RutaProtegida';

function Inicio() {
  const { usuario, estado } = useAuthStore();
  if (estado === 'verificando') return null;
  return <Navigate to={estado === 'autenticado' ? rutaInicio(usuario) : '/login'} replace />;
}

export default function AppRoutes() {
  const verificarSesion = useAuthStore((s) => s.verificarSesion);

  useEffect(() => {
    verificarSesion();
  }, [verificarSesion]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/login" element={<Login />} />

        <Route element={<RutaProtegida roles={['administrador']} />}>
          <Route path="/admin" element={<AdminLayout />}>
            {PAGINAS_ADMIN.map(({ ruta, componente: Pagina }) => (
              ruta === '/admin'
                ? <Route key={ruta} index element={<Pagina />} />
                : <Route key={ruta} path={ruta.replace('/admin/', '')} element={<Pagina />} />
            ))}
            <Route path="*" element={<EnConstruccion />} />
          </Route>
        </Route>

        <Route element={<RutaProtegida roles={['secretaria']} />}>
          <Route path="/secretaria" element={<AdminLayout menu={navegacionSecretaria} />}>
            {PAGINAS_SECRETARIA.map(({ ruta, componente: Pagina }) => (
              ruta === '/secretaria'
                ? <Route key={ruta} index element={<Pagina />} />
                : <Route key={ruta} path={ruta.replace('/secretaria/', '')} element={<Pagina />} />
            ))}
            <Route path="*" element={<Navigate to="/secretaria" replace />} />
          </Route>
        </Route>

        <Route element={<RutaProtegida roles={['docente']} />}>
          <Route path="/docente" element={<AdminLayout menu={navegacionDocente} />}>
            {PAGINAS_DOCENTE.map(({ ruta, componente: Pagina }) => (
              ruta === '/docente'
                ? <Route key={ruta} index element={<Pagina />} />
                : <Route key={ruta} path={ruta.replace('/docente/', '')} element={<Pagina />} />
            ))}
            <Route path="*" element={<Navigate to="/docente" replace />} />
          </Route>
        </Route>

        <Route element={<RutaProtegida roles={['estudiante']} />}>
          <Route path="/estudiante" element={<AdminLayout menu={navegacionEstudiante} />}>
            {PAGINAS_ESTUDIANTE.map(({ ruta, componente: Pagina }) => (
              ruta === '/estudiante'
                ? <Route key={ruta} index element={<Pagina />} />
                : <Route key={ruta} path={ruta.replace('/estudiante/', '')} element={<Pagina />} />
            ))}
            <Route path="*" element={<Navigate to="/estudiante" replace />} />
          </Route>
        </Route>

        <Route element={<RutaProtegida roles={['responsable']} />}>
          <Route path="/encargado" element={<EncargadoLayout />}>
            {PAGINAS_ENCARGADO.map(({ ruta, componente: Pagina }) => (
              ruta === '/encargado'
                ? <Route key={ruta} index element={<Pagina />} />
                : <Route key={ruta} path={ruta.replace('/encargado/', '')} element={<Pagina />} />
            ))}
            <Route path="*" element={<Navigate to="/encargado" replace />} />
          </Route>
        </Route>

        <Route element={<RutaProtegida />}>
          <Route path="/portal" element={<PortalPendiente />} />
        </Route>

        <Route path="*" element={<Inicio />} />
      </Routes>
    </BrowserRouter>
  );
}
