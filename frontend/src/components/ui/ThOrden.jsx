import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

const ARIA = { asc: 'ascending', desc: 'descending' };
const ICONOS = { asc: ArrowUp, desc: ArrowDown };
const SIN_ORDEN = ['', 'Acciones'];

// Título de columna que ordena la tabla al pulsarlo. `tabla` viene de useOrden; `columna` identifica el campo.
export default function ThOrden({
  columna, tabla, className, title, fija = false, children = columna,
}) {
  if (fija || SIN_ORDEN.includes(columna)) return <th className={className} title={title}>{children}</th>;
  const direccion = tabla.orden?.columna === columna ? tabla.orden.direccion : null;
  const Icono = ICONOS[direccion] || ArrowUpDown;
  return (
    <th className={className} title={title} aria-sort={ARIA[direccion] || 'none'}>
      <button
        type="button"
        onClick={() => tabla.alternar(columna)}
        title={title || 'Pulse para ordenar'}
        className={`group/orden inline-flex items-center gap-1 text-[length:inherit] tracking-[inherit] transition-colors
          [font-weight:inherit] [text-align:inherit] [text-transform:inherit] hover:text-white ${direccion ? 'text-brand-soft' : ''}`}
      >
        <span>{children}</span>
        <Icono
          size={11}
          aria-hidden="true"
          className={`flex-shrink-0 transition-opacity print:hidden ${direccion ? '' : 'opacity-30 group-hover/orden:opacity-80'}`}
        />
      </button>
    </th>
  );
}
