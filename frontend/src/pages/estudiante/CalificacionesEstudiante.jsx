import { useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  AlertTriangle, Award, BookOpen, CheckCircle, Filter, TrendingUp,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import Pill from '../../components/ui/Pill';
import SelectFiltro from '../../components/ui/SelectFiltro';
import StatCard from '../../components/ui/StatCard';
import ThOrden from '../../components/ui/ThOrden';
import useOrden from '../../hooks/useOrden';
import { promedioAsignatura } from '../../services/portalEstudiante';
import {
  NIVELES_NOTA, NOTA_MINIMA, colorNota, formatoNota, nivelNota, nombrePeriodo, promedio,
} from '../../utils/notas';
import COLORES from '../admin/dashboard/colores';
import { SelectorCicloEstudiante, SinMatricula, usePortalEstudiante } from './comunes';

const EJE = { fill: COLORES.eje, fontSize: 11 };

function TooltipNota({ active, payload }) {
  if (!active || !payload?.length) return null;
  const { asignatura, promedio: valor } = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-base px-3 py-2 text-xs text-white">
      <p className="mb-1 font-semibold">{asignatura}</p>
      <p style={{ color: colorNota(valor) }}>{`Promedio: ${formatoNota(valor)}`}</p>
    </div>
  );
}

// Mis calificaciones: promedio por asignatura y período, con su nivel de logro.
export default function CalificacionesEstudiante() {
  const {
    datos, error, idCiclo, setCiclo, delCiclo,
  } = usePortalEstudiante();
  const [periodo, setPeriodo] = useState('');
  const tabla = useOrden();

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando calificaciones..." />;
  const { matricula, clases, notas } = delCiclo;
  if (!matricula) return <SinMatricula />;

  const totalPeriodos = matricula.periodos;
  const periodos = Array.from({ length: totalPeriodos }, (_, i) => i + 1);
  const filas = clases.map((c) => ({
    ...c,
    porPeriodo: periodos.map((p) => promedioAsignatura(notas, c.id, p)),
    promedio: promedioAsignatura(notas, c.id, periodo),
  }));
  const filasOrdenadas = tabla.ordenar(filas, {
    Asignatura: (f) => f.asignatura,
    Docente: (f) => f.docente,
    ...Object.fromEntries(periodos.map((p, i) => [nombrePeriodo(p), (f) => f.porPeriodo[i]])),
    Promedio: (f) => f.promedio,
  });
  const conNota = filas.filter((f) => f.promedio !== null);
  const datosGrafico = filas.map((f) => ({
    asignatura: f.asignatura, corto: f.codigo || f.asignatura, promedio: f.promedio ?? 0,
  }));
  const general = promedio(conNota.map((f) => f.promedio));
  const mejor = [...conNota].sort((a, b) => b.promedio - a.promedio)[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <SelectFiltro id="periodo-calificaciones-estudiante" etiqueta="Todo el ciclo" icono={Filter} valor={periodo} onChange={setPeriodo}>
          {periodos.map((p) => <option key={p} value={p}>{nombrePeriodo(p)}</option>)}
        </SelectFiltro>
        <SelectorCicloEstudiante
          id="ciclo-calificaciones-estudiante"
          matriculas={datos.matriculas}
          valor={idCiclo}
          onChange={(v) => { setCiclo(v); setPeriodo(''); }}
        />
        <span className="ml-auto text-xs text-gray-500">{`${matricula.grado} · Sección ${matricula.seccion}`}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={TrendingUp} etiqueta="Promedio general" valor={formatoNota(general)} color={colorNota(general)} />
        <StatCard icono={Award} etiqueta={mejor ? `Mejor: ${mejor.asignatura}` : 'Mejor asignatura'} valor={formatoNota(mejor?.promedio)} color="#A78BFA" />
        <StatCard icono={CheckCircle} etiqueta="Asignaturas aprobadas" valor={`${conNota.filter((f) => f.promedio >= NOTA_MINIMA).length} / ${clases.length}`} color="#10B981" />
        <StatCard icono={AlertTriangle} etiqueta="En riesgo" valor={conNota.filter((f) => f.promedio < NOTA_MINIMA).length} color="#EF4444" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded-xl border border-line bg-card p-5 xl:col-span-2">
          <p className="mb-4 font-display text-sm font-semibold text-white">
            {`Promedio por asignatura · ${periodo ? nombrePeriodo(Number(periodo), totalPeriodos) : 'todo el ciclo'}`}
          </p>
          {conNota.length === 0 ? <p className="py-16 text-center text-xs text-gray-500">Aún no hay calificaciones en este período.</p> : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={datosGrafico} barSize={26}>
                <CartesianGrid strokeDasharray="3 3" stroke={COLORES.linea} vertical={false} />
                <XAxis dataKey="corto" tick={{ fill: COLORES.eje, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 10]} tick={EJE} axisLine={false} tickLine={false} width={28} />
                <Tooltip content={<TooltipNota />} cursor={{ fill: `${COLORES.linea}80` }} />
                <Bar dataKey="promedio" radius={[4, 4, 0, 0]}>
                  {filas.map((f) => <Cell key={f.id} fill={colorNota(f.promedio)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="rounded-xl border border-line bg-card p-5">
          <p className="mb-4 font-display text-sm font-semibold text-white">Niveles de logro</p>
          <div className="space-y-3">
            {NIVELES_NOTA.map((n) => {
              const cantidad = conNota.filter((f) => nivelNota(f.promedio).clave === n.clave).length;
              return (
                <div key={n.clave}>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span style={{ color: n.color }}>{`${n.etiqueta} (${n.rango})`}</span>
                    <span className="text-gray-400">{`${cantidad} asignatura(s)`}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full" style={{ width: `${clases.length ? (cantidad / clases.length) * 100 : 0}%`, background: n.color }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-[10px] text-gray-600">{`La nota mínima para aprobar es ${NOTA_MINIMA}.`}</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-base">
                {['Asignatura', 'Docente'].map((h) => (
                  <ThOrden key={h} columna={h} tabla={tabla} className="px-4 py-3 text-left font-display font-semibold text-gray-400" />
                ))}
                {periodos.map(nombrePeriodo).map((h) => (
                  <ThOrden
                    key={h}
                    columna={h}
                    tabla={tabla}
                    className="px-3 py-3 text-center font-display font-semibold whitespace-nowrap text-gray-400"
                  />
                ))}
                <ThOrden columna="Promedio" tabla={tabla} className="px-4 py-3 text-center font-display font-semibold text-gray-400">
                  {periodo ? 'Período elegido' : 'Promedio'}
                </ThOrden>
              </tr>
            </thead>
            <tbody>
              {filasOrdenadas.map((f) => {
                const nivel = f.promedio === null ? null : nivelNota(f.promedio);
                return (
                  <tr key={f.id} className="border-b border-line transition-colors last:border-b-0 hover:bg-line/40">
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2 font-display font-semibold text-white">
                        <BookOpen size={12} style={{ color: f.color }} />{f.asignatura}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-400">{f.docente}</td>
                    {f.porPeriodo.map((v, i) => (
                      <td
                        key={periodos[i]}
                        className={`px-3 py-3 text-center font-semibold ${String(periodos[i]) === periodo ? 'bg-brand/5' : ''}`}
                        style={{ color: colorNota(v) }}
                      >
                        {formatoNota(v)}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-center">
                      {nivel ? <Pill color={nivel.color}>{`${formatoNota(f.promedio)} · ${nivel.etiqueta}`}</Pill> : <span className="text-gray-600">Sin notas</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-[11px] text-gray-600">
        El promedio de cada período es ponderado según el peso de cada evaluación;
        el del ciclo es la media de los períodos con notas.
      </p>
    </div>
  );
}
