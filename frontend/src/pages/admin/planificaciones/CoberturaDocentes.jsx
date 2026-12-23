import { CheckCircle } from 'lucide-react';
import Pill from '../../../components/ui/Pill';
import ThOrden from '../../../components/ui/ThOrden';
import useOrden from '../../../hooks/useOrden';
import { fechaCorta } from '../../../utils/formato';
import { nombreEntrega } from '../../../utils/planificaciones';

function tituloEntrega(e) {
  return `${nombreEntrega(e.entrega)} (${fechaCorta(e.inicio)} — ${fechaCorta(e.fin)})`;
}

function estadoPendiente(entrega, actual) {
  if (entrega === actual) return { texto: 'Pendiente', color: '#F59E0B' };
  if (entrega < actual) return { texto: 'No entregada', color: '#EF4444' };
  return { texto: 'Aún no corresponde', color: '#6b7280' };
}

function TablaNivel({ nivel }) {
  const tabla = useOrden();
  const filas = tabla.ordenar(nivel.docentes, {
    Docente: (d) => d.nombre,
    ...Object.fromEntries(nivel.entregas.map((e) => [tituloEntrega(e), (d) => d.entregas[e.entrega].fecha])),
    'Documentos subidos': (d) => d.documentos,
  });

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card">
      <p className="border-b border-line px-4 py-3 font-display text-xs font-semibold text-white">
        {`${nivel.nombre} · ${nivel.entregas.length} entrega(s)`}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-line bg-base">
              {['Docente', ...nivel.entregas.map(tituloEntrega), 'Documentos subidos'].map((h) => (
                <ThOrden
                  key={h}
                  columna={h}
                  tabla={tabla}
                  className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400"
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((d) => (
              <tr key={d.id} className="border-b border-line transition-colors last:border-b-0 hover:bg-line/40">
                <td className="px-4 py-3 font-display font-semibold whitespace-nowrap text-white">{d.nombre}</td>
                {nivel.entregas.map(({ entrega }) => {
                  const { entregada, documentos, fecha } = d.entregas[entrega];
                  const pendiente = estadoPendiente(entrega, nivel.entregaActual);
                  return (
                    <td key={entrega} className="px-4 py-3">
                      {entregada ? (
                        <>
                          <Pill color="#10B981" icono={CheckCircle}>Entregada</Pill>
                          <p className="mt-1 text-[10px] text-gray-500">{`${fechaCorta(fecha)} · ${documentos} documento(s)`}</p>
                        </>
                      ) : <Pill color={pendiente.color}>{pendiente.texto}</Pill>}
                    </td>
                  );
                })}
                <td className="px-4 py-3 text-gray-300">{d.documentos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Entregas cubiertas por cada docente: una tabla por nivel, porque cada nivel tiene su número de entregas.
export default function CoberturaDocentes({ niveles }) {
  const conDocentes = niveles.filter((n) => n.docentes.length > 0);
  if (conDocentes.length === 0) {
    return (
      <p className="rounded-xl border border-line bg-card px-4 py-14 text-center text-sm text-gray-500">
        No hay docentes con clases para los filtros elegidos.
      </p>
    );
  }
  // La clave incluye el número de entregas para reiniciar el orden si cambian las columnas.
  return conDocentes.map((n) => <TablaNivel key={`${n.id}-${n.entregas.length}`} nivel={n} />);
}
