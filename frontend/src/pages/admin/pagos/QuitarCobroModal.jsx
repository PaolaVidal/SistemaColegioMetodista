import { useState } from 'react';
import { Receipt } from 'lucide-react';
import Alerta from '../../../components/ui/Alerta';
import Boton from '../../../components/ui/Boton';
import Modal from '../../../components/ui/Modal';
import { mensajeError } from '../../../services/api';
import { quitarCobro } from '../../../services/pagos';
import { dinero, nombreCompleto } from '../../../utils/formato';

// Quita a un estudiante un cobro asignado por error. Si tiene pagos no se puede: primero hay que eliminarlos.
// `cuotas`: cobros sin pagos del mismo arancel para ese estudiante (más de uno en los mensuales).
export default function QuitarCobroModal({
  cuenta, cuotas, onClose, onQuitado, onVerPagos,
}) {
  const [todas, setTodas] = useState(false);
  const [error, setError] = useState('');
  const [procesando, setProcesando] = useState(false);
  const nombre = nombreCompleto(cuenta.estudiante);
  const conPagos = cuenta.abonado > 0;

  async function confirmar() {
    setError('');
    setProcesando(true);
    try {
      const { quitados } = await quitarCobro(cuenta.id, todas);
      onQuitado(quitados === 1
        ? `Se quitó el cobro «${cuenta.concepto}» a ${nombre}.` : `Se quitaron ${quitados} cobros a ${nombre}.`);
    } catch (e) {
      setError(mensajeError(e, 'No se pudo quitar el cobro.'));
      setProcesando(false);
    }
  }

  if (conPagos) {
    return (
      <Modal
        titulo="No se puede quitar el cobro"
        subtitulo={`${nombre} · ${cuenta.concepto}`}
        ancho="max-w-md"
        onClose={onClose}
        pie={(
          <>
            <Boton variante="secundario" onClick={onClose}>Entendido</Boton>
            <Boton onClick={onVerPagos}><Receipt size={14} />Ver los pagos</Boton>
          </>
        )}
      >
        <p className="text-sm text-gray-300">
          {`Este cobro ya tiene ${dinero(cuenta.abonado)} pagados y quitarlo borraría ese registro. `}
          Si el pago también fue un error, elimínelo primero; después podrá quitar el cobro.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      titulo="Quitar cobro"
      subtitulo={`${nombre} · ${cuenta.concepto}`}
      ancho="max-w-md"
      onClose={onClose}
      pie={(
        <>
          <Boton variante="secundario" onClick={onClose} deshabilitado={procesando}>Cancelar</Boton>
          <Boton variante="peligro" onClick={confirmar} deshabilitado={procesando}>
            {procesando ? 'Quitando...' : 'Quitar cobro'}
          </Boton>
        </>
      )}
    >
      <Alerta>{error}</Alerta>
      <p className="text-sm text-gray-300">
        {`¿Quitar a ${nombre} el cobro de ${dinero(cuenta.saldo)}? `}
        Hágalo solo si se le asignó por error: el cobro se elimina y ya no aparecerá en su estado de cuenta.
      </p>
      {cuotas.length > 1 && (
        <label htmlFor="quitar-todas" className="flex items-start gap-2 text-xs text-gray-300">
          <input
            id="quitar-todas"
            type="checkbox"
            className="mt-0.5 accent-[#c2416b]"
            checked={todas}
            onChange={(e) => setTodas(e.target.checked)}
          />
          {`Quitar también las demás cuotas sin pagar de este arancel (${cuotas.length} en total, por ${dinero(cuotas.reduce((s, c) => s + c.saldo, 0))}).`}
        </label>
      )}
      <p className="text-[11px] text-gray-500">A los demás estudiantes no les cambia nada. Si se equivoca, puede asignarle el arancel de nuevo.</p>
    </Modal>
  );
}
