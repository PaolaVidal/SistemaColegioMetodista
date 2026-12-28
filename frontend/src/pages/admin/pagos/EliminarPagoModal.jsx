import { useState } from 'react';
import Alerta from '../../../components/ui/Alerta';
import Boton from '../../../components/ui/Boton';
import Field from '../../../components/ui/Field';
import Modal from '../../../components/ui/Modal';
import { mensajeError } from '../../../services/api';
import { eliminarPago } from '../../../services/pagos';
import { dinero, nombreCompleto } from '../../../utils/formato';

// Confirma la eliminación de un pago erróneo. Queda copia en el historial de pagos eliminados.
export default function EliminarPagoModal({ pago, onClose, onEliminado }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [procesando, setProcesando] = useState(false);

  async function confirmar() {
    setError('');
    setProcesando(true);
    try {
      await eliminarPago(pago.id, motivo.trim());
      onEliminado(`Pago ${pago.numero_comprobante} eliminado; la cuota recuperó su saldo.`);
    } catch (e) {
      setError(mensajeError(e, 'No se pudo eliminar el pago.'));
      setProcesando(false);
    }
  }

  return (
    <Modal
      titulo="Eliminar pago"
      subtitulo={pago.numero_comprobante}
      ancho="max-w-md"
      onClose={onClose}
      pie={(
        <>
          <Boton variante="secundario" onClick={onClose} deshabilitado={procesando}>Cancelar</Boton>
          <Boton variante="peligro" onClick={confirmar} deshabilitado={procesando}>
            {procesando ? 'Eliminando...' : 'Eliminar pago'}
          </Boton>
        </>
      )}
    >
      <Alerta>{error}</Alerta>
      <p className="text-sm text-gray-300">
        {`¿Eliminar el pago de ${dinero(pago.monto_pago)}${pago.estudiante ? ` de ${nombreCompleto(pago.estudiante)}` : ''}? `}
        {`El monto volverá al saldo de «${pago.cuenta?.concepto || pago.concepto}». `}
        Hágalo solo si se registró por error: no se puede deshacer.
      </p>
      <Field id="pago-motivo" etiqueta="Motivo (opcional)">
        <input
          id="pago-motivo"
          className="input-field"
          maxLength={255}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ej: Se registró al estudiante equivocado"
        />
      </Field>
      <p className="text-[11px] text-gray-500">En el historial quedarán los datos del pago, su usuario, la fecha y el motivo.</p>
    </Modal>
  );
}
