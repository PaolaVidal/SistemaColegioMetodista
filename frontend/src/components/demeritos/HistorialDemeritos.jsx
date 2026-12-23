import { useEffect, useState } from 'react';
import { Ban, ShieldAlert, ShieldCheck } from 'lucide-react';
import { mensajeError } from '../../services/api';
import { obtenerDemeritosDe } from '../../services/demeritos';
import { fechaCorta } from '../../utils/formato';
import Alerta from '../ui/Alerta';
import Cargando from '../ui/Cargando';
import Pill from '../ui/Pill';

// Lista de deméritos ya cargados. `demeritos`: [{ id, motivo, fecha, registrado_por, estado? }].
export function ListaDemeritos({ demeritos, vacio = 'Sin deméritos registrados.' }) {
  if (demeritos.length === 0) {
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-[#10B981]">
        <ShieldCheck size={12} />{vacio}
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {demeritos.map((d) => {
        const anulado = d.estado === false;
        return (
          <li key={d.id} className="rounded-lg border border-line bg-base px-3 py-2">
            <div className="flex items-start justify-between gap-2">
              <p className={`text-xs whitespace-pre-line ${anulado ? 'text-gray-500 line-through' : 'text-gray-200'}`}>{d.motivo}</p>
              {anulado
                ? <Pill color="#9CA3AF" icono={Ban}>Anulado</Pill>
                : <Pill color="#EF4444" icono={ShieldAlert}>Vigente</Pill>}
            </div>
            <p className="mt-1 text-[10px] text-gray-500">{`${fechaCorta(d.fecha)} · Registrado por ${d.registrado_por}`}</p>
          </li>
        );
      })}
    </ul>
  );
}

// Deméritos de un estudiante para su expediente (administración) o su detalle (docente).
// La API devuelve solo lo que el usuario puede ver.
export default function HistorialDemeritos({ idEstudiante }) {
  const [demeritos, setDemeritos] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    obtenerDemeritosDe(idEstudiante)
      .then((lista) => { if (vigente) setDemeritos(lista); })
      .catch((e) => { if (vigente) setError(mensajeError(e, 'No se pudieron cargar los deméritos.')); });
    return () => { vigente = false; };
  }, [idEstudiante]);

  if (error) return <Alerta>{error}</Alerta>;
  if (!demeritos) return <Cargando texto="Cargando deméritos..." />;
  const vigentes = demeritos.filter((d) => d.estado).length;
  return (
    <div className="space-y-2">
      {demeritos.length > 0 && (
        <p className="text-[11px] text-gray-400">
          {`${vigentes} vigente${vigentes === 1 ? '' : 's'}`}
          {demeritos.length > vigentes && ` · ${demeritos.length - vigentes} anulado${demeritos.length - vigentes === 1 ? '' : 's'}`}
        </p>
      )}
      <ListaDemeritos demeritos={demeritos} />
    </div>
  );
}
