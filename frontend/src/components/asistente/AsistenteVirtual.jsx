import {
  useEffect, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Bot, LoaderCircle, MessageSquareText, RotateCcw, SendHorizontal, Sparkles, X,
} from 'lucide-react';
import ThOrden from '../ui/ThOrden';
import useOrden from '../../hooks/useOrden';
import { claveCelda, valoresDeCeldas } from '../../utils/orden';
import { mensajeError } from '../../services/api';
import { SUGERENCIAS, estadoAsistente, preguntarAsistente } from '../../services/asistente';

// Mensajes previos que se envían como contexto (el modelo local es pequeño: poco historial responde más rápido).
const HISTORIAL_ENVIADO = 6;
const MAXIMO_CARACTERES = 500;

function claveHistorial(usuario) {
  return `asistente:${usuario?.id ?? 'anonimo'}`;
}

function leerHistorial(usuario) {
  try {
    return JSON.parse(sessionStorage.getItem(claveHistorial(usuario))) || [];
  } catch {
    return [];
  }
}

function TablaResultado({ resultado }) {
  const {
    titulo, columnas, filas, total,
  } = resultado;
  const tabla = useOrden();
  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-line bg-base">
      <p className="border-b border-line px-3 py-2 text-[11px] font-semibold text-gray-300">
        {titulo}
        <span className="ml-1 font-normal text-gray-500">
          {total > filas.length ? `(${filas.length} de ${total})` : `(${total})`}
        </span>
      </p>
      <div className="max-h-64 overflow-auto">
        <table className="w-full text-left text-[11px]">
          <thead className="sticky top-0 bg-panel">
            <tr>
              {columnas.map((c, i) => (
                <ThOrden
                  key={claveCelda(c, i)}
                  columna={claveCelda(c, i)}
                  tabla={tabla}
                  className="px-3 py-1.5 font-semibold whitespace-nowrap text-gray-500"
                >
                  {c}
                </ThOrden>
              ))}
            </tr>
          </thead>
          <tbody>
            {tabla.ordenar(filas, valoresDeCeldas(columnas)).map((fila, i) => (
              // Las filas no tienen id propio y solo muestran texto, así que el índice basta.
              // eslint-disable-next-line react/no-array-index-key
              <tr key={i} className="border-t border-line/60">
                {fila.map((celda, j) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <td key={j} className="px-3 py-1.5 whitespace-nowrap text-gray-300">{String(celda)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Mensaje({ mensaje, onNavegar }) {
  if (mensaje.rol === 'usuario') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm whitespace-pre-line text-white">
          {mensaje.contenido}
        </p>
      </div>
    );
  }
  return (
    <div className="flex gap-2">
      <div className="bg-brand-gradient mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full">
        <Bot size={14} className="text-white" />
      </div>
      <div className="min-w-0 flex-1">
        <p
          className={`inline-block max-w-full rounded-2xl rounded-tl-md px-3.5 py-2 text-sm whitespace-pre-line
            ${mensaje.error ? 'border border-red-500/30 bg-red-500/10 text-red-300' : 'bg-card text-gray-200'}`}
        >
          {mensaje.contenido}
        </p>
        {mensaje.enlaces?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {mensaje.enlaces.map((e) => (
              <Link
                key={e.ruta}
                to={e.ruta}
                onClick={onNavegar}
                className="flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand/10 px-3 py-1.5 font-display text-xs
                  font-semibold text-brand-soft transition-colors hover:bg-brand/20"
              >
                {`Ir a ${e.etiqueta}`}
                <ArrowRight size={12} />
              </Link>
            ))}
          </div>
        )}
        {mensaje.resultados?.map((r) => <TablaResultado key={r.titulo} resultado={r} />)}
      </div>
    </div>
  );
}

// Chat flotante del asistente virtual: consultas de solo lectura con la IA local del sistema.
export default function AsistenteVirtual({ usuario }) {
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState(() => leerHistorial(usuario));
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [estado, setEstado] = useState(null); // null = verificando
  const [sinLeer, setSinLeer] = useState(false); // llegó una respuesta con el chat cerrado
  const abiertoRef = useRef(false);
  const retomado = useRef(false);
  const fin = useRef(null);
  const entrada = useRef(null);

  useEffect(() => {
    sessionStorage.setItem(claveHistorial(usuario), JSON.stringify(mensajes.slice(-30)));
  }, [mensajes, usuario]);

  useEffect(() => {
    if (!abierto) return undefined;
    let vigente = true;
    let reintento = null;
    // Mientras el modelo no esté listo (p. ej. descargándose en el primer arranque) se vuelve a consultar.
    const verificar = () => estadoAsistente()
      .catch(() => ({ disponible: false }))
      .then((e) => {
        if (!vigente) return;
        setEstado(e);
        if (!e.disponible) reintento = setTimeout(verificar, 10000);
      });
    verificar();
    entrada.current?.focus();
    const alPresionar = (e) => { if (e.key === 'Escape') setAbierto(false); };
    window.addEventListener('keydown', alPresionar);
    return () => {
      vigente = false;
      clearTimeout(reintento);
      window.removeEventListener('keydown', alPresionar);
    };
  }, [abierto]);

  useEffect(() => {
    fin.current?.scrollIntoView({ block: 'end' });
  }, [mensajes, pensando, abierto]);

  useEffect(() => {
    abiertoRef.current = abierto;
    if (abierto) setSinLeer(false);
  }, [abierto]);

  function agregar(mensaje) {
    setMensajes((previos) => [...previos, mensaje]);
    if (!mensaje.pendiente && !abiertoRef.current) setSinLeer(true);
  }

  // Pide la respuesta de la última pregunta. Si va a tardar, muestra primero el aviso con el apartado sugerido
  // y la respuesta se agrega al terminar, aunque el usuario haya cambiado de página o cerrado el chat.
  async function responder(conversacion, yaAvisado = false) {
    setPensando(true);
    const contexto = conversacion.filter((m) => !m.error && !m.pendiente).slice(-HISTORIAL_ENVIADO)
      .map((m) => ({ rol: m.rol, contenido: m.contenido.slice(0, 2000) }));
    try {
      let datos = await preguntarAsistente(contexto, yaAvisado);
      if (datos.pendiente) {
        agregar({
          rol: 'asistente', contenido: datos.respuesta, enlaces: datos.enlaces, pendiente: true,
        });
        datos = await preguntarAsistente(contexto, true);
      }
      agregar({
        rol: 'asistente',
        contenido: datos.respuesta || 'No encontré información para responder.',
        resultados: datos.resultados,
        enlaces: datos.enlaces,
      });
    } catch (e) {
      agregar({ rol: 'asistente', error: true, contenido: mensajeError(e, 'No se pudo contactar al asistente.') });
    } finally {
      setPensando(false);
      entrada.current?.focus();
    }
  }

  // Si se recargó la página mientras se esperaba una respuesta, se vuelve a pedir.
  useEffect(() => {
    if (retomado.current || !mensajes.at(-1)?.pendiente) return;
    retomado.current = true;
    responder(mensajes, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function enviar(pregunta) {
    const contenido = pregunta.trim();
    if (!contenido || pensando) return;
    const conversacion = [...mensajes, { rol: 'usuario', contenido }];
    setMensajes(conversacion);
    setTexto('');
    responder(conversacion);
  }

  // En pantallas pequeñas el chat ocupa todo: se cierra para ver el apartado elegido.
  function alNavegar() {
    if (window.matchMedia?.('(max-width: 639px)').matches) setAbierto(false);
  }

  function alEscribir(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      enviar(texto);
    }
  }

  const sugerencias = SUGERENCIAS[usuario?.rol] || [];

  return (
    <>
      {!abierto && (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          aria-label={sinLeer ? 'Abrir asistente virtual: hay una respuesta nueva' : 'Abrir asistente virtual'}
          title="Asistente virtual"
          className="bg-brand-gradient fixed right-4 bottom-4 z-40 flex h-13 w-13 items-center justify-center rounded-full
            text-white shadow-xl shadow-black/50 transition-transform hover:scale-105 sm:right-6 sm:bottom-6 no-imprimir"
        >
          {pensando ? <LoaderCircle size={22} className="animate-spin" /> : <MessageSquareText size={22} />}
          {sinLeer && (
            <span className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-base bg-emerald-400" />
          )}
        </button>
      )}

      {abierto && (
        <section
          aria-label="Asistente virtual"
          className="fixed inset-0 z-50 flex flex-col overflow-hidden border-line bg-base shadow-2xl shadow-black/60
            sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(640px,calc(100vh-3rem))] sm:w-[400px] sm:rounded-2xl sm:border
            no-imprimir"
        >
          <header className="flex flex-shrink-0 items-center gap-3 border-b border-line bg-panel px-4 py-3">
            <div className="bg-brand-gradient flex h-9 w-9 items-center justify-center rounded-full">
              <Bot size={17} className="text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-bold text-white">Asistente virtual</p>
              <p className="flex items-center gap-1.5 text-[11px] text-gray-500">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${estado === null ? 'bg-gray-500' : ''}
                    ${estado?.disponible ? 'bg-emerald-400' : ''} ${estado && !estado.disponible ? 'bg-amber-400' : ''}`}
                />
                {estado === null && 'Verificando...'}
                {estado?.disponible && 'En línea · solo consultas'}
                {estado && !estado.disponible && 'Iniciando el modelo, puede tardar unos minutos'}
              </p>
            </div>
            {mensajes.length > 0 && (
              <button
                type="button"
                onClick={() => setMensajes([])}
                disabled={pensando}
                aria-label="Nueva conversación"
                title="Nueva conversación"
                className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-line hover:text-white disabled:opacity-40"
              >
                <RotateCcw size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar asistente"
              className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-line hover:text-white"
            >
              <X size={16} />
            </button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
            {mensajes.length === 0 && (
              <div className="pt-4 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand/10">
                  <Sparkles size={22} className="text-brand-soft" />
                </div>
                <p className="font-display text-sm font-bold text-white">{`Hola, ${usuario?.nombre_usuario ?? ''}`}</p>
                <p className="mx-auto mt-1 max-w-xs text-xs text-gray-500">
                  Pregúnteme sobre estudiantes, notas, asistencia, horarios y más, o cómo hacer algo en el sistema.
                  Solo consulto los datos que su usuario tiene permiso de ver; no modifico información.
                </p>
                <div className="mt-5 space-y-2">
                  {sugerencias.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => enviar(s)}
                      className="block w-full rounded-xl border border-line bg-card px-3 py-2 text-left text-xs text-gray-300
                        transition-colors hover:border-brand/40 hover:text-white"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {mensajes.map((m, i) => (
              // Los mensajes solo se agregan al final, así que el índice es estable.
              // eslint-disable-next-line react/no-array-index-key
              <Mensaje key={i} mensaje={m} onNavegar={alNavegar} />
            ))}
            {pensando && (
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <LoaderCircle size={14} className="animate-spin text-brand-soft" />
                {mensajes.at(-1)?.pendiente ? 'Buscando la respuesta...' : 'Consultando...'}
              </div>
            )}
            <div ref={fin} />
          </div>

          <form
            className="flex flex-shrink-0 items-end gap-2 border-t border-line bg-panel p-3"
            onSubmit={(e) => { e.preventDefault(); enviar(texto); }}
          >
            <textarea
              ref={entrada}
              rows={1}
              value={texto}
              maxLength={MAXIMO_CARACTERES}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={alEscribir}
              placeholder="Escriba su consulta..."
              aria-label="Consulta para el asistente"
              className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-line bg-base px-3 py-2.5 text-sm
                text-white placeholder-gray-600 outline-none focus:border-brand"
            />
            <button
              type="submit"
              disabled={pensando || !texto.trim()}
              aria-label="Enviar consulta"
              className="bg-brand-gradient flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-white
                transition-opacity disabled:opacity-40"
            >
              <SendHorizontal size={16} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
