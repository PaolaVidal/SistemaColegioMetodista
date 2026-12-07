import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Calendar, CalendarCheck, CheckCheck, History, Info, Save, Users,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Boton from '../../components/ui/Boton';
import Cargando from '../../components/ui/Cargando';
import { mensajeError } from '../../services/api';
import {
  cargarContextoDocente, diaDeFecha, guardarAsistencia, hoyISO, obtenerFechasAsistencia, obtenerListaAsistencia,
} from '../../services/portalDocente';
import { nombreCompleto } from '../../utils/formato';
import { ESTADOS_ASISTENCIA, fechaConDia, porcentajeAsistencia } from '../admin/asistencia/estados';
import {
  Avatar, GradoSeccion, SelectorClase, Vacio, delCiclo, useCarga,
} from './comunes';

const ESTADOS = Object.keys(ESTADOS_ASISTENCIA);

function claseInicial(clases, pedida) {
  if (pedida && clases.some((c) => c.id === pedida)) return String(pedida);
  const hoy = diaDeFecha(hoyISO());
  return String((clases.find((c) => c.horarios.some((h) => h.dia === hoy)) || clases[0])?.id || '');
}

// Registro de asistencia del docente: una clase y una fecha a la vez.
export default function AsistenciasDocente() {
  const { state } = useLocation();
  const { datos, error } = useCarga(cargarContextoDocente, 'No se pudieron cargar sus clases.');
  const [idClase, setIdClase] = useState('');
  const [fecha, setFecha] = useState(hoyISO());
  const [lista, setLista] = useState(null);
  const [marcas, setMarcas] = useState({});
  const [historial, setHistorial] = useState([]);
  const [cargandoLista, setCargandoLista] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: 'error', texto: '' });

  const clases = useMemo(() => (datos ? delCiclo(datos.clases, datos.cicloActivo?.id) : []), [datos]);

  useEffect(() => {
    if (datos && !idClase) setIdClase(claseInicial(clases, state?.clase));
  }, [datos, clases, idClase, state]);

  useEffect(() => {
    if (!idClase || !fecha) return undefined;
    let vigente = true;
    setCargandoLista(true);
    setAviso({ tipo: 'error', texto: '' });
    Promise.all([obtenerListaAsistencia(idClase, fecha), obtenerFechasAsistencia(idClase)])
      .then(([estudiantes, registros]) => {
        if (!vigente) return;
        setLista(estudiantes);
        setMarcas(Object.fromEntries(estudiantes.filter((e) => e.estado).map((e) => [e.id_matricula, e.estado])));
        setHistorial(registros);
      })
      .catch((e) => { if (vigente) { setLista([]); setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo cargar la lista.') }); } })
      .finally(() => { if (vigente) setCargandoLista(false); });
    return () => { vigente = false; };
  }, [idClase, fecha]);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando sus clases..." />;
  if (clases.length === 0) {
    return <Vacio icono={CalendarCheck} titulo="No tiene clases en el ciclo activo" detalle="Cuando se le asignen clases podrá registrar su asistencia aquí." />;
  }

  const clase = clases.find((c) => String(c.id) === idClase);
  const dia = diaDeFecha(fecha);
  const programada = clase?.horarios.filter((h) => h.dia === dia) || [];
  const original = Object.fromEntries((lista || []).filter((e) => e.estado).map((e) => [e.id_matricula, e.estado]));
  const hayCambios = Object.keys(marcas).some((k) => marcas[k] !== original[k]);
  const yaRegistrada = Object.keys(original).length > 0;
  const sinMarcar = (lista || []).filter((e) => !marcas[e.id_matricula]).length;
  const conteo = (estado) => Object.values(marcas).filter((m) => m === estado).length;
  const porcentaje = porcentajeAsistencia(Object.values(marcas).map((estado) => ({ estado })));

  const fechas = Object.entries(historial.reduce((acc, r) => {
    const f = String(r.fecha).slice(0, 10);
    acc[f] = acc[f] || { total: 0, ausentes: 0 };
    acc[f].total += 1;
    if (r.estado === 'Ausente') acc[f].ausentes += 1;
    return acc;
  }, {})).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 15);

  function marcar(idMatricula, estado) {
    setMarcas((actual) => ({ ...actual, [idMatricula]: estado }));
    setAviso({ tipo: 'error', texto: '' });
  }

  function todosPresentes() {
    setMarcas((actual) => ({
      ...Object.fromEntries((lista || []).map((e) => [e.id_matricula, 'Presente'])),
      ...Object.fromEntries(Object.entries(actual).filter(([, v]) => v !== 'Presente')),
    }));
  }

  async function guardar() {
    const registros = Object.entries(marcas)
      .map(([idMatricula, estado]) => ({ id_matricula: Number(idMatricula), estado }));
    if (!registros.length) {
      setAviso({ tipo: 'error', texto: 'Marque la asistencia de al menos un estudiante.' });
      return;
    }
    setGuardando(true);
    try {
      const estudiantes = await guardarAsistencia(idClase, fecha, registros);
      setLista(estudiantes);
      setMarcas(Object.fromEntries(estudiantes.filter((e) => e.estado).map((e) => [e.id_matricula, e.estado])));
      setHistorial(await obtenerFechasAsistencia(idClase));
      setAviso({ tipo: 'exito', texto: `Asistencia del ${fechaConDia(fecha)} guardada (${registros.length} estudiante(s)).` });
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo guardar la asistencia.') });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <SelectorClase id="clase-asistencia-docente" clases={clases} valor={idClase} onChange={setIdClase} />
        <div className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-line bg-base px-3 py-2">
          <Calendar size={12} className="text-gray-500" />
          <label htmlFor="fecha-asistencia-docente" className="sr-only">Fecha</label>
          <input
            id="fecha-asistencia-docente"
            type="date"
            value={fecha}
            max={hoyISO()}
            onChange={(e) => e.target.value && setFecha(e.target.value)}
            className="cursor-pointer bg-transparent text-xs text-gray-300 outline-none"
          />
        </div>
        {clase && <span className="ml-auto text-xs"><GradoSeccion grado={clase.grado} seccion={clase.seccion} /></span>}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        <div className="space-y-4 xl:col-span-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {ESTADOS.map((estado) => {
              const { color, icono: Icono } = ESTADOS_ASISTENCIA[estado];
              return (
                <div key={estado} className="flex items-center gap-3 rounded-xl border border-line bg-card p-3">
                  <Icono size={16} style={{ color }} />
                  <div>
                    <p className="font-display text-lg leading-none font-bold" style={{ color }}>{conteo(estado)}</p>
                    <p className="text-[10px] text-gray-400">{estado}</p>
                  </div>
                </div>
              );
            })}
            <div className="flex items-center gap-3 rounded-xl border border-line bg-card p-3">
              <Users size={16} className="text-brand-soft" />
              <div>
                <p className="font-display text-lg leading-none font-bold text-white">{porcentaje === null ? '—' : `${porcentaje}%`}</p>
                <p className="text-[10px] text-gray-400">Asistencia</p>
              </div>
            </div>
          </div>

          {clase && (
            <p className="flex items-center gap-1.5 text-[11px] text-gray-500">
              <Info size={12} className="text-brand-soft" />
              {programada.length
                ? `${dia}: clase programada ${programada.map((h) => `${h.inicio}–${h.fin}`).join(', ')}.`
                : `Esta clase no tiene horario el ${dia.toLowerCase()}. Puede registrar asistencia igualmente.`}
              {yaRegistrada && ' Ya hay asistencia registrada para esta fecha; puede corregirla.'}
            </p>
          )}

          <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>

          <div className="overflow-hidden rounded-xl border border-line bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <p className="font-display text-xs font-semibold text-white">
                {`Lista de ${fechaConDia(fecha)}`}
                {sinMarcar > 0 && lista?.length > 0 && <span className="ml-2 font-normal text-[#F59E0B]">{`${sinMarcar} sin marcar`}</span>}
              </p>
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                <Boton variante="secundario" onClick={todosPresentes} deshabilitado={!lista?.length || guardando}>
                  <CheckCheck size={13} />Todos presentes
                </Boton>
                <Boton onClick={guardar} deshabilitado={!hayCambios || guardando}>
                  <Save size={13} />{guardando ? 'Guardando...' : 'Guardar asistencia'}
                </Boton>
              </div>
            </div>
            {cargandoLista || !lista ? <Cargando texto="Cargando lista..." /> : (
              // En móvil cada estudiante es una tarjeta con los cuatro estados en una fila táctil;
              // desde sm la lista se ve como tabla (nombre a la izquierda, estados a la derecha).
              <div className="text-xs">
                <div className="hidden border-b border-line bg-base px-4 py-3 font-display font-semibold text-gray-400 sm:flex">
                  <span className="w-8">#</span>
                  <span className="flex-1">Estudiante</span>
                  <span>Estado</span>
                </div>
                {lista.length === 0 && (
                  <p className="px-4 py-10 text-center text-xs text-gray-500">No hay estudiantes activos en esta sección.</p>
                )}
                {lista.map((e, i) => (
                  <div
                    key={e.id_matricula}
                    className="flex flex-col gap-2.5 border-b border-line px-3 py-3 transition-colors last:border-b-0 hover:bg-line/40
                      sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-2.5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span className="w-6 flex-shrink-0 font-mono text-[10px] text-gray-600 sm:w-8">{i + 1}</span>
                      <Avatar persona={e} indice={i} />
                      <div className="min-w-0">
                        <p className="truncate font-display font-semibold text-white">{nombreCompleto(e)}</p>
                        <p className="font-mono text-[10px] text-gray-600">{e.codigo_nie}</p>
                      </div>
                    </div>
                    <div
                      className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:justify-end"
                      role="radiogroup"
                      aria-label={`Asistencia de ${nombreCompleto(e)}`}
                    >
                      {ESTADOS.map((estado) => {
                        const { color, icono: Icono } = ESTADOS_ASISTENCIA[estado];
                        const activo = marcas[e.id_matricula] === estado;
                        return (
                          <button
                            key={estado}
                            type="button"
                            role="radio"
                            aria-checked={activo}
                            aria-label={estado}
                            onClick={() => marcar(e.id_matricula, estado)}
                            className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5
                              text-[10px] font-medium transition-all sm:min-h-0 sm:flex-row sm:gap-1 sm:px-2.5 sm:text-[11px]"
                            style={activo
                              ? { background: `${color}20`, borderColor: color, color }
                              : { borderColor: 'var(--color-line)', color: '#6b7280' }}
                          >
                            <Icono size={13} className="sm:h-[11px] sm:w-[11px]" />
                            <span className="max-w-full truncate">{estado}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="h-fit overflow-hidden rounded-xl border border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <History size={14} className="text-brand-soft" />
            <p className="font-display text-xs font-semibold text-white">Fechas registradas</p>
          </div>
          {fechas.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-gray-600">Aún no hay asistencia registrada para esta clase.</p>
          ) : (
            <div className="max-h-[28rem] divide-y divide-line overflow-y-auto">
              {fechas.map(([f, resumen]) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFecha(f)}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-line/50
                    ${f === fecha ? 'bg-brand/10' : ''}`}
                >
                  <span className={`text-xs ${f === fecha ? 'text-brand-soft' : 'text-gray-300'}`}>{fechaConDia(f)}</span>
                  <span className="text-[10px] text-gray-500">
                    {`${resumen.total} reg.`}
                    {resumen.ausentes > 0 && <span className="ml-1 text-[#EF4444]">{`· ${resumen.ausentes} aus.`}</span>}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
