import {
  BookOpen, Clock, Printer, User,
} from 'lucide-react';
import TarjetaSemanaEvaluaciones from '../../components/horarios/TarjetaSemanaEvaluaciones';
import Alerta from '../../components/ui/Alerta';
import Boton from '../../components/ui/Boton';
import Cargando from '../../components/ui/Cargando';
import { diaDeHoy } from '../../services/portalEstudiante';
import { nombreCiclo, nombreCompleto } from '../../utils/formato';
import CuadriculaHorario from '../admin/horarios/CuadriculaHorario';
import {
  SelectorCicloEstudiante, SinMatricula, Vacio, usePortalEstudiante,
} from './comunes';

// Horario semanal de la sección del estudiante (solo lectura), con el docente de cada clase.
export default function HorarioEstudiante() {
  const {
    datos, error, idCiclo, setCiclo, delCiclo,
  } = usePortalEstudiante();

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando horario..." />;
  const { matricula, clases } = delCiclo;
  if (!matricula) return <SinMatricula />;

  // La cuadrícula en vista "sección" muestra el docente bajo la asignatura.
  const bloques = clases.flatMap((c) => c.horarios.map((h) => ({
    id: h.id,
    dia_semana: h.dia,
    inicio: h.inicio,
    fin: h.fin,
    asignacion: { asignatura: c.asignatura, docente: c.docente, color: c.color },
  })));
  const hoy = diaDeHoy();
  const deHoy = bloques.filter((b) => b.dia_semana === hoy).sort((a, b) => a.inicio.localeCompare(b.inicio));

  return (
    <div className="space-y-4">
      <TarjetaSemanaEvaluaciones semana={datos.semanaEvaluaciones} />
      <div className="no-imprimir flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <SelectorCicloEstudiante id="ciclo-horario-estudiante" matriculas={datos.matriculas} valor={idCiclo} onChange={setCiclo} />
        <div className="flex flex-wrap gap-1.5">
          {clases.map((c) => (
            <span key={c.id} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[10px] text-gray-300">
              <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />{c.asignatura}
            </span>
          ))}
        </div>
        <Boton variante="secundario" onClick={() => window.print()} className="ml-auto"><Printer size={13} />Imprimir</Boton>
      </div>

      {bloques.length === 0 ? (
        <Vacio icono={Clock} titulo="Su sección aún no tiene horario" detalle="El horario lo publica la administración." />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
          <div className="zona-impresion overflow-hidden rounded-xl border border-line bg-card xl:col-span-3">
            <div className="border-b border-line px-4 py-3">
              <p className="font-display text-xs font-semibold text-white">
                {`Horario de ${nombreCompleto(datos.estudiante)} · ${matricula.grado} ${matricula.seccion} · ${nombreCiclo(matricula.ciclo)}`}
              </p>
            </div>
            <div className="overflow-x-auto">
              <CuadriculaHorario bloques={bloques} vista="seccion" edicion={false} />
            </div>
          </div>

          <div className="no-imprimir space-y-4">
            <div className="rounded-xl border border-line bg-card p-4">
              <p className="mb-3 flex items-center gap-2 font-display text-xs font-semibold text-white">
                <Clock size={13} className="text-brand-soft" />{`Hoy · ${hoy}`}
              </p>
              {deHoy.length === 0 ? <p className="py-4 text-center text-[11px] text-gray-500">Sin clases hoy.</p> : deHoy.map((b) => (
                <div key={b.id} className="mb-2 rounded-lg border-l-2 bg-base px-3 py-2 last:mb-0" style={{ borderColor: b.asignacion.color }}>
                  <p className="font-mono text-[10px] text-gray-500">{`${b.inicio}–${b.fin}`}</p>
                  <p className="text-xs font-semibold text-white">{b.asignacion.asignatura}</p>
                  <p className="text-[11px] text-gray-500">{b.asignacion.docente}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-line bg-card p-4">
              <p className="mb-3 font-display text-xs font-semibold text-white">Mis docentes</p>
              {clases.map((c) => (
                <div key={c.id} className="flex items-center gap-2.5 border-b border-line py-2 last:border-b-0">
                  <BookOpen size={12} style={{ color: c.color }} className="flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-xs text-white">{c.asignatura}</p>
                    <p className="flex items-center gap-1 truncate text-[10px] text-gray-500"><User size={9} />{c.docente}</p>
                  </div>
                  <span className="ml-auto text-[10px] text-gray-600">{`${c.horarios.length}/sem.`}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
