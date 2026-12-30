import { DIAS } from '../../services/horarios';
import { fechasDeLaSemana } from '../../services/semanaEvaluaciones';
import { fechaCorta } from '../../utils/formato';

// Semana de evaluaciones de solo lectura: el orden de cada día, sin horas.
// `bloques`: [{ id_asignatura, asignatura, dia_semana, orden, color }], ya ordenados.
export default function TablaSemanaEvaluaciones({ lunes, bloques }) {
  const fechas = fechasDeLaSemana(lunes);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-5 print:grid-cols-5">
      {DIAS.map((dia) => {
        const delDia = bloques.filter((b) => b.dia_semana === dia);
        return (
          <div key={dia} className="min-w-0">
            <p className="font-display text-xs font-semibold text-white">{dia}</p>
            <p className="mb-2 text-[10px] text-gray-500">{fechaCorta(fechas[dia])}</p>
            {delDia.length === 0 && <p className="text-[11px] text-gray-500">Sin evaluaciones</p>}
            <ol className="space-y-1.5">
              {delDia.map((b) => (
                <li
                  key={b.id_asignatura}
                  className="flex items-start gap-1.5 rounded-lg border border-l-2 border-line bg-base px-2 py-1.5 text-[11px]"
                  style={{ borderLeftColor: b.color }}
                >
                  <span className="font-semibold text-gray-500">{`${b.orden}.`}</span>
                  <span className="min-w-0 font-semibold break-words text-white">{b.asignatura}</span>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}
