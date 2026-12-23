import {
  useCallback, useEffect, useMemo, useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertTriangle, CheckCircle, ClipboardList, FileText, Lock, Pencil, Plus, RotateCcw, Save, Trash2, TrendingUp, X,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Boton from '../../components/ui/Boton';
import BotonIcono from '../../components/ui/BotonIcono';
import Cargando from '../../components/ui/Cargando';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Field from '../../components/ui/Field';
import ModalFormulario from '../../components/ui/ModalFormulario';
import Pill from '../../components/ui/Pill';
import StatCard from '../../components/ui/StatCard';
import ThOrden from '../../components/ui/ThOrden';
import useOrden from '../../hooks/useOrden';
import { mensajeError } from '../../services/api';
import {
  cargarContextoDocente, eliminarEvaluacion, guardarEvaluacion, guardarNotasEvaluacion, obtenerEvaluaciones,
  obtenerNotasEvaluacion,
} from '../../services/portalDocente';
import { nombreCompleto } from '../../utils/formato';
import {
  BLOQUES, EXAMEN, NOMBRE_EXAMEN, NOMBRE_RECUPERACION, NOTA_MINIMA, RECUPERACION, colorNota, formatoNota, nivelNota,
  nombrePeriodo, promedio,
  promedioPonderado,
} from '../../utils/notas';
import {
  Avatar, GradoSeccion, SelectorCiclo, SelectorClase, Vacio, delCiclo, useCarga,
} from './comunes';

function redondear(valor) {
  return Math.round(valor * 100) / 100;
}

const pesoBloque = (bloque) => BLOQUES.find((b) => b.id === Number(bloque))?.peso || 0;

// Actividad de los bloques de 35 % (nombre, período, bloque y ponderación) o el examen del período, del que
// solo se puede cambiar el nombre porque vale siempre 30 %.
function EvaluacionModal({
  evaluacion, ocupado, total, onGuardar, onClose,
}) {
  const esExamen = Number(evaluacion.bloque) === EXAMEN;
  const esRecuperacion = Number(evaluacion.bloque) === RECUPERACION;
  const soloNombre = esExamen || esRecuperacion;
  const [form, setForm] = useState({
    nombre: evaluacion.nombre || '',
    ponderacion: evaluacion.ponderacion ?? '',
    periodo: evaluacion.periodo,
    bloque: evaluacion.bloque,
  });
  // Al editar sin cambiar de período ni de bloque, la ponderación propia vuelve a estar disponible.
  const mismoLugar = evaluacion.id && Number(form.periodo) === evaluacion.periodoOriginal
    && Number(form.bloque) === evaluacion.bloqueOriginal;
  const propia = mismoLugar ? evaluacion.ponderacion : 0;
  const disponible = redondear(pesoBloque(form.bloque) - (ocupado[`${form.periodo}:${form.bloque}`] || 0) + propia);
  const nombreBloque = BLOQUES.find((b) => b.id === Number(form.bloque))?.nombre;

  function validar() {
    const ponderacion = Number(form.ponderacion);
    if (!form.nombre.trim()) return 'Escriba el nombre de la evaluación.';
    if (form.nombre.trim().length > 60) return 'El nombre admite como máximo 60 caracteres.';
    if (soloNombre) return '';
    if (!(ponderacion > 0)) return 'La ponderación debe ser mayor que 0.';
    if (ponderacion > disponible) {
      return `En el bloque "${nombreBloque}" de ${nombrePeriodo(form.periodo)} quedan ${disponible}% disponibles.`;
    }
    return '';
  }

  let titulo = 'actividad';
  let subtitulo = 'Cada bloque de 35 % se divide en las actividades que usted prefiera; su suma no puede superar 35 %.';
  if (esExamen) {
    titulo = 'examen del período';
    subtitulo = 'El examen vale siempre 30 % del período y no se puede mover ni eliminar; solo puede cambiar su nombre.';
  } else if (esRecuperacion) {
    titulo = 'recuperación';
    subtitulo = 'La recuperación equivale a otro 30 %: se promedia con el examen; solo puede cambiar su nombre.';
  }
  return (
    <ModalFormulario
      titulo={evaluacion.id ? `Editar ${titulo}` : `Nueva ${titulo}`}
      subtitulo={subtitulo}
      textoGuardar={evaluacion.id ? 'Guardar cambios' : 'Crear actividad'}
      validar={validar}
      onGuardar={() => onGuardar({ ...evaluacion, ...form })}
      onClose={onClose}
    >
      <Field id="nombre-evaluacion" etiqueta="Nombre">
        <input
          id="nombre-evaluacion"
          className="input-field"
          maxLength={60}
          placeholder={esExamen ? NOMBRE_EXAMEN : 'Ej.: Laboratorio 1, Tarea en clase'}
          value={form.nombre}
          onChange={(e) => setForm({ ...form, nombre: e.target.value })}
        />
      </Field>
      {!soloNombre && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field id="periodo-evaluacion" etiqueta="Período">
            <select
              id="periodo-evaluacion"
              className="input-field"
              value={form.periodo}
              onChange={(e) => setForm({ ...form, periodo: Number(e.target.value) })}
            >
              {Array.from({ length: total }, (_, i) => i + 1)
                .map((p) => <option key={p} value={p}>{nombrePeriodo(p)}</option>)}
            </select>
          </Field>
          <Field id="bloque-evaluacion" etiqueta="Bloque">
            <select
              id="bloque-evaluacion"
              className="input-field"
              value={form.bloque}
              onChange={(e) => setForm({ ...form, bloque: Number(e.target.value) })}
            >
              {BLOQUES.filter((b) => b.id !== EXAMEN).map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
            </select>
          </Field>
          <Field id="ponderacion-evaluacion" etiqueta={`Ponderación (%) · quedan ${disponible}%`}>
            <input
              id="ponderacion-evaluacion"
              type="number"
              min="0.01"
              max="35"
              step="0.01"
              className="input-field"
              value={form.ponderacion}
              onChange={(e) => setForm({ ...form, ponderacion: e.target.value })}
            />
          </Field>
        </div>
      )}
    </ModalFormulario>
  );
}

// Tarjeta de una evaluación con sus acciones. El examen no se puede eliminar.
function TarjetaEvaluacion({
  evaluacion, registradas, totalAlumnos, activa, bloqueada, onCalificar, onEditar, onEliminar,
}) {
  const esExamen = evaluacion.bloque === EXAMEN;
  return (
    <div className={`space-y-2 rounded-lg border bg-base px-3 py-2.5 ${activa ? 'border-brand' : 'border-line'}`}>
      <div>
        <p className="truncate font-display text-xs font-semibold text-white" title={evaluacion.nombre}>{evaluacion.nombre}</p>
        <p className="text-[10px] text-gray-500">{`${evaluacion.ponderacion}% · ${registradas}/${totalAlumnos} notas`}</p>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onCalificar}
          disabled={bloqueada}
          className="mr-auto rounded-lg bg-brand/10 px-2.5 py-1.5 font-display text-[11px] font-semibold text-brand-soft transition-colors
            hover:bg-brand/20 disabled:opacity-40"
        >
          Calificar
        </button>
        <BotonIcono icono={Pencil} etiqueta={`Editar ${evaluacion.nombre}`} color="#e58fa8" deshabilitado={bloqueada} onClick={onEditar} />
        {esExamen ? (
          <span title="El examen del período es fijo: no se puede eliminar" className="px-1.5 text-gray-600"><Lock size={13} /></span>
        ) : (
          <BotonIcono
            icono={Trash2}
            etiqueta={registradas ? 'No se puede eliminar: ya tiene notas' : `Eliminar ${evaluacion.nombre}`}
            texto="Eliminar"
            color="#EF4444"
            deshabilitado={bloqueada || registradas > 0}
            onClick={onEliminar}
          />
        )}
      </div>
    </div>
  );
}

// Recuperación del período: solo para quienes reprobaron (promedio menor que la mínima con nota del examen).
// Su nota se promedia con la del examen y ese resultado es el nuevo 30 %.
function PanelRecuperacion({
  recuperacion, examen, reprobados, registradas, activa, bloqueada, onCalificar, onEditar, onEliminar,
}) {
  let estado = `${reprobados.length} estudiante(s) reprobaron el período y pueden presentarla.`;
  if (!examen) estado = 'Se habilita cuando el examen del período tenga notas.';
  else if (!reprobados.length) estado = 'Nadie ha reprobado este período.';
  return (
    <div className="mt-4 space-y-2 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 font-display text-xs font-semibold text-white">
            <RotateCcw size={12} className="text-[#F59E0B]" />Recuperación · solo reprobados
          </p>
          <p className="text-[10px] text-gray-500">
            Equivale a otro 30 %: (examen + recuperación) ÷ 2 reemplaza la nota del examen en el promedio.
          </p>
        </div>
        <span className="text-[10px] text-gray-400">{estado}</span>
      </div>
      {recuperacion && (
        <div className="max-w-sm">
          <div className={`space-y-2 rounded-lg border bg-base px-3 py-2.5 ${activa ? 'border-brand' : 'border-line'}`}>
            <div>
              <p className="truncate font-display text-xs font-semibold text-white">{recuperacion.nombre}</p>
              <p className="text-[10px] text-gray-500">{`${registradas}/${reprobados.length || registradas} notas · se promedia con el examen`}</p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onCalificar}
                disabled={bloqueada || !reprobados.length}
                className="mr-auto rounded-lg bg-brand/10 px-2.5 py-1.5 font-display text-[11px] font-semibold text-brand-soft
                  transition-colors hover:bg-brand/20 disabled:opacity-40"
              >
                Calificar
              </button>
              <BotonIcono icono={Pencil} etiqueta={`Editar ${recuperacion.nombre}`} color="#e58fa8" deshabilitado={bloqueada} onClick={onEditar} />
              <BotonIcono
                icono={Trash2}
                etiqueta={registradas ? 'No se puede eliminar: ya tiene notas' : `Eliminar ${recuperacion.nombre}`}
                texto="Eliminar"
                color="#EF4444"
                deshabilitado={bloqueada || registradas > 0}
                onClick={onEliminar}
              />
            </div>
          </div>
        </div>
      )}
      {!recuperacion && examen && reprobados.length > 0 && (
        <button
          type="button"
          onClick={onCalificar}
          disabled={bloqueada}
          className="flex items-center gap-1.5 rounded-lg bg-[#F59E0B]/15 px-3 py-2 font-display text-[11px] font-semibold text-[#F59E0B]
            transition-colors hover:bg-[#F59E0B]/25 disabled:opacity-40"
        >
          <Plus size={12} />Registrar recuperación
        </button>
      )}
    </div>
  );
}

// Evaluaciones y calificaciones de una clase del docente, por período.
export default function CalificacionesDocente() {
  const { state } = useLocation();
  const { datos, error } = useCarga(cargarContextoDocente, 'No se pudieron cargar sus clases.');
  const tabla = useOrden();
  const [ciclo, setCiclo] = useState(null);
  const [idClase, setIdClase] = useState('');
  const [periodo, setPeriodo] = useState(1);
  const [evaluaciones, setEvaluaciones] = useState(null);
  const [notas, setNotas] = useState({});
  const [estudiantes, setEstudiantes] = useState([]);
  const [editando, setEditando] = useState(null);
  const [borrador, setBorrador] = useState({});
  const [modal, setModal] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: 'error', texto: '' });

  const idCiclo = ciclo ?? String(datos?.cicloActivo?.id || '');
  const clases = useMemo(() => (datos ? delCiclo(datos.clases, idCiclo) : []), [datos, idCiclo]);
  const clase = clases.find((c) => String(c.id) === idClase);

  useEffect(() => {
    if (!datos || (idClase && clases.some((c) => String(c.id) === idClase))) return;
    const pedida = clases.find((c) => c.id === state?.clase);
    setIdClase(String((pedida || clases[0])?.id || ''));
  }, [datos, clases, idClase, state]);

  const cargarClase = useCallback(async (id) => {
    const lista = await obtenerEvaluaciones(id);
    const respuestas = await Promise.all(lista.map((e) => obtenerNotasEvaluacion(e.id)));
    setEvaluaciones(lista);
    setNotas(Object.fromEntries(lista.map((e, i) => [
      e.id,
      Object.fromEntries(respuestas[i].filter((n) => n.nota !== null).map((n) => [n.id_matricula, Number(n.nota)])),
    ])));
    setEstudiantes(respuestas[0] || []);
  }, []);

  useEffect(() => {
    if (!idClase) return undefined;
    let vigente = true;
    setEvaluaciones(null);
    setEditando(null);
    setPeriodo(1);
    setAviso({ tipo: 'error', texto: '' });
    cargarClase(idClase).catch((e) => {
      if (vigente) {
        setEvaluaciones([]);
        setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudieron cargar las evaluaciones.') });
      }
    });
    return () => { vigente = false; };
  }, [idClase, cargarClase]);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando sus clases..." />;

  const delPeriodo = (evaluaciones || []).filter((e) => e.periodo === periodo)
    .sort((a, b) => a.bloque - b.bloque || a.id - b.id);
  // Ponderación usada por período ("1") y por período y bloque ("1:2").
  const ocupado = (evaluaciones || []).reduce((acc, e) => ({
    ...acc,
    // La recuperación no suma peso propio: se promedia con el examen.
    [e.periodo]: redondear((acc[e.periodo] || 0) + (e.bloque === RECUPERACION ? 0 : e.ponderacion)),
    [`${e.periodo}:${e.bloque}`]: redondear((acc[`${e.periodo}:${e.bloque}`] || 0) + e.ponderacion),
  }), {});
  const totalPeriodo = ocupado[periodo] || 0;
  const examen = delPeriodo.find((e) => e.bloque === EXAMEN);
  const recuperacion = delPeriodo.find((e) => e.bloque === RECUPERACION);
  // Períodos que el administrador configuró para el grado de la clase en este ciclo.
  const totalPeriodos = clase?.periodos || 1;
  const periodos = [...new Set([
    ...Array.from({ length: totalPeriodos }, (_, i) => i + 1), ...(evaluaciones || []).map((e) => e.periodo),
  ])].sort((a, b) => a - b);
  // Si la clase no tiene evaluaciones, la lista de estudiantes sale de la sección.
  const alumnos = estudiantes.length
    ? estudiantes
    : (clase?.estudiantes || []).map((e) => ({ ...e, id_matricula: e.idMatricula }));

  const filas = alumnos.map((a) => {
    const registros = delPeriodo
      .filter((e) => notas[e.id]?.[a.id_matricula] !== undefined)
      .map((e) => ({ nota: notas[e.id][a.id_matricula], ponderacion: e.ponderacion, bloque: e.bloque }));
    // Reprobó el período si, sin recuperación y con nota del examen, su promedio es menor que la mínima.
    const base = promedioPonderado(registros.filter((x) => x.bloque !== RECUPERACION));
    const reprobado = base !== null && base < NOTA_MINIMA && registros.some((x) => x.bloque === EXAMEN);
    return {
      alumno: a, promedio: promedioPonderado(registros), base, reprobado, completas: registros.length,
    };
  });
  const filasOrdenadas = tabla.ordenar(filas, {
    Estudiante: (f) => nombreCompleto(f.alumno),
    ...Object.fromEntries(delPeriodo.map((e) => [`evaluacion-${e.id}`, (f) => notas[e.id]?.[f.alumno.id_matricula]])),
    Promedio: (f) => f.promedio,
  });
  const reprobados = filas.filter((f) => f.reprobado);
  const puedeRecuperar = new Set(reprobados.map((f) => f.alumno.id_matricula));
  const conPromedio = filas.filter((f) => f.promedio !== null);
  const promedioClase = promedio(conPromedio.map((f) => f.promedio));

  // En la recuperación solo se califican quienes reprobaron el período.
  function iniciarEdicion(evaluacion) {
    const calificables = evaluacion.bloque === RECUPERACION
      ? alumnos.filter((a) => puedeRecuperar.has(a.id_matricula)) : alumnos;
    setEditando(evaluacion.id);
    setBorrador(Object.fromEntries(calificables.map((a) => [a.id_matricula, notas[evaluacion.id]?.[a.id_matricula] ?? ''])));
    setAviso({ tipo: 'error', texto: '' });
  }

  async function guardarNotas() {
    const valores = Object.entries(borrador).filter(([, v]) => v !== '' && v !== null);
    const invalida = valores.find(([, v]) => Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > 10);
    if (invalida) {
      setAviso({ tipo: 'error', texto: 'Las notas deben estar entre 0 y 10.' });
      return;
    }
    if (!valores.length) {
      setAviso({ tipo: 'error', texto: 'Ingrese al menos una nota.' });
      return;
    }
    setProcesando(true);
    try {
      await guardarNotasEvaluacion(editando, valores.map(([idMatricula, nota]) => ({
        id_matricula: Number(idMatricula), nota: Number(nota),
      })));
      await cargarClase(idClase);
      setEditando(null);
      setAviso({ tipo: 'exito', texto: `Se guardaron ${valores.length} nota(s).` });
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudieron guardar las notas.') });
    } finally {
      setProcesando(false);
    }
  }

  async function guardarModal(evaluacion) {
    await guardarEvaluacion(evaluacion);
    setModal(null);
    setPeriodo(Number(evaluacion.periodo));
    await cargarClase(idClase);
    setAviso({ tipo: 'exito', texto: evaluacion.id ? 'Evaluación actualizada.' : 'Actividad creada. Ya puede registrar sus notas.' });
  }

  // El examen (30 %) existe siempre en cada período: si aún no se creó, se crea al calificarlo por primera vez.
  async function calificarExamen() {
    if (examen) {
      iniciarEdicion(examen);
      return;
    }
    setProcesando(true);
    try {
      const creado = await guardarEvaluacion({
        idClase: clase.id, nombre: NOMBRE_EXAMEN, periodo, bloque: EXAMEN,
      });
      await cargarClase(idClase);
      iniciarEdicion(creado);
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo preparar el examen del período.') });
    } finally {
      setProcesando(false);
    }
  }

  // La recuperación se crea la primera vez que se califica (requiere el examen y al menos un reprobado).
  async function calificarRecuperacion() {
    if (recuperacion) {
      iniciarEdicion(recuperacion);
      return;
    }
    setProcesando(true);
    try {
      const creada = await guardarEvaluacion({
        idClase: clase.id, nombre: NOMBRE_RECUPERACION, periodo, bloque: RECUPERACION,
      });
      await cargarClase(idClase);
      iniciarEdicion({ ...creada, bloque: RECUPERACION });
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo preparar la recuperación.') });
    } finally {
      setProcesando(false);
    }
  }

  const abrirEdicion = (e) => setModal({
    id: e.id,
    idClase: clase.id,
    nombre: e.nombre,
    ponderacion: e.ponderacion,
    periodo: e.periodo,
    bloque: e.bloque,
    periodoOriginal: e.periodo,
    bloqueOriginal: e.bloque,
  });

  async function confirmarEliminar() {
    setProcesando(true);
    try {
      await eliminarEvaluacion(eliminando.id);
      await cargarClase(idClase);
      setAviso({ tipo: 'exito', texto: 'Evaluación eliminada.' });
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo eliminar la evaluación.') });
    } finally {
      setEliminando(null);
      setProcesando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <SelectorClase id="clase-calificaciones-docente" clases={clases} valor={idClase} onChange={setIdClase} />
        <SelectorCiclo id="ciclo-calificaciones-docente" ciclos={datos.ciclos} valor={idCiclo} onChange={(v) => { setCiclo(v); setIdClase(''); }} />
        {clase && <span className="ml-auto text-xs"><GradoSeccion grado={clase.grado} seccion={clase.seccion} /></span>}
      </div>

      {clases.length === 0 && <Vacio icono={FileText} titulo="No tiene clases en este ciclo" />}

      {clase && (
        <>
          <div className="flex flex-wrap gap-2">
            {periodos.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => { setPeriodo(p); setEditando(null); }}
                className={`rounded-lg px-4 py-2 font-display text-xs font-semibold transition-all
                  ${p === periodo ? 'bg-brand-gradient text-white' : 'border border-line text-gray-400 hover:bg-line hover:text-white'}`}
              >
                {nombrePeriodo(p)}
                <span className="ml-1.5 opacity-70">{`${ocupado[p] || 0}%`}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard icono={TrendingUp} etiqueta="Promedio del período" valor={formatoNota(promedioClase)} color={colorNota(promedioClase)} />
            <StatCard icono={CheckCircle} etiqueta="Aprobados" valor={conPromedio.filter((f) => f.promedio >= NOTA_MINIMA).length} color="#10B981" />
            <StatCard icono={AlertTriangle} etiqueta="En riesgo" valor={conPromedio.filter((f) => f.promedio < NOTA_MINIMA).length} color="#EF4444" />
            <StatCard icono={ClipboardList} etiqueta="Evaluaciones" valor={delPeriodo.length} color="#A78BFA" />
          </div>

          <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>

          {evaluaciones === null ? <Cargando texto="Cargando evaluaciones..." /> : (
            <>
              <div className="rounded-xl border border-line bg-card p-4">
                <div className="mb-4">
                  <p className="font-display text-sm font-semibold text-white">{`Evaluaciones · ${nombrePeriodo(periodo)}`}</p>
                  <p className="text-[11px] text-gray-500">
                    {`Ponderación asignada: ${totalPeriodo}% de 100%. `}
                    Cada bloque de 35 % se divide en las actividades que prefiera; el examen vale siempre 30 %.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {BLOQUES.map((b) => {
                    const usado = ocupado[`${periodo}:${b.id}`] || 0;
                    const lista = delPeriodo.filter((e) => e.bloque === b.id);
                    const esExamen = b.id === EXAMEN;
                    return (
                      <div key={b.id} className="space-y-2 rounded-xl border border-line/70 bg-panel/40 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-display text-xs font-semibold text-white">{b.nombre}</p>
                          <span className="text-[10px] text-gray-500">{esExamen ? 'Fijo' : `${usado}% de ${b.peso}%`}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-line">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.min(100, ((esExamen && examen ? b.peso : usado) / b.peso) * 100)}%`,
                              background: usado >= b.peso ? '#10B981' : 'var(--color-brand)',
                            }}
                          />
                        </div>
                        {lista.map((e) => (
                          <TarjetaEvaluacion
                            key={e.id}
                            evaluacion={e}
                            registradas={Object.keys(notas[e.id] || {}).length}
                            totalAlumnos={alumnos.length}
                            activa={editando === e.id}
                            bloqueada={editando !== null || procesando}
                            onCalificar={() => iniciarEdicion(e)}
                            onEditar={() => abrirEdicion(e)}
                            onEliminar={() => setEliminando(e)}
                          />
                        ))}
                        {esExamen && !examen && (
                          <div className="flex items-center gap-2 rounded-lg border border-dashed border-line px-3 py-2.5">
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-display text-xs font-semibold text-gray-300">{NOMBRE_EXAMEN}</p>
                              <p className="text-[10px] text-gray-500">30% · sin notas todavía</p>
                            </div>
                            <button
                              type="button"
                              onClick={calificarExamen}
                              disabled={editando !== null || procesando}
                              className="rounded-lg bg-brand/10 px-2.5 py-1.5 font-display text-[11px] font-semibold text-brand-soft
                                transition-colors hover:bg-brand/20 disabled:opacity-40"
                            >
                              Calificar
                            </button>
                          </div>
                        )}
                        {!esExamen && (
                          <button
                            type="button"
                            onClick={() => setModal({
                              idClase: clase.id,
                              periodo,
                              bloque: b.id,
                              ponderacion: redondear(b.peso - usado),
                              periodoOriginal: periodo,
                              bloqueOriginal: b.id,
                            })}
                            disabled={usado >= b.peso || editando !== null}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-2
                              text-[11px] font-medium text-gray-400 transition-colors hover:border-brand/50 hover:text-white
                              disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus size={12} />{usado >= b.peso ? 'Bloque completo' : 'Agregar actividad'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <PanelRecuperacion
                  recuperacion={recuperacion}
                  examen={examen}
                  reprobados={reprobados}
                  registradas={recuperacion ? Object.keys(notas[recuperacion.id] || {}).length : 0}
                  activa={editando === recuperacion?.id}
                  bloqueada={editando !== null || procesando}
                  onCalificar={calificarRecuperacion}
                  onEditar={() => abrirEdicion(recuperacion)}
                  onEliminar={() => setEliminando(recuperacion)}
                />
              </div>

              <div className="overflow-hidden rounded-xl border border-line bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                  <p className="font-display text-xs font-semibold text-white">
                    {editando
                      ? `Registrando notas: ${delPeriodo.find((e) => e.id === editando)?.nombre}`
                      : `Consolidado de notas · ${nombrePeriodo(periodo)}`}
                  </p>
                  {editando && (
                    <div className="flex items-center gap-2">
                      <Boton variante="secundario" onClick={() => setEditando(null)} deshabilitado={procesando}><X size={13} />Cancelar</Boton>
                      <Boton onClick={guardarNotas} deshabilitado={procesando}><Save size={13} />{procesando ? 'Guardando...' : 'Guardar notas'}</Boton>
                    </div>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-line bg-base">
                        <ThOrden
                          columna="Estudiante"
                          tabla={tabla}
                          className="sticky left-0 z-10 bg-base px-4 py-3 text-left font-display font-semibold text-gray-400"
                        />
                        {delPeriodo.map((e) => (
                          <ThOrden
                            key={e.id}
                            columna={`evaluacion-${e.id}`}
                            tabla={tabla}
                            className={`px-3 py-3 text-center font-display font-semibold whitespace-nowrap
                              ${editando === e.id ? 'text-brand-soft' : 'text-gray-400'}`}
                          >
                            {e.nombre}
                            <span className="block text-[10px] font-normal text-gray-600">{`${e.ponderacion}%`}</span>
                          </ThOrden>
                        ))}
                        <ThOrden columna="Promedio" tabla={tabla} className="px-4 py-3 text-center font-display font-semibold text-gray-400" />
                      </tr>
                    </thead>
                    <tbody>
                      {filas.length === 0 && (
                        <tr><td colSpan={delPeriodo.length + 2} className="px-4 py-10 text-center text-xs text-gray-500">No hay estudiantes activos en esta sección.</td></tr>
                      )}
                      {filasOrdenadas.map(({
                        alumno, promedio: prom, base, reprobado,
                      }, i) => {
                        const nivel = prom === null ? null : nivelNota(prom);
                        return (
                          <tr key={alumno.id_matricula} className="border-b border-line transition-colors hover:bg-line/40">
                            <td className="sticky left-0 z-10 bg-card px-3 py-2.5 sm:px-4">
                              <div className="flex items-center gap-2.5">
                                <Avatar persona={alumno} indice={i} />
                                <div>
                                  <p className="font-display font-semibold whitespace-nowrap text-white">{nombreCompleto(alumno)}</p>
                                  <p className="font-mono text-[10px] text-gray-600">{alumno.codigo_nie}</p>
                                </div>
                              </div>
                            </td>
                            {delPeriodo.map((e) => {
                              const nota = notas[e.id]?.[alumno.id_matricula];
                              const noAplica = e.bloque === RECUPERACION && !puedeRecuperar.has(alumno.id_matricula);
                              if (editando === e.id && noAplica) {
                                return <td key={e.id} className="px-3 py-2 text-center text-[10px] text-gray-600">No aplica</td>;
                              }
                              if (editando === e.id) {
                                const valor = borrador[alumno.id_matricula] ?? '';
                                const fuera = valor !== '' && (Number(valor) < 0 || Number(valor) > 10);
                                return (
                                  <td key={e.id} className="px-3 py-2 text-center">
                                    <input
                                      type="number"
                                      min="0"
                                      max="10"
                                      step="0.1"
                                      aria-label={`Nota de ${nombreCompleto(alumno)}`}
                                      value={valor}
                                      onChange={(ev) => setBorrador({
                                        ...borrador, [alumno.id_matricula]: ev.target.value,
                                      })}
                                      className="input-field w-20 text-center font-semibold"
                                      style={{ color: valor === '' ? undefined : colorNota(valor), borderColor: fuera ? '#EF4444' : undefined }}
                                    />
                                  </td>
                                );
                              }
                              return (
                                <td key={e.id} className="px-3 py-2.5 text-center font-semibold" style={{ color: colorNota(nota) }}>
                                  {formatoNota(nota)}
                                </td>
                              );
                            })}
                            <td className="px-4 py-2.5 text-center">
                              {nivel ? <Pill color={nivel.color}>{`${formatoNota(prom)} · ${nivel.etiqueta}`}</Pill> : <span className="text-gray-600">—</span>}
                              {reprobado && prom !== base && (
                                <p className="mt-1 text-[10px] text-gray-500">{`Antes de recuperación: ${formatoNota(base)}`}</p>
                              )}
                              {reprobado && prom === base && (
                                <p className="mt-1 text-[10px] text-[#F59E0B]">Puede presentar recuperación</p>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="text-[11px] text-gray-600">
                El promedio del período se calcula con las evaluaciones que tienen nota:
                Σ(nota × ponderación) ÷ Σ ponderación.
                Los campos vacíos no modifican notas ya registradas.
              </p>
            </>
          )}
        </>
      )}

      {modal && (
        <EvaluacionModal
          evaluacion={modal}
          ocupado={ocupado}
          total={totalPeriodos}
          onGuardar={guardarModal}
          onClose={() => setModal(null)}
        />
      )}
      {eliminando && (
        <ConfirmDialog
          titulo="Eliminar evaluación"
          mensaje={`¿Eliminar la evaluación "${eliminando.nombre}"? Esta acción no se puede deshacer.`}
          textoConfirmar="Eliminar"
          procesando={procesando}
          onConfirm={confirmarEliminar}
          onCancel={() => setEliminando(null)}
        />
      )}
    </div>
  );
}
