import { useState } from 'react';
import Alerta from '../../../components/ui/Alerta';
import Boton from '../../../components/ui/Boton';
import Field from '../../../components/ui/Field';
import Modal from '../../../components/ui/Modal';
import { sumarDias } from '../../../services/aranceles';
import { mensajeError } from '../../../services/api';
import { reagendarCobro } from '../../../services/pagos';
import {
  dinero, fechaCorta, fechaIso, nombreCompleto,
} from '../../../utils/formato';

const DIAS_POR_DEFECTO = 15;

// Da más días para pagar un cobro pendiente o vencido y quita el recargo por mora ya sumado.
export default function ReagendarModal({ cuenta, onClose, onReagendado }) {
  const [dias, setDias] = useState(String(DIAS_POR_DEFECTO));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cantidad = Number(dias);
  const valido = Number.isInteger(cantidad) && cantidad >= 1 && cantidad <= 365;
  const vence = String(cuenta.fecha_vencimiento).slice(0, 10);
  const hoy = fechaIso(new Date());
  // Misma regla que el servidor: desde hoy si ya venció; si no, desde su fecha de vencimiento.
  const nueva = valido ? sumarDias(vence > hoy ? vence : hoy, cantidad) : null;
  const mora = Number(cuenta.monto_mora || 0);

  async function guardar() {
    if (!valido) {
      setError('Indique entre 1 y 365 días.');
      return;
    }
    setError('');
    setGuardando(true);
    try {
      const respuesta = await reagendarCobro(cuenta.id, cantidad);
      onReagendado(`Cobro de ${nombreCompleto(cuenta.estudiante)} reagendado: ahora vence el ${fechaCorta(respuesta.fecha_vencimiento)}.`);
    } catch (e) {
      setError(mensajeError(e, 'No se pudo reagendar el cobro.'));
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo="Reagendar cobro"
      subtitulo={`${nombreCompleto(cuenta.estudiante)} · ${cuenta.concepto}`}
      ancho="max-w-md"
      onClose={onClose}
      pie={(
        <>
          <Boton variante="secundario" onClick={onClose} deshabilitado={guardando}>Cancelar</Boton>
          <Boton onClick={guardar} deshabilitado={guardando}>{guardando ? 'Guardando...' : 'Reagendar'}</Boton>
        </>
      )}
    >
      <Alerta>{error}</Alerta>
      <Field id="reagendar-dias" etiqueta="Días de plazo *">
        <input
          id="reagendar-dias"
          type="number"
          min="1"
          max="365"
          className="input-field"
          value={dias}
          onChange={(e) => setDias(e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3 text-center">
        <div className="rounded-xl border border-line bg-card p-3">
          <p className="font-display text-sm font-bold text-gray-400">{fechaCorta(vence)}</p>
          <p className="mt-0.5 text-[10px] text-gray-500">{vence < hoy ? 'Venció' : 'Vence'}</p>
        </div>
        <div className="rounded-xl border border-line bg-card p-3">
          <p className="font-display text-sm font-bold text-[#10B981]">{nueva ? fechaCorta(nueva) : '—'}</p>
          <p className="mt-0.5 text-[10px] text-gray-500">Nueva fecha</p>
        </div>
      </div>
      <p className="text-xs text-gray-400">
        {mora > 0
          ? `Se quitará el recargo por mora de ${dinero(mora)}: el saldo pasará de ${dinero(cuenta.saldo)} a ${dinero(cuenta.saldo - mora)}. `
          : 'El recargo por mora se aplicará a partir de la nueva fecha. '}
        {mora > 0 && 'Si tampoco paga en la nueva fecha, el recargo se sumará otra vez.'}
      </p>
    </Modal>
  );
}
