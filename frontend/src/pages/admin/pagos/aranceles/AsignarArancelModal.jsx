import { useEffect, useMemo, useState } from 'react';
import {
  GraduationCap, LayoutGrid, User, Users, X,
} from 'lucide-react';
import Alerta from '../../../../components/ui/Alerta';
import Boton from '../../../../components/ui/Boton';
import Buscador from '../../../../components/ui/Buscador';
import Cargando from '../../../../components/ui/Cargando';
import Field from '../../../../components/ui/Field';
import Modal from '../../../../components/ui/Modal';
import {
  asignarArancel, cargarMatriculados, mesesDelCiclo, simularAsignacion,
} from '../../../../services/aranceles';
import { mensajeError } from '../../../../services/api';
import {
  dinero, fechaCorta, nombreCiclo, nombreCompleto,
} from '../../../../utils/formato';

const ALCANCES = [
  { clave: 'todos', texto: 'Todos', icono: Users },
  { clave: 'grados', texto: 'Grados', icono: GraduationCap },
  { clave: 'secciones', texto: 'Secciones', icono: LayoutGrid },
  { clave: 'estudiantes', texto: 'Estudiantes', icono: User },
];

function Opcion({
  id, texto, detalle, marcada, onChange,
}) {
  return (
    <label
      htmlFor={id}
      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs ${marcada ? 'border-brand/40 bg-brand/10 text-white' : 'border-line bg-card text-gray-300'}`}
    >
      <input id={id} type="checkbox" className="accent-[#c2416b]" checked={marcada} onChange={onChange} />
      <span className="min-w-0 flex-1 truncate">{texto}</span>
      <span className="text-[10px] text-gray-500">{detalle}</span>
    </label>
  );
}

function Resumen({ resumen }) {
  const {
    cobros, estudiantes, ya_asignados: yaAsignados, total,
    primer_vencimiento: primero, ultimo_vencimiento: ultimo,
  } = resumen;
  if (cobros === 0) {
    return <p>{`${yaAsignados === 1 ? 'Ese estudiante ya tiene' : `Los ${yaAsignados} estudiantes elegidos ya tienen`} este arancel. No hay nada que asignar.`}</p>;
  }
  return (
    <>
      <p>
        {'Se crearán '}
        <strong className="text-white">{`${cobros} cobro(s) para ${estudiantes} estudiante(s)`}</strong>
        {`, por ${dinero(total)} en total. `}
        {primero === ultimo ? `Vencen el ${fechaCorta(primero)}.` : `Vencen entre el ${fechaCorta(primero)} y el ${fechaCorta(ultimo)}.`}
      </p>
      {yaAsignados > 0 && <p className="mt-1 text-gray-500">{`${yaAsignados} ya lo tienen y no se les cobrará otra vez.`}</p>}
    </>
  );
}

// Cobra un arancel a estudiantes ya matriculados en su ciclo: todos, por grados, por secciones o elegidos.
export default function AsignarArancelModal({
  arancel, recienCreado, onClose, onAsignado,
}) {
  const mensual = arancel.tipo_cobro === 'mensual';
  const { meses, actual } = useMemo(() => mesesDelCiclo(arancel.ciclo), [arancel]);
  const [datos, setDatos] = useState(null);
  const [alcance, setAlcance] = useState('todos');
  const [elegidos, setElegidos] = useState([]);
  const [desde, setDesde] = useState(actual);
  const [buscar, setBuscar] = useState('');
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    cargarMatriculados(arancel.id_ciclo).then(setDatos)
      .catch((e) => setError(mensajeError(e, 'No se pudieron cargar los estudiantes matriculados.')));
  }, [arancel]);

  const listo = Boolean(datos?.estudiantes.length) && (alcance === 'todos' || elegidos.length > 0);
  const envio = useMemo(() => ({
    alcance,
    ...(alcance !== 'todos' && { ids: elegidos }),
    ...(mensual && { desde }),
  }), [alcance, elegidos, mensual, desde]);

  // El resumen lo calcula el servidor con las mismas reglas con que creará los cobros.
  useEffect(() => {
    setResumen(null);
    if (!listo) return undefined;
    let vigente = true;
    const espera = setTimeout(async () => {
      try {
        const respuesta = await simularAsignacion(arancel.id, envio);
        if (vigente) {
          setResumen(respuesta);
          setError('');
        }
      } catch (e) {
        if (vigente) setError(mensajeError(e, 'No se pudo calcular el resumen.'));
      }
    }, 250);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [arancel, envio, listo]);

  function alternar(id) {
    setElegidos((lista) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]));
  }

  async function asignar() {
    setError('');
    setGuardando(true);
    try {
      const { cobros, estudiantes } = await asignarArancel(arancel.id, envio);
      onAsignado(`«${arancel.nombre_concepto}» asignado: se crearon ${cobros} cobro(s) para ${estudiantes} estudiante(s).`);
    } catch (e) {
      setError(mensajeError(e, 'No se pudo asignar el arancel.'));
      setGuardando(false);
    }
  }

  const termino = buscar.trim().toLowerCase();
  const encontrados = (datos?.estudiantes || []).filter((e) => !elegidos.includes(e.id)
    && (nombreCompleto(e).toLowerCase().includes(termino) || e.codigo_nie.includes(termino)));

  return (
    <Modal
      titulo={recienCreado ? 'Arancel creado: ¿a quién se le cobra?' : 'Asignar arancel'}
      subtitulo={`${arancel.nombre_concepto} · ${dinero(arancel.monto_estandar)} · ${nombreCiclo(arancel.ciclo)}`}
      ancho="max-w-lg"
      onClose={onClose}
      pie={(
        <>
          <Boton variante="secundario" onClick={onClose} deshabilitado={guardando}>{recienCreado ? 'Ahora no' : 'Cancelar'}</Boton>
          <Boton onClick={asignar} deshabilitado={guardando || !resumen?.cobros}>
            {guardando ? 'Asignando...' : 'Asignar arancel'}
          </Boton>
        </>
      )}
    >
      <Alerta>{error}</Alerta>
      {!datos && !error && <Cargando texto="Cargando estudiantes..." />}
      {datos?.estudiantes.length === 0 && (
        <p className="py-6 text-center text-xs text-gray-500">Este ciclo no tiene estudiantes con matrícula activa.</p>
      )}
      {datos?.estudiantes.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="A quién se asigna">
            {ALCANCES.map(({ clave, texto, icono: Icono }) => (
              <button
                key={clave}
                type="button"
                aria-pressed={alcance === clave}
                onClick={() => { setAlcance(clave); setElegidos([]); setBuscar(''); }}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 font-display text-xs font-semibold ${alcance === clave
                  ? 'border-brand bg-brand/15 text-white' : 'border-line bg-card text-gray-400 hover:text-gray-200'}`}
              >
                <Icono size={13} />{texto}
              </button>
            ))}
          </div>

          {alcance === 'todos' && (
            <p className="text-xs text-gray-400">{`Todos los estudiantes con matrícula activa en el ciclo (${datos.estudiantes.length}).`}</p>
          )}
          {(alcance === 'grados' || alcance === 'secciones') && (
            <div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">
              {datos[alcance].map((x) => (
                <Opcion
                  key={x.id}
                  id={`asignar-${alcance}-${x.id}`}
                  texto={x.nombre}
                  detalle={`${x.total} est.`}
                  marcada={elegidos.includes(x.id)}
                  onChange={() => alternar(x.id)}
                />
              ))}
            </div>
          )}
          {alcance === 'estudiantes' && (
            <>
              {elegidos.length > 0 && (
                <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                  {datos.estudiantes.filter((e) => elegidos.includes(e.id)).map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      aria-label={`Quitar a ${nombreCompleto(e)}`}
                      onClick={() => alternar(e.id)}
                      className="flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2.5 py-1 text-[11px] text-white"
                    >
                      {nombreCompleto(e)}<X size={11} />
                    </button>
                  ))}
                </div>
              )}
              <Buscador id="asignar-buscar" etiqueta="Buscar estudiante" placeholder="Buscar por nombre o NIE..." valor={buscar} onChange={setBuscar} />
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {encontrados.length === 0 && <p className="py-3 text-center text-xs text-gray-500">Sin resultados</p>}
                {encontrados.slice(0, 30).map((e) => (
                  <Opcion
                    key={e.id}
                    id={`asignar-est-${e.id}`}
                    texto={nombreCompleto(e)}
                    detalle={e.seccion}
                    marcada={false}
                    onChange={() => alternar(e.id)}
                  />
                ))}
                {encontrados.length > 30 && (
                  <p className="py-1 text-center text-[11px] text-gray-500">{`Hay ${encontrados.length - 30} más. Escriba un nombre para encontrarlos.`}</p>
                )}
              </div>
            </>
          )}

          {mensual && (
            <Field id="asignar-desde" etiqueta="Cobrar desde el mes de">
              <select id="asignar-desde" className="input-field" value={desde} onChange={(e) => setDesde(e.target.value)}>
                {meses.map((m) => <option key={m.valor} value={m.valor}>{m.texto}</option>)}
              </select>
            </Field>
          )}

          <div aria-live="polite" className="rounded-lg border border-line bg-card px-3 py-2 text-xs text-gray-300">
            {!listo && <p className="text-gray-500">Elija al menos una opción para ver el resumen.</p>}
            {listo && !resumen && <p className="text-gray-500">{error ? 'Sin resumen.' : 'Calculando...'}</p>}
            {listo && resumen && <Resumen resumen={resumen} />}
          </div>
        </>
      )}
    </Modal>
  );
}
