import { ClipboardList } from 'lucide-react';
import { nombreSemana } from '../../services/semanaEvaluaciones';
import TablaSemanaEvaluaciones from './TablaSemanaEvaluaciones';

// Aviso con el orden de las evaluaciones para estudiantes, encargados y docentes. El servidor solo lo envía si está
// visible y no ha pasado; al estudiante, además, solo si es para su grado. `grados` solo lo recibe el docente.
export default function TarjetaSemanaEvaluaciones({ semana }) {
  if (!semana) return null;
  return (
    <section aria-label="Semana de evaluaciones" className="rounded-xl border border-brand/40 bg-card p-4">
      <h3 className="flex flex-wrap items-center gap-2 font-display text-sm font-semibold text-white">
        <ClipboardList size={14} className="text-brand-soft" />Semana de evaluaciones
        <span className="text-[11px] font-normal text-gray-500">{nombreSemana(semana.fecha_inicio)}</span>
      </h3>
      <p className="mt-1 mb-3 text-[11px] text-gray-500">
        Las evaluaciones de cada día se realizan en el orden indicado.
        {semana.grados && ` Grados: ${semana.grados.join(', ')}.`}
      </p>
      <TablaSemanaEvaluaciones lunes={semana.fecha_inicio} bloques={semana.bloques} />
    </section>
  );
}
