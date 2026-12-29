import { useState } from 'react';
import { CalendarRange, Pencil } from 'lucide-react';
import Boton from '../../../components/ui/Boton';
import Field from '../../../components/ui/Field';
import ModalFormulario from '../../../components/ui/ModalFormulario';
import { guardarRangosEntregas } from '../../../services/portalDocente';
import { fechaCorta, nombreCiclo } from '../../../utils/formato';
import {
  MAXIMO_ENTREGAS, NIVELES, entregaDeFecha, entregasDe, nombreEntrega, repartirCiclo,
} from '../../../utils/planificaciones';

const CANTIDADES = Array.from({ length: MAXIMO_ENTREGAS }, (_, i) => i + 1);

function EditorEntregas({
  ciclo, nivel, entregas, onGuardado, onClose,
}) {
  const [form, setForm] = useState(entregas.map(({ inicio, fin }) => ({ inicio, fin })));
  const minimo = String(ciclo.fecha_inicio).slice(0, 10);
  const maximo = String(ciclo.fecha_fin).slice(0, 10);
  const cambiar = (indice, campo) => (e) => setForm(form
    .map((r, i) => (i === indice ? { ...r, [campo]: e.target.value } : r)));

  // Al cambiar el número se reparten las fechas; al volver al número guardado se recuperan las guardadas.
  function cambiarCantidad(e) {
    const cantidad = Number(e.target.value);
    setForm(cantidad === entregas.length
      ? entregas.map(({ inicio, fin }) => ({ inicio, fin })) : repartirCiclo(ciclo, cantidad));
  }

  function validar() {
    for (let i = 0; i < form.length; i += 1) {
      const { inicio, fin } = form[i];
      const nombre = nombreEntrega(i + 1);
      if (!inicio || !fin) return `Complete las fechas de la ${nombre}.`;
      if (fin < inicio) return `En la ${nombre} la fecha final es anterior a la inicial.`;
      if (inicio < minimo || fin > maximo) {
        return `La ${nombre} debe quedar dentro del ciclo (${fechaCorta(minimo)} a ${fechaCorta(maximo)}).`;
      }
      if (i > 0 && inicio <= form[i - 1].fin) {
        return `La ${nombreEntrega(i)} debe terminar antes de que empiece la ${i + 1}.ª.`;
      }
    }
    return '';
  }

  return (
    <ModalFormulario
      titulo={`Entregas de ${nivel.nombre} · ${nombreCiclo(ciclo)}`}
      subtitulo="Cuántas planificaciones se entregan y en qué fechas. Las ya subidas toman las nuevas fechas."
      textoGuardar="Guardar entregas"
      validar={validar}
      onGuardar={async () => {
        const fechas = form.map((r) => ({ fecha_inicio: r.inicio, fecha_fin: r.fin }));
        await guardarRangosEntregas(ciclo.id, nivel.id, fechas);
        await onGuardado(`Entregas de ${nivel.nombre} actualizadas.`);
      }}
      onClose={onClose}
    >
      <Field id="cantidad-entregas" etiqueta="Número de entregas">
        <select id="cantidad-entregas" className="input-field" value={form.length} onChange={cambiarCantidad}>
          {CANTIDADES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <p className="mt-1.5 text-[10px] text-gray-500">
          Al cambiar el número, el ciclo se reparte en partes iguales; luego puede ajustar las fechas.
        </p>
      </Field>
      {form.map((r, i) => {
        const numero = i + 1;
        return (
          <div key={numero} className="rounded-lg border border-line bg-base p-3">
            <p className="mb-2 flex items-center gap-1.5 font-display text-xs font-semibold text-white">
              <CalendarRange size={12} className="text-brand-soft" />{nombreEntrega(numero)}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field id={`entrega-${numero}-inicio`} etiqueta="Desde">
                <input
                  id={`entrega-${numero}-inicio`}
                  type="date"
                  className="input-field"
                  min={minimo}
                  max={maximo}
                  value={r.inicio}
                  onChange={cambiar(i, 'inicio')}
                />
              </Field>
              <Field id={`entrega-${numero}-fin`} etiqueta="Hasta">
                <input
                  id={`entrega-${numero}-fin`}
                  type="date"
                  className="input-field"
                  min={r.inicio || minimo}
                  max={maximo}
                  value={r.fin}
                  onChange={cambiar(i, 'fin')}
                />
              </Field>
            </div>
          </div>
        );
      })}
      <p className="text-[11px] text-gray-500">{`Ciclo: ${fechaCorta(minimo)} — ${fechaCorta(maximo)}.`}</p>
    </ModalFormulario>
  );
}

// Número y fechas de las entregas del ciclo elegido, editables por nivel.
export default function FechasEntregas({
  ciclo, rangos, hoy, onCambio,
}) {
  const [editando, setEditando] = useState(null);
  if (!ciclo) return null;

  return (
    <div className="divide-y divide-line rounded-xl border border-line bg-card px-4">
      {NIVELES.map((nivel) => {
        const entregas = entregasDe(ciclo, nivel.id, rangos);
        const actual = entregaDeFecha(entregas, hoy);
        return (
          <div key={nivel.id} className="flex flex-wrap items-center gap-3 py-4">
            <div className="flex w-full items-center gap-2 sm:w-52">
              <CalendarRange size={15} className="flex-shrink-0 text-brand-soft" />
              <div>
                <p className="font-display text-xs font-semibold text-white">{`${nivel.nombre} · ${entregas.length} entrega(s)`}</p>
                <p className="text-[10px] text-gray-500">
                  {`${nombreCiclo(ciclo)} · ${entregas[0]?.personalizada ? 'definidas por la administración' : 'valores iniciales'}`}
                </p>
              </div>
            </div>
            <div className="flex w-full min-w-0 flex-wrap gap-2 sm:w-auto sm:flex-1">
              {entregas.map((e) => (
                <span
                  key={e.entrega}
                  className={`rounded-lg border px-3 py-1.5 text-[11px] ${e.entrega === actual ? 'border-brand/50 bg-brand/10 text-white' : 'border-line text-gray-300'}`}
                >
                  <span className="font-semibold">{nombreEntrega(e.entrega)}</span>
                  {` · ${fechaCorta(e.inicio)} — ${fechaCorta(e.fin)}`}
                  {e.entrega === actual && <span className="ml-1 text-brand-soft">(actual)</span>}
                </span>
              ))}
            </div>
            <Boton onClick={() => setEditando({ nivel, entregas })} className="ml-auto"><Pencil size={12} />Editar entregas</Boton>
          </div>
        );
      })}
      {editando && (
        <EditorEntregas
          ciclo={ciclo}
          nivel={editando.nivel}
          entregas={editando.entregas}
          onClose={() => setEditando(null)}
          onGuardado={async (mensaje) => { setEditando(null); await onCambio(mensaje); }}
        />
      )}
    </div>
  );
}
