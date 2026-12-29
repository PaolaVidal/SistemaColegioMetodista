import { useMemo, useState } from 'react';
import {
  BookOpen, CalendarRange, Check, CheckCircle, Download, FolderOpen, Layers, Pencil, Plus, Trash2, Upload,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Desplegable from '../../components/ui/Desplegable';
import Boton from '../../components/ui/Boton';
import BotonIcono from '../../components/ui/BotonIcono';
import Buscador from '../../components/ui/Buscador';
import Cargando from '../../components/ui/Cargando';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Field from '../../components/ui/Field';
import ModalFormulario from '../../components/ui/ModalFormulario';
import StatCard from '../../components/ui/StatCard';
import ThOrden from '../../components/ui/ThOrden';
import useOrden from '../../hooks/useOrden';
import { mensajeError } from '../../services/api';
import {
  EXTENSIONES_PLANIFICACION, MAXIMO_ARCHIVO_MB, cargarContextoDocente, descargarPlanificacion, eliminarPlanificacion,
  guardarPlanificacion, hoyISO, obtenerPlanificaciones, obtenerRangosEntregas,
} from '../../services/portalDocente';
import { fechaCorta, fechaDeInstante } from '../../utils/formato';
import {
  NIVELES, entregaDeFecha, entregasDe, estadoRango, extension, iconoArchivo, nivelDeGrado, nombreEntrega, rango, tamano,
} from '../../utils/planificaciones';
import {
  GradoSeccion, SelectorCiclo, SelectorClase, Vacio, delCiclo, useCarga,
} from './comunes';

async function cargar() {
  const [contexto, planificaciones, rangos] = await Promise.all([
    cargarContextoDocente(), obtenerPlanificaciones(), obtenerRangosEntregas(),
  ]);
  return { ...contexto, planificaciones, rangos };
}

// Materias que imparte el docente: una opción por asignatura aunque la dé en varias secciones.
function materiasDe(clases) {
  return [...new Map(clases.map((c) => [c.asignatura.id, c.asignatura])).values()]
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

function nombreSeccion(clase) {
  return `${clase.grado} — Sección ${clase.seccion}`;
}

// Secciones donde imparte la materia elegida; puede marcar varias para subir el mismo documento.
function SelectorSecciones({ secciones, seleccion, onChange }) {
  const marcadas = new Set(seleccion);
  const todas = secciones.every((c) => marcadas.has(c.id));
  const alternar = (id) => onChange(secciones.map((c) => c.id)
    .filter((x) => (x === id ? !marcadas.has(x) : marcadas.has(x))));

  return (
    <div className="rounded-lg border border-line bg-base p-2">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="text-[11px] text-gray-400">
          {seleccion.length ? `${seleccion.length} de ${secciones.length} sección(es)` : 'Elija una o varias secciones'}
        </span>
        {secciones.length > 1 && (
          <button
            type="button"
            onClick={() => onChange(todas ? [] : secciones.map((c) => c.id))}
            className="text-[11px] font-semibold text-brand-soft hover:underline"
          >
            {todas ? 'Quitar todas' : 'Todas las secciones'}
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
        {secciones.map((c) => {
          const activa = marcadas.has(c.id);
          return (
            <label
              key={c.id}
              className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-xs transition-colors
                ${activa ? 'border-brand/60 bg-brand/10 text-white' : 'border-line text-gray-400 hover:border-brand/30 hover:text-gray-200'}`}
            >
              <input type="checkbox" className="sr-only" checked={activa} onChange={() => alternar(c.id)} />
              <span
                aria-hidden="true"
                className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border
                  ${activa ? 'border-brand bg-brand' : 'border-gray-600'}`}
              >
                {activa && <Check size={11} className="text-white" />}
              </span>
              <span className="min-w-0 truncate">{nombreSeccion(c)}</span>
              <span className="ml-auto text-[10px] text-gray-500">{`${c.estudiantes.length} est.`}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function PlanificacionModal({
  planificacion, clases, ciclos, rangos, onGuardar, onClose,
}) {
  const inicial = planificacion.id_asignacion_curso || planificacion.idClase;
  const materias = materiasDe(clases);
  const seccionesDe = (idMateria) => clases.filter((c) => String(c.asignatura.id) === String(idMateria));
  const claseInicial = clases.find((c) => String(c.id) === String(inicial));
  // Si el docente solo imparte una materia, o viene elegida una clase, la materia queda preseleccionada.
  const materiaInicial = claseInicial?.asignatura.id ?? (materias.length === 1 ? materias[0].id : '');
  const unicaSeccion = (idMateria) => (seccionesDe(idMateria).length === 1 ? [seccionesDe(idMateria)[0].id] : []);
  const [form, setForm] = useState({
    asignatura: String(materiaInicial),
    clases: claseInicial ? [claseInicial.id] : unicaSeccion(materiaInicial),
    idClase: String(inicial || ''),
    titulo: planificacion.titulo || '',
    descripcion: planificacion.descripcion || '',
    // null: la entrega que corresponde a la fecha de hoy.
    entrega: planificacion.entrega || null,
    archivo: null,
  });
  const cambiar = (campo) => (e) => setForm({ ...form, [campo]: e.target.value });
  const secciones = form.asignatura ? seccionesDe(form.asignatura) : [];
  // Las entregas dependen del nivel de las secciones elegidas. Si se mezclan bachillerato y otros grados,
  // solo se ofrecen las que existen en ambos y cada clase toma las fechas de su nivel.
  const elegidas = clases
    .filter((c) => (planificacion.id ? String(c.id) === form.idClase : form.clases.includes(c.id)));
  const ciclo = ciclos.find((c) => c.id === elegidas[0]?.idCiclo);
  const porNivel = [...new Set(elegidas.map((c) => nivelDeGrado(c.grado)))]
    .map((nivel) => entregasDe(ciclo, nivel, rangos))
    .sort((a, b) => a.length - b.length);
  const entregas = porNivel[0] || [];
  const entrega = entregas.some((e) => e.entrega === form.entrega) ? form.entrega : entregaDeFecha(entregas, hoyISO());

  // Al cambiar de materia se reinician las secciones (o se elige la única que tenga).
  function elegirMateria(idMateria) {
    const primera = seccionesDe(idMateria)[0];
    setForm({
      ...form, asignatura: idMateria, clases: unicaSeccion(idMateria), idClase: primera ? String(primera.id) : '',
    });
  }

  function validar() {
    if (!form.asignatura) return 'Seleccione la materia.';
    if (planificacion.id ? !form.idClase : !form.clases.length) return 'Seleccione al menos una sección.';
    if (!form.titulo.trim()) return 'Escriba el título de la planificación.';
    if (!planificacion.id && !form.archivo) return 'Adjunte el documento de la planificación.';
    if (form.archivo) {
      if (!EXTENSIONES_PLANIFICACION.includes(extension(form.archivo.name))) {
        return 'Formato no permitido. Use PDF, Word, Excel, PowerPoint, OpenDocument, texto o imagen.';
      }
      if (form.archivo.size > MAXIMO_ARCHIVO_MB * 1024 * 1024) return `El archivo no puede superar ${MAXIMO_ARCHIVO_MB} MB.`;
    }
    return '';
  }

  return (
    <ModalFormulario
      titulo={planificacion.id ? 'Editar planificación' : 'Nueva planificación'}
      subtitulo="La administración define cuántas entregas hay y sus fechas."
      textoGuardar={planificacion.id ? 'Guardar cambios' : 'Subir planificación'}
      ancho="max-w-xl"
      validar={validar}
      onGuardar={() => onGuardar({ ...form, entrega, id: planificacion.id })}
      onClose={onClose}
    >
      <Field id="plan-materia" etiqueta="Materia">
        <div className="flex">
          <Desplegable
            id="plan-materia"
            etiqueta="Seleccione la materia..."
            icono={BookOpen}
            valor={form.asignatura}
            onChange={elegirMateria}
            opciones={materias.map((m) => ({ valor: String(m.id), texto: m.nombre }))}
            sinVacio={Boolean(form.asignatura)}
            completo
          />
        </div>
      </Field>
      {form.asignatura && planificacion.id && (
        <Field id="plan-seccion" etiqueta="Sección">
          <div className="flex">
            <Desplegable
              id="plan-seccion"
              etiqueta="Sección"
              icono={Layers}
              valor={form.idClase}
              onChange={(v) => setForm({ ...form, idClase: v })}
              opciones={secciones.map((c) => ({ valor: String(c.id), texto: nombreSeccion(c) }))}
              sinVacio
              completo
            />
          </div>
          {planificacion.clases_documento > 1 && (
            <p className="mt-1.5 text-[10px] text-gray-500">
              {`Este documento también lo usan otras ${planificacion.clases_documento - 1} sección(es). `}
              Si lo reemplaza, el cambio solo aplica a esta planificación.
            </p>
          )}
        </Field>
      )}
      {form.asignatura && !planificacion.id && (
        <div>
          <p className="mb-1.5 font-display text-[11px] font-medium text-gray-400">
            {secciones.length > 1 ? 'Secciones (puede elegir varias para subir el mismo contenido)' : 'Sección'}
          </p>
          <SelectorSecciones
            secciones={secciones}
            seleccion={form.clases}
            onChange={(lista) => setForm({ ...form, clases: lista })}
          />
        </div>
      )}
      {entregas.length > 0 && (
        <div>
          <p className="mb-1.5 font-display text-[11px] font-medium text-gray-400">Entrega</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Entrega">
            {entregas.map((e) => {
              const activa = entrega === e.entrega;
              return (
                <button
                  key={e.entrega}
                  type="button"
                  role="radio"
                  aria-checked={activa}
                  onClick={() => setForm({ ...form, entrega: e.entrega })}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors
                    ${activa ? 'border-brand bg-brand/10' : 'border-line bg-base hover:border-brand/40'}`}
                >
                  <p className={`flex items-center gap-1.5 font-display text-xs font-semibold ${activa ? 'text-white' : 'text-gray-300'}`}>
                    <CalendarRange size={12} className={activa ? 'text-brand-soft' : 'text-gray-500'} />
                    {nombreEntrega(e.entrega)}
                  </p>
                  {porNivel.length === 1 && (
                    <p className="mt-0.5 text-[10px] text-gray-500">{`${fechaCorta(e.inicio)} — ${fechaCorta(e.fin)}`}</p>
                  )}
                </button>
              );
            })}
          </div>
          {porNivel.length > 1 && (
            <p className="mt-1.5 text-[10px] text-gray-500">
              Eligió secciones de bachillerato y de otros grados: cada una usará las fechas de su nivel.
            </p>
          )}
        </div>
      )}
      <Field id="plan-titulo" etiqueta="Título">
        <input
          id="plan-titulo"
          className="input-field"
          maxLength={150}
          placeholder="Ej.: Unidad 3 — Fracciones, semana 1"
          value={form.titulo}
          onChange={cambiar('titulo')}
        />
      </Field>
      <Field id="plan-descripcion" etiqueta="Descripción (opcional)">
        <textarea
          id="plan-descripcion"
          className="input-field min-h-20 resize-y"
          maxLength={2000}
          placeholder="Objetivos, contenidos o notas de la planificación"
          value={form.descripcion}
          onChange={cambiar('descripcion')}
        />
      </Field>
      <Field id="plan-archivo" etiqueta={planificacion.id ? 'Reemplazar documento (opcional)' : 'Documento'}>
        <label
          htmlFor="plan-archivo"
          className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line bg-base px-4 py-4 transition-colors
            hover:border-brand/50"
        >
          <Upload size={18} className="flex-shrink-0 text-brand-soft" />
          <div className="min-w-0">
            <p className="truncate text-xs text-white">
              {form.archivo?.name || (planificacion.id ? `Actual: ${planificacion.nombre_archivo}` : 'Elegir archivo...')}
            </p>
            <p className="text-[10px] text-gray-500">
              {form.archivo ? tamano(form.archivo.size) : `PDF, Word, Excel, PowerPoint, OpenDocument, texto o imagen · máx. ${MAXIMO_ARCHIVO_MB} MB`}
            </p>
          </div>
        </label>
        <input
          id="plan-archivo"
          type="file"
          className="sr-only"
          accept={EXTENSIONES_PLANIFICACION.map((e) => `.${e}`).join(',')}
          onChange={(e) => setForm({ ...form, archivo: e.target.files?.[0] || null })}
        />
      </Field>
    </ModalFormulario>
  );
}

// Planificaciones: documentos con las clases que el docente impartirá, por clase y rango de fechas.
export default function PlanificacionesDocente() {
  const { datos, error, recargar } = useCarga(cargar, 'No se pudieron cargar sus planificaciones.');
  const [ciclo, setCiclo] = useState(null);
  const [idClase, setIdClase] = useState('');
  const [buscar, setBuscar] = useState('');
  const tabla = useOrden();
  const [modal, setModal] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: 'exito', texto: '' });

  const idCiclo = ciclo ?? String(datos?.cicloActivo?.id || '');
  const clases = useMemo(() => (datos ? delCiclo(datos.clases, idCiclo) : []), [datos, idCiclo]);
  const clasePorId = useMemo(() => Object.fromEntries((datos?.clases || []).map((c) => [c.id, c])), [datos]);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando planificaciones..." />;

  const hoy = hoyISO();
  const ids = new Set(clases.map((c) => c.id));
  const delCicloActual = datos.planificaciones.filter((p) => ids.has(p.id_asignacion_curso));
  const termino = buscar.trim().toLowerCase();
  const filtradas = delCicloActual
    .filter((p) => !idClase || String(p.id_asignacion_curso) === idClase)
    .filter((p) => !termino || `${p.titulo} ${p.descripcion || ''} ${p.nombre_archivo}`.toLowerCase().includes(termino));
  const ordenadas = tabla.ordenar(filtradas, {
    Planificación: (p) => p.titulo,
    Clase: (p) => {
      const clase = clasePorId[p.id_asignacion_curso];
      return clase && [clase.asignatura.nombre, clase.grado, clase.seccion];
    },
    Entrega: (p) => [p.entrega, p.fecha_subida],
    Documento: (p) => p.nombre_archivo,
  });
  // Lo que importa es cubrir todas las entregas de cada nivel que imparte; no se cuenta clase por clase.
  const documentos = new Set(delCicloActual.map((p) => p.id_documento_docente)).size;
  const cicloElegido = datos.ciclos.find((c) => String(c.id) === idCiclo) || datos.cicloActivo;
  const niveles = NIVELES.filter((n) => clases.some((c) => nivelDeGrado(c.grado) === n.id)).map((n) => {
    const entregas = entregasDe(cicloElegido, n.id, datos.rangos);
    const subidas = delCicloActual.filter((p) => nivelDeGrado(clasePorId[p.id_asignacion_curso]?.grado) === n.id);
    return {
      ...n, entregas, actual: entregaDeFecha(entregas, hoy), entregadas: new Set(subidas.map((p) => p.entrega)),
    };
  });

  async function guardar(form) {
    await guardarPlanificacion(form);
    setModal(null);
    await recargar();
    let texto = 'Planificación actualizada.';
    if (!form.id) {
      texto = form.clases.length > 1
        ? `Planificación subida para ${form.clases.length} clases con un mismo documento.`
        : 'Planificación subida.';
    }
    setAviso({ tipo: 'exito', texto });
  }

  async function descargar(p) {
    try {
      await descargarPlanificacion(p);
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo descargar el documento.') });
    }
  }

  async function confirmarEliminar() {
    setProcesando(true);
    try {
      await eliminarPlanificacion(eliminando.id);
      await recargar();
      setAviso({ tipo: 'exito', texto: 'Planificación eliminada.' });
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo eliminar la planificación.') });
    } finally {
      setEliminando(null);
      setProcesando(false);
    }
  }

  return (
    <div className="space-y-4">
      <StatCard icono={FolderOpen} etiqueta="Documentos subidos en el ciclo" valor={documentos} color="#c2416b" />
      {niveles.map((n) => (
        <div key={n.id}>
          <p className="mb-2 font-display text-xs font-semibold text-gray-300">
            {`${n.nombre} · ${n.entregadas.size} de ${n.entregas.length} entregas`}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
            {n.entregas.map((e) => {
              const entregada = n.entregadas.has(e.entrega);
              const fechas = `${fechaCorta(e.inicio)} — ${fechaCorta(e.fin)}`;
              return (
                <StatCard
                  key={e.entrega}
                  icono={entregada ? CheckCircle : CalendarRange}
                  etiqueta={`${nombreEntrega(e.entrega)} · ${fechas}${e.entrega === n.actual ? ' · actual' : ''}`}
                  valor={entregada ? 'Entregada' : 'Pendiente'}
                  color={entregada ? '#10B981' : '#F59E0B'}
                />
              );
            })}
          </div>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <Buscador id="buscar-planificacion" placeholder="Buscar por título o archivo..." valor={buscar} onChange={setBuscar} />
        <SelectorClase id="clase-planificaciones" clases={clases} valor={idClase} onChange={setIdClase} vacio="Todas las clases" />
        <SelectorCiclo id="ciclo-planificaciones" ciclos={datos.ciclos} valor={idCiclo} onChange={(v) => { setCiclo(v); setIdClase(''); }} />
        <Boton onClick={() => setModal({ idClase })} deshabilitado={clases.length === 0} className="ml-auto">
          <Plus size={13} />Nueva planificación
        </Boton>
      </div>

      <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>

      {filtradas.length === 0 ? (
        <Vacio
          icono={FolderOpen}
          titulo={delCicloActual.length ? 'Ninguna planificación coincide con los filtros' : 'Aún no ha subido planificaciones'}
          detalle="La administración define cuántas entregas hay y sus fechas."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-base">
                  {['Planificación', 'Clase', 'Entrega', 'Documento', ''].map((h) => (
                    <ThOrden key={h} columna={h} tabla={tabla} className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400" />
                  ))}
                </tr>
              </thead>
              <tbody>
                {ordenadas.map((p) => {
                  const clase = clasePorId[p.id_asignacion_curso];
                  const { icono: Icono, color } = iconoArchivo(p.nombre_archivo);
                  const estado = estadoRango(p, hoy);
                  return (
                    <tr key={p.id} className="border-b border-line align-top transition-colors last:border-b-0 hover:bg-line/40">
                      <td className="max-w-xs px-4 py-3">
                        <p className="font-display font-semibold text-white">{p.titulo}</p>
                        {p.descripcion && <p className="mt-0.5 line-clamp-2 text-[11px] text-gray-500">{p.descripcion}</p>}
                      </td>
                      <td className="px-4 py-3">
                        {clase && (
                          <>
                            <p className="mb-1 text-gray-200">{clase.asignatura.nombre}</p>
                            <GradoSeccion grado={clase.grado} seccion={clase.seccion} />
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-display font-semibold text-white">{nombreEntrega(p.entrega)}</p>
                        <p className="text-[11px] text-gray-400">{rango(p)}</p>
                        <p className="mt-0.5 text-[10px] font-semibold" style={{ color: estado.color }}>{estado.texto}</p>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => descargar(p)}
                          className="flex max-w-56 items-center gap-2 rounded-lg border border-line bg-base px-2.5 py-2 text-left transition-colors
                            hover:border-brand/40"
                          title="Descargar documento"
                        >
                          <Icono size={16} style={{ color }} className="flex-shrink-0" />
                          <span className="min-w-0">
                            <span className="block truncate text-[11px] text-white">{p.nombre_archivo}</span>
                            <span className="block text-[10px] text-gray-500">
                              {[
                                tamano(p.tamano_bytes),
                                `subido ${fechaDeInstante(p.fecha_subida)}`,
                                p.clases_documento > 1 ? `en ${p.clases_documento} clases` : '',
                              ].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <BotonIcono icono={Download} etiqueta="Descargar" color="#10B981" onClick={() => descargar(p)} />
                          <BotonIcono icono={Pencil} etiqueta="Editar" color="#e58fa8" onClick={() => setModal(p)} />
                          <BotonIcono icono={Trash2} etiqueta="Eliminar" color="#F25555" onClick={() => setEliminando(p)} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modal && (
        <PlanificacionModal
          planificacion={modal}
          clases={delCiclo(datos.clases, idCiclo || datos.cicloActivo?.id)}
          ciclos={datos.ciclos}
          rangos={datos.rangos}
          onGuardar={guardar}
          onClose={() => setModal(null)}
        />
      )}
      {eliminando && (
        <ConfirmDialog
          titulo="Eliminar planificación"
          mensaje={`¿Eliminar "${eliminando.titulo}" y su documento? Esta acción no se puede deshacer.`}
          textoConfirmar="Eliminar"
          procesando={procesando}
          onConfirm={confirmarEliminar}
          onCancel={() => setEliminando(null)}
        />
      )}
    </div>
  );
}
