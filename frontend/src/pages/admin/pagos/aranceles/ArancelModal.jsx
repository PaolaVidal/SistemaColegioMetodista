import { useState } from 'react';
import Alerta from '../../../../components/ui/Alerta';
import Boton from '../../../../components/ui/Boton';
import Field from '../../../../components/ui/Field';
import Modal from '../../../../components/ui/Modal';
import {
  TIPOS_COBRO, guardarArancel, mesesACobrar, vencimientoUnico,
} from '../../../../services/aranceles';
import { mensajeError } from '../../../../services/api';
import {
  claveTexto, dinero, fechaCorta, nombreCiclo,
} from '../../../../utils/formato';

function formularioDesde(arancel, cicloActivo) {
  return {
    id_ciclo: String(arancel?.id_ciclo || cicloActivo?.id || ''),
    nombre_concepto: arancel?.nombre_concepto?.trim() || '',
    tipo_cobro: arancel?.tipo_cobro || 'unico',
    monto_estandar: arancel ? String(Number(arancel.monto_estandar)) : '',
    dia_vencimiento_mes: String(arancel?.dia_vencimiento_mes || 10),
    fecha_vencimiento: String(arancel?.fecha_vencimiento || '').slice(0, 10),
    dias_plazo: arancel?.dias_plazo || 15, // No se edita: solo para mostrar cuándo vencería hoy
    reagendar_cobros: true,
    recargo_mora: arancel?.recargo_mora != null ? String(Number(arancel.recargo_mora)) : '0',
  };
}

// Crear o editar un arancel: concepto, monto, tipo de cobro, día de vencimiento y recargo por mora.
export default function ArancelModal({
  arancel, aranceles, ciclos, cicloActivo, onClose, onGuardado,
}) {
  const [form, setForm] = useState(() => formularioDesde(arancel, cicloActivo));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  function alEscribir(evento) {
    const {
      name, value, type, checked,
    } = evento.target;
    setForm((actual) => ({ ...actual, [name]: type === 'checkbox' ? checked : value }));
  }

  const ciclo = ciclos.find((c) => String(c.id) === form.id_ciclo);
  const cuotas = form.tipo_cobro === 'mensual' && ciclo ? mesesACobrar({ ...form, nombre_concepto: 'x' }, ciclo).length : 1;
  const monto = Number(form.monto_estandar) || 0;
  const unico = form.tipo_cobro === 'unico';
  // Cobros que ya existen con la fecha anterior: se pueden pasar a la nueva.
  const cobrosAMover = unico && arancel && form.fecha_vencimiento
    && form.fecha_vencimiento !== String(arancel.fecha_vencimiento || '').slice(0, 10) ? arancel.sinPagar : 0;
  // Un concepto no se repite en el mismo ciclo. Al editar se permite conservar el nombre y ciclo actuales.
  const clave = `${form.id_ciclo}|${claveTexto(form.nombre_concepto)}`;
  const claveActual = arancel && `${arancel.id_ciclo}|${claveTexto(arancel.nombre_concepto)}`;
  const repetido = clave !== claveActual
    && aranceles.find((a) => a.id !== arancel?.id && `${a.id_ciclo}|${claveTexto(a.nombre_concepto)}` === clave);
  const avisoRepetido = repetido
    ? `Ya existe el arancel «${repetido.nombre_concepto.trim()}» en ese ciclo. Edite el existente o use otro nombre.` : '';

  async function guardar() {
    const dia = Number(unico ? form.fecha_vencimiento.slice(8) : form.dia_vencimiento_mes);
    if (!form.id_ciclo || !form.nombre_concepto.trim()) {
      setError('Seleccione el ciclo y escriba el nombre del concepto.');
      return;
    }
    if (repetido) return;
    if (!(monto > 0)) {
      setError('El monto debe ser mayor que cero.');
      return;
    }
    if (unico && !form.fecha_vencimiento) {
      setError('Indique la fecha límite de pago.');
      return;
    }
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
      setError('El día de vencimiento debe estar entre 1 y 31.');
      return;
    }
    if (Number(form.recargo_mora) < 0) {
      setError('El recargo por mora no puede ser negativo.');
      return;
    }
    setError('');
    setGuardando(true);
    try {
      const guardado = await guardarArancel(arancel?.id, {
        id_ciclo: Number(form.id_ciclo),
        nombre_concepto: form.nombre_concepto.trim(),
        tipo_cobro: form.tipo_cobro,
        monto_estandar: monto,
        dia_vencimiento_mes: dia,
        ...(unico && { fecha_vencimiento: form.fecha_vencimiento }),
        ...(cobrosAMover > 0 && { reagendar_cobros: form.reagendar_cobros }),
        recargo_mora: Number(form.recargo_mora) || 0,
      });
      onGuardado(arancel ? 'Arancel actualizado.' : 'Arancel creado.', arancel ? null : { ...guardado, ciclo });
    } catch (e) {
      setError(mensajeError(e, 'No se pudo guardar el arancel.'));
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo={arancel ? 'Editar arancel' : 'Nuevo arancel'}
      subtitulo="Se cobra al matricular o con «Asignar» a quienes ya están matriculados"
      ancho="max-w-lg"
      onClose={onClose}
      pie={(
        <>
          <Boton variante="secundario" onClick={onClose} deshabilitado={guardando}>Cancelar</Boton>
          <Boton onClick={guardar} deshabilitado={guardando || Boolean(repetido)}>{guardando ? 'Guardando...' : 'Guardar arancel'}</Boton>
        </>
      )}
    >
      <Alerta>{avisoRepetido || error}</Alerta>
      <div className="grid grid-cols-2 gap-3">
        <Field id="ar-concepto" etiqueta="Nombre del concepto *" ancho={2}>
          <input
            id="ar-concepto"
            name="nombre_concepto"
            className="input-field"
            maxLength={30}
            value={form.nombre_concepto}
            onChange={alEscribir}
            placeholder="Ej: Mensualidad, Matrícula, Uniforme"
          />
        </Field>
        <Field id="ar-ciclo" etiqueta="Ciclo *">
          <select id="ar-ciclo" name="id_ciclo" className="input-field" value={form.id_ciclo} onChange={alEscribir}>
            {ciclos.map((c) => <option key={c.id} value={c.id}>{nombreCiclo(c)}</option>)}
          </select>
        </Field>
        <Field id="ar-tipo" etiqueta="Tipo de cobro *">
          <select id="ar-tipo" name="tipo_cobro" className="input-field" value={form.tipo_cobro} onChange={alEscribir}>
            {Object.entries(TIPOS_COBRO).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
          </select>
        </Field>
        <Field id="ar-monto" etiqueta="Monto (USD) *">
          <input id="ar-monto" name="monto_estandar" type="number" min="0" step="0.01" className="input-field" value={form.monto_estandar} onChange={alEscribir} />
        </Field>
        {unico ? (
          <Field id="ar-fecha" etiqueta="Fecha límite de pago *">
            <input id="ar-fecha" name="fecha_vencimiento" type="date" className="input-field" value={form.fecha_vencimiento} onChange={alEscribir} />
          </Field>
        ) : (
          <Field id="ar-dia" etiqueta="Día de vencimiento *">
            <input id="ar-dia" name="dia_vencimiento_mes" type="number" min="1" max="31" className="input-field" value={form.dia_vencimiento_mes} onChange={alEscribir} />
          </Field>
        )}
        <Field id="ar-mora" etiqueta="Recargo por mora (USD)" ancho={2}>
          <input id="ar-mora" name="recargo_mora" type="number" min="0" step="0.01" className="input-field" value={form.recargo_mora} onChange={alEscribir} />
        </Field>
      </div>
      {cobrosAMover > 0 && (
        <label htmlFor="ar-mover" className="flex items-start gap-2 text-xs text-gray-300">
          <input
            id="ar-mover"
            name="reagendar_cobros"
            type="checkbox"
            className="mt-0.5 accent-[#c2416b]"
            checked={form.reagendar_cobros}
            onChange={alEscribir}
          />
          {`Pasar también a la nueva fecha los ${cobrosAMover} cobro(s) sin pagar. Se les quita el recargo por mora hasta que venza.`}
        </label>
      )}
      <p className="rounded-lg border border-line bg-card px-3 py-2 text-[11px] text-gray-400">
        {form.tipo_cobro === 'mensual'
          ? `Se genera una cuota por mes, que vence el día ${form.dia_vencimiento_mes || '—'}. Para quien se matricule hoy: ${cuotas} cuota(s) de ${dinero(monto)}.`
          : `Se genera un solo cobro de ${dinero(monto)}. Para quien se matricule hoy vence el ${form.fecha_vencimiento ? fechaCorta(vencimientoUnico(form)) : '—'}.`}
        {' '}Si la cuota vence sin pagarse se le suma una vez el recargo por mora.
        {arancel && ' Las cuentas ya generadas conservan su monto; los descuentos se recalculan con su mismo porcentaje.'}
      </p>
    </Modal>
  );
}
