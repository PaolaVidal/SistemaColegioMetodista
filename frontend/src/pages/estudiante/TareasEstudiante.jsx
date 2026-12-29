import { useRef, useState } from 'react';
import {
  AlertTriangle, BookOpen, CalendarClock, CheckCircle, ClipboardList, Clock, Info, User,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import Pill from '../../components/ui/Pill';
import mostrarEnMovil from '../../utils/desplazar';
import { estadoTarea } from '../../services/portalEstudiante';
import {
  SelectorCicloEstudiante, SinMatricula, Vacio, usePortalEstudiante,
} from './comunes';
import { diasHasta } from '../../utils/formato';

const PESTANAS = [
  {
    id: 'pendiente', etiqueta: 'Pendientes', color: '#F59E0B', icono: Clock,
  },
  {
    id: 'vencida', etiqueta: 'Plazo vencido', color: '#F25555', icono: AlertTriangle,
  },
  {
    id: 'finalizada', etiqueta: 'Finalizadas', color: '#A78BFA', icono: CheckCircle,
  },
  {
    id: 'todas', etiqueta: 'Todas', color: '#9CA3AF', icono: ClipboardList,
  },
];
const ESTADO = Object.fromEntries(PESTANAS.map((p) => [p.id, p]));

function fechaHora(fecha) {
  return fecha ? fecha.toLocaleString('es-SV', {
    weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
  }) : '—';
}

function plazo(tarea, ahora) {
  const dias = diasHasta(tarea.entrega, ahora);
  if (estadoTarea(tarea, ahora) !== 'pendiente') return null;
  if (dias <= 0) return { texto: 'Vence hoy', color: '#F25555' };
  if (dias === 1) return { texto: 'Vence mañana', color: '#F59E0B' };
  return { texto: `Faltan ${dias} días`, color: dias <= 3 ? '#F59E0B' : '#10B981' };
}

// Tareas publicadas por sus docentes: qué entregar y para cuándo (solo consulta; se entregan en clase).
export default function TareasEstudiante() {
  const {
    datos, error, idCiclo, setCiclo, delCiclo,
  } = usePortalEstudiante();
  const [pestana, setPestana] = useState('pendiente');
  const [idSeleccionada, setIdSeleccionada] = useState(null);
  const detalle = useRef(null);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando tareas..." />;
  const { matricula, clases, tareas } = delCiclo;
  if (!matricula) return <SinMatricula />;

  const ahora = new Date();
  const clasePorId = Object.fromEntries(clases.map((c) => [c.id, c]));
  const conEstado = tareas.map((t) => ({ ...t, situacion: estadoTarea(t, ahora) }));
  const visibles = conEstado
    .filter((t) => pestana === 'todas' || t.situacion === pestana)
    .sort((a, b) => (pestana === 'pendiente' ? a.entrega - b.entrega : b.entrega - a.entrega));
  const seleccionada = visibles.find((t) => t.id === idSeleccionada) || visibles[0];
  const clase = seleccionada && clasePorId[seleccionada.id_asignacion_curso];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-panel p-1" role="tablist">
          {PESTANAS.map((p) => {
            const cantidad = p.id === 'todas' ? conEstado.length : conEstado.filter((t) => t.situacion === p.id).length;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={pestana === p.id}
                onClick={() => { setPestana(p.id); setIdSeleccionada(null); }}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 font-display text-xs font-semibold transition-all
                  ${pestana === p.id ? 'bg-brand text-white' : 'text-gray-500 hover:text-gray-300'}`}
              >
                <p.icono size={13} />{p.etiqueta}
                <span className={`rounded-full px-1.5 text-[10px] ${pestana === p.id ? 'bg-black/25' : 'bg-line'}`}>{cantidad}</span>
              </button>
            );
          })}
        </div>
        <SelectorCicloEstudiante id="ciclo-tareas-estudiante" matriculas={datos.matriculas} valor={idCiclo} onChange={setCiclo} />
      </div>

      {visibles.length === 0 ? (
        <Vacio
          icono={ClipboardList}
          titulo={pestana === 'pendiente' ? '¡No tiene tareas pendientes!' : 'No hay tareas en esta sección'}
          detalle="Aquí aparecen las tareas que publican sus docentes."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
          <div className="space-y-2 xl:col-span-2">
            {visibles.map((t) => {
              const c = clasePorId[t.id_asignacion_curso];
              const limite = plazo(t, ahora);
              const activa = seleccionada?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setIdSeleccionada(t.id); mostrarEnMovil(detalle, 1279); }}
                  className={`w-full rounded-xl border bg-card p-4 text-left transition-all
                    ${activa ? 'border-brand/60 bg-brand/5' : 'border-line hover:border-brand/30'}`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-semibold" style={{ color: c?.color }}>{c?.asignatura}</span>
                    {limite
                      ? <span className="text-[10px] font-semibold whitespace-nowrap" style={{ color: limite.color }}>{limite.texto}</span>
                      : <Pill color={ESTADO[t.situacion].color}>{ESTADO[t.situacion].etiqueta}</Pill>}
                  </div>
                  <p className="font-display text-sm font-semibold text-white">{t.titulo}</p>
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-gray-500">
                    <CalendarClock size={11} />{`Entrega: ${t.entrega?.toLocaleDateString('es-SV', { day: '2-digit', month: 'short' })}`}
                  </p>
                </button>
              );
            })}
          </div>

          {seleccionada && (
            <div ref={detalle} className="h-fit scroll-mt-4 rounded-xl border border-line bg-card xl:col-span-3">
              <div className="border-b border-line p-5">
                <div className="mb-2 flex items-center gap-2">
                  <Pill color={ESTADO[seleccionada.situacion].color} icono={ESTADO[seleccionada.situacion].icono}>
                    {ESTADO[seleccionada.situacion].etiqueta}
                  </Pill>
                </div>
                <h2 className="font-display text-lg font-bold text-white">{seleccionada.titulo}</h2>
                <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  <p className="flex items-center gap-2 text-gray-300"><BookOpen size={13} style={{ color: clase?.color }} />{clase?.asignatura}</p>
                  <p className="flex items-center gap-2 text-gray-300"><User size={13} className="text-gray-500" />{clase?.docente}</p>
                  <p className="flex items-center gap-2 text-white">
                    <CalendarClock size={13} className="text-brand-soft" />{`Entrega: ${fechaHora(seleccionada.entrega)}`}
                  </p>
                  <p className="flex items-center gap-2 text-gray-500"><Clock size={13} />{`Publicada: ${fechaHora(seleccionada.publicacion)}`}</p>
                </div>
              </div>
              <div className="p-5">
                <p className="mb-2 text-[10px] font-semibold tracking-wider text-gray-500 uppercase">Indicaciones</p>
                <p className="text-sm leading-relaxed whitespace-pre-line text-gray-300">
                  {seleccionada.descripcion || 'El docente no agregó indicaciones adicionales.'}
                </p>
                <p className="mt-5 flex items-start gap-2 rounded-lg border border-line bg-base p-3 text-[11px] text-gray-500">
                  <Info size={13} className="mt-px flex-shrink-0 text-brand-soft" />
                  Las tareas se entregan directamente al docente en clase, en la fecha indicada.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
