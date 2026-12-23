import { useEffect, useState } from 'react';
import { GraduationCap, ShieldCheck } from 'lucide-react';
import Alerta from '../../../components/ui/Alerta';
import Boton from '../../../components/ui/Boton';
import Cargando from '../../../components/ui/Cargando';
import Modal from '../../../components/ui/Modal';
import { mensajeError } from '../../../services/api';
import { cargarRelevo, reasignarDocente } from '../../../services/docentes';

// Convierte { idClase: idDocente } en la lista que espera la API, sin las que se dejan igual.
function cambios(elegidos) {
  return Object.entries(elegidos).filter(([, docente]) => docente)
    .map(([id, docente]) => ({ id: Number(id), id_docente: Number(docente) }));
}

function detalleClase(clase) {
  return [
    clase.horario.length ? clase.horario.join(', ') : 'Sin horario',
    ...clase.registros.map((r) => `${r.etiqueta}: ${r.total}`),
  ].join(' · ');
}

// Pasa las clases y grados a cargo de un docente a otros docentes disponibles.
// Con `idClase` solo se muestra esa clase. `docente`: { id, nombre }.
export default function ReasignarDocente({
  docente, idClase = null, onClose, onGuardado,
}) {
  const [datos, setDatos] = useState(null);
  const [clases, setClases] = useState({});
  const [grados, setGrados] = useState({});
  const [paraTodo, setParaTodo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    cargarRelevo(docente.id).then((r) => {
      if (!vigente) return;
      setDatos(idClase ? { ...r, clases: r.clases.filter((c) => c.id === idClase), grados: [] } : r);
    }).catch((e) => vigente && setError(mensajeError(e, 'No se pudieron cargar las clases del docente.')));
    return () => { vigente = false; };
  }, [docente.id, idClase]);

  const total = cambios(clases).length + cambios(grados).length;
  const pendientes = datos ? datos.clases.length + datos.grados.length : 0;

  // Rellena todo con un mismo docente; las clases que chocan con su horario quedan sin elegir.
  function elegirParaTodo(id) {
    setParaTodo(id);
    setClases(Object.fromEntries(datos.clases
      .filter((c) => c.docentes.some((d) => String(d.id) === id && !d.ocupado)).map((c) => [c.id, id])));
    setGrados(Object.fromEntries(datos.grados.map((g) => [g.id, id])));
  }

  async function guardar() {
    setError('');
    setGuardando(true);
    try {
      await reasignarDocente(docente.id, cambios(clases), cambios(grados));
      await onGuardado('Cambio de docente guardado. Se conservaron todos los registros.');
    } catch (e) {
      setError(mensajeError(e, 'No se pudo reasignar.'));
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo={idClase ? 'Reasignar clase' : 'Reasignar clases y grados'}
      subtitulo={`A cargo de ${docente.nombre}`}
      onClose={onClose}
      pie={(
        <>
          <Boton variante="secundario" onClick={onClose}>Cancelar</Boton>
          <Boton onClick={guardar} deshabilitado={total === 0 || guardando}>
            {guardando ? 'Guardando...' : `Reasignar${total > 1 ? ` (${total})` : ''}`}
          </Boton>
        </>
      )}
    >
      <Alerta>{error}</Alerta>
      {!datos && !error && <Cargando texto="Buscando docentes disponibles..." />}

      {datos && pendientes === 0 && (
        <p className="py-6 text-center text-xs text-gray-500">No tiene clases ni grados a cargo en el ciclo activo.</p>
      )}

      {pendientes > 0 && (
        <>
          <p className="flex items-start gap-2 rounded-lg border border-[#10B98140] bg-[#10B98112] px-3 py-2.5 text-xs text-[#10B981]">
            <ShieldCheck size={14} className="mt-px flex-shrink-0" />
            Las notas, asistencias, tareas, evaluaciones, planificaciones, deméritos y horarios se conservan.
            El nuevo docente continúa desde donde quedó la clase.
          </p>

          {pendientes > 1 && (
            <label htmlFor="reasignar-todo" className="block text-xs text-gray-400">
              Asignar todo lo posible a
              <select
                id="reasignar-todo"
                value={paraTodo}
                onChange={(e) => elegirParaTodo(e.target.value)}
                className="input-field mt-1"
              >
                <option value="">Elegir uno por uno</option>
                {datos.docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
              </select>
            </label>
          )}

          {datos.clases.map((c) => {
            const libres = c.docentes.filter((d) => !d.ocupado);
            const ocupados = c.docentes.filter((d) => d.ocupado);
            return (
              <div key={c.id} className="grid gap-2 rounded-xl border border-line bg-card p-3 sm:grid-cols-2 sm:items-center">
                <div>
                  <p className="text-xs font-semibold text-white">{`${c.asignatura} · ${c.grado} ${c.seccion}`}</p>
                  <p className="mt-0.5 text-[11px] text-gray-500">{detalleClase(c)}</p>
                </div>
                <div>
                  <label htmlFor={`clase-${c.id}`} className="sr-only">
                    {`Nuevo docente de ${c.asignatura}, ${c.grado} ${c.seccion}`}
                  </label>
                  <select
                    id={`clase-${c.id}`}
                    value={clases[c.id] || ''}
                    onChange={(e) => setClases({ ...clases, [c.id]: e.target.value })}
                    className="input-field"
                  >
                    <option value="">{libres.length ? 'Sin cambio' : 'Ningún docente libre a esa hora'}</option>
                    {libres.length > 0 && (
                      <optgroup label="Disponibles">
                        {libres.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                      </optgroup>
                    )}
                    {ocupados.length > 0 && (
                      <optgroup label="Ocupados a esa hora">
                        {ocupados.map((d) => <option key={d.id} value={d.id} disabled>{`${d.nombre} (${d.ocupado})`}</option>)}
                      </optgroup>
                    )}
                  </select>
                  {libres.length === 0 && (
                    <p className="mt-1 text-[11px] text-[#F59E0B]">Cambie primero la hora de esta clase en «Horarios».</p>
                  )}
                </div>
              </div>
            );
          })}

          {datos.grados.map((g) => (
            <div key={g.id} className="grid gap-2 rounded-xl border border-line bg-card p-3 sm:grid-cols-2 sm:items-center">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <GraduationCap size={13} className="text-brand-soft" />{g.grado}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">Docente encargado del grado</p>
              </div>
              <div>
                <label htmlFor={`grado-${g.id}`} className="sr-only">{`Nuevo encargado de ${g.grado}`}</label>
                <select
                  id={`grado-${g.id}`}
                  value={grados[g.id] || ''}
                  onChange={(e) => setGrados({ ...grados, [g.id]: e.target.value })}
                  className="input-field"
                >
                  <option value="">Sin cambio</option>
                  {datos.docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                </select>
              </div>
            </div>
          ))}
        </>
      )}
    </Modal>
  );
}
