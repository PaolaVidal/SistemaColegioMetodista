import {
  createContext, useContext, useEffect, useMemo, useState,
} from 'react';
import { Users } from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import Desplegable from '../../components/ui/Desplegable';
import { mensajeError } from '../../services/api';
import { obtenerHijos } from '../../services/portalEstudiante';
import useAuthStore from '../../store/authStore';
import { iniciales } from '../../utils/formato';

// Hijo elegido por el encargado. Fuera del portal del encargado el contexto es null
// y las páginas muestran los datos del propio estudiante.
const ContextoHijo = createContext(null);

export function useHijo() {
  return useContext(ContextoHijo);
}

function claveGuardada(usuario) {
  return `encargado-${usuario?.id}-hijo`;
}

export function ProveedorHijo({ children }) {
  const usuario = useAuthStore((s) => s.usuario);
  const [hijos, setHijos] = useState(null);
  const [error, setError] = useState('');
  const [idHijo, setIdHijo] = useState(() => localStorage.getItem(claveGuardada(usuario)) || '');

  useEffect(() => {
    let vigente = true;
    obtenerHijos()
      .then((lista) => { if (vigente) setHijos(lista); })
      .catch((e) => { if (vigente) setError(mensajeError(e, 'No se pudieron cargar los estudiantes a su cargo.')); });
    return () => { vigente = false; };
  }, []);

  // Si el hijo guardado ya no está vinculado, se usa el primero.
  const elegido = hijos?.find((h) => String(h.id) === String(idHijo)) || hijos?.[0] || null;

  const valor = useMemo(() => ({
    hijos: hijos || [],
    hijo: elegido,
    idHijo: elegido ? String(elegido.id) : '',
    elegir: (id) => {
      localStorage.setItem(claveGuardada(usuario), String(id));
      setIdHijo(String(id));
    },
  }), [hijos, elegido, usuario]);

  if (error) return <div className="p-8"><Alerta>{error}</Alerta></div>;
  if (!hijos) return <div className="flex h-full items-center justify-center"><Cargando texto="Cargando estudiantes a su cargo..." /></div>;
  return <ContextoHijo.Provider value={valor}>{children}</ContextoHijo.Provider>;
}

// Selector de hijo en la cabecera del panel del encargado.
export function SelectorHijo() {
  const contexto = useHijo();
  if (!contexto?.hijo) return null;
  const { hijos, hijo, elegir } = contexto;
  const descripcion = (h) => (h.grado ? `${h.grado} ${h.seccion}` : 'Sin matrícula activa');

  if (hijos.length === 1) {
    return (
      <div className="flex items-center gap-2.5 rounded-lg border border-line bg-base px-3 py-1.5">
        <span className="bg-brand-gradient flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white">
          {iniciales(hijo.nombres, hijo.apellidos)}
        </span>
        <div>
          <p className="font-display text-xs font-semibold text-white">{`${hijo.nombres} ${hijo.apellidos}`}</p>
          <p className="text-[10px] text-gray-500">{descripcion(hijo)}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-[11px] text-gray-500 sm:inline">{`Viendo a (${hijos.length} hijos):`}</span>
      <Desplegable
        id="selector-hijo"
        etiqueta="Estudiante"
        icono={Users}
        valor={String(hijo.id)}
        onChange={elegir}
        sinVacio
        opciones={hijos.map((h) => ({
          valor: String(h.id),
          texto: `${h.nombres} ${h.apellidos} · ${descripcion(h)}`,
          resumen: `${h.nombres} ${h.apellidos}`,
        }))}
      />
    </div>
  );
}
