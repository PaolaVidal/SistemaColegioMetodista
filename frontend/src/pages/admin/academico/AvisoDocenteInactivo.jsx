import { UserX } from 'lucide-react';

// Asignaciones cuyo docente fue desactivado: siguen a su nombre hasta que se reasignen a otro.
// `describir` recibe cada asignación y devuelve el texto que la identifica en esa pestaña.
// Solo se reasignan las del ciclo activo (`idCiclo`): las anteriores conservan a quien las impartió.
export default function AvisoDocenteInactivo({
  asignaciones, describir, idCiclo, onReasignar,
}) {
  const inactivas = asignaciones.filter((a) => a.docenteInactivo);
  if (inactivas.length === 0) return null;
  return (
    <div className="mt-3 rounded-lg border border-[#F59E0B40] bg-[#F59E0B12] px-3 py-2 text-[11px]">
      <p className="flex items-center gap-1.5 font-semibold text-[#F59E0B]">
        <UserX size={12} className="flex-shrink-0" />{`Con docente inactivo (${inactivas.length})`}
      </p>
      <ul className="mt-1 space-y-1 text-gray-300">
        {inactivas.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-2">
            <span>
              {describir(a)}
              <span className="text-gray-500">{` — ${a.docente}`}</span>
            </span>
            {a.id_ciclo === idCiclo && (
              <button
                type="button"
                onClick={() => onReasignar({ docente: { id: a.id_docente, nombre: a.docente }, idClase: a.id })}
                aria-label={`Reasignar ${a.asignatura}, sección ${a.seccion}`}
                className="flex-shrink-0 rounded-md border border-[#F59E0B60] px-2 py-0.5 font-semibold text-[#F59E0B]
                  transition-colors hover:bg-[#F59E0B25]"
              >
                Reasignar
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
