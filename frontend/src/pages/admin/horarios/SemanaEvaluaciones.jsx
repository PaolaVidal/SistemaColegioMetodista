import {
  useCallback, useEffect, useState,
} from 'react';
import { useBlocker } from 'react-router-dom';
import {
  Calendar, Eye, EyeOff, GripVertical, Printer, Save, Shuffle, Undo2, X,
} from 'lucide-react';
import TablaSemanaEvaluaciones from '../../../components/horarios/TablaSemanaEvaluaciones';
import Alerta from '../../../components/ui/Alerta';
import Boton from '../../../components/ui/Boton';
import Cargando from '../../../components/ui/Cargando';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import Desplegable from '../../../components/ui/Desplegable';
import { mensajeError } from '../../../services/api';
import { DIAS } from '../../../services/horarios';
import {
  cambiarVisibilidad, cargarSemanaEvaluaciones, colocar, diasVacios, fechasDeLaSemana, generar, guardarSemana,
  nombreSemana, primerLunes, quitar, semanasDisponibles,
} from '../../../services/semanaEvaluaciones';
import useAuthStore from '../../../store/authStore';
import { fechaCorta } from '../../../utils/formato';
import { iniciarArrastre } from './CuadriculaHorario';

// Lo que se está editando: el horario guardado o, si no hay ninguno vigente, uno vacío para todos los grados.
function borradorDe({ semana, grados }) {
  return {
    fecha: semana?.fecha_inicio || primerLunes(),
    grados: semana?.grados || grados.map((g) => g.id),
    dias: semana?.dias || diasVacios(),
  };
}

// Posición en la que caería el bloque según la altura del cursor dentro del día.
function posicionEn(columna, y) {
  const bloques = [...columna.querySelectorAll('[data-bloque]')];
  const siguiente = bloques.findIndex((b) => {
    const r = b.getBoundingClientRect();
    return y < r.top + r.height / 2;
  });
  return siguiente < 0 ? bloques.length : siguiente;
}

function Marca() {
  return <div className="h-0.5 rounded bg-[#10B981]" />;
}

export default function SemanaEvaluaciones() {
  const [datos, setDatos] = useState(null);
  const [borrador, setBorrador] = useState(null);
  const [aMano, setAMano] = useState(false); // el orden tiene cambios hechos a mano sin guardar
  const [arrastre, setArrastre] = useState(null); // id de la asignatura
  const [destino, setDestino] = useState(null); // { dia, posicion } | { fuera: true }
  const [confirmarGenerar, setConfirmarGenerar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try {
      const resultado = await cargarSemanaEvaluaciones();
      setDatos(resultado);
      setBorrador(borradorDe(resultado));
    } catch (e) {
      setError(mensajeError(e, 'No se pudo cargar la semana de evaluaciones.'));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const cambios = Boolean(datos) && JSON.stringify(borrador) !== JSON.stringify(borradorDe(datos));
  const salida = useBlocker(({ currentLocation: a, nextLocation: b }) => cambios
    && (a.pathname !== b.pathname || a.search !== b.search)
    && useAuthStore.getState().estado === 'autenticado');

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando semana de evaluaciones..." />;

  const { semana, asignaturas, grados } = datos;
  const { fecha, dias } = borrador;
  const porId = Object.fromEntries(asignaturas.map((a) => [a.id, a]));
  const colocadas = new Set(DIAS.flatMap((d) => dias[d]));
  const pendientes = asignaturas.filter((a) => !colocadas.has(a.id));
  const fechas = fechasDeLaSemana(fecha);
  const todosLosGrados = borrador.grados.length === grados.length;

  function editar(parte) {
    setAviso('');
    setError('');
    setBorrador((actual) => ({ ...actual, ...parte }));
  }

  function ordenar(nuevos) {
    setAMano(true);
    editar({ dias: nuevos });
  }

  function alternarGrado(id) {
    const elegidos = new Set(borrador.grados);
    if (!elegidos.delete(id)) elegidos.add(id);
    editar({ grados: grados.map((g) => g.id).filter((g) => elegidos.has(g)) });
  }

  function generarHorario() {
    setConfirmarGenerar(false);
    setAMano(false);
    editar({ dias: generar(asignaturas.map((a) => a.id)) });
  }

  // Con el teclado o un toque: la asignatura va al final del día con menos evaluaciones.
  function agregar(id) {
    const dia = DIAS.reduce((menor, d) => (dias[d].length < dias[menor].length ? d : menor), DIAS[0]);
    ordenar(colocar(dias, id, dia, dias[dia].length));
  }

  function moverConTeclado(e, id, dia, posicion) {
    const n = DIAS.indexOf(dia);
    const acciones = {
      ArrowUp: () => posicion > 0 && colocar(dias, id, dia, posicion - 1),
      ArrowDown: () => posicion < dias[dia].length - 1 && colocar(dias, id, dia, posicion + 2),
      ArrowLeft: () => n > 0 && colocar(dias, id, DIAS[n - 1], posicion),
      ArrowRight: () => n < DIAS.length - 1 && colocar(dias, id, DIAS[n + 1], posicion),
      Delete: () => quitar(dias, id),
    };
    if (!acciones[e.key]) return;
    e.preventDefault();
    const nuevos = acciones[e.key]();
    if (nuevos) ordenar(nuevos);
  }

  function terminarArrastre() {
    setArrastre(null);
    setDestino(null);
  }

  function soltar(e) {
    e.preventDefault();
    if (arrastre && destino?.dia) ordenar(colocar(dias, arrastre, destino.dia, destino.posicion));
    if (arrastre && destino?.fuera && colocadas.has(arrastre)) ordenar(quitar(dias, arrastre));
    terminarArrastre();
  }

  async function enviar(accion, alTerminar) {
    setAviso('');
    setError('');
    setGuardando(true);
    try {
      alTerminar(await accion());
    } catch (e) {
      setError(mensajeError(e, 'No se pudo guardar la semana de evaluaciones.'));
    } finally {
      setGuardando(false);
    }
  }

  function guardar() {
    const visible = semana?.visible ?? true;
    enviar(() => guardarSemana({ ...borrador, visible }), (nueva) => {
      const actualizados = { ...datos, semana: nueva };
      setDatos(actualizados);
      setBorrador(borradorDe(actualizados));
      setAMano(false);
      setAviso(visible
        ? 'Horario guardado. Ya lo ven los docentes, y los estudiantes y encargados de los grados seleccionados.'
        : 'Horario guardado. Está oculto: solo lo ve la administración.');
    });
  }

  function alternarVisible() {
    const visible = !semana.visible;
    enviar(() => cambiarVisibilidad(visible), (nueva) => {
      setDatos({ ...datos, semana: nueva });
      setAviso(visible ? 'El horario se muestra de nuevo.' : 'El horario dejó de mostrarse a estudiantes, encargados y docentes.');
    });
  }

  function descartar() {
    setAMano(false);
    editar(borradorDe(datos));
  }

  function alArrastrar(e, id) {
    iniciarArrastre(e);
    setArrastre(id);
  }

  let estado = 'No hay un horario vigente. Elija la semana, ordene las asignaturas y guárdelo.';
  if (semana) {
    estado = `${nombreSemana(semana.fecha_inicio)} · ${semana.visible
      ? `Visible para ${semana.grados.length} de ${grados.length} grados` : 'Oculto'}`;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Desplegable
          id="semana-evaluaciones"
          etiqueta="Semana"
          icono={Calendar}
          valor={fecha}
          onChange={(valor) => editar({ fecha: valor })}
          opciones={semanasDisponibles(fecha).map((l) => ({
            valor: l, texto: nombreSemana(l), resumen: `${fechaCorta(l)} – ${fechaCorta(fechasDeLaSemana(l).Viernes)}`,
          }))}
          sinVacio
        />
        <Boton variante="secundario" onClick={() => (aMano ? setConfirmarGenerar(true) : generarHorario())} deshabilitado={!asignaturas.length}>
          <Shuffle size={13} />Generar automáticamente
        </Boton>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {semana && (
            <Boton variante="secundario" onClick={alternarVisible} deshabilitado={guardando}>
              {semana.visible ? <EyeOff size={13} /> : <Eye size={13} />}
              {semana.visible ? 'Ocultar horario' : 'Mostrar horario'}
            </Boton>
          )}
          {/* Se imprime lo guardado, que es lo que ven los demás. */}
          <Boton variante="secundario" onClick={() => window.print()} deshabilitado={!semana || cambios}>
            <Printer size={13} />Imprimir
          </Boton>
          {cambios && (
            <Boton variante="secundario" onClick={descartar} deshabilitado={guardando}><Undo2 size={13} />Descartar cambios</Boton>
          )}
          <Boton onClick={guardar} deshabilitado={guardando || !cambios || !colocadas.size || !borrador.grados.length}>
            <Save size={13} />{guardando ? 'Guardando...' : 'Guardar horario'}
          </Boton>
        </div>
      </div>

      <p className="text-xs text-gray-400">
        {estado}
        {cambios && <span className="ml-2 font-semibold text-[#F59E0B]">Hay cambios sin guardar</span>}
      </p>
      <Alerta tipo="exito">{aviso}</Alerta>
      <Alerta>{error}</Alerta>

      <fieldset className="rounded-xl border border-line bg-card p-4">
        <legend className="sr-only">Grados que verán el horario</legend>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-gray-300">
          <span aria-hidden="true" className="font-display font-semibold text-white">Mostrar a:</span>
          <label htmlFor="grado-todos" className="flex cursor-pointer items-center gap-1.5 font-semibold">
            <input
              id="grado-todos"
              type="checkbox"
              className="accent-brand"
              checked={todosLosGrados}
              onChange={() => editar({ grados: todosLosGrados ? [] : grados.map((g) => g.id) })}
            />
            Todos los grados
          </label>
          {grados.map((g) => (
            <label key={g.id} htmlFor={`grado-${g.id}`} className="flex cursor-pointer items-center gap-1.5">
              <input
                id={`grado-${g.id}`}
                type="checkbox"
                className="accent-brand"
                checked={borrador.grados.includes(g.id)}
                onChange={() => alternarGrado(g.id)}
              />
              {g.nombre}
            </label>
          ))}
        </div>
        {borrador.grados.length === 0 && <p className="mt-2 text-[11px] text-[#F59E0B]">Seleccione al menos un grado.</p>}
      </fieldset>

      <div className="flex flex-col gap-4 xl:flex-row">
        <div
          className={`flex-shrink-0 rounded-xl border bg-card xl:w-56 ${destino?.fuera ? 'border-[#F25555]' : 'border-line'}`}
          onDragOver={(e) => {
            if (!arrastre) return;
            e.preventDefault();
            if (colocadas.has(arrastre) && !destino?.fuera) setDestino({ fuera: true });
          }}
          onDrop={soltar}
        >
          <div className="border-b border-line px-3 py-2.5">
            <p className="font-display text-[11px] font-semibold text-white">{`Asignaturas sin colocar (${pendientes.length})`}</p>
            <p className="mt-0.5 text-[10px] text-gray-500">Arrástrelas a un día o púlselas para agregarlas. Suelte aquí un bloque para quitarlo.</p>
          </div>
          <div className="grid grid-cols-2 gap-1.5 p-2 sm:grid-cols-3 xl:grid-cols-1">
            {pendientes.length === 0 && <p className="col-span-full p-2 text-[11px] text-gray-500">Todas están en el horario.</p>}
            {pendientes.map((a) => (
              <button
                key={a.id}
                type="button"
                draggable
                onDragStart={(e) => alArrastrar(e, a.id)}
                onDragEnd={terminarArrastre}
                onClick={() => agregar(a.id)}
                className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left font-display text-[11px] font-semibold hover:brightness-125"
                style={{ background: `${a.color}15`, borderColor: `${a.color}40`, color: a.color }}
              >
                <GripVertical size={11} className="flex-shrink-0 text-gray-500" />{a.nombre}
              </button>
            ))}
          </div>
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto rounded-xl border border-line bg-card">
          <div className="grid min-w-[700px] grid-cols-5">
            {DIAS.map((dia) => {
              const sobre = destino?.dia === dia ? destino.posicion : null;
              return (
                <section
                  key={dia}
                  aria-label={dia}
                  className="flex min-h-80 flex-col border-l border-line first:border-l-0"
                  onDragOver={(e) => {
                    if (!arrastre) return;
                    e.preventDefault();
                    const posicion = posicionEn(e.currentTarget, e.clientY);
                    if (destino?.dia !== dia || destino.posicion !== posicion) setDestino({ dia, posicion });
                  }}
                  onDrop={soltar}
                >
                  <div className="border-b border-line bg-base px-2 py-2.5 text-center">
                    <p className="font-display text-xs font-semibold text-gray-300">{dia}</p>
                    <p className="text-[10px] text-gray-500">{fechaCorta(fechas[dia])}</p>
                  </div>
                  <div className={`flex flex-1 flex-col gap-1.5 p-2 ${sobre !== null ? 'bg-[#10B98110]' : ''}`}>
                    {dias[dia].map((id, i) => {
                      const { nombre, color } = porId[id];
                      return (
                        <div key={id} className="space-y-1.5">
                          {sobre === i && <Marca />}
                          <div
                            data-bloque
                            role="button"
                            tabIndex={0}
                            draggable
                            onDragStart={(e) => alArrastrar(e, id)}
                            onDragEnd={terminarArrastre}
                            onKeyDown={(e) => { if (e.target === e.currentTarget) moverConTeclado(e, id, dia, i); }}
                            aria-label={`${i + 1}. ${nombre}, ${dia}. Arrastre o use las flechas para moverla; Suprimir para quitarla`}
                            className={`flex cursor-grab items-start gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold select-none
                              active:cursor-grabbing ${arrastre === id ? 'opacity-40' : ''}`}
                            style={{ background: `${color}22`, borderColor: `${color}70`, color }}
                          >
                            <span className="text-gray-300">{`${i + 1}.`}</span>
                            <span className="min-w-0 flex-1 break-words">{nombre}</span>
                            <button
                              type="button"
                              onClick={() => ordenar(quitar(dias, id))}
                              aria-label={`Quitar ${nombre} del ${dia}`}
                              title="Quitar"
                              className="flex-shrink-0 text-gray-500 hover:text-white"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {sobre === dias[dia].length && <Marca />}
                    {dias[dia].length === 0 && sobre === null && (
                      <p className="m-auto text-center text-[10px] text-gray-500">Sin evaluaciones</p>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </div>

      {semana && (
        <div className="zona-impresion impresion-horizontal hidden print:block">
          <p className="mb-3 font-display text-sm font-semibold">{`Semana de evaluaciones · ${nombreSemana(semana.fecha_inicio)}`}</p>
          <TablaSemanaEvaluaciones
            lunes={semana.fecha_inicio}
            bloques={semana.bloques.map((b) => ({ ...b, color: porId[b.id_asignatura]?.color }))}
          />
        </div>
      )}

      {confirmarGenerar && (
        <ConfirmDialog
          titulo="¿Generar el horario automáticamente?"
          mensaje="Se reemplazará el orden que hizo a mano y todavía no ha guardado."
          textoConfirmar="Generar"
          onConfirm={generarHorario}
          onCancel={() => setConfirmarGenerar(false)}
        />
      )}
      {salida.state === 'blocked' && (
        <ConfirmDialog
          titulo="¿Salir sin guardar?"
          mensaje="Hay cambios sin guardar en la semana de evaluaciones. Si continúa, se perderán."
          textoConfirmar="Salir sin guardar"
          onConfirm={() => salida.proceed()}
          onCancel={() => salida.reset()}
        />
      )}
    </div>
  );
}
