import { fechaCorta, fechaIso } from '../utils/formato';
import api from './api';
import { enCache } from './cache';
import { DIAS, coloresPorAsignatura } from './horarios';
import { obtenerTodos } from './recursos';

// Horario de la semana de evaluaciones: el orden de las asignaturas de lunes a viernes, sin horas.
// En pantalla se maneja como { Lunes: [idAsignatura, ...], ..., Viernes: [...] }.

const RUTA = '/api/semana-evaluaciones';
const SEMANAS_OFRECIDAS = 52;

export function diasVacios() {
  return Object.fromEntries(DIAS.map((d) => [d, []]));
}

function sumarDias(fecha, cantidad) {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return fechaIso(new Date(anio, mes - 1, dia + cantidad));
}

// Fecha de cada día de la semana que empieza en ese lunes.
export function fechasDeLaSemana(lunes) {
  return Object.fromEntries(DIAS.map((d, i) => [d, sumarDias(lunes, i)]));
}

export function nombreSemana(lunes) {
  return `Semana del ${fechaCorta(lunes)} al ${fechaCorta(sumarDias(lunes, 4))}`;
}

// Lunes de la semana en curso; en fin de semana, el de la siguiente.
export function primerLunes(hoy = new Date()) {
  const dia = hoy.getDay();
  const ajuste = { 0: 1, 6: 2 }[dia] ?? 1 - dia;
  return fechaIso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + ajuste));
}

export function semanasDisponibles(elegida, hoy = new Date()) {
  const primera = primerLunes(hoy);
  const lista = Array.from({ length: SEMANAS_OFRECIDAS }, (_, i) => sumarDias(primera, i * 7));
  return elegida && !lista.includes(elegida) ? [...lista, elegida].sort() : lista;
}

// Coloca la asignatura en el día y la posición indicados; si ya estaba en el horario, la mueve.
export function colocar(dias, id, dia, posicion) {
  const anterior = dias[dia].indexOf(id);
  const destino = anterior >= 0 && anterior < posicion ? posicion - 1 : posicion;
  const sin = Object.fromEntries(DIAS.map((d) => [d, dias[d].filter((x) => x !== id)]));
  return { ...sin, [dia]: [...sin[dia].slice(0, destino), id, ...sin[dia].slice(destino)] };
}

export function quitar(dias, id) {
  return Object.fromEntries(DIAS.map((d) => [d, dias[d].filter((x) => x !== id)]));
}

// Reparte las asignaturas al azar y en partes iguales; si sobran, los primeros días llevan una más.
export function generar(ids, azar = Math.random) {
  const mezcla = [...ids];
  for (let i = mezcla.length - 1; i > 0; i -= 1) {
    const j = Math.floor(azar() * (i + 1));
    [mezcla[i], mezcla[j]] = [mezcla[j], mezcla[i]];
  }
  return Object.fromEntries(DIAS.map((d, n) => [d, mezcla.filter((_, i) => i % DIAS.length === n)]));
}

export function diasDeBloques(bloques) {
  return Object.fromEntries(DIAS.map((d) => [
    d, bloques.filter((b) => b.dia_semana === d).map((b) => b.id_asignatura),
  ]));
}

function aSemana({ semana }) {
  return semana && { ...semana, dias: diasDeBloques(semana.bloques) };
}

export async function cargarSemanaEvaluaciones() {
  const [semana, asignaturas, grados] = await Promise.all([
    enCache('semana-evaluaciones', async () => aSemana((await api.get(RUTA)).data)),
    obtenerTodos('asignaturas'),
    obtenerTodos('grados'),
  ]);
  const color = coloresPorAsignatura(asignaturas);
  return {
    semana,
    asignaturas: asignaturas
      .map((a) => ({ ...a, color: color[a.id] }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    grados: grados.sort((a, b) => a.id - b.id),
  };
}

// Lo que ven los docentes: null si no hay una semana vigente o está oculta.
export function obtenerSemanaDocente() {
  return enCache('docente-semana-evaluaciones', async () => {
    const { semana } = (await api.get('/api/docente/semana-evaluaciones')).data;
    if (!semana) return null;
    const color = coloresPorAsignatura(semana.bloques.map((b) => ({ id: b.id_asignatura, nombre: b.asignatura })));
    return { ...semana, bloques: semana.bloques.map((b) => ({ ...b, color: color[b.id_asignatura] })) };
  });
}

export async function guardarSemana({
  fecha, visible, grados, dias,
}) {
  const bloques = DIAS.flatMap((d) => dias[d].map((id) => ({ id_asignatura: id, dia_semana: d })));
  return aSemana((await api.put(RUTA, {
    fecha_inicio: fecha, visible, grados, bloques,
  })).data);
}

export async function cambiarVisibilidad(visible) {
  return aSemana((await api.patch(RUTA, { visible })).data);
}
