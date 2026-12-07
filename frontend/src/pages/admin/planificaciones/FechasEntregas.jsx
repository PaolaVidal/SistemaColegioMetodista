import { useState } from 'react';
import { CalendarRange, Pencil, RotateCcw } from 'lucide-react';
import Boton from '../../../components/ui/Boton';
import Field from '../../../components/ui/Field';
import ModalFormulario from '../../../components/ui/ModalFormulario';
import { guardarRangosEntregas, restablecerRangosEntregas } from '../../../services/portalDocente';
import { fechaCorta, nombreCiclo } from '../../../utils/formato';
import { ENTREGAS, nombreEntrega, rangoEntrega } from '../../../utils/planificaciones';

function EditorFechas({
  ciclo, rangos, onGuardado, onClose,
}) {
  const inicial = Object.fromEntries(ENTREGAS.map((e) => [e, rangoEntrega(ciclo, e, rangos)]));
  const [form, setForm] = useState(inicial);
  const minimo = String(ciclo.fecha_inicio).slice(0, 10);
  const maximo = String(ciclo.fecha_fin).slice(0, 10);
  const cambiar = (entrega, campo) => (e) => setForm({
    ...form, [entrega]: { ...form[entrega], [campo]: e.target.value },
  });

  function validar() {
    const faltante = ENTREGAS.find((e) => !form[e].inicio || !form[e].fin);
    if (faltante) return `Complete las fechas de la ${nombreEntrega(faltante)}.`;
    const invertida = ENTREGAS.find((e) => form[e].fin < form[e].inicio);
    if (invertida) return `En la ${nombreEntrega(invertida)} la fecha final es anterior a la inicial.`;
    const fuera = ENTREGAS.find((e) => form[e].inicio < minimo || form[e].fin > maximo);
    if (fuera) return `La ${nombreEntrega(fuera)} debe quedar dentro del ciclo (${fechaCorta(minimo)} a ${fechaCorta(maximo)}).`;
    if (form[1].fin >= form[2].inicio) return 'La 1.ª entrega debe terminar antes de que empiece la 2.ª.';
    return '';
  }

  return (
    <ModalFormulario
      titulo={`Fechas de las entregas · ${nombreCiclo(ciclo)}`}
      subtitulo="Rango que cubre cada entrega de planificaciones. Las ya subidas toman las nuevas fechas."
      textoGuardar="Guardar fechas"
      validar={validar}
      onGuardar={async () => {
        await guardarRangosEntregas(ciclo.id, ENTREGAS.map((e) => ({
          entrega: e, fecha_inicio: form[e].inicio, fecha_fin: form[e].fin,
        })));
        await onGuardado('Fechas de las entregas actualizadas.');
      }}
      onClose={onClose}
    >
      {ENTREGAS.map((e) => (
        <div key={e} className="rounded-lg border border-line bg-base p-3">
          <p className="mb-2 flex items-center gap-1.5 font-display text-xs font-semibold text-white">
            <CalendarRange size={12} className="text-brand-soft" />{nombreEntrega(e)}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field id={`entrega-${e}-inicio`} etiqueta="Desde">
              <input
                id={`entrega-${e}-inicio`}
                type="date"
                className="input-field"
                min={minimo}
                max={maximo}
                value={form[e].inicio}
                onChange={cambiar(e, 'inicio')}
              />
            </Field>
            <Field id={`entrega-${e}-fin`} etiqueta="Hasta">
              <input
                id={`entrega-${e}-fin`}
                type="date"
                className="input-field"
                min={form[e].inicio || minimo}
                max={maximo}
                value={form[e].fin}
                onChange={cambiar(e, 'fin')}
              />
            </Field>
          </div>
        </div>
      ))}
      <p className="text-[11px] text-gray-500">{`Ciclo: ${fechaCorta(minimo)} — ${fechaCorta(maximo)}.`}</p>
    </ModalFormulario>
  );
}

// Resumen editable de las fechas de las dos entregas del ciclo elegido.
export default function FechasEntregas({
  ciclo, rangos, entregaActual, onCambio, onError,
}) {
  const [editando, setEditando] = useState(false);
  const [restableciendo, setRestableciendo] = useState(false);
  if (!ciclo) return null;
  const personalizadas = ENTREGAS.some((e) => rangoEntrega(ciclo, e, rangos)?.personalizada);

  async function restablecer() {
    setRestableciendo(true);
    try {
      await restablecerRangosEntregas(ciclo.id);
      await onCambio('Las entregas vuelven a cubrir cada mitad del ciclo.');
    } catch (e) {
      onError(e);
    } finally {
      setRestableciendo(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-4">
      <div className="flex items-center gap-2">
        <CalendarRange size={15} className="text-brand-soft" />
        <div>
          <p className="font-display text-xs font-semibold text-white">{`Fechas de las entregas · ${nombreCiclo(ciclo)}`}</p>
          <p className="text-[10px] text-gray-500">
            {personalizadas ? 'Definidas por la administración' : 'Por defecto: cada entrega cubre la mitad del ciclo'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {ENTREGAS.map((e) => {
          const r = rangoEntrega(ciclo, e, rangos);
          return (
            <span
              key={e}
              className={`rounded-lg border px-3 py-1.5 text-[11px] ${e === entregaActual ? 'border-brand/50 bg-brand/10 text-white' : 'border-line text-gray-300'}`}
            >
              <span className="font-semibold">{nombreEntrega(e)}</span>
              {` · ${fechaCorta(r.inicio)} — ${fechaCorta(r.fin)}`}
              {e === entregaActual && <span className="ml-1 text-brand-soft">(actual)</span>}
            </span>
          );
        })}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {personalizadas && (
          <Boton variante="secundario" onClick={restablecer} deshabilitado={restableciendo}>
            <RotateCcw size={12} />Usar mitades del ciclo
          </Boton>
        )}
        <Boton onClick={() => setEditando(true)}><Pencil size={12} />Editar fechas</Boton>
      </div>
      {editando && (
        <EditorFechas
          ciclo={ciclo}
          rangos={rangos}
          onClose={() => setEditando(false)}
          onGuardado={async (mensaje) => { setEditando(false); await onCambio(mensaje); }}
        />
      )}
    </div>
  );
}
