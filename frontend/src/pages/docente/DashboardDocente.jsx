import { useNavigate } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Activity, AlertTriangle, Bell, BookOpen, CalendarCheck, Clock, FileText, GraduationCap, Layers, Users,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import SectionTitle from '../../components/ui/SectionTitle';
import {
  cargarContextoDocente, cargarRendimientoDocente, diaDeFecha, hoyISO, obtenerAnunciosRecientes,
} from '../../services/portalDocente';
import { fechaCorta, fechaLarga, nombreCompleto } from '../../utils/formato';
import {
  NOTA_MINIMA, colorNota, formatoNota, nombrePeriodo, promedioPonderado,
} from '../../utils/notas';
import { porcentajeAsistencia } from '../admin/asistencia/estados';
import COLORES, { COLOR_ASISTENCIA } from '../admin/dashboard/colores';
import {
  ChartCard, KpiCard, Leyenda, TooltipGrafico,
} from '../admin/dashboard/DashboardWidgets';
import { GradoSeccion, delCiclo, useCarga } from './comunes';
import SemanaEvaluacionesDocente from './SemanaEvaluacionesDocente';

const EJE = { fill: COLORES.eje, fontSize: 11 };

async function cargarResumen() {
  const [contexto, rendimiento, anuncios] = await Promise.all([
    cargarContextoDocente(),
    cargarRendimientoDocente(),
    obtenerAnunciosRecientes(3).catch(() => []),
  ]);
  return { ...contexto, ...rendimiento, anuncios };
}

function TooltipPromedio({ active, payload }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-base px-3 py-2 text-xs text-white">
      <p className="mb-1 font-semibold">{payload[0].payload.completo}</p>
      <p style={{ color: colorNota(payload[0].value) }}>{`Promedio: ${formatoNota(payload[0].value)}`}</p>
    </div>
  );
}

const ACCIONES = [
  { etiqueta: 'Tomar asistencia', icono: CalendarCheck, ruta: '/docente/asistencias' },
  { etiqueta: 'Registrar notas', icono: FileText, ruta: '/docente/calificaciones' },
  { etiqueta: 'Mis estudiantes', icono: GraduationCap, ruta: '/docente/estudiantes' },
  { etiqueta: 'Mis secciones', icono: Layers, ruta: '/docente/secciones' },
  { etiqueta: 'Mis asignaturas', icono: BookOpen, ruta: '/docente/asignaturas' },
];

// Panel del docente: sus clases del ciclo activo, clases de hoy, asistencia y estudiantes en riesgo.
export default function DashboardDocente() {
  const navegar = useNavigate();
  const { datos, error } = useCarga(cargarResumen, 'No se pudo cargar el resumen del docente.');

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando su resumen..." />;

  const idCiclo = datos.cicloActivo?.id;
  const clases = delCiclo(datos.clases, idCiclo);
  const idsClases = new Set(clases.map((c) => c.id));
  const asistencias = datos.asistencias.filter((a) => idsClases.has(a.idClase));
  const notas = datos.notas.filter((n) => idsClases.has(n.idClase));
  const estudiantes = new Set(clases.flatMap((c) => c.estudiantes.map((e) => e.id)));
  const secciones = new Set(clases.map((c) => c.idSeccion));
  const asignaturas = new Set(clases.map((c) => c.asignatura.id));
  const porcentaje = porcentajeAsistencia(asistencias);

  const hoy = diaDeFecha(hoyISO());
  const clasesHoy = clases
    .flatMap((c) => c.horarios.filter((h) => h.dia === hoy).map((h) => ({ ...h, clase: c })))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));

  const promedios = clases.map((c) => {
    const propias = notas.filter((n) => n.idClase === c.id);
    const porMatricula = [...new Set(propias.map((n) => `${n.idMatricula}|${n.periodo}`))]
      .map((llave) => promedioPonderado(propias.filter((n) => `${n.idMatricula}|${n.periodo}` === llave)))
      .filter((v) => v !== null);
    const valor = porMatricula.length ? porMatricula.reduce((a, b) => a + b, 0) / porMatricula.length : null;
    return {
      nombre: `${c.asignatura.codigo || c.asignatura.nombre} ${c.grado.split(' ')[0]}${c.seccion}`,
      completo: c.etiqueta,
      promedio: valor === null ? 0 : Math.round(valor * 100) / 100,
    };
  });

  const estudiantePorMatricula = Object.fromEntries(clases.flatMap((c) => c.estudiantes
    .map((e) => [e.idMatricula, e])));
  const clasePorId = Object.fromEntries(clases.map((c) => [c.id, c]));
  const llaveNota = (n) => `${n.idMatricula}|${n.idClase}|${n.periodo}`;
  const enRiesgo = [...new Set(notas.map(llaveNota))]
    .map((llave) => {
      const [idMatricula, idClase, periodo] = llave.split('|').map(Number);
      return {
        llave,
        estudiante: estudiantePorMatricula[idMatricula],
        clase: clasePorId[idClase],
        periodo,
        promedio: promedioPonderado(notas.filter((n) => llaveNota(n) === llave)),
      };
    })
    .filter((r) => r.estudiante && r.promedio !== null && r.promedio < NOTA_MINIMA)
    .sort((a, b) => a.promedio - b.promedio);

  const estados = Object.entries(COLOR_ASISTENCIA).map(([estado, color]) => ({
    nombre: estado, color, valor: asistencias.filter((a) => a.estado === estado).length,
  }));

  return (
    <div className="space-y-6">
      <div>
        <p className="font-display text-lg font-bold text-white">
          {`Hola, ${datos.docente ? nombreCompleto(datos.docente) : 'docente'}`}
        </p>
        <p className="text-xs text-gray-500">{fechaLarga()}</p>
      </div>

      {!datos.docente && (
        <Alerta>Su cuenta no está vinculada a un perfil de docente. Solicite al administrador que la asocie.</Alerta>
      )}

      <SemanaEvaluacionesDocente />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icono={BookOpen} etiqueta="Asignaturas a cargo" valor={asignaturas.size} detalle={`${clases.length} clase(s) en el ciclo activo`} destacado />
        <KpiCard icono={Layers} etiqueta="Secciones" valor={secciones.size} detalle="Grupos donde imparte clases" />
        <KpiCard icono={Users} etiqueta="Estudiantes" valor={estudiantes.size} detalle="Matriculados en sus secciones" />
        <KpiCard
          icono={Activity}
          etiqueta="Asistencia promedio"
          valor={porcentaje === null ? '—' : `${porcentaje}%`}
          detalle={`${asistencias.length.toLocaleString('es-SV')} registro(s) tomados`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded-xl border border-line bg-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="flex items-center gap-2 font-display text-sm font-semibold text-white">
              <Clock size={14} className="text-brand-soft" />{`Clases de hoy · ${hoy}`}
            </p>
            <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs text-brand-soft">{clasesHoy.length}</span>
          </div>
          {clasesHoy.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500">No tiene clases programadas para hoy.</p>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              {clasesHoy.map((h) => (
                <div key={h.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                  <div className="w-20 flex-shrink-0 font-mono text-[11px] text-brand-soft">{`${h.inicio}–${h.fin}`}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-xs font-semibold text-white">{h.clase.asignatura.nombre}</p>
                    <div className="text-[11px]"><GradoSeccion grado={h.clase.grado} seccion={h.clase.seccion} /></div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navegar('/docente/asistencias', { state: { clase: h.clase.id } })}
                    className="text-[11px] text-brand-soft hover:underline"
                  >
                    Asistencia →
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-2">
          <ChartCard titulo="Promedio por clase" etiqueta="Escala 0–10">
            {promedios.every((p) => !p.promedio) ? (
              <p className="py-16 text-center text-xs text-gray-500">Aún no hay calificaciones registradas.</p>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={promedios} barSize={22}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORES.linea} vertical={false} />
                  <XAxis dataKey="nombre" tick={{ ...EJE, fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
                  <YAxis domain={[0, 10]} tick={EJE} axisLine={false} tickLine={false} width={28} />
                  <Tooltip cursor={{ fill: `${COLORES.linea}80` }} content={<TooltipPromedio />} />
                  <Bar dataKey="promedio" radius={[4, 4, 0, 0]}>
                    {promedios.map((p) => <Cell key={p.completo} fill={colorNota(p.promedio)} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </div>
      </div>

      <div>
        <SectionTitle>Acciones rápidas</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {ACCIONES.map((accion, i) => (
            <button
              key={accion.etiqueta}
              type="button"
              onClick={() => navegar(accion.ruta)}
              className="flex flex-col items-center gap-3 rounded-xl border border-line bg-card p-4 text-center
                transition-all duration-150 hover:-translate-y-0.5 hover:border-brand/40"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${i % 2 ? COLORES.brandOscuro : COLORES.brand}22` }}>
                <accion.icono size={18} style={{ color: i % 2 ? COLORES.brandSuave : COLORES.brand }} />
              </div>
              <span className="font-display text-xs leading-tight font-medium text-gray-300">{accion.etiqueta}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded-xl border border-line bg-card p-5 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <p className="flex items-center gap-2 font-display text-sm font-semibold text-white">
              <AlertTriangle size={14} className="text-[#F25555]" />Estudiantes en riesgo académico
            </p>
            <span className="rounded-full bg-[#F2555520] px-2 py-0.5 text-xs font-semibold text-[#F25555]">{enRiesgo.length}</span>
          </div>
          {enRiesgo.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500">{`Ningún estudiante tiene promedio menor que ${NOTA_MINIMA} en sus clases.`}</p>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              {enRiesgo.map((r) => (
                <div key={r.llave} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-xs font-semibold text-white">{nombreCompleto(r.estudiante)}</p>
                    <p className="truncate text-[11px] text-gray-500">{`${r.clase.etiqueta} · ${nombrePeriodo(r.periodo)}`}</p>
                  </div>
                  <p className="font-display text-sm font-bold" style={{ color: colorNota(r.promedio) }}>{formatoNota(r.promedio)}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line bg-card p-5">
          <SectionTitle>Asistencia registrada</SectionTitle>
          {asistencias.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500">Aún no ha registrado asistencia.</p>
          ) : (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width={120} height={120}>
                <PieChart>
                  <Pie data={estados} dataKey="valor" nameKey="nombre" innerRadius={36} outerRadius={55} strokeWidth={0}>
                    {estados.map((e) => <Cell key={e.nombre} fill={e.color} />)}
                  </Pie>
                  <Tooltip content={<TooltipGrafico />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1"><Leyenda items={estados} /></div>
            </div>
          )}
        </div>
      </div>

      {datos.anuncios.length > 0 && (
        <div>
          <SectionTitle>Anuncios recientes</SectionTitle>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {datos.anuncios.map((a) => (
              <div key={a.id} className="rounded-xl border border-line bg-card p-4">
                <p className="flex items-center gap-2 font-display text-xs font-semibold text-white"><Bell size={12} className="text-brand-soft" />{a.titulo}</p>
                <p className="mt-1 line-clamp-2 text-[11px] text-gray-400">{a.contenido}</p>
                <p className="mt-2 text-[10px] text-brand-soft">{fechaCorta(a.fecha_publicacion)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
