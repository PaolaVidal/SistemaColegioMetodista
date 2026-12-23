import { useState } from 'react';
import {
  BookOpen, CheckCircle, ClipboardCheck, Clock, FileText, TrendingUp, User,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import Pill from '../../components/ui/Pill';
import SelectFiltro from '../../components/ui/SelectFiltro';
import StatCard from '../../components/ui/StatCard';
import {
  EXAMEN, RECUPERACION, colorNota, formatoNota, nivelNota, nombrePeriodo, notaConRecuperacion, promedio,
  promedioPonderado,
} from '../../utils/notas';
import {
  SelectorCicloEstudiante, SinMatricula, Vacio, usePortalEstudiante,
} from './comunes';

// Evaluaciones de cada asignatura por período, con su ponderación y la nota obtenida.
export default function EvaluacionesEstudiante() {
  const {
    datos, error, idCiclo, setCiclo, delCiclo,
  } = usePortalEstudiante();
  const [periodo, setPeriodo] = useState(null);
  const [idClase, setIdClase] = useState('');

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando evaluaciones..." />;
  const {
    matricula, clases, evaluaciones, notas,
  } = delCiclo;
  if (!matricula) return <SinMatricula />;

  const total = matricula.periodos;
  const periodos = Array.from({ length: total }, (_, i) => i + 1);
  // Por defecto, el último período que ya tiene evaluaciones.
  const conEvaluaciones = periodos.filter((p) => evaluaciones.some((e) => e.periodo === p));
  const actual = periodo ?? (conEvaluaciones[conEvaluaciones.length - 1] || 1);
  const notaDe = Object.fromEntries(notas.map((n) => [n.idEvaluacion, n.nota]));

  // La recuperación solo aparece para quien la presentó (reprobó el período) y no suma peso propio.
  const delPeriodo = evaluaciones
    .filter((e) => e.periodo === actual && (e.bloque !== RECUPERACION || notaDe[e.id] !== undefined));
  const grupos = clases
    .filter((c) => !idClase || String(c.id) === idClase)
    .map((c) => {
      const lista = delPeriodo.filter((e) => e.id_asignacion_curso === c.id);
      const calificadas = lista.filter((e) => notaDe[e.id] !== undefined);
      const conPeso = (x) => x.filter((e) => e.bloque !== RECUPERACION);
      const recuperacion = lista.find((e) => e.bloque === RECUPERACION);
      return {
        clase: c,
        lista,
        recuperacion: recuperacion ? notaDe[recuperacion.id] : undefined,
        promedio: promedioPonderado(calificadas.map((e) => ({
          nota: notaDe[e.id], ponderacion: e.ponderacion, bloque: e.bloque,
        }))),
        pesoEvaluado: conPeso(calificadas).reduce((s, e) => s + e.ponderacion, 0),
        pesoTotal: conPeso(lista).reduce((s, e) => s + e.ponderacion, 0),
      };
    });
  const todas = grupos.flatMap((g) => g.lista);
  const calificadas = todas.filter((e) => notaDe[e.id] !== undefined);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-panel p-1" role="tablist">
          {periodos.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={actual === p}
              onClick={() => setPeriodo(p)}
              className={`rounded-lg px-4 py-2 font-display text-xs font-semibold transition-all
                ${actual === p ? 'bg-brand text-white' : 'text-gray-500 hover:text-gray-300'}`}
            >
              {nombrePeriodo(p)}
            </button>
          ))}
        </div>
        <SelectFiltro id="clase-evaluaciones-estudiante" etiqueta="Todas las asignaturas" icono={BookOpen} valor={idClase} onChange={setIdClase}>
          {clases.map((c) => <option key={c.id} value={c.id}>{c.asignatura}</option>)}
        </SelectFiltro>
        <SelectorCicloEstudiante
          id="ciclo-evaluaciones-estudiante"
          matriculas={datos.matriculas}
          valor={idCiclo}
          onChange={(v) => { setCiclo(v); setPeriodo(null); }}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={FileText} etiqueta="Evaluaciones del período" valor={todas.length} color="#c2416b" />
        <StatCard icono={CheckCircle} etiqueta="Calificadas" valor={calificadas.length} color="#10B981" />
        <StatCard icono={Clock} etiqueta="Pendientes de calificar" valor={todas.length - calificadas.length} color="#F59E0B" />
        <StatCard
          icono={TrendingUp}
          etiqueta="Promedio del período"
          valor={formatoNota(promedio(grupos.map((g) => g.promedio).filter((v) => v !== null)))}
          color="#A78BFA"
        />
      </div>

      {todas.length === 0 ? (
        <Vacio icono={ClipboardCheck} titulo={`Sin evaluaciones en ${nombrePeriodo(actual)}`} detalle="Sus docentes aún no han creado evaluaciones para este período." />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {grupos.filter((g) => g.lista.length > 0).map((g) => {
            const nivel = g.promedio === null ? null : nivelNota(g.promedio);
            return (
              <div key={g.clase.id} className="overflow-hidden rounded-xl border border-line bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-display text-sm font-bold text-white">
                      <BookOpen size={14} style={{ color: g.clase.color }} />{g.clase.asignatura}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-gray-500"><User size={10} />{g.clase.docente}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-xl font-bold" style={{ color: colorNota(g.promedio) }}>{formatoNota(g.promedio)}</p>
                    {nivel && <p className="text-[10px]" style={{ color: nivel.color }}>{nivel.etiqueta}</p>}
                  </div>
                </div>
                <div className="divide-y divide-line">
                  {g.lista.map((e) => {
                    const nota = notaDe[e.id];
                    let detalle = `Vale ${e.ponderacion}% del período`;
                    if (e.bloque === RECUPERACION) detalle = 'Se promedia con el examen del período';
                    else if (e.bloque === EXAMEN && nota !== undefined && g.recuperacion !== undefined) {
                      detalle = `Vale ${e.ponderacion}% · con recuperación cuenta ${formatoNota(notaConRecuperacion(nota, g.recuperacion))}`;
                    }
                    return (
                      <div key={e.id} className="flex items-center gap-3 px-5 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-white">{e.nombre}</p>
                          <p className="text-[10px] text-gray-500">{detalle}</p>
                        </div>
                        {nota === undefined
                          ? <Pill color="#F59E0B" icono={Clock}>Pendiente de calificar</Pill>
                          : <span className="font-display text-base font-bold" style={{ color: colorNota(nota) }}>{formatoNota(nota)}</span>}
                      </div>
                    );
                  })}
                </div>
                <div className="border-t border-line bg-base px-5 py-2.5">
                  <div className="mb-1 flex justify-between text-[10px] text-gray-500">
                    <span>Ponderación ya evaluada</span>
                    <span>{`${Math.round(g.pesoEvaluado * 100) / 100}% de ${Math.round(g.pesoTotal * 100) / 100}%`}</span>
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-line">
                    <div className="bg-brand-gradient h-full rounded-full" style={{ width: `${Math.min(100, g.pesoEvaluado)}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
