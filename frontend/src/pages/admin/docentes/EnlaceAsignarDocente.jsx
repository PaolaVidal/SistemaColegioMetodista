import { UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import BotonIcono from '../../../components/ui/BotonIcono';

// Acceso directo a Docentes → Asignaturas, donde se asigna una asignatura a un docente.
// Si se conocen, el docente, la sección o la asignatura llegan ya elegidos.
export default function EnlaceAsignarDocente({
  idDocente, idSeccion, idAsignatura, compacto = false, etiqueta = 'Asignar asignatura a docente', className = '',
}) {
  const navegar = useNavigate();
  const ir = () => navegar('/admin/docentes', { state: { asignar: { idDocente, idSeccion, idAsignatura } } });

  if (compacto) return <BotonIcono icono={UserPlus} etiqueta={etiqueta} color="#10B981" onClick={ir} />;
  return (
    <button
      type="button"
      onClick={ir}
      className={`flex w-fit items-center gap-1.5 rounded-lg border border-line px-3 py-2 font-display text-xs font-semibold text-gray-300
        transition-colors hover:border-brand/50 hover:text-brand-soft ${className}`}
    >
      <UserPlus size={13} />{etiqueta}
    </button>
  );
}
