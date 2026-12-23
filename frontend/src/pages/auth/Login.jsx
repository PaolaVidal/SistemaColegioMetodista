import { useState } from 'react';
import {
  Link, Navigate, useLocation, useNavigate,
} from 'react-router-dom';
import {
  ArrowLeft, Lock, LogIn, Mail,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import CampoContrasena from '../../components/ui/CampoContrasena';
import LogoColegio from '../../components/ui/LogoColegio';
import { rutaInicio } from '../../config/roles';
import { mensajeError } from '../../services/api';
import useAuthStore from '../../store/authStore';

function destinoPermitido(usuario, desde) {
  const inicio = rutaInicio(usuario);
  return desde && desde.startsWith(inicio) ? desde : inicio;
}

export default function Login() {
  const {
    usuario, estado, iniciarSesion, motivoSalida,
  } = useAuthStore();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState(motivoSalida);
  const [enviando, setEnviando] = useState(false);

  if (estado === 'autenticado' && !enviando) {
    return <Navigate to={rutaInicio(usuario)} replace />;
  }

  async function enviar(evento) {
    evento.preventDefault();
    setError('');
    setEnviando(true);
    try {
      const sesion = await iniciarSesion(correo.trim(), contrasena);
      navegar(destinoPermitido(sesion, ubicacion.state?.desde), { replace: true });
    } catch (e) {
      const estadoHttp = e?.response?.status;
      if (estadoHttp === 401) setError('Correo o contraseña incorrectos.');
      else if (estadoHttp === 429) setError('Demasiados intentos. Espere un minuto e intente de nuevo.');
      else if (!e?.response) setError('No se pudo conectar con el servidor. Verifique que el backend esté encendido.');
      else setError(mensajeError(e, 'No se pudo iniciar sesión.'));
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-base px-4 py-10">
      {/* Degradado de negro al vino del sistema, sin la foto. */}
      <div className="pointer-events-none fixed inset-0" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(120deg, #0b0a0a 0%, #150d10 30%, #3a1622 58%, #6e1f36 82%, #8e2440 100%)' }}
        />
      </div>
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 rounded-full bg-white/95 p-1 shadow-lg ring-2 ring-brand/40">
            <LogoColegio tamano={92} />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">Sistema Colegio Metodista</h1>
          <p className="mt-1 text-sm text-gray-300">Gestión académica y administrativa escolar</p>
        </div>

        <form onSubmit={enviar} className="space-y-5 rounded-2xl border border-line bg-panel p-7 shadow-2xl">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Iniciar sesión</h2>
            <p className="mt-0.5 text-sm text-gray-400">Ingrese con su correo o su nombre de usuario</p>
          </div>

          <Alerta>{error}</Alerta>

          <div>
            <label htmlFor="correo" className="mb-1.5 block font-display text-xs font-medium text-gray-300">
              Correo o nombre de usuario
            </label>
            <div className="relative">
              <Mail size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-500" />
              <input
                id="correo"
                type="text"
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="username"
                required
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="correo@colegiometodista.edu.sv o 2026wrivas"
                className="input-field py-3 pl-10 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="contrasena" className="mb-1.5 block font-display text-xs font-medium text-gray-300">
              Contraseña
            </label>
            <CampoContrasena
              id="contrasena"
              icono={Lock}
              autoComplete="current-password"
              required
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              placeholder="••••••••"
              className="py-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={enviando}
            className="bg-brand-gradient flex w-full items-center justify-center gap-2 rounded-lg py-3 font-display
              text-[0.95rem] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <LogIn size={17} />
            {enviando ? 'Ingresando...' : 'Ingresar'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-gray-300">
          El sistema detecta su rol y lo lleva a su portal correspondiente.
        </p>
        <Link
          to="/"
          className="mx-auto mt-3 flex w-fit items-center gap-1.5 text-sm font-medium text-gray-200 hover:text-white"
        >
          <ArrowLeft size={14} />Volver a la bienvenida
        </Link>
      </div>
    </div>
  );
}
