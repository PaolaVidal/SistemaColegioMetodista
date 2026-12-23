import { useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Activity, BookOpen, CalendarDays, Filter,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import Paginacion, { paginar } from '../../components/ui/Paginacion';
import Pill from '../../components/ui/Pill';
import SelectFiltro from '../../components/ui/SelectFiltro';
import COLORES from '../admin/dashboard/colores';
import {
  ESTADOS_ASISTENCIA, colorPorcentaje, fechaConDia, porcentajeAsistencia,
} from '../admin/asistencia/estados';
import ThOrden from '../../components/ui/ThOrden';
import useOrden from '../../hooks/useOrden';
import {
  SelectorCicloEstudiante, SinMatricula, Vacio, usePortalEstudiante,
} from './comunes';

const FILAS = 12;
const EJE = { fill: COLORES.eje, fontSize: 11 };
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function TooltipMes({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="space-y-1 rounded-lg border border-line bg-base px-3 py-2 text-xs text-white">
      <p className="mb-1 font-semibold">{label}</p>
      {payload.map((p) => <p key={p.dataKey} style={{ color: p.fill }}>{`${p.name}: ${p.value}`}</p>)}
    </div>
  );
}

// Asistencia del estudiante: resumen, porcentaje por asignatura, tendencia mensual e historial.
export default function AsistenciaEstudiante() {
  const {
    datos, error, idCiclo, setCiclo, delCiclo,
  } = usePortalEstudiante();
  const [idClase, setIdClase] = useState('');
  const [estado, setEstado] = useState('');
  const [pagina, setPagina] = useState(1);
  const tabla = useOrden(() => setPagina(1));

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando asistencia..." />;
  const { matricula, clases, asistencias } = delCiclo;
  if (!matricula) return <SinMatricula />;

  const clasePorId = Object.fromEntries(clases.map((c) => [c.id, c]));
  const contar = (lista, e) => lista.filter((a) => a.estado === e).length;
  const porcentaje = porcentajeAsistencia(asistencias);
  const porMes = Object.values(asistencias.reduce((acc, a) => {
    const llave = a.fecha.slice(0, 7);
    const mes = acc[llave] || {
      llave, mes: MESES[Number(llave.slice(5, 7)) - 1], Presentes: 0, Tardanzas: 0, Ausencias: 0,
    };
    if (a.estado === 'Ausente') mes.Ausencias += 1;
    else if (a.estado === 'Tardanza') mes.Tardanzas += 1;
    else mes.Presentes += 1;
    return { ...acc, [llave]: mes };
  }, {})).sort((a, b) => a.llave.localeCompare(b.llave));

  const filtradas = asistencias
    .filter((a) => !idClase || String(a.idClase) === idClase)
    .filter((a) => !estado || a.estado === estado);
  const { pagina: paginaActual, totalPaginas, filas } = paginar(tabla.ordenar(filtradas, {
    Fecha: (a) => a.fecha,
    Asignatura: (a) => clasePorId[a.idClase]?.asignatura,
    Docente: (a) => clasePorId[a.idClase]?.docente,
    Estado: (a) => a.estado,
  }), pagina, FILAS);
  const cambiar = (setter) => (v) => { setter(v); setPagina(1); };

  return (
    <div className="space-y-4">
      <SelectorCicloEstudiante id="ciclo-asistencia-estudiante" matriculas={datos.matriculas} valor={idCiclo} onChange={setCiclo} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${colorPorcentaje(porcentaje)}20` }}>
            <Activity size={17} style={{ color: colorPorcentaje(porcentaje) }} />
          </div>
          <div>
            <p className="font-display text-2xl leading-none font-bold" style={{ color: colorPorcentaje(porcentaje) }}>
              {porcentaje === null ? '—' : `${porcentaje}%`}
            </p>
            <p className="mt-0.5 text-[11px] text-gray-400">Asistencia</p>
          </div>
        </div>
        {Object.entries(ESTADOS_ASISTENCIA).map(([nombre, { color, icono: Icono }]) => (
          <div key={nombre} className="flex items-center gap-3 rounded-xl border border-line bg-card p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${color}20` }}>
              <Icono size={17} style={{ color }} />
            </div>
            <div>
              <p className="font-display text-2xl leading-none font-bold" style={{ color }}>{contar(asistencias, nombre)}</p>
              <p className="mt-0.5 text-[11px] text-gray-400">{nombre === 'Justificado' ? 'Justificadas' : `${nombre}s`}</p>
            </div>
          </div>
        ))}
      </div>

      {asistencias.length === 0 ? (
        <Vacio icono={CalendarDays} titulo="Aún no hay asistencia registrada" detalle="Sus docentes registran la asistencia en cada clase." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
            <div className="rounded-xl border border-line bg-card p-5 xl:col-span-3">
              <p className="mb-4 font-display text-sm font-semibold text-white">Asistencia por mes</p>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={porMes} barSize={14} barGap={2}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORES.linea} vertical={false} />
                  <XAxis dataKey="mes" tick={{ fill: COLORES.eje, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={EJE} axisLine={false} tickLine={false} width={28} />
                  <Tooltip content={<TooltipMes />} cursor={{ fill: `${COLORES.linea}80` }} />
                  <Bar dataKey="Presentes" fill={COLORES.exito} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Tardanzas" fill={COLORES.aviso} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Ausencias" fill={COLORES.peligro} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="rounded-xl border border-line bg-card p-5 xl:col-span-2">
              <p className="mb-4 font-display text-sm font-semibold text-white">Por asignatura</p>
              <div className="space-y-3">
                {clases.map((c) => {
                  const propias = asistencias.filter((a) => a.idClase === c.id);
                  const pct = porcentajeAsistencia(propias);
                  return (
                    <div key={c.id}>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-gray-300">{c.asignatura}</span>
                        <span style={{ color: colorPorcentaje(pct) }}>
                          {pct === null ? 'Sin registros' : `${pct}% · ${contar(propias, 'Ausente')} aus.`}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-line">
                        <div className="h-full rounded-full" style={{ width: `${pct ?? 0}%`, background: colorPorcentaje(pct) }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
            <SelectFiltro id="clase-asistencia-estudiante" etiqueta="Todas las asignaturas" icono={BookOpen} valor={idClase} onChange={cambiar(setIdClase)}>
              {clases.map((c) => <option key={c.id} value={c.id}>{c.asignatura}</option>)}
            </SelectFiltro>
            <SelectFiltro id="estado-asistencia-estudiante" etiqueta="Todos los estados" icono={Filter} valor={estado} onChange={cambiar(setEstado)}>
              {Object.keys(ESTADOS_ASISTENCIA).map((e) => <option key={e} value={e}>{e}</option>)}
            </SelectFiltro>
            <span className="ml-auto text-xs text-gray-500">{`${filtradas.length} registro(s)`}</span>
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-card">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-base">
                  {['Fecha', 'Asignatura', 'Docente', 'Estado'].map((h) => (
                    <ThOrden key={h} columna={h} tabla={tabla} className="px-4 py-3 text-left font-display font-semibold text-gray-400" />
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((a) => {
                  const clase = clasePorId[a.idClase];
                  const { color, icono } = ESTADOS_ASISTENCIA[a.estado] || ESTADOS_ASISTENCIA.Presente;
                  return (
                    <tr key={a.id} className="border-b border-line transition-colors last:border-b-0 hover:bg-line/40">
                      <td className="px-4 py-2.5 whitespace-nowrap text-gray-300">{fechaConDia(a.fecha)}</td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-1.5 text-gray-200"><BookOpen size={11} style={{ color: clase?.color }} />{clase?.asignatura}</span>
                      </td>
                      <td className="px-4 py-2.5 text-gray-500">{clase?.docente}</td>
                      <td className="px-4 py-2.5"><Pill color={color} icono={icono}>{a.estado}</Pill></td>
                    </tr>
                  );
                })}
                {filas.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-10 text-center text-xs text-gray-500">Sin registros para los filtros elegidos.</td></tr>
                )}
              </tbody>
            </table>
            <Paginacion pagina={paginaActual} totalPaginas={totalPaginas} total={filtradas.length} porPagina={FILAS} onCambiar={setPagina} unidad="registros" />
          </div>
        </>
      )}
    </div>
  );
}
