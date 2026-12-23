import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle, CalendarClock, CheckCircle, ClipboardList, Clock, FileEdit, Filter, Pencil, Plus, Send, Trash2,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Boton from '../../components/ui/Boton';
import BotonIcono from '../../components/ui/BotonIcono';
import Buscador from '../../components/ui/Buscador';
import Cargando from '../../components/ui/Cargando';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Field from '../../components/ui/Field';
import ModalFormulario from '../../components/ui/ModalFormulario';
import Pill from '../../components/ui/Pill';
import SelectFiltro from '../../components/ui/SelectFiltro';
import StatCard from '../../components/ui/StatCard';
import { mensajeError } from '../../services/api';
import {
  cambiarEstadoTarea, cargarContextoDocente, eliminarTarea, guardarTarea, hoyISO, obtenerTareas,
} from '../../services/portalDocente';
import {
  GradoSeccion, SelectorCiclo, SelectorClase, Vacio, delCiclo, useCarga,
} from './comunes';

const ESTADOS = {
  borrador: { etiqueta: 'Borrador', color: '#9CA3AF', icono: FileEdit },
  publicada: { etiqueta: 'Publicada', color: '#10B981', icono: Send },
  finalizada: { etiqueta: 'Finalizada', color: '#A78BFA', icono: CheckCircle },
};
const DIA_MS = 86400000;

async function cargar() {
  const [contexto, tareas] = await Promise.all([cargarContextoDocente(), obtenerTareas()]);
  return { ...contexto, tareas };
}

function horaActual() {
  const ahora = new Date();
  return `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
}

function partes(fecha) {
  const local = new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000).toISOString();
  return [local.slice(0, 10), local.slice(11, 16)];
}

function fechaHora(fecha) {
  if (!fecha) return '—';
  return fecha.toLocaleString('es-SV', {
    weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

// Plazo de una tarea publicada respecto de hoy.
function plazo(tarea) {
  if (tarea.estado !== 'publicada' || !tarea.entrega) return null;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const dia = new Date(tarea.entrega);
  dia.setHours(0, 0, 0, 0);
  const dias = Math.round((dia - hoy) / DIA_MS);
  if (tarea.entrega < new Date()) return { texto: 'Plazo vencido', color: '#EF4444' };
  if (dias === 0) return { texto: 'Vence hoy', color: '#F59E0B' };
  if (dias === 1) return { texto: 'Vence mañana', color: '#F59E0B' };
  return { texto: `Faltan ${dias} días`, color: dias <= 7 ? '#F59E0B' : '#10B981' };
}

function TareaModal({
  tarea, clases, onGuardar, onClose,
}) {
  const [entregaDia, entregaHora] = tarea.entrega ? partes(tarea.entrega) : ['', '23:59'];
  const [publicaDia, publicaHora] = tarea.publicacion ? partes(tarea.publicacion) : [hoyISO(), horaActual()];
  const [form, setForm] = useState({
    idClase: String(tarea.id_asignacion_curso || tarea.idClase || ''),
    titulo: tarea.titulo || '',
    descripcion: tarea.descripcion || '',
    fechaEntrega: entregaDia,
    horaEntrega: entregaHora,
    fechaPublicacion: publicaDia,
    horaPublicacion: publicaHora,
    estado: tarea.estado || 'publicada',
  });
  const cambiar = (campo) => (e) => setForm({ ...form, [campo]: e.target.value });

  function validar() {
    if (!form.idClase) return 'Seleccione la clase a la que va dirigida la tarea.';
    if (!form.titulo.trim()) return 'Escriba el título de la tarea.';
    if (!form.fechaEntrega || !form.horaEntrega) return 'Indique la fecha y hora de entrega.';
    if (!form.fechaPublicacion || !form.horaPublicacion) return 'Indique la fecha de publicación.';
    if (`${form.fechaEntrega} ${form.horaEntrega}` < `${form.fechaPublicacion} ${form.horaPublicacion}`) {
      return 'La fecha de entrega no puede ser anterior a la de publicación.';
    }
    return '';
  }

  return (
    <ModalFormulario
      titulo={tarea.id ? 'Editar tarea' : 'Nueva tarea'}
      subtitulo="Aviso para los estudiantes: qué deben entregar y para cuándo. No se reciben archivos."
      textoGuardar={tarea.id ? 'Guardar cambios' : 'Crear tarea'}
      ancho="max-w-xl"
      validar={validar}
      onGuardar={() => onGuardar({ ...form, id: tarea.id })}
      onClose={onClose}
    >
      <Field id="tarea-clase" etiqueta="Clase">
        <select id="tarea-clase" className="input-field" value={form.idClase} onChange={cambiar('idClase')}>
          <option value="">Seleccione una clase...</option>
          {clases.map((c) => <option key={c.id} value={c.id}>{`${c.asignatura.nombre} — ${c.grado} ${c.seccion}`}</option>)}
        </select>
      </Field>
      <Field id="tarea-titulo" etiqueta="Título">
        <input
          id="tarea-titulo"
          className="input-field"
          maxLength={150}
          placeholder="Ej.: Resolver ejercicios de la página 45"
          value={form.titulo}
          onChange={cambiar('titulo')}
        />
      </Field>
      <Field id="tarea-descripcion" etiqueta="Indicaciones (opcional)">
        <textarea
          id="tarea-descripcion"
          className="input-field min-h-24 resize-y"
          maxLength={2000}
          placeholder="Qué deben hacer, materiales, formato de entrega en clase..."
          value={form.descripcion}
          onChange={cambiar('descripcion')}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="tarea-entrega" etiqueta="Fecha de entrega">
          <input id="tarea-entrega" type="date" className="input-field" min={form.fechaPublicacion} value={form.fechaEntrega} onChange={cambiar('fechaEntrega')} />
        </Field>
        <Field id="tarea-hora-entrega" etiqueta="Hora límite">
          <input id="tarea-hora-entrega" type="time" className="input-field" value={form.horaEntrega} onChange={cambiar('horaEntrega')} />
        </Field>
        <Field id="tarea-publicacion" etiqueta="Fecha de publicación">
          <input id="tarea-publicacion" type="date" className="input-field" value={form.fechaPublicacion} onChange={cambiar('fechaPublicacion')} />
        </Field>
        <Field id="tarea-hora-publicacion" etiqueta="Hora de publicación">
          <input id="tarea-hora-publicacion" type="time" className="input-field" value={form.horaPublicacion} onChange={cambiar('horaPublicacion')} />
        </Field>
      </div>
      <Field id="tarea-estado" etiqueta="Estado">
        <select id="tarea-estado" className="input-field" value={form.estado} onChange={cambiar('estado')}>
          <option value="publicada">Publicada (visible para los estudiantes)</option>
          <option value="borrador">Borrador (solo usted la ve)</option>
          {tarea.id && <option value="finalizada">Finalizada (plazo cerrado)</option>}
        </select>
      </Field>
    </ModalFormulario>
  );
}

// Tareas: el docente publica qué deben entregar sus estudiantes y para qué fecha.
export default function TareasDocente() {
  const { datos, error, recargar } = useCarga(cargar, 'No se pudieron cargar sus tareas.');
  const [ciclo, setCiclo] = useState(null);
  const [idClase, setIdClase] = useState('');
  const [estado, setEstado] = useState('');
  const [buscar, setBuscar] = useState('');
  const [modal, setModal] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: 'exito', texto: '' });

  const idCiclo = ciclo ?? String(datos?.cicloActivo?.id || '');
  const clases = useMemo(() => (datos ? delCiclo(datos.clases, idCiclo) : []), [datos, idCiclo]);
  const clasePorId = useMemo(() => Object.fromEntries((datos?.clases || []).map((c) => [c.id, c])), [datos]);

  const tareas = useMemo(() => {
    if (!datos) return [];
    const ids = new Set(clases.map((c) => c.id));
    return datos.tareas.filter((t) => ids.has(t.id_asignacion_curso));
  }, [datos, clases]);

  const actualizar = useCallback(async (mensaje) => {
    await recargar();
    setAviso({ tipo: 'exito', texto: mensaje });
  }, [recargar]);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando tareas..." />;

  const ahora = new Date();
  const enSieteDias = new Date(ahora.getTime() + 7 * DIA_MS);
  const activas = tareas.filter((t) => t.estado === 'publicada' && t.entrega >= ahora);
  const termino = buscar.trim().toLowerCase();
  const filtradas = tareas
    .filter((t) => !idClase || String(t.id_asignacion_curso) === idClase)
    .filter((t) => !estado || t.estado === estado)
    .filter((t) => !termino || `${t.titulo} ${t.descripcion || ''}`.toLowerCase().includes(termino))
    .sort((a, b) => {
      const pesoA = a.estado === 'publicada' && a.entrega >= ahora ? 0 : 1;
      const pesoB = b.estado === 'publicada' && b.entrega >= ahora ? 0 : 1;
      return pesoA - pesoB || (pesoA === 0 ? a.entrega - b.entrega : b.entrega - a.entrega);
    });

  async function guardar(form) {
    await guardarTarea(form);
    setModal(null);
    await actualizar(form.id ? 'Tarea actualizada.' : 'Tarea creada.');
  }

  async function cambiarEstado(tarea, nuevo) {
    try {
      await cambiarEstadoTarea(tarea.id, nuevo);
      await actualizar(nuevo === 'publicada' ? 'Tarea publicada.' : 'Tarea marcada como finalizada.');
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo cambiar el estado.') });
    }
  }

  async function confirmarEliminar() {
    setProcesando(true);
    try {
      await eliminarTarea(eliminando.id);
      await actualizar('Tarea eliminada.');
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo eliminar la tarea.') });
    } finally {
      setEliminando(null);
      setProcesando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={Send} etiqueta="Tareas activas" valor={activas.length} color="#10B981" />
        <StatCard icono={CalendarClock} etiqueta="Vencen en 7 días" valor={activas.filter((t) => t.entrega <= enSieteDias).length} color="#F59E0B" />
        <StatCard
          icono={AlertTriangle}
          etiqueta="Plazo vencido sin finalizar"
          valor={tareas.filter((t) => t.estado === 'publicada' && t.entrega < ahora).length}
          color="#EF4444"
        />
        <StatCard icono={FileEdit} etiqueta="Borradores" valor={tareas.filter((t) => t.estado === 'borrador').length} color="#9CA3AF" />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <Buscador id="buscar-tarea" placeholder="Buscar tarea..." valor={buscar} onChange={setBuscar} />
        <SelectorClase id="clase-tareas" clases={clases} valor={idClase} onChange={setIdClase} vacio="Todas las clases" />
        <SelectFiltro id="estado-tareas" etiqueta="Todos los estados" icono={Filter} valor={estado} onChange={setEstado}>
          {Object.entries(ESTADOS).map(([valor, e]) => <option key={valor} value={valor}>{e.etiqueta}</option>)}
        </SelectFiltro>
        <SelectorCiclo id="ciclo-tareas" ciclos={datos.ciclos} valor={idCiclo} onChange={(v) => { setCiclo(v); setIdClase(''); }} />
        <Boton onClick={() => setModal({ idClase })} deshabilitado={clases.length === 0} className="ml-auto">
          <Plus size={13} />Nueva tarea
        </Boton>
      </div>

      <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>

      {filtradas.length === 0 ? (
        <Vacio
          icono={ClipboardList}
          titulo={tareas.length ? 'Ninguna tarea coincide con los filtros' : 'Aún no ha publicado tareas'}
          detalle="Publique una tarea indicando qué deben entregar sus estudiantes y la fecha límite."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {filtradas.map((t) => {
            const clase = clasePorId[t.id_asignacion_curso];
            const info = ESTADOS[t.estado] || ESTADOS.borrador;
            const limite = plazo(t);
            return (
              <article key={t.id} className="flex flex-col rounded-xl border border-line bg-card p-5 transition-all hover:border-brand/40">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-white">{t.titulo}</p>
                    {clase && (
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-brand-soft">{clase.asignatura.nombre}</span>
                        <GradoSeccion grado={clase.grado} seccion={clase.seccion} />
                      </div>
                    )}
                  </div>
                  <Pill color={info.color} icono={info.icono}>{info.etiqueta}</Pill>
                </div>
                {t.descripcion && <p className="mb-3 line-clamp-3 text-xs whitespace-pre-line text-gray-400">{t.descripcion}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <div className="space-y-0.5 text-[11px]">
                    <p className="flex items-center gap-1.5 text-white">
                      <CalendarClock size={12} className="text-brand-soft" />{`Entrega: ${fechaHora(t.entrega)}`}
                    </p>
                    <p className="flex items-center gap-1.5 text-gray-500"><Clock size={11} />{`Publicación: ${fechaHora(t.publicacion)}`}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {limite && <span className="mr-1 text-[11px] font-semibold" style={{ color: limite.color }}>{limite.texto}</span>}
                    {t.estado === 'borrador' && <BotonIcono icono={Send} etiqueta="Publicar" color="#10B981" onClick={() => cambiarEstado(t, 'publicada')} />}
                    {t.estado === 'publicada' && (
                      <BotonIcono icono={CheckCircle} etiqueta="Marcar como finalizada" texto="Finalizar" color="#A78BFA" onClick={() => cambiarEstado(t, 'finalizada')} />
                    )}
                    <BotonIcono icono={Pencil} etiqueta="Editar" color="#e58fa8" onClick={() => setModal(t)} />
                    <BotonIcono icono={Trash2} etiqueta="Eliminar" color="#EF4444" onClick={() => setEliminando(t)} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modal && <TareaModal tarea={modal} clases={clases} onGuardar={guardar} onClose={() => setModal(null)} />}
      {eliminando && (
        <ConfirmDialog
          titulo="Eliminar tarea"
          mensaje={`¿Eliminar la tarea "${eliminando.titulo}"? Los estudiantes dejarán de verla.`}
          textoConfirmar="Eliminar"
          procesando={procesando}
          onConfirm={confirmarEliminar}
          onCancel={() => setEliminando(null)}
        />
      )}
    </div>
  );
}
