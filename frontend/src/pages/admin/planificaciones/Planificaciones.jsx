import { useMemo, useState } from 'react';
import {
  AlertTriangle, BookOpen, Briefcase, CalendarRange, CheckCircle, Download, FileStack, Filter, FolderOpen,
  GraduationCap, RotateCcw, Users,
} from 'lucide-react';
import Alerta from '../../../components/ui/Alerta';
import BotonIcono from '../../../components/ui/BotonIcono';
import Buscador from '../../../components/ui/Buscador';
import Cargando from '../../../components/ui/Cargando';
import Paginacion, { paginar } from '../../../components/ui/Paginacion';
import SelectFiltro from '../../../components/ui/SelectFiltro';
import StatCard from '../../../components/ui/StatCard';
import ThOrden from '../../../components/ui/ThOrden';
import useOrden from '../../../hooks/useOrden';
import { mensajeError } from '../../../services/api';
import { obtenerCicloActivo, obtenerSeccionesConGrado } from '../../../services/catalogos';
import {
  descargarPlanificacion, hoyISO, obtenerPlanificaciones, obtenerRangosEntregas,
} from '../../../services/portalDocente';
import { obtenerTodos } from '../../../services/recursos';
import { fechaDeInstante, nombreCiclo } from '../../../utils/formato';
import {
  NIVELES, entregaDeFecha, entregasDe, estadoRango, iconoArchivo, nivelDeGrado, nombreEntrega, rango, tamano,
} from '../../../utils/planificaciones';
import { useCarga } from '../../docente/comunes';
import CoberturaDocentes from './CoberturaDocentes';
import FechasEntregas from './FechasEntregas';

const FILAS = 12;
const PESTANAS = [
  { id: 'documentos', etiqueta: 'Documentos subidos', icono: FolderOpen },
  { id: 'cobertura', etiqueta: 'Cobertura por docente', icono: Users },
];

// Une cada planificación con su clase (asignatura, grado, sección) y su docente.
async function cargar() {
  const [
    { ciclos, activo }, asignaciones, asignaturas, docentes, { secciones }, planificaciones, rangos,
  ] = await Promise.all([
    obtenerCicloActivo(),
    obtenerTodos('asignaciones-cursos'),
    obtenerTodos('asignaturas'),
    obtenerTodos('docentes'),
    obtenerSeccionesConGrado(),
    obtenerPlanificaciones(),
    obtenerRangosEntregas(),
  ]);
  const porId = (lista) => Object.fromEntries(lista.map((x) => [x.id, x]));
  const asignaturaPorId = porId(asignaturas);
  const docentePorId = porId(docentes);
  const seccionPorId = porId(secciones);

  const clases = asignaciones.map((a) => {
    const seccion = seccionPorId[a.id_seccion];
    const docente = docentePorId[a.id_docente];
    return {
      id: a.id,
      idCiclo: a.id_ciclo,
      idDocente: a.id_docente,
      docente: docente ? `${docente.nombres} ${docente.apellidos}` : '—',
      docenteActivo: docente?.activo ?? false,
      asignatura: asignaturaPorId[a.id_asignatura]?.nombre || '—',
      idGrado: seccion?.id_grado,
      grado: seccion?.grado || '—',
      seccion: seccion?.nombre?.trim() || '—',
    };
  });
  const clasePorId = porId(clases);

  return {
    ciclos,
    cicloActivo: activo,
    rangos,
    clases,
    docentes: docentes.sort((a, b) => `${a.nombres} ${a.apellidos}`.localeCompare(`${b.nombres} ${b.apellidos}`)),
    planificaciones: planificaciones
      .map((p) => ({ ...p, clase: clasePorId[p.id_asignacion_curso] }))
      .filter((p) => p.clase),
  };
}

function filtrosIniciales(cicloActivo) {
  return {
    buscar: '', ciclo: cicloActivo ? String(cicloActivo.id) : '', docente: '', grado: '', asignatura: '', entrega: '',
  };
}

// Valor por el que se ordena cada columna de la tabla.
const VALORES = {
  Planificación: (p) => p.titulo,
  Docente: (p) => p.clase.docente,
  Clase: (p) => [p.clase.asignatura, p.clase.idGrado, p.clase.seccion],
  Entrega: (p) => [p.entrega, p.fecha_subida],
  Documento: (p) => p.nombre_archivo,
};

// Planificaciones (solo lectura): el administrador revisa y descarga los documentos que suben los docentes
// y ve qué clases aún no tienen planificación.
export default function Planificaciones() {
  const { datos, error, recargar } = useCarga(cargar, 'No se pudieron cargar las planificaciones.');
  const [exito, setExito] = useState('');
  const [pestana, setPestana] = useState('documentos');
  const [filtros, setFiltros] = useState(null);
  const [pagina, setPagina] = useState(1);
  const tabla = useOrden(() => setPagina(1));
  const [aviso, setAviso] = useState('');

  const actuales = filtros ?? (datos ? filtrosIniciales(datos.cicloActivo) : null);
  const hoy = hoyISO();

  const filtradas = useMemo(() => {
    if (!datos || !actuales) return [];
    const termino = actuales.buscar.trim().toLowerCase();
    return datos.planificaciones
      .map((p) => ({ ...p, estado: estadoRango(p, hoy) }))
      .filter((p) => !actuales.ciclo || String(p.clase.idCiclo) === actuales.ciclo)
      .filter((p) => !actuales.docente || String(p.clase.idDocente) === actuales.docente)
      .filter((p) => !actuales.grado || String(p.clase.idGrado) === actuales.grado)
      .filter((p) => !actuales.asignatura || p.clase.asignatura === actuales.asignatura)
      .filter((p) => !actuales.entrega || String(p.entrega) === actuales.entrega)
      .filter((p) => !termino || `${p.titulo} ${p.descripcion || ''} ${p.nombre_archivo} ${p.clase.docente}`
        .toLowerCase().includes(termino))
      .sort((a, b) => String(b.fecha_subida).localeCompare(String(a.fecha_subida)));
  }, [datos, actuales, hoy]);

  if (!datos || !actuales) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando planificaciones..." />;

  // Cobertura por docente en cada nivel que imparte: solo importa que cubra todas las entregas (un archivo
  // para todas sus clases o varios por separado, sin patrón); no se cuenta clase por clase.
  const cicloElegido = datos.ciclos.find((c) => String(c.id) === actuales.ciclo) || datos.cicloActivo;
  const clasesCiclo = datos.clases
    .filter((c) => c.idCiclo === cicloElegido?.id)
    .filter((c) => !actuales.docente || String(c.idDocente) === actuales.docente);
  const docentesConClases = [...new Set(clasesCiclo.map((c) => c.idDocente))];
  const niveles = NIVELES.map((n) => {
    const entregas = entregasDe(cicloElegido, n.id, datos.rangos);
    const entregaActual = entregaDeFecha(entregas, hoy);
    const clasesNivel = clasesCiclo.filter((c) => nivelDeGrado(c.grado) === n.id);
    const docentes = [...new Set(clasesNivel.map((c) => c.idDocente))].map((id) => {
      const idsPropias = new Set(clasesNivel.filter((c) => c.idDocente === id).map((c) => c.id));
      const subidas = datos.planificaciones.filter((p) => idsPropias.has(p.clase.id));
      return {
        id,
        nombre: clasesNivel.find((c) => c.idDocente === id).docente,
        entregas: Object.fromEntries(entregas.map(({ entrega }) => {
          const deEntrega = subidas.filter((p) => p.entrega === entrega);
          return [entrega, {
            entregada: deEntrega.length > 0,
            documentos: new Set(deEntrega.map((p) => p.id_documento_docente)).size,
            fecha: deEntrega.map((p) => String(p.fecha_subida)).sort().pop() || null,
          }];
        })),
        documentos: new Set(subidas.map((p) => p.id_documento_docente)).size,
      };
    }).sort((a, b) => Number(a.entregas[entregaActual].entregada) - Number(b.entregas[entregaActual].entregada)
      || a.nombre.localeCompare(b.nombre));
    return {
      ...n, entregas, entregaActual, docentes,
    };
  });
  const cumplen = (condicion) => docentesConClases.filter((id) => niveles
    .every((n) => n.docentes.filter((d) => d.id === id).every((d) => condicion(d, n)))).length;
  const completos = cumplen((d) => Object.values(d.entregas).every((e) => e.entregada));
  const pendientesActual = docentesConClases.length - cumplen((d, n) => d.entregas[n.entregaActual].entregada);
  const numerosEntrega = [...new Set(datos.rangos
    .filter((r) => !actuales.ciclo || String(r.id_ciclo) === actuales.ciclo)
    .map((r) => r.entrega))].sort((a, b) => a - b);

  const { pagina: paginaActual, totalPaginas, filas } = paginar(tabla.ordenar(filtradas, VALORES), pagina, FILAS);
  const grados = [...new Map(datos.clases.map((c) => [c.idGrado, c.grado])).entries()].sort((a, b) => a[0] - b[0]);
  const asignaturas = [...new Set(datos.clases.map((c) => c.asignatura))].sort();
  const hayFiltros = JSON.stringify(actuales) !== JSON.stringify(filtrosIniciales(datos.cicloActivo));

  function cambiar(campo, valor) {
    setFiltros({ ...actuales, [campo]: valor });
    setPagina(1);
  }

  async function descargar(p) {
    setAviso('');
    try {
      await descargarPlanificacion(p);
    } catch (e) {
      setAviso(mensajeError(e, 'No se pudo descargar el documento.'));
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          icono={FileStack}
          etiqueta="Documentos subidos"
          valor={new Set(filtradas.map((p) => p.id_documento_docente)).size}
          color="#c2416b"
        />
        <StatCard icono={CheckCircle} etiqueta="Docentes con todas las entregas" valor={`${completos} / ${docentesConClases.length}`} color="#10B981" />
        <StatCard
          icono={Briefcase}
          etiqueta="Docentes con la entrega actual pendiente"
          valor={pendientesActual}
          color={pendientesActual ? '#F59E0B' : '#10B981'}
        />
      </div>

      <FechasEntregas
        ciclo={cicloElegido}
        rangos={datos.rangos}
        hoy={hoy}
        onCambio={async (mensaje) => { setAviso(''); await recargar(); setExito(mensaje); }}
      />
      <Alerta tipo="exito">{exito}</Alerta>

      <div className="flex w-fit flex-wrap items-center gap-1 rounded-xl border border-line bg-panel p-1" role="tablist">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            onClick={() => setPestana(p.id)}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 font-display text-xs font-semibold transition-all
              ${pestana === p.id ? 'bg-brand text-white' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <p.icono size={13} />{p.etiqueta}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-line bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          {pestana === 'documentos' && (
            <Buscador
              id="buscar-planificaciones-admin"
              placeholder="Buscar por título, archivo o docente..."
              valor={actuales.buscar}
              onChange={(v) => cambiar('buscar', v)}
            />
          )}
          <SelectFiltro id="ciclo-planificaciones-admin" etiqueta="Todos los ciclos" icono={CalendarRange} valor={actuales.ciclo} onChange={(v) => cambiar('ciclo', v)}>
            {datos.ciclos.map((c) => <option key={c.id} value={c.id}>{`${nombreCiclo(c)}${c.activo ? ' (activo)' : ''}`}</option>)}
          </SelectFiltro>
          <SelectFiltro id="docente-planificaciones-admin" etiqueta="Todos los docentes" icono={Briefcase} valor={actuales.docente} onChange={(v) => cambiar('docente', v)}>
            {datos.docentes.map((d) => <option key={d.id} value={d.id}>{`${d.nombres} ${d.apellidos}`}</option>)}
          </SelectFiltro>
          {pestana === 'documentos' && (
            <>
              <SelectFiltro id="grado-planificaciones-admin" etiqueta="Grado" icono={GraduationCap} valor={actuales.grado} onChange={(v) => cambiar('grado', v)}>
                {grados.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
              </SelectFiltro>
              <SelectFiltro id="asignatura-planificaciones-admin" etiqueta="Asignatura" icono={BookOpen} valor={actuales.asignatura} onChange={(v) => cambiar('asignatura', v)}>
                {asignaturas.map((a) => <option key={a} value={a}>{a}</option>)}
              </SelectFiltro>
            </>
          )}
          {pestana === 'documentos' && (
            <SelectFiltro id="entrega-planificaciones-admin" etiqueta="Todas las entregas" icono={Filter} valor={actuales.entrega} onChange={(v) => cambiar('entrega', v)}>
              {numerosEntrega.map((e) => <option key={e} value={e}>{nombreEntrega(e)}</option>)}
            </SelectFiltro>
          )}
          {hayFiltros && (
            <button
              type="button"
              onClick={() => { setFiltros(null); setPagina(1); }}
              className="flex items-center gap-1 px-2 text-xs text-gray-500 transition-colors hover:text-gray-300"
            >
              <RotateCcw size={11} />Limpiar
            </button>
          )}
        </div>
      </div>

      <Alerta>{aviso}</Alerta>

      {pestana === 'documentos' ? (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-base">
                  {['Planificación', 'Docente', 'Clase', 'Entrega', 'Documento', ''].map((h) => (
                    <ThOrden key={h} columna={h} tabla={tabla} className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400" />
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-14 text-center">
                      <FolderOpen size={36} className="mx-auto mb-3 text-gray-700" />
                      <p className="text-sm text-gray-500">No hay planificaciones para los filtros elegidos</p>
                      <p className="mt-1 text-xs text-gray-600">Los docentes las suben desde su panel, en Planificaciones.</p>
                    </td>
                  </tr>
                )}
                {filas.map((p) => {
                  const { icono: Icono, color } = iconoArchivo(p.nombre_archivo);
                  return (
                    <tr key={p.id} className="group border-b border-line align-top transition-colors last:border-b-0 hover:bg-line/40">
                      <td className="max-w-xs px-4 py-3">
                        <p className="font-display font-semibold text-white">{p.titulo}</p>
                        {p.descripcion && <p className="mt-0.5 line-clamp-2 text-[11px] text-gray-500">{p.descripcion}</p>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-gray-300">{p.clase.docente}</td>
                      <td className="px-4 py-3">
                        <p className="mb-1 text-gray-200">{p.clase.asignatura}</p>
                        <span className="flex items-center gap-1.5">
                          <span className="whitespace-nowrap text-gray-400">{p.clase.grado}</span>
                          <span className="bg-brand-gradient flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white">
                            {p.clase.seccion}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-display font-semibold text-white">{nombreEntrega(p.entrega)}</p>
                        <p className="text-[11px] text-gray-400">{rango(p)}</p>
                        <p className="mt-0.5 text-[10px] font-semibold" style={{ color: p.estado.color }}>{p.estado.texto}</p>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => descargar(p)}
                          title="Descargar documento"
                          className="flex max-w-56 items-center gap-2 rounded-lg border border-line bg-base px-2.5 py-2 text-left transition-colors
                            hover:border-brand/40"
                        >
                          <Icono size={16} style={{ color }} className="flex-shrink-0" />
                          <span className="min-w-0">
                            <span className="block truncate text-[11px] text-white">{p.nombre_archivo}</span>
                            <span className="block text-[10px] text-gray-500">
                              {[
                                tamano(p.tamano_bytes),
                                `subido ${fechaDeInstante(p.fecha_subida)}`,
                                p.clases_documento > 1 ? `en ${p.clases_documento} clases` : '',
                              ].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <BotonIcono icono={Download} etiqueta="Descargar" color="#10B981" onClick={() => descargar(p)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Paginacion
            pagina={paginaActual}
            totalPaginas={totalPaginas}
            total={filtradas.length}
            porPagina={FILAS}
            onCambiar={setPagina}
            unidad="planificaciones"
          />
        </div>
      ) : <CoberturaDocentes niveles={niveles} />}

      <p className="flex items-center gap-1.5 text-[11px] text-gray-600">
        <AlertTriangle size={11} />
        Las planificaciones las suben los docentes. El administrador tiene acceso de solo lectura y descarga.
      </p>
    </div>
  );
}
