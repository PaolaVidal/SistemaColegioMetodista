import { CalendarClock, ClipboardList } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import Horarios from './Horarios';
import SemanaEvaluaciones from './SemanaEvaluaciones';

const PESTANAS = [
  { id: 'clases', etiqueta: 'Horario de clases', icono: CalendarClock },
  { id: 'evaluaciones', etiqueta: 'Semana de evaluaciones', icono: ClipboardList },
];

// La pestaña va en la dirección para que el aviso de cambios sin guardar también cubra el cambio de pestaña.
export default function PaginaHorarios() {
  const [parametros, setParametros] = useSearchParams();
  const pestana = parametros.get('vista') === 'evaluaciones' ? 'evaluaciones' : 'clases';

  return (
    <div className="space-y-4">
      <div className="flex w-fit flex-wrap items-center gap-1 rounded-xl border border-line bg-panel p-1" role="tablist">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            onClick={() => { if (p.id !== pestana) setParametros(p.id === 'clases' ? {} : { vista: p.id }); }}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 font-display text-xs font-semibold transition-all
              ${pestana === p.id ? 'bg-brand text-white' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <p.icono size={13} />{p.etiqueta}
          </button>
        ))}
      </div>
      {pestana === 'clases' ? <Horarios /> : <SemanaEvaluaciones />}
    </div>
  );
}
