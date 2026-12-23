import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, BookOpen, Eye, GraduationCap, HeartPulse, Layers, Mail, ShieldAlert, Users,
} from 'lucide-react';
import HistorialDemeritos from '../../components/demeritos/HistorialDemeritos';
import Alerta from '../../components/ui/Alerta';
import BotonIcono from '../../components/ui/BotonIcono';
import Buscador from '../../components/ui/Buscador';
import Cargando from '../../components/ui/Cargando';
import Drawer from '../../components/ui/Drawer';
import Paginacion, { paginar } from '../../components/ui/Paginacion';
import Pill from '../../components/ui/Pill';
import SelectFiltro from '../../components/ui/SelectFiltro';
import StatCard from '../../components/ui/StatCard';
import ThOrden from '../../components/ui/ThOrden';
import useOrden from '../../hooks/useOrden';
import { mensajeError } from '../../services/api';
import {
  cargarContextoDocente, cargarRendimientoDocente, obtenerFichaEstudiante, promedioEnClase,
} from '../../services/portalDocente';
import {
  edad, fechaCorta, nombreCiclo, nombreCompleto,
} from '../../utils/formato';
import {
  NOTA_MINIMA, colorNota, formatoNota, nivelNota, promedio,
} from '../../utils/notas';
import { colorPorcentaje, porcentajeAsistencia } from '../admin/asistencia/estados';
import {
  Avatar, GradoSeccion, SelectorCiclo, delCiclo, useCarga,
} from './comunes';

const FILAS = 12;

async function cargar() {
  const [contexto, rendimiento] = await Promise.all([cargarContextoDocente(), cargarRendimientoDocente()]);
  return { ...contexto, ...rendimiento };
}

function Dato({ etiqueta, valor }) {
  return (
    <div>
      <p className="text-[10px] text-gray-500">{etiqueta}</p>
      <p className="text-xs text-gray-200">{valor || '—'}</p>
    </div>
  );
}

function siNo(activo, detalle) {
  if (!activo) return 'No';
  return detalle ? `Sí — ${detalle}` : 'Sí';
}

// Valor por el que se ordena cada columna: listado y detalle del estudiante.
const VALORES = {
  Estudiante: (f) => nombreCompleto(f.estudiante),
  Correo: (f) => f.estudiante.correo,
  'Grado / Sección': (f) => [f.grado, f.seccion],
  Ciclo: (f) => f.idCiclo,
  Asignaturas: (f) => f.clases.length,
  Asistencia: (f) => f.asistencia,
  Promedio: (f) => f.promedio,
};
const VALORES_DETALLE = {
  Asignatura: (d) => d.clase.asignatura.nombre,
  Promedio: (d) => d.promedio,
  Asistencia: (d) => d.asistencia,
};

function DetalleEstudiante({ fila, onClose }) {
  const [ficha, setFicha] = useState(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    obtenerFichaEstudiante(fila.estudiante.id)
      .then((f) => { if (vigente) setFicha(f); })
      .catch((e) => { if (vigente) { setFicha(null); setError(mensajeError(e, 'No se pudo cargar la ficha.')); } });
    return () => { vigente = false; };
  }, [fila.estudiante.id]);

  const tabla = useOrden();
  const alertasSalud = ficha && [
    ficha.padece_enfermedad && `Enfermedad: ${ficha.tipo_enfermedad || 'sí'}`,
    ficha.toma_medicamento && `Medicamento: ${ficha.nombre_medicamento || 'sí'}`,
    ficha.alergico_medicamento && `Alergia a medicamento: ${ficha.nombre_medicamento_alergico || 'sí'}`,
    ficha.alimento_alergico && `Alergia alimentaria: ${ficha.alimento_alergico}`,
    ficha.posee_discapacidad && `Discapacidad: ${ficha.tipo_discapacidad || 'sí'}`,
  ].filter(Boolean);

  return (
    <Drawer
      titulo={nombreCompleto(fila.estudiante)}
      subtitulo={`NIE ${fila.estudiante.codigo_nie} · ${fila.grado} — Sección ${fila.seccion}`}
      encabezado={<Avatar persona={fila.estudiante} tamano="h-10 w-10 text-xs" />}
      onClose={onClose}
    >
      <div className="space-y-5 p-6">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-line bg-card p-4 text-center">
            <p className="font-display text-2xl font-bold" style={{ color: colorNota(fila.promedio) }}>{formatoNota(fila.promedio)}</p>
            <p className="text-[11px] text-gray-400">Promedio en sus clases</p>
          </div>
          <div className="rounded-xl border border-line bg-card p-4 text-center">
            <p className="font-display text-2xl font-bold" style={{ color: colorPorcentaje(fila.asistencia) }}>
              {fila.asistencia === null ? '—' : `${fila.asistencia}%`}
            </p>
            <p className="text-[11px] text-gray-400">Asistencia en sus clases</p>
          </div>
        </div>

        <div>
          <p className="mb-2 font-display text-xs font-semibold text-white">Rendimiento por asignatura</p>
          <div className="overflow-hidden rounded-xl border border-line">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-card">
                  {['Asignatura', 'Promedio', 'Asistencia'].map((h) => (
                    <ThOrden key={h} columna={h} tabla={tabla} className="px-3 py-2 text-left font-display font-semibold text-gray-400" />
                  ))}
                </tr>
              </thead>
              <tbody>
                {tabla.ordenar(fila.detalle, VALORES_DETALLE).map((d) => (
                  <tr key={d.clase.id} className="border-b border-line last:border-b-0">
                    <td className="px-3 py-2 text-gray-200">{d.clase.asignatura.nombre}</td>
                    <td className="px-3 py-2 font-semibold" style={{ color: colorNota(d.promedio) }}>{formatoNota(d.promedio)}</td>
                    <td className="px-3 py-2" style={{ color: colorPorcentaje(d.asistencia) }}>{d.asistencia === null ? '—' : `${d.asistencia}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <p className="mb-2 flex items-center gap-1.5 font-display text-xs font-semibold text-white">
            <ShieldAlert size={12} className="text-brand-soft" />Deméritos
          </p>
          <div className="rounded-xl border border-line bg-card p-4"><HistorialDemeritos idEstudiante={fila.estudiante.id} /></div>
        </div>

        <div>
          <p className="mb-2 font-display text-xs font-semibold text-white">Datos del estudiante</p>
          <Alerta>{error}</Alerta>
          {ficha === undefined ? <Cargando texto="Cargando ficha..." /> : (
            <div className="space-y-4 rounded-xl border border-line bg-card p-4">
              <div className="grid grid-cols-2 gap-3">
                <Dato etiqueta="Correo" valor={fila.estudiante.correo} />
                <Dato etiqueta="Fecha de nacimiento" valor={ficha && `${fechaCorta(ficha.fecha_nacimiento)} (${edad(ficha.fecha_nacimiento)} años)`} />
                <Dato etiqueta="Sexo" valor={{ M: 'Masculino', F: 'Femenino' }[ficha?.sexo?.trim()]} />
                <Dato etiqueta="Tipo de sangre" valor={ficha?.tipo_sangre} />
                <Dato etiqueta="Repite grado" valor={ficha && siNo(ficha.repite_grado)} />
                <Dato etiqueta="Municipio" valor={ficha && [ficha.municipio, ficha.departamento].filter(Boolean).join(', ')} />
              </div>
              {ficha === null && !error && <p className="text-[11px] text-gray-500">El estudiante aún no tiene ficha registrada.</p>}
              {alertasSalud && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-gray-300">
                    <HeartPulse size={12} className="text-brand-soft" />Información de salud
                  </p>
                  {alertasSalud.length === 0
                    ? <p className="text-[11px] text-gray-500">Sin condiciones de salud reportadas.</p>
                    : alertasSalud.map((a) => <p key={a} className="text-[11px] text-[#F59E0B]">{`• ${a}`}</p>)}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}

// Estudiantes matriculados en las secciones donde el docente imparte clases.
export default function EstudiantesDocente() {
  const { datos, error } = useCarga(cargar, 'No se pudieron cargar sus estudiantes.');
  const [ciclo, setCiclo] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [seccion, setSeccion] = useState('');
  const [soloRiesgo, setSoloRiesgo] = useState(false);
  const [pagina, setPagina] = useState(1);
  const tabla = useOrden(() => setPagina(1));
  const [seleccionado, setSeleccionado] = useState(null);

  const idCiclo = ciclo ?? String(datos?.cicloActivo?.id || '');

  const filas = useMemo(() => {
    if (!datos) return [];
    const porMatricula = {};
    delCiclo(datos.clases, idCiclo).forEach((c) => c.estudiantes.forEach((e) => {
      const fila = porMatricula[e.idMatricula] || {
        idMatricula: e.idMatricula,
        estudiante: e,
        grado: c.grado,
        seccion: c.seccion,
        idSeccion: c.idSeccion,
        idCiclo: c.idCiclo,
        clases: [],
      };
      fila.clases.push(c);
      porMatricula[e.idMatricula] = fila;
    }));
    return Object.values(porMatricula).map((f) => {
      const detalle = f.clases.map((c) => ({
        clase: c,
        promedio: promedioEnClase(datos.notas, f.idMatricula, c.id),
        asistencia: porcentajeAsistencia(datos.asistencias
          .filter((a) => a.idMatricula === f.idMatricula && a.idClase === c.id)),
      }));
      return {
        ...f,
        detalle,
        promedio: promedio(detalle.map((d) => d.promedio).filter((v) => v !== null)),
        asistencia: porcentajeAsistencia(datos.asistencias.filter((a) => a.idMatricula === f.idMatricula)),
      };
    }).sort((a, b) => a.grado.localeCompare(b.grado) || a.seccion.localeCompare(b.seccion)
      || a.estudiante.apellidos.localeCompare(b.estudiante.apellidos));
  }, [datos, idCiclo]);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando estudiantes..." />;

  const termino = buscar.trim().toLowerCase();
  const enRiesgo = (f) => f.promedio !== null && f.promedio < NOTA_MINIMA;
  const filtradas = filas
    .filter((f) => !termino || nombreCompleto(f.estudiante).toLowerCase().includes(termino)
      || f.estudiante.codigo_nie.includes(termino))
    .filter((f) => !seccion || String(f.idSeccion) === seccion)
    .filter((f) => !soloRiesgo || enRiesgo(f));
  const ordenadas = tabla.ordenar(filtradas, VALORES);
  const { pagina: paginaActual, totalPaginas, filas: visibles } = paginar(ordenadas, pagina, FILAS);
  const secciones = delCiclo(datos.secciones, idCiclo);
  const asistenciaGeneral = promedio(filas.map((f) => f.asistencia).filter((v) => v !== null));
  const cicloPorId = Object.fromEntries(datos.ciclos.map((c) => [c.id, c]));

  function cambiar(setter) {
    return (valor) => { setter(valor); setPagina(1); };
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={Users} etiqueta="Estudiantes" valor={filas.length} color="#c2416b" />
        <StatCard icono={Layers} etiqueta="Secciones" valor={secciones.length} color="#A78BFA" />
        <StatCard icono={AlertTriangle} etiqueta="En riesgo académico" valor={filas.filter(enRiesgo).length} color="#EF4444" />
        <StatCard
          icono={GraduationCap}
          etiqueta="Asistencia promedio"
          valor={asistenciaGeneral === null ? '—' : `${asistenciaGeneral.toFixed(1)}%`}
          color={colorPorcentaje(asistenciaGeneral)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <Buscador id="buscar-estudiante-docente" placeholder="Buscar por nombre o NIE..." valor={buscar} onChange={cambiar(setBuscar)} />
        <SelectorCiclo id="ciclo-estudiantes-docente" ciclos={datos.ciclos} valor={idCiclo} onChange={(v) => { setCiclo(v); setSeccion(''); setPagina(1); }} />
        <SelectFiltro id="seccion-estudiantes-docente" etiqueta="Todas las secciones" icono={Layers} valor={seccion} onChange={cambiar(setSeccion)}>
          {secciones.map((s) => <option key={s.id} value={s.id}>{`${s.grado} — ${s.nombre}`}</option>)}
        </SelectFiltro>
        <button
          type="button"
          aria-pressed={soloRiesgo}
          onClick={() => { setSoloRiesgo(!soloRiesgo); setPagina(1); }}
          className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 font-display text-xs font-medium transition-all
            ${soloRiesgo ? 'border-[#EF4444] bg-[#EF444415] text-[#EF4444]' : 'border-line bg-base text-gray-500'}`}
        >
          <AlertTriangle size={12} />En riesgo
        </button>
        <span className="ml-auto text-xs text-gray-500">{`${filtradas.length} estudiante(s)`}</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-base">
                {['Estudiante', 'Correo', 'Grado / Sección', 'Ciclo', 'Asignaturas', 'Asistencia', 'Promedio', ''].map((h) => (
                  <ThOrden key={h} columna={h} tabla={tabla} className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400" />
                ))}
              </tr>
            </thead>
            <tbody>
              {visibles.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center">
                    <GraduationCap size={36} className="mx-auto mb-3 text-gray-700" />
                    <p className="text-sm text-gray-500">No se encontraron estudiantes</p>
                    <p className="mt-1 text-xs text-gray-600">Ajuste los filtros para ver otros estudiantes</p>
                  </td>
                </tr>
              )}
              {visibles.map((f, i) => {
                const nivel = f.promedio === null ? null : nivelNota(f.promedio);
                return (
                  <tr key={f.idMatricula} className="group border-b border-line transition-colors hover:bg-line/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar persona={f.estudiante} indice={i} />
                        <div>
                          <p className="font-display font-semibold whitespace-nowrap text-white">{nombreCompleto(f.estudiante)}</p>
                          <p className="font-mono text-[10px] text-gray-600">{f.estudiante.codigo_nie}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-400">
                      {f.estudiante.correo ? <span className="flex items-center gap-1.5"><Mail size={11} />{f.estudiante.correo}</span> : '—'}
                    </td>
                    <td className="px-4 py-3"><GradoSeccion grado={f.grado} seccion={f.seccion} /></td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-400">{nombreCiclo(cicloPorId[f.idCiclo])}</td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-1.5 text-gray-300" title={f.clases.map((c) => c.asignatura.nombre).join(', ')}>
                        <BookOpen size={11} className="text-brand-soft" />{f.clases.length}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold" style={{ color: colorPorcentaje(f.asistencia) }}>
                      {f.asistencia === null ? '—' : `${f.asistencia}%`}
                    </td>
                    <td className="px-4 py-3">
                      {nivel ? <Pill color={nivel.color}>{`${formatoNota(f.promedio)} · ${nivel.etiqueta}`}</Pill> : <span className="text-gray-600">Sin notas</span>}
                    </td>
                    <td className="px-4 py-3">
                      <BotonIcono
                        icono={Eye}
                        etiqueta={`Ver detalle de ${nombreCompleto(f.estudiante)}`}
                        color="#e58fa8"
                        onClick={() => setSeleccionado(f)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Paginacion pagina={paginaActual} totalPaginas={totalPaginas} total={filtradas.length} porPagina={FILAS} onCambiar={setPagina} unidad="estudiantes" />
      </div>

      {seleccionado && <DetalleEstudiante fila={seleccionado} onClose={() => setSeleccionado(null)} />}
    </div>
  );
}
