import { useEffect, useState } from 'react';
import Alerta from '../../../components/ui/Alerta';
import Cargando from '../../../components/ui/Cargando';
import Modal from '../../../components/ui/Modal';
import { mensajeError } from '../../../services/api';
import { cargarPagosEliminados } from '../../../services/pagos';
import { dinero, fechaCorta } from '../../../utils/formato';

const COLUMNAS = ['Comprobante', 'Estudiante', 'Pago', 'Monto', 'Eliminado', 'Motivo'];

function fechaHora(valor) {
  return new Date(valor).toLocaleString('es-SV', { dateStyle: 'medium', timeStyle: 'short' });
}

// Historial de solo lectura: qué pagos se eliminaron, quién lo hizo y cuándo.
export default function PagosEliminadosModal({ onClose }) {
  const [pagos, setPagos] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    cargarPagosEliminados().then(setPagos)
      .catch((e) => setError(mensajeError(e, 'No se pudo cargar el historial.')));
  }, []);

  return (
    <Modal
      titulo="Pagos eliminados"
      subtitulo="Historial de solo consulta: no se puede modificar ni borrar"
      ancho="max-w-5xl"
      onClose={onClose}
    >
      <Alerta>{error}</Alerta>
      {!pagos && !error && <Cargando texto="Cargando historial..." />}
      {pagos?.length === 0 && <p className="py-10 text-center text-sm text-gray-500">No se ha eliminado ningún pago.</p>}
      {pagos?.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-card">
                {COLUMNAS.map((c) => (
                  <th key={c} className="px-4 py-3 text-left font-display font-semibold text-gray-400">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pagos.map((p) => (
                <tr key={p.id} className="border-b border-line align-top last:border-0">
                  <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap text-gray-300">{p.numero_comprobante}</td>
                  <td className="px-4 py-3">
                    <p className="font-display font-semibold text-white">{p.estudiante}</p>
                    <p className="font-mono text-[10px] text-gray-500">{p.codigo_nie}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-300">
                    <p>{p.cuenta}</p>
                    <p className="text-[10px] text-gray-500">{`${fechaCorta(p.fecha_pago)} · lo registró ${p.registrado_por || '—'}`}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold text-white">{dinero(p.monto_pago)}</td>
                  <td className="px-4 py-3 text-gray-300">
                    <p className="font-semibold">{p.eliminado_por}</p>
                    <p className="text-[10px] text-gray-500">{fechaHora(p.eliminado_en)}</p>
                  </td>
                  <td className="max-w-56 px-4 py-3 break-words text-gray-400">{p.motivo || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
