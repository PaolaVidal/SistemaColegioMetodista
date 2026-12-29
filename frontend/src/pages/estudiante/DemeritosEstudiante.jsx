import { useState } from 'react';
import {
  Ban, CalendarClock, ShieldAlert, ShieldCheck,
} from 'lucide-react';
import { ListaDemeritos } from '../../components/demeritos/HistorialDemeritos';
import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import StatCard from '../../components/ui/StatCard';
import { fechaDeInstante, nombreCompleto } from '../../utils/formato';
import { usePortalEstudiante } from './comunes';
import { useHijo } from './contextoHijo';

const FILTROS = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'vigentes', etiqueta: 'Vigentes' },
  { valor: 'anulados', etiqueta: 'Anulados' },
];

// Historial de deméritos del estudiante (solo lectura): vigentes y anulados. Los anulados siguen visibles
// como historial, pero no cuentan. La misma página sirve al encargado para el hijo elegido.
export default function DemeritosEstudiante() {
  const { datos, error } = usePortalEstudiante();
  const esEncargado = Boolean(useHijo());
  const [filtro, setFiltro] = useState('todos');

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando deméritos..." />;
  const { demeritos } = datos;
  const vigentes = demeritos.filter((d) => d.estado);
  const anulados = demeritos.length - vigentes.length;
  const visibles = demeritos.filter((d) => filtro === 'todos' || (filtro === 'vigentes') === d.estado);
  const quien = esEncargado ? nombreCompleto(datos.estudiante) : 'Usted';
  const vacio = {
    todos: `${quien} no tiene deméritos registrados. ¡Siga así!`,
    vigentes: 'No hay deméritos vigentes.',
    anulados: 'No hay deméritos anulados.',
  }[filtro];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          icono={vigentes.length ? ShieldAlert : ShieldCheck}
          etiqueta="Deméritos vigentes"
          valor={vigentes.length}
          color={vigentes.length ? '#F25555' : '#10B981'}
        />
        <StatCard icono={Ban} etiqueta="Anulados" valor={anulados} color="#9CA3AF" />
        <StatCard
          icono={CalendarClock}
          etiqueta="Último vigente"
          valor={vigentes[0] ? fechaDeInstante(vigentes[0].fecha) : '—'}
          color="#e58fa8"
        />
      </div>

      <div className="rounded-xl border border-line bg-card p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="mb-1 font-display text-sm font-bold text-white">Historial de conducta</p>
            <p className="text-[11px] text-gray-500">
              {esEncargado
                ? 'Faltas de conducta registradas por los docentes o la administración. Los anulados se conservan como historial y no cuentan.'
                : 'Faltas de conducta registradas por sus docentes o la administración. Los anulados no cuentan.'}
            </p>
          </div>
          <div className="flex rounded-lg border border-line bg-base p-0.5" role="group" aria-label="Filtrar deméritos">
            {FILTROS.map((f) => (
              <button
                key={f.valor}
                type="button"
                aria-pressed={filtro === f.valor}
                onClick={() => setFiltro(f.valor)}
                className={`rounded-md px-3 py-1 text-[11px] font-medium transition-colors
                  ${filtro === f.valor ? 'bg-brand text-white' : 'text-gray-400 hover:text-white'}`}
              >
                {f.etiqueta}
              </button>
            ))}
          </div>
        </div>
        <ListaDemeritos demeritos={visibles} vacio={vacio} />
      </div>
    </div>
  );
}
