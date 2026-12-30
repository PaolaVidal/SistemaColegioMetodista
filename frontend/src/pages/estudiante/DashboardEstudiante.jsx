import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip,
} from 'recharts';
import {
  Bell, BookOpen, Calendar, ClipboardList, Clock, DollarSign, FileText, Megaphone, ShieldAlert, TrendingUp,
} from 'lucide-react';
import TarjetaSemanaEvaluaciones from '../../components/horarios/TarjetaSemanaEvaluaciones';
import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import SectionTitle from '../../components/ui/SectionTitle';
import { obtenerAnunciosRecientes } from '../../services/portalDocente';
import { diaDeHoy, estadoTarea, promedioAsignatura } from '../../services/portalEstudiante';
import {
  dinero, fechaCorta, fechaDeInstante, fechaLarga, nombreCompleto,
} from '../../utils/formato';
import {
  NOTA_MINIMA, colorNota, formatoNota, nivelNota, nombrePeriodo, promedio,
} from '../../utils/notas';
import { colorPorcentaje, porcentajeAsistencia } from '../admin/asistencia/estados';
import COLORES from '../admin/dashboard/colores';
import { KpiCard } from '../admin/dashboard/DashboardWidgets';
import { SinMatricula, usePortalEstudiante, useRutaBase } from './comunes';
import { useHijo } from './contextoHijo';

const ACCESOS = [
  { etiqueta: 'Mis calificaciones', icono: BookOpen, ruta: '/calificaciones' },
  { etiqueta: 'Asistencia', icono: Calendar, ruta: '/asistencia' },
  { etiqueta: 'Tareas', icono: ClipboardList, ruta: '/tareas' },
  { etiqueta: 'Horario', icono: Clock, ruta: '/horario' },
  { etiqueta: 'Evaluaciones', icono: FileText, ruta: '/evaluaciones' },
  { etiqueta: 'Estado de cuenta', icono: DollarSign, ruta: '/estado-cuenta' },
  { etiqueta: 'Deméritos', icono: ShieldAlert, ruta: '/demeritos' },
];

function minutos(horaTexto) {
  const [h, m] = horaTexto.split(':').map(Number);
  return h * 60 + m;
}

function TooltipRadar({ active, payload }) {
  if (!active || !payload?.length) return null;
  const { asignatura, promedio: valor } = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-base px-3 py-2 text-xs text-white">
      <p className="font-semibold">{asignatura}</p>
      <p style={{ color: colorNota(valor) }}>{formatoNota(valor)}</p>
    </div>
  );
}

function Tarjeta({
  titulo, icono: Icono, accion, children,
}) {
  return (
    <div className="rounded-xl border border-line bg-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-center gap-2 font-display text-sm font-semibold text-white"><Icono size={14} className="text-brand-soft" />{titulo}</p>
        {accion}
      </div>
      {children}
    </div>
  );
}

// Inicio del portal estudiantil: resumen académico, clases de hoy, tareas, notas y comunicados.
export default function DashboardEstudiante() {
  const navegar = useNavigate();
  const { datos, error, delCiclo } = usePortalEstudiante();
  const base = useRutaBase();
  const esEncargado = Boolean(useHijo());
  // Los anulados forman parte del historial, pero el aviso solo cuenta los vigentes.
  const demeritosVigentes = (datos?.demeritos || []).filter((d) => d.estado);
  const [anuncios, setAnuncios] = useState([]);

  useEffect(() => {
    obtenerAnunciosRecientes(3).then(setAnuncios).catch(() => setAnuncios([]));
  }, []);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando su resumen..." />;

  const {
    matricula, clases, notas, asistencias, tareas,
  } = delCiclo;
  const verTodo = (ruta) => (
    <button type="button" className="text-xs text-brand-soft hover:underline" onClick={() => navegar(`${base}${ruta}`)}>Ver todo →</button>
  );

  const porAsignatura = clases.map((c) => ({ ...c, promedio: promedioAsignatura(notas, c.id) }));
  const datosRadar = porAsignatura.map((a) => ({
    asignatura: a.asignatura, corto: a.codigo || a.asignatura, promedio: a.promedio ?? 0,
  }));
  const general = promedio(porAsignatura.map((a) => a.promedio).filter((v) => v !== null));
  const aprobadas = porAsignatura.filter((a) => a.promedio !== null && a.promedio >= NOTA_MINIMA).length;
  const enRiesgo = porAsignatura.filter((a) => a.promedio !== null && a.promedio < NOTA_MINIMA).length;
  const asistencia = porcentajeAsistencia(asistencias);
  const ahora = new Date();
  const pendientes = tareas.filter((t) => estadoTarea(t, ahora) === 'pendiente').sort((a, b) => a.entrega - b.entrega);
  const saldo = datos.cuentas.reduce((s, c) => s + (c.estadoVisible === 'pagado' ? 0 : c.saldo), 0);
  const vencidas = datos.cuentas.filter((c) => c.estadoVisible === 'vencido').length;

  const hoy = diaDeHoy();
  const minutoActual = ahora.getHours() * 60 + ahora.getMinutes();
  const clasesHoy = clases
    .flatMap((c) => c.horarios.filter((h) => h.dia === hoy).map((h) => ({ ...h, clase: c })))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const clasePorId = Object.fromEntries(clases.map((c) => [c.id, c]));
  const ultimasNotas = [...notas].sort((a, b) => b.idEvaluacion - a.idEvaluacion).slice(0, 5);
  const evaluacionPorId = Object.fromEntries(delCiclo.evaluaciones.map((e) => [e.id, e]));

  return (
    <div className="space-y-6">
      <div className="bg-brand-gradient relative overflow-hidden rounded-2xl p-6">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-white/70">{fechaLarga()}</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">
              {esEncargado ? `Resumen de ${nombreCompleto(datos.estudiante)}` : `¡Hola, ${datos.estudiante.nombres.split(' ')[0]}!`}
            </h2>
            <p className="mt-1 text-sm text-white/80">
              {matricula ? `${matricula.grado} · Sección ${matricula.seccion} · NIE ${datos.estudiante.codigo_nie}` : nombreCompleto(datos.estudiante)}
            </p>
          </div>
          {general !== null && (
            <div className="rounded-xl bg-white/15 px-5 py-3 text-right">
              <p className="text-[11px] text-white/70">Promedio general</p>
              <p className="font-display text-3xl font-bold text-white">{formatoNota(general)}</p>
              <p className="text-[11px] text-white/80">{nivelNota(general).etiqueta}</p>
            </div>
          )}
        </div>
        <div className="absolute top-1/2 right-10 h-32 w-32 -translate-y-1/2 rounded-full bg-white/10 blur-2xl" />
      </div>

      {!matricula ? <SinMatricula /> : (
        <>
          <TarjetaSemanaEvaluaciones semana={datos.semanaEvaluaciones} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              icono={BookOpen}
              etiqueta="Asignaturas aprobadas"
              valor={`${aprobadas} / ${clases.length}`}
              detalle={enRiesgo ? `${enRiesgo} asignatura(s) en riesgo` : 'Ninguna asignatura en riesgo'}
              destacado
            />
            <KpiCard
              icono={Calendar}
              etiqueta="Asistencia"
              valor={asistencia === null ? '—' : `${asistencia}%`}
              detalle={`${asistencias.filter((a) => a.estado === 'Ausente').length} ausencia(s) en el ciclo`}
            />
            <KpiCard
              icono={ClipboardList}
              etiqueta="Tareas pendientes"
              valor={pendientes.length}
              detalle={pendientes[0] ? `Próxima: ${fechaCorta(pendientes[0].fecha_entrega)}` : 'Sin entregas próximas'}
            />
            <KpiCard
              icono={DollarSign}
              etiqueta="Saldo pendiente"
              valor={dinero(saldo)}
              detalle={vencidas ? `${vencidas} cuota(s) vencida(s)` : 'Sin cuotas vencidas'}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Tarjeta titulo={`Clases de hoy · ${hoy}`} icono={Clock} accion={verTodo('/horario')}>
              {clasesHoy.length === 0 ? <p className="py-8 text-center text-xs text-gray-500">No tiene clases hoy.</p> : (
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {clasesHoy.map((h) => {
                    const enCurso = minutos(h.inicio) <= minutoActual && minutoActual < minutos(h.fin);
                    const terminada = minutoActual >= minutos(h.fin);
                    return (
                      <div
                        key={h.id}
                        className={`rounded-lg border-l-2 bg-base px-3 py-2 ${terminada ? 'opacity-75' : ''}`}
                        style={{ borderColor: h.clase.color }}
                      >
                        <div className="flex items-center justify-between">
                          <p className="font-mono text-[10px] text-gray-500">{`${h.inicio}–${h.fin}`}</p>
                          {enCurso && <span className="rounded-full bg-[#10B98120] px-2 text-[10px] font-semibold text-[#10B981]">En curso</span>}
                        </div>
                        <p className="text-xs font-semibold text-white">{h.clase.asignatura}</p>
                        <p className="text-[11px] text-gray-500">{h.clase.docente}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </Tarjeta>

            <Tarjeta titulo="Rendimiento por asignatura" icono={TrendingUp} accion={verTodo('/calificaciones')}>
              {porAsignatura.every((a) => a.promedio === null) ? (
                <p className="py-16 text-center text-xs text-gray-500">Aún no tiene calificaciones registradas.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <RadarChart data={datosRadar}>
                    <PolarGrid stroke={COLORES.linea} />
                    <PolarAngleAxis dataKey="corto" tick={{ fill: COLORES.eje, fontSize: 10 }} />
                    <PolarRadiusAxis domain={[0, 10]} tick={false} axisLine={false} />
                    <Radar dataKey="promedio" stroke={COLORES.brand} fill={COLORES.brand} fillOpacity={0.3} />
                    <Tooltip content={<TooltipRadar />} />
                  </RadarChart>
                </ResponsiveContainer>
              )}
            </Tarjeta>

            <Tarjeta titulo="Próximas entregas" icono={ClipboardList} accion={verTodo('/tareas')}>
              {pendientes.length === 0 ? <p className="py-8 text-center text-xs text-gray-500">No tiene tareas pendientes.</p> : (
                <div className="space-y-2">
                  {pendientes.slice(0, 4).map((t) => {
                    const clase = clasePorId[t.id_asignacion_curso];
                    const dias = Math.ceil((t.entrega - ahora) / 86400000);
                    return (
                      <div key={t.id} className="rounded-lg bg-base px-3 py-2">
                        <p className="truncate text-xs font-semibold text-white">{t.titulo}</p>
                        <div className="mt-0.5 flex items-center justify-between text-[11px]">
                          <span style={{ color: clase?.color }}>{clase?.asignatura}</span>
                          <span className={dias <= 2 ? 'font-semibold text-[#F59E0B]' : 'text-gray-500'}>
                            {dias <= 0 ? 'Vence hoy' : `En ${dias} día(s)`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Tarjeta>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Tarjeta titulo="Últimas calificaciones" icono={FileText} accion={verTodo('/evaluaciones')}>
              {ultimasNotas.length === 0 ? <p className="py-8 text-center text-xs text-gray-500">Sin calificaciones aún.</p> : ultimasNotas.map((n) => {
                const clase = clasePorId[n.idClase];
                return (
                  <div key={n.idEvaluacion} className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">{evaluacionPorId[n.idEvaluacion]?.nombre}</p>
                      <p className="truncate text-[11px] text-gray-500">
                        {`${clase?.asignatura} · ${nombrePeriodo(n.periodo)}`}
                      </p>
                    </div>
                    <p className="font-display text-sm font-bold" style={{ color: colorNota(n.nota) }}>{formatoNota(n.nota)}</p>
                  </div>
                );
              })}
            </Tarjeta>

            <div className="xl:col-span-2">
              <Tarjeta titulo="Comunicados recientes" icono={Megaphone} accion={verTodo('/comunicados')}>
                {anuncios.length === 0 ? <p className="py-8 text-center text-xs text-gray-500">No hay comunicados.</p> : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {anuncios.map((a) => (
                      <div key={a.id} className="rounded-lg bg-base p-3">
                        <p className="flex items-center gap-2 text-xs font-semibold text-white"><Bell size={11} className="text-brand-soft" />{a.titulo}</p>
                        <p className="mt-1 line-clamp-3 text-[11px] text-gray-400">{a.contenido}</p>
                        <p className="mt-2 text-[10px] text-brand-soft">{fechaCorta(a.fecha_publicacion)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Tarjeta>
            </div>
          </div>

          <div>
            <SectionTitle>Accesos rápidos</SectionTitle>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
              {ACCESOS.map((acceso, i) => (
                <button
                  key={acceso.etiqueta}
                  type="button"
                  onClick={() => navegar(`${base}${acceso.ruta}`)}
                  className="flex flex-col items-center gap-3 rounded-xl border border-line bg-card p-4 text-center transition-all duration-150
                    hover:-translate-y-0.5 hover:border-brand/40"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${i % 2 ? COLORES.brandOscuro : COLORES.brand}22` }}>
                    <acceso.icono size={18} style={{ color: i % 2 ? COLORES.brandSuave : COLORES.brand }} />
                  </div>
                  <span className="font-display text-xs leading-tight font-medium text-gray-300">{acceso.etiqueta}</span>
                </button>
              ))}
            </div>
          </div>
          {demeritosVigentes.length > 0 && (
            <button
              type="button"
              onClick={() => navegar(`${base}/demeritos`)}
              className="flex items-center gap-1.5 text-left text-[11px] text-[#F25555] hover:underline"
            >
              <ShieldAlert size={12} />
              {`${esEncargado ? 'Su hijo tiene' : 'Tiene'} ${demeritosVigentes.length} demérito(s) vigente(s). `
                + `Último: ${fechaDeInstante(demeritosVigentes[0].fecha)}.`}
            </button>
          )}
          {asistencia !== null && asistencia < 85 && (
            <p className="text-[11px]" style={{ color: colorPorcentaje(asistencia) }}>
              {esEncargado
                ? 'La asistencia de su hijo está por debajo del 85%. Si tiene ausencias justificadas, preséntelas en secretaría.'
                : 'Su asistencia está por debajo del 85%. Si tiene ausencias justificadas, preséntelas en secretaría.'}
            </p>
          )}
        </>
      )}
    </div>
  );
}
