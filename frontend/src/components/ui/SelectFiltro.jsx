import { Children, isValidElement } from 'react';
import Desplegable from './Desplegable';

function texto(nodo) {
  return Children.toArray(nodo).map((n) => (typeof n === 'string' || typeof n === 'number' ? n : '')).join('');
}

// Convierte <option> y <optgroup> en opciones del desplegable, conservando el grupo.
export function opcionesDeHijos(children, grupo) {
  return Children.toArray(children).flatMap((hijo) => {
    if (!isValidElement(hijo)) return [];
    if (hijo.type === 'optgroup') return opcionesDeHijos(hijo.props.children, hijo.props.label);
    if (hijo.type !== 'option') return [];
    const etiqueta = texto(hijo.props.children);
    return [{ valor: String(hijo.props.value ?? etiqueta), texto: etiqueta, grupo }];
  });
}

// Selector compacto para las barras de filtros; la opción vacía muestra `etiqueta` y significa "todos".
// Recibe <option> como hijos (igual que un <select>) y los muestra en un desplegable con el estilo del sistema.
export default function SelectFiltro({
  id, etiqueta, icono, valor, onChange, children,
}) {
  return (
    <Desplegable
      id={id}
      etiqueta={etiqueta}
      icono={icono}
      valor={valor ?? ''}
      onChange={onChange}
      opciones={opcionesDeHijos(children)}
    />
  );
}
