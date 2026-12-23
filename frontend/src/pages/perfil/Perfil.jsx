import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import { nombreRol } from '../../config/roles';
import { obtenerPerfil } from '../../services/perfil';
import useAuthStore from '../../store/authStore';
import { useCarga } from '../docente/comunes';
import CambiarContrasena from './CambiarContrasena';

// Perfil del usuario en sesión, igual para todos los roles: sus datos (solo lectura) y el cambio de contraseña.
export default function Perfil() {
  const usuario = useAuthStore((s) => s.usuario);
  const { datos, error } = useCarga(obtenerPerfil, 'No se pudo cargar su perfil.');
  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando su perfil..." />;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center gap-4 rounded-xl border border-line bg-card p-5">
        <div className="bg-brand-gradient flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-full text-xl font-bold text-white">
          {usuario.nombre_usuario.slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="font-display text-lg font-bold break-words text-white">{datos.nombre || usuario.nombre_usuario}</p>
          <p className="text-xs text-brand-soft">{nombreRol(usuario.rol)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          {datos.secciones.map((s) => (
            <section key={s.titulo} className="rounded-xl border border-line bg-card p-5">
              <h2 className="mb-2 font-display text-sm font-bold text-white">{s.titulo}</h2>
              <dl>
                {s.datos.map((d) => (
                  <div key={d.etiqueta} className="flex justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
                    <dt className="flex-shrink-0 text-xs text-gray-500">{d.etiqueta}</dt>
                    <dd className={`min-w-0 text-right text-xs font-medium break-words ${d.valor ? 'text-white' : 'text-gray-600'}`}>
                      {d.valor || 'Sin registrar'}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <p className="text-[11px] text-gray-500">Si algún dato no es correcto, comuníquese con la administración del colegio.</p>
        </div>
        <CambiarContrasena />
      </div>
    </div>
  );
}
