import {
  useCallback, useEffect, useMemo, useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertTriangle, CheckCircle, ClipboardList, FileText, Pencil, Plus, Save, Trash2, TrendingUp, X,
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
import { mensajeError } from '../../services/api';
import {
  cargarContextoDocente, eliminarEvaluacion, guardarEvaluacion, guardarNotasEvaluacion, obtenerEvaluaciones,
  obtenerNotasEvaluacion,
} from '../../services/portalDocente';
import { nombreCompleto } from '../../utils/formato';
import {
  NOTA_MINIMA, colorNota, formatoNota, nivelNota, nombrePeriodo, promedio, promedioPonderado,
} from '../../utils/notas';
import {
  Avatar, GradoSeccion, SelectorCiclo, SelectorClase, Vacio, delCiclo, useCarga,
} from './comunes';

function redondear(valor) {
  return Math.round(valor * 100) / 100;
}

function EvaluacionModal({
  evaluacion, ocupado, total, onGuardar, onClose,
}) {
  const [form, setForm] = useState({
    nombre: evaluacion.nombre || '',
    ponderacion: evaluacion.ponderacion ?? '',
    periodo: evaluacion.periodo,
  });
  // Al editar sin cambiar de período, la ponderación propia vuelve a estar disponible.
  const propia = evaluacion.id && Number(form.periodo) === evaluacion.periodoOriginal ? evaluacion.ponderacion : 0;
  const disponible = redondear(100 - (ocupado[form.periodo] || 0) + propia);

  function validar() {
    const ponderacion = Number(form.ponderacion);
    if (!form.nombre.trim()) return 'Escriba el nombre de la evaluación.';
    if (form.nombre.trim().length > 60) return 'El nombre admite como máximo 60 caracteres.';
    if (!(ponderacion > 0) || ponderacion > 100) return 'La ponderación debe ser mayor que 0 y menor o igual a 100.';
    if (ponderacion > disponible) {
      return `La ponderación disponible en ${nombrePeriodo(form.periodo, total)} es ${disponible}%.`;
    }
    return '';
  }

  return (
    <ModalFormulario
      titulo={evaluacion.id ? 'Editar evaluación' : 'Nueva evaluación'}
      subtitulo="La suma de ponderaciones de un período no puede superar 100%."
      textoGuardar={evaluacion.id ? 'Guardar cambios' : 'Crear evaluación'}
      validar={validar}
      onGuardar={() => onGuardar({ ...evaluacion, ...form })}
      onClose={onClose}
    >
      <Field id="nombre-evaluacion" etiqueta="Nombre">
        <input
          id="nombre-evaluacion"
          className="input-field"
          maxLength={60}
          placeholder="Ej.: Examen parcial, Laboratorio 1"
          value={form.nombre}
          onChange={(e) => setForm({ ...form, nombre: e.target.value })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="periodo-evaluacion" etiqueta="Período">
          <select
            id="periodo-evaluacion"
            className="input-field"
            value={form.periodo}
            onChange={(e) => setForm({ ...form, periodo: Number(e.target.value) })}
          >
            {Array.from({ length: total }, (_, i) => i + 1)
              .map((p) => <option key={p} value={p}>{nombrePeriodo(p, total)}</option>)}
          </select>
        </Field>
        <Field id="ponderacion-evaluacion" etiqueta={`Ponderación (%) · disponible ${disponible}%`}>
          <input
            id="ponderacion-evaluacion"
            type="number"
            min="0.01"
            max="100"
            step="0.01"
            className="input-field"
            value={form.ponderacion}
            onChange={(e) => setForm({ ...form, ponderacion: e.target.value })}
          />
        </Field>
      </div>
    </ModalFormulario>
  );
}

// Evaluaciones y calificaciones de una clase del docente, por período.
export default function CalificacionesDocente() {
  const { state } = useLocation();
  const { datos, error } = useCarga(cargarContextoDocente, 'No se pudieron cargar sus clases.');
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

  const delPeriodo = (evaluaciones || []).filter((e) => e.periodo === periodo);
  const ocupado = (evaluaciones || []).reduce((acc, e) => ({
    ...acc, [e.periodo]: redondear((acc[e.periodo] || 0) + e.ponderacion),
  }), {});
  const totalPeriodo = ocupado[periodo] || 0;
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
      .map((e) => ({ nota: notas[e.id][a.id_matricula], ponderacion: e.ponderacion }));
    return { alumno: a, promedio: promedioPonderado(registros), completas: registros.length };
  });
  const conPromedio = filas.filter((f) => f.promedio !== null);
  const promedioClase = promedio(conPromedio.map((f) => f.promedio));

  function iniciarEdicion(evaluacion) {
    setEditando(evaluacion.id);
    setBorrador(Object.fromEntries(alumnos.map((a) => [a.id_matricula, notas[evaluacion.id]?.[a.id_matricula] ?? ''])));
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
    setAviso({ tipo: 'exito', texto: evaluacion.id ? 'Evaluación actualizada.' : 'Evaluación creada. Ya puede registrar sus notas.' });
  }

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
                {nombrePeriodo(p, totalPeriodos)}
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
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-sm font-semibold text-white">{`Evaluaciones · ${nombrePeriodo(periodo, totalPeriodos)}`}</p>
                    <p className="text-[11px] text-gray-500">{`Ponderación asignada: ${totalPeriodo}% de 100%`}</p>
                  </div>
                  <Boton
                    onClick={() => setModal({ idClase: clase.id, periodo, periodoOriginal: periodo })}
                    deshabilitado={totalPeriodo >= 100}
                  >
                    <Plus size={13} />Nueva evaluación
                  </Boton>
                </div>
                <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, totalPeriodo)}%`, background: totalPeriodo >= 100 ? '#10B981' : 'var(--color-brand)' }}
                  />
                </div>
                {delPeriodo.length === 0 ? (
                  <p className="py-4 text-center text-xs text-gray-500">No hay evaluaciones en este período. Cree la primera para registrar notas.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {delPeriodo.map((e) => {
                      const registradas = Object.keys(notas[e.id] || {}).length;
                      return (
                        <div
                          key={e.id}
                          className={`flex items-center gap-3 rounded-lg border bg-base px-3 py-2.5 ${editando === e.id ? 'border-brand' : 'border-line'}`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-xs font-semibold text-white">{e.nombre}</p>
                            <p className="text-[10px] text-gray-500">{`${e.ponderacion}% · ${registradas}/${alumnos.length} notas`}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => iniciarEdicion(e)}
                            disabled={editando !== null}
                            className="rounded-lg bg-brand/10 px-2.5 py-1.5 font-display text-[11px] font-semibold text-brand-soft transition-colors
                              hover:bg-brand/20 disabled:opacity-40"
                          >
                            Calificar
                          </button>
                          <BotonIcono
                            icono={Pencil}
                            etiqueta={`Editar ${e.nombre}`}
                            color="#e58fa8"
                            deshabilitado={editando !== null}
                            onClick={() => setModal({
                              id: e.id,
                              idClase: clase.id,
                              nombre: e.nombre,
                              ponderacion: e.ponderacion,
                              periodo: e.periodo,
                              periodoOriginal: e.periodo,
                            })}
                          />
                          <BotonIcono
                            icono={Trash2}
                            etiqueta={registradas ? 'No se puede eliminar: ya tiene notas' : `Eliminar ${e.nombre}`}
                            color="#EF4444"
                            deshabilitado={editando !== null || registradas > 0}
                            onClick={() => setEliminando(e)}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-line bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                  <p className="font-display text-xs font-semibold text-white">
                    {editando
                      ? `Registrando notas: ${delPeriodo.find((e) => e.id === editando)?.nombre}`
                      : `Consolidado de notas · ${nombrePeriodo(periodo, totalPeriodos)}`}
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
                        <th className="sticky left-0 z-10 bg-base px-4 py-3 text-left font-display font-semibold text-gray-400">Estudiante</th>
                        {delPeriodo.map((e) => (
                          <th
                            key={e.id}
                            className={`px-3 py-3 text-center font-display font-semibold whitespace-nowrap
                              ${editando === e.id ? 'text-brand-soft' : 'text-gray-400'}`}
                          >
                            {e.nombre}
                            <span className="block text-[10px] font-normal text-gray-600">{`${e.ponderacion}%`}</span>
                          </th>
                        ))}
                        <th className="px-4 py-3 text-center font-display font-semibold text-gray-400">Promedio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filas.length === 0 && (
                        <tr><td colSpan={delPeriodo.length + 2} className="px-4 py-10 text-center text-xs text-gray-500">No hay estudiantes activos en esta sección.</td></tr>
                      )}
                      {filas.map(({ alumno, promedio: prom }, i) => {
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
