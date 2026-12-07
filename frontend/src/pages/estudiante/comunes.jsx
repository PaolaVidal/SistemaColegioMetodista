import { useCallback, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Calendar, GraduationCap } from 'lucide-react';
import SelectFiltro from '../../components/ui/SelectFiltro';
import { cargarPortalEstudiante, datosDelCiclo } from '../../services/portalEstudiante';
import { nombreCiclo } from '../../utils/formato';
import { useCarga } from '../docente/comunes';
import { useHijo } from './contextoHijo';

export { Vacio } from '../docente/comunes';

// Las mismas páginas sirven al estudiante (/estudiante) y al encargado (/encargado).
export function useRutaBase() {
  const { pathname } = useLocation();
  return pathname.startsWith('/encargado') ? '/encargado' : '/estudiante';
}

// Carga el portal (propio o del hijo elegido) y expone el ciclo elegido (por defecto el activo).
export function usePortalEstudiante() {
  const idHijo = useHijo()?.idHijo;
  const cargar = useCallback(() => cargarPortalEstudiante(idHijo), [idHijo]);
  const { datos, error } = useCarga(cargar, 'No se pudo cargar la información del estudiante.');
  const [ciclo, setCiclo] = useState(null);
  const porDefecto = datos?.matriculas.find((m) => m.ciclo.activo) || datos?.matriculas[0];
  const idCiclo = ciclo ?? String(porDefecto?.id_ciclo || '');
  return {
    datos,
    error,
    idCiclo,
    setCiclo,
    delCiclo: datos ? datosDelCiclo(datos, idCiclo) : null,
  };
}

export function SelectorCicloEstudiante({
  id, matriculas, valor, onChange,
}) {
  if (matriculas.length < 2) return null;
  return (
    <SelectFiltro id={id} etiqueta="Ciclo" icono={Calendar} valor={valor} onChange={(v) => v && onChange(v)}>
      {matriculas.map((m) => (
        <option key={m.id_ciclo} value={m.id_ciclo}>{`${nombreCiclo(m.ciclo)} · ${m.grado} ${m.seccion}`}</option>
      ))}
    </SelectFiltro>
  );
}

// Aviso cuando el estudiante no tiene matrícula activa.
export function SinMatricula() {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-14 text-center">
      <GraduationCap size={36} className="mx-auto mb-3 text-gray-700" />
      <p className="text-sm text-gray-500">No hay una matrícula activa</p>
      <p className="mt-1 text-xs text-gray-600">Cuando secretaría registre la matrícula se verán aquí las clases y calificaciones.</p>
    </div>
  );
}
