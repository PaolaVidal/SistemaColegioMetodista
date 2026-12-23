import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen, Calendar, GraduationCap, Layers, SlidersHorizontal, UserX,
} from 'lucide-react';
import Alerta from '../../../components/ui/Alerta';
import Cargando from '../../../components/ui/Cargando';
import { cargarAcademico } from '../../../services/academico';
import { mensajeError } from '../../../services/api';
import ReasignarDocente from '../docentes/ReasignarDocente';
import TabAsignaturas from './TabAsignaturas';
import TabCiclos from './TabCiclos';
import TabConfiguracionGrados from './TabConfiguracionGrados';
import TabGrados from './TabGrados';
import TabSecciones from './TabSecciones';

const PESTANAS = [
  { id: 'ciclos', etiqueta: 'Ciclos académicos', icono: Calendar },
  { id: 'grados', etiqueta: 'Grados', icono: GraduationCap },
  { id: 'secciones', etiqueta: 'Secciones', icono: Layers },
  { id: 'asignaturas', etiqueta: 'Asignaturas', icono: BookOpen },
  { id: 'configuracion', etiqueta: 'Períodos y encargados', icono: SlidersHorizontal },
];

export default function Academico() {
  const [datos, setDatos] = useState(null);
  const [pestana, setPestana] = useState('ciclos');
  const [filtroGrado, setFiltroGrado] = useState('');
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [reasignar, setReasignar] = useState(null); // { docente: { id, nombre }, idClase }

  const cargar = useCallback(async () => {
    try {
      setDatos(await cargarAcademico());
    } catch (e) {
      setError(mensajeError(e, 'No se pudo cargar la información académica.'));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function alCambiar(mensaje) {
    setError('');
    setAviso(mensaje);
    await cargar();
  }

  function alError(mensaje) {
    setAviso('');
    setError(mensaje);
  }

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando gestión académica..." />;

  // Docentes inactivos que aún tienen clases o grados a cargo en el ciclo activo.
  const delCiclo = (x) => x.id_ciclo === datos.cicloActivo?.id;
  const inactivos = datos.docentes.filter((d) => !d.activo).map((d) => ({
    id: d.id,
    nombre: `${d.nombres} ${d.apellidos}`,
    clases: datos.asignaciones.filter((a) => a.id_docente === d.id && delCiclo(a)).length,
    grados: datos.encargadosGrado.filter((e) => e.id_docente === d.id && delCiclo(e)).length,
  })).filter((d) => d.clases + d.grados > 0);

  return (
    <div className="space-y-4">
      <div className="flex w-fit flex-wrap items-center gap-1 rounded-xl border border-line bg-panel p-1" role="tablist">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            onClick={() => { setPestana(p.id); setAviso(''); setError(''); }}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 font-display text-xs font-semibold transition-all
              ${pestana === p.id ? 'bg-brand text-white' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <p.icono size={13} />{p.etiqueta}
          </button>
        ))}
      </div>

      <Alerta tipo="exito">{aviso}</Alerta>
      <Alerta>{error}</Alerta>

      {inactivos.length > 0 && pestana !== 'ciclos' && (
        <div className="space-y-2 rounded-lg border border-[#F59E0B40] bg-[#F59E0B15] px-3 py-2.5 text-xs text-[#F59E0B]">
          {inactivos.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2">
                <UserX size={14} className="flex-shrink-0" />
                {`Docente inactivo: ${d.nombre}. Clases por reasignar: ${d.clases}. Grados a cargo: ${d.grados}.`}
              </p>
              <button
                type="button"
                onClick={() => setReasignar({ docente: d, idClase: null })}
                aria-label={`Reasignar las clases y grados de ${d.nombre}`}
                className="rounded-lg bg-[#F59E0B] px-3 py-1.5 font-semibold text-black hover:opacity-90"
              >
                Reasignar todo
              </button>
            </div>
          ))}
        </div>
      )}

      {pestana === 'ciclos' && <TabCiclos datos={datos} onCambio={alCambiar} onError={alError} />}
      {pestana === 'grados' && (
        <TabGrados
          datos={datos}
          onCambio={alCambiar}
          onError={alError}
          onReasignar={setReasignar}
          onVerSecciones={(idGrado) => { setFiltroGrado(String(idGrado)); setPestana('secciones'); }}
        />
      )}
      {pestana === 'secciones' && (
        <TabSecciones
          datos={datos}
          filtroGrado={filtroGrado}
          onFiltroGrado={setFiltroGrado}
          onCambio={alCambiar}
          onError={alError}
          onReasignar={setReasignar}
        />
      )}
      {pestana === 'asignaturas' && (
        <TabAsignaturas datos={datos} onCambio={alCambiar} onError={alError} onReasignar={setReasignar} />
      )}
      {pestana === 'configuracion' && <TabConfiguracionGrados datos={datos} onCambio={alCambiar} onError={alError} />}

      {reasignar && (
        <ReasignarDocente
          docente={reasignar.docente}
          idClase={reasignar.idClase}
          onClose={() => setReasignar(null)}
          onGuardado={async (mensaje) => {
            await alCambiar(mensaje);
            setReasignar(null);
          }}
        />
      )}
    </div>
  );
}
