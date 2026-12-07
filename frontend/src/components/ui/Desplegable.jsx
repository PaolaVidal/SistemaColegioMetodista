import {
  useCallback, useEffect, useId, useLayoutEffect, useRef, useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

const ALTO_LISTA = 300;
const MINIMO_PARA_BUSCAR = 9;

function normalizar(texto) {
  return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Posición fija junto al botón: abre hacia arriba si no cabe debajo y se alinea a la derecha si se sale.
function calcularPosicion(boton) {
  const r = boton.getBoundingClientRect();
  const abajo = window.innerHeight - r.bottom;
  const arriba = abajo < ALTO_LISTA && r.top > abajo;
  const ancho = Math.max(r.width, 200);
  const vertical = arriba ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 };
  // En la mitad derecha de la pantalla la lista crece hacia la izquierda, alineada al borde del botón.
  if (r.left + r.width / 2 > window.innerWidth / 2) {
    return { right: Math.max(8, window.innerWidth - r.right), minWidth: ancho, ...vertical };
  }
  return { left: Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8)), minWidth: ancho, ...vertical };
}

// Lista desplegable con el estilo del sistema (reemplaza al <select> nativo en los filtros).
// `opciones`: [{ valor, texto, grupo?, resumen? }] (`resumen` es el texto del botón al estar elegida).
// La opción vacía ('') usa `etiqueta` y significa "todos"; con `sinVacio` no se ofrece.
export default function Desplegable({
  id, etiqueta, icono: Icono, valor, onChange, opciones, completo = false, sinVacio = false,
}) {
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const [busqueda, setBusqueda] = useState('');
  const [posicion, setPosicion] = useState(null);
  const boton = useRef(null);
  const lista = useRef(null);
  const buscador = useRef(null);
  const idLista = useId();

  const todas = sinVacio ? opciones : [{ valor: '', texto: etiqueta }, ...opciones];
  const termino = normalizar(busqueda.trim());
  const visibles = termino ? todas.filter((o) => normalizar(`${o.texto} ${o.grupo || ''}`).includes(termino)) : todas;
  const seleccionada = todas.find((o) => String(o.valor) === String(valor));
  const conBuscador = opciones.length >= MINIMO_PARA_BUSCAR;
  const filtroActivo = valor !== '' && valor !== undefined && !sinVacio;

  const cerrar = useCallback((devolverFoco = false) => {
    setAbierto(false);
    setBusqueda('');
    if (devolverFoco) boton.current?.focus();
  }, []);

  function abrir() {
    setPosicion(calcularPosicion(boton.current));
    setActivo(Math.max(0, todas.findIndex((o) => String(o.valor) === String(valor))));
    setAbierto(true);
  }

  function elegir(opcion) {
    onChange(String(opcion.valor));
    cerrar(true);
  }

  // Cierra al hacer clic fuera; se reposiciona al desplazar o redimensionar.
  useEffect(() => {
    if (!abierto) return undefined;
    function fuera(e) {
      if (!boton.current?.contains(e.target) && !lista.current?.contains(e.target)) cerrar();
    }
    function reubicar(e) {
      if (lista.current?.contains(e.target)) return;
      if (boton.current) setPosicion(calcularPosicion(boton.current));
    }
    document.addEventListener('mousedown', fuera);
    window.addEventListener('resize', reubicar);
    window.addEventListener('scroll', reubicar, true);
    return () => {
      document.removeEventListener('mousedown', fuera);
      window.removeEventListener('resize', reubicar);
      window.removeEventListener('scroll', reubicar, true);
    };
  }, [abierto, cerrar]);

  useLayoutEffect(() => {
    if (!abierto) return;
    if (conBuscador) buscador.current?.focus();
    else lista.current?.focus();
  }, [abierto, conBuscador]);

  useEffect(() => {
    lista.current?.querySelector(`[data-indice="${activo}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activo, abierto]);

  function teclaBoton(e) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      abrir();
    }
  }

  function teclaLista(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActivo((i) => Math.min(visibles.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActivo((i) => Math.max(0, i - 1));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      setActivo(e.key === 'Home' ? 0 : visibles.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (visibles[activo]) elegir(visibles[activo]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cerrar(true);
    } else if (e.key === 'Tab') {
      cerrar();
    }
  }

  let grupoAnterior = null;

  return (
    <>
      <button
        ref={boton}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-label={`${etiqueta}: ${seleccionada?.resumen ?? seleccionada?.texto ?? etiqueta}`}
        onClick={() => (abierto ? cerrar() : abrir())}
        onKeyDown={teclaBoton}
        className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors
          ${completo ? 'min-w-64 flex-1' : 'flex-shrink-0'}
          ${abierto ? 'border-brand bg-base' : 'bg-base hover:border-brand/40'}
          ${filtroActivo && !abierto ? 'border-brand/40' : ''} ${!filtroActivo && !abierto ? 'border-line' : ''}`}
      >
        {Icono && <Icono size={12} className={`flex-shrink-0 ${filtroActivo ? 'text-brand-soft' : 'text-gray-500'}`} />}
        <span className={`truncate ${completo ? 'flex-1' : 'max-w-44'} ${filtroActivo ? 'text-white' : 'text-gray-300'}`}>
          {seleccionada?.resumen ?? seleccionada?.texto ?? etiqueta}
        </span>
        <ChevronDown size={12} className={`ml-0.5 flex-shrink-0 text-gray-500 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>

      {abierto && posicion && createPortal(
        <div
          className="fixed z-[60] flex flex-col overflow-hidden rounded-xl border border-line bg-card shadow-2xl shadow-black/60"
          style={{ ...posicion, maxHeight: ALTO_LISTA, maxWidth: 'min(24rem, calc(100vw - 16px))' }}
        >
          {conBuscador && (
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
              <Search size={12} className="flex-shrink-0 text-gray-500" />
              <input
                ref={buscador}
                value={busqueda}
                onChange={(e) => { setBusqueda(e.target.value); setActivo(0); }}
                onKeyDown={teclaLista}
                placeholder="Buscar..."
                aria-label={`Buscar en ${etiqueta}`}
                className="w-full bg-transparent text-xs text-white placeholder-gray-600 outline-none"
              />
            </div>
          )}
          <div
            ref={lista}
            id={idLista}
            role="listbox"
            tabIndex={-1}
            aria-label={etiqueta}
            onKeyDown={teclaLista}
            className="overflow-y-auto p-1 outline-none"
          >
            {visibles.length === 0 && <p className="px-3 py-4 text-center text-[11px] text-gray-500">Sin coincidencias</p>}
            {visibles.map((o, i) => {
              const elegida = String(o.valor) === String(valor);
              const encabezado = o.grupo && o.grupo !== grupoAnterior ? o.grupo : null;
              grupoAnterior = o.grupo || null;
              return (
                <div key={`${o.grupo || ''}-${o.valor}`}>
                  {encabezado && (
                    <p className="px-3 pt-2.5 pb-1 text-[10px] font-semibold tracking-wider text-gray-500 uppercase">{encabezado}</p>
                  )}
                  <div
                    role="option"
                    tabIndex={-1}
                    data-indice={i}
                    aria-selected={elegida}
                    onMouseEnter={() => setActivo(i)}
                    onClick={() => elegir(o)}
                    onKeyDown={teclaLista}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs transition-colors
                      ${i === activo ? 'bg-brand/15 text-white' : 'text-gray-300'}
                      ${elegida ? 'font-semibold text-brand-soft' : ''}`}
                  >
                    <span className="min-w-0 flex-1 truncate" title={o.texto}>{o.texto}</span>
                    {elegida && <Check size={13} className="flex-shrink-0 text-brand-soft" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
