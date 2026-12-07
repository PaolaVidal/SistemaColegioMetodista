import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Calendar } from 'lucide-react';
import Desplegable from '../../components/ui/Desplegable';
import SelectFiltro from '../../components/ui/SelectFiltro';
import { mensajeError } from '../../services/api';
import { iniciales, nombreCiclo } from '../../utils/formato';

// Ejecuta `cargar` al montar y expone `recargar` para después de guardar.
export function useCarga(cargar, mensaje) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');

  const recargar = useCallback(() => cargar()
    .then((d) => { setDatos(d); setError(''); })
    .catch((e) => setError(mensajeError(e, mensaje))), [cargar, mensaje]);

  useEffect(() => {
    let vigente = true;
    cargar()
      .then((d) => { if (vigente) setDatos(d); })
      .catch((e) => { if (vigente) setError(mensajeError(e, mensaje)); });
    return () => { vigente = false; };
  }, [cargar, mensaje]);

  return { datos, error, recargar };
}

export function SelectorCiclo({
  id, ciclos, valor, onChange,
}) {
  return (
    <SelectFiltro id={id} etiqueta="Todos los ciclos" icono={Calendar} valor={valor} onChange={onChange}>
      {ciclos.map((c) => <option key={c.id} value={c.id}>{`${nombreCiclo(c)}${c.activo ? ' (activo)' : ''}`}</option>)}
    </SelectFiltro>
  );
}

// Selector de clase (asignatura + grado + sección) agrupado por grado.
export function SelectorClase({
  id, clases, valor, onChange, vacio,
}) {
  // Sin `vacio` la clase es obligatoria: no se ofrece la opción "todas".
  const opciones = clases.map((c) => ({
    valor: String(c.id),
    texto: `${c.asignatura.nombre} — Sección ${c.seccion}`,
    resumen: `${c.asignatura.nombre} — ${c.grado} ${c.seccion}`,
    grupo: c.grado,
  }));
  return (
    <Desplegable
      id={id}
      etiqueta={vacio || 'Seleccione una clase...'}
      icono={BookOpen}
      valor={valor}
      onChange={onChange}
      opciones={opciones}
      sinVacio={!vacio}
      completo
    />
  );
}

export function Avatar({ persona, indice = 0, tamano = 'h-7 w-7 text-[10px]' }) {
  return (
    <div
      className={`flex flex-shrink-0 items-center justify-center rounded-full font-bold text-white ${tamano}
        ${indice % 2 === 0 ? 'bg-brand-dark' : 'bg-brand'}`}
    >
      {iniciales(persona?.nombres, persona?.apellidos)}
    </div>
  );
}

export function GradoSeccion({ grado, seccion }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="whitespace-nowrap text-gray-300">{grado}</span>
      <span className="bg-brand-gradient flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-[10px] font-bold text-white">
        {seccion}
      </span>
    </span>
  );
}

export function Vacio({ icono: Icono, titulo, detalle }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-14 text-center">
      <Icono size={36} className="mx-auto mb-3 text-gray-700" />
      <p className="text-sm text-gray-500">{titulo}</p>
      {detalle && <p className="mt-1 text-xs text-gray-600">{detalle}</p>}
    </div>
  );
}

// Clases del ciclo elegido ('' = todos los ciclos).
export function delCiclo(lista, idCiclo) {
  return idCiclo ? lista.filter((x) => String(x.idCiclo) === String(idCiclo)) : lista;
}
