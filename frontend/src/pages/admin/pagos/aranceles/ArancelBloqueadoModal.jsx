import { Receipt } from 'lucide-react';
import Boton from '../../../../components/ui/Boton';
import Modal from '../../../../components/ui/Modal';

// Explica por qué no se puede eliminar un arancel con pagos y lleva a esos pagos por si alguno fue un error.
export default function ArancelBloqueadoModal({ arancel, onClose, onVerPagos }) {
  const varios = arancel.pagos !== 1;

  return (
    <Modal
      titulo="No se puede eliminar el arancel"
      subtitulo={arancel.nombre_concepto}
      ancho="max-w-md"
      onClose={onClose}
      pie={(
        <>
          <Boton variante="secundario" onClick={onClose}>Entendido</Boton>
          <Boton onClick={onVerPagos}><Receipt size={14} />{varios ? 'Ver los pagos' : 'Ver el pago'}</Boton>
        </>
      )}
    >
      <p className="text-sm text-gray-300">
        {`Este arancel ya tiene ${arancel.pagos} ${varios ? 'pagos registrados' : 'pago registrado'}. `}
        Eliminarlo borraría el historial de cobros de los estudiantes, por eso el sistema no lo permite.
      </p>
      <p className="rounded-lg border border-line bg-card px-3 py-2 text-xs text-gray-400">
        <strong className="text-gray-200">{varios ? '¿Se registraron por error? ' : '¿Se registró por error? '}</strong>
        {varios ? 'Ábralos y elimínelos; después podrá eliminar el arancel.' : 'Ábralo y elimínelo; después podrá eliminar el arancel.'}
      </p>
      {arancel.activo && (
        <p className="text-xs text-gray-500">Si solo quiere dejar de cobrarlo, use «Desactivar»: conserva los pagos recibidos.</p>
      )}
    </Modal>
  );
}
