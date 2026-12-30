import { useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, BookOpen, Filter, GraduationCap, Layers, TrendingUp, UserCheck, Users,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Buscador from '../../components/ui/Buscador';
import Cargando from '../../components/ui/Cargando';
import Pill from '../../components/ui/Pill';
import SelectFiltro from '../../components/ui/SelectFiltro';
import StatCard from '../../components/ui/StatCard';
import ThOrden from '../../components/ui/ThOrden';
import useOrden from '../../hooks/useOrden';
import { cargarGradosACargo, promedioEnClase } from '../../services/portalDocente';
import { claveTexto, nombreCiclo, nombreCompleto } from '../../utils/formato';
import {
  NOTA_MINIMA, colorNota, formatoNota, nivelNota, nombrePeriodo, promedio,
} from '../../utils/notas';
import { colorPorcentaje } from '../admin/asistencia/estados';
import {
  Avatar, GradoSeccion, Vacio, useCarga,
} from './comunes';

function porcentajeDeConteos(filas) {
  const total = filas.reduce((s, f) => s + Number(f.total), 0);
  if (!total) return null;
  const asistidos = filas.filter((f) => f.estado !== 'Ausente').reduce((s, f) => s + Number(f.total), 0);
  return Math.round((asistidos / total) * 1000) / 10;
}

function Celda({ valor }) {
  return (
    <td className="px-3 py-2.5 text-center font-semibold" style={{ color: colorNota(valor) }}>
      {formatoNota(valor)}
    </td>
  );
}

// Valor por el que se ordena cada columna de "Rendimiento por asignatura".
const VALORES_ASIGNATURAS = {
  Asignatura: (a) => a.nombre,
  'Docente(s)': (a) => a.docentes.join(', '),
  Promedio: (a) => a.promedio,
  'Estudiantes en riesgo': (a) => a.enRiesgo,
  Asistencia: (a) => a.asistencia,
};

// Rendimiento de cada asignatura calculado solo con los estudiantes que muestran los filtros.
function rendimientoPorAsignatura(encargo, asignaturas, estudiantes, seccion) {
  const matriculas = new Set(estudiantes.map((e) => e.id_matricula));
  const secciones = new Set(estudiantes.map((e) => String(e.id_seccion)));
  return asignaturas.map((a) => {
    const clases = encargo.asignaciones.filter((x) => x.id_asignatura === a.id
      && (secciones.size ? secciones.has(String(x.id_seccion)) : !seccion || String(x.id_seccion) === seccion));
    const valores = estudiantes.map((e) => e.materias[a.id]).filter((v) => v !== null);
    return {
      ...a,
      docentes: [...new Set(clases.map((c) => c.docente))],
      promedio: promedio(valores),
      enRiesgo: valores.filter((v) => v < NOTA_MINIMA).length,
      asistencia: porcentajeDeConteos(encargo.asistencias
        .filter((x) => matriculas.has(x.id_matricula) && clases.some((c) => c.id === x.id_asignacion_curso))),
    };
  });
}

// Rendimiento de todo el grado del que el docente es encargado, en todas las asignaturas.
export default function GradoACargo() {
  const { datos, error } = useCarga(cargarGradosACargo, 'No se pudo cargar el grado a su cargo.');
  const [idEncargo, setIdEncargo] = useState(null);
  const [seccion, setSeccion] = useState('');
  const [periodo, setPeriodo] = useState('');
  const [buscar, setBuscar] = useState('');
  const [soloRiesgo, setSoloRiesgo] = useState(false);
  const tablaAsignaturas = useOrden();
  const tablaNotas = useOrden();

  const encargo = useMemo(() => {
    if (!datos?.length) return null;
    return datos.find((g) => String(g.id) === idEncargo) || datos.find((g) => g.ciclo.activo) || datos[0];
  }, [datos, idEncargo]);

  const resumen = useMemo(() => {
    if (!encargo) return null;
    const notas = periodo ? encargo.notas.filter((n) => String(n.periodo) === periodo) : encargo.notas;
    const asignaturas = [...new Map(encargo.asignaciones.map((a) => [a.id_asignatura, {
      id: a.id_asignatura, nombre: a.asignatura, codigo: a.codigo,
    }])).values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
    const claseDe = (idSeccion, idAsignatura) => encargo.asignaciones
      .find((a) => a.id_seccion === idSeccion && a.id_asignatura === idAsignatura);
    const nombreSeccion = Object.fromEntries(encargo.secciones.map((s) => [s.id, s.nombre]));

    const estudiantes = encargo.estudiantes.map((e) => {
      const materias = Object.fromEntries(asignaturas.map((a) => {
        const clase = claseDe(e.id_seccion, a.id);
        return [a.id, clase ? promedioEnClase(notas, e.id_matricula, clase.id) : null];
      }));
      const valores = Object.values(materias).filter((v) => v !== null);
      return {
        ...e,
        seccion: nombreSeccion[e.id_seccion] || '—',
        materias,
        promedio: promedio(valores),
        reprobadas: valores.filter((v) => v < NOTA_MINIMA).length,
        asistencia: porcentajeDeConteos(encargo.asistencias.filter((a) => a.id_matricula === e.id_matricula)),
      };
    });

    return { asignaturas, estudiantes };
  }, [encargo, periodo]);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando el grado a su cargo..." />;
  if (!encargo) {
    return (
      <Vacio
        icono={UserCheck}
        titulo="No es docente encargado de ningún grado"
        detalle="El administrador asigna los docentes encargados en Gestión Académica → Períodos y encargados."
      />
    );
  }

  const palabras = claveTexto(buscar).split(' ').filter(Boolean);
  const filas = resumen.estudiantes
    .filter((e) => !seccion || String(e.id_seccion) === seccion)
    .filter((e) => {
      const texto = claveTexto(`${nombreCompleto(e)} ${e.codigo_nie}`);
      return palabras.every((p) => texto.includes(p));
    })
    .filter((e) => !soloRiesgo || e.reprobadas > 0);
  const filasOrdenadas = tablaNotas.ordenar(filas, {
    Estudiante: nombreCompleto,
    Sección: (e) => e.seccion,
    ...Object.fromEntries(resumen.asignaturas.map((a) => [`asignatura-${a.id}`, (e) => e.materias[a.id]])),
    Promedio: (e) => e.promedio,
    Asistencia: (e) => e.asistencia,
  });
  const porAsignatura = rendimientoPorAsignatura(encargo, resumen.asignaturas, filas, seccion);
  const hayFiltro = filas.length < resumen.estudiantes.length;
  const delFiltro = resumen.estudiantes.filter((e) => !seccion || String(e.id_seccion) === seccion);
  const promedioGrado = promedio(delFiltro.map((e) => e.promedio).filter((v) => v !== null));
  const asistenciaGrado = promedio(delFiltro.map((e) => e.asistencia).filter((v) => v !== null));

  function cambiarEncargo(valor) {
    setIdEncargo(valor);
    setSeccion('');
    setPeriodo('');
    setBuscar('');
    setSoloRiesgo(false);
  }

  return (
    <div className="space-y-4">
      <div className="bg-brand-gradient flex flex-wrap items-center gap-4 rounded-xl p-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
          <UserCheck size={22} className="text-white" />
        </div>
        <div className="flex-1">
          <p className="text-xs text-white/70">Docente encargado de</p>
          <p className="font-display text-lg font-bold text-white">{encargo.grado}</p>
          <p className="text-xs text-white/70">
            {`${nombreCiclo(encargo.ciclo)} · ${encargo.secciones.length} sección(es) · ${encargo.periodos} `}
            {encargo.periodos === 1 ? 'período' : 'períodos'}
          </p>
        </div>
        {datos.length > 1 && (
          <div className="rounded-lg bg-white/10">
            <SelectFiltro id="encargo-docente" etiqueta="Grado a cargo" icono={GraduationCap} valor={String(encargo.id)} onChange={(v) => v && cambiarEncargo(v)}>
              {datos.map((g) => <option key={g.id} value={g.id}>{`${g.grado} — ${nombreCiclo(g.ciclo)}`}</option>)}
            </SelectFiltro>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={Users} etiqueta="Estudiantes del grado" valor={delFiltro.length} color="#c2416b" />
        <StatCard icono={TrendingUp} etiqueta="Promedio del grado" valor={formatoNota(promedioGrado)} color={colorNota(promedioGrado)} />
        <StatCard
          icono={Activity}
          etiqueta="Asistencia del grado"
          valor={asistenciaGrado === null ? '—' : `${asistenciaGrado.toFixed(1)}%`}
          color={colorPorcentaje(asistenciaGrado)}
        />
        <StatCard
          icono={AlertTriangle}
          etiqueta="Con asignaturas en riesgo"
          valor={delFiltro.filter((e) => e.reprobadas > 0).length}
          color="#F25555"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <Buscador id="buscar-grado-a-cargo" placeholder="Buscar estudiante o NIE..." valor={buscar} onChange={setBuscar} />
        <SelectFiltro id="seccion-grado-a-cargo" etiqueta="Todas las secciones" icono={Layers} valor={seccion} onChange={setSeccion}>
          {encargo.secciones.map((s) => <option key={s.id} value={s.id}>{`Sección ${s.nombre}`}</option>)}
        </SelectFiltro>
        <SelectFiltro id="periodo-grado-a-cargo" etiqueta="Todo el ciclo" icono={Filter} valor={periodo} onChange={setPeriodo}>
          {Array.from({ length: encargo.periodos }, (_, i) => i + 1)
            .map((p) => <option key={p} value={p}>{nombrePeriodo(p)}</option>)}
        </SelectFiltro>
        <button
          type="button"
          aria-pressed={soloRiesgo}
          onClick={() => setSoloRiesgo(!soloRiesgo)}
          className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 font-display text-xs font-medium transition-all
            ${soloRiesgo ? 'border-[#F25555] bg-[#F2555515] text-[#F25555]' : 'border-line bg-base text-gray-500'}`}
        >
          <AlertTriangle size={12} />En riesgo
        </button>
        <span className="ml-auto text-xs text-gray-500">{`${filas.length} estudiante(s)`}</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <GraduationCap size={14} className="text-brand-soft" />
          <p className="font-display text-xs font-semibold text-white">
            {`Notas por estudiante · ${periodo ? nombrePeriodo(Number(periodo), encargo.periodos) : 'promedio del ciclo'}`}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-base">
                <ThOrden columna="Estudiante" tabla={tablaNotas} className="px-4 py-3 text-left font-display font-semibold text-gray-400" />
                <ThOrden columna="Sección" tabla={tablaNotas} className="px-3 py-3 text-left font-display font-semibold text-gray-400" />
                {resumen.asignaturas.map((a) => (
                  <ThOrden
                    key={a.id}
                    columna={`asignatura-${a.id}`}
                    tabla={tablaNotas}
                    title={a.nombre}
                    className="px-3 py-3 text-center font-display font-semibold whitespace-nowrap text-gray-400"
                  >
                    {a.codigo || a.nombre}
                  </ThOrden>
                ))}
                <ThOrden columna="Promedio" tabla={tablaNotas} className="px-3 py-3 text-center font-display font-semibold text-gray-400" />
                <ThOrden columna="Asistencia" tabla={tablaNotas} className="px-3 py-3 text-center font-display font-semibold text-gray-400" />
              </tr>
            </thead>
            <tbody>
              {filas.length === 0 && (
                <tr>
                  <td colSpan={resumen.asignaturas.length + 4} className="px-4 py-12 text-center text-xs text-gray-500">
                    No se encontraron estudiantes con los filtros seleccionados.
                  </td>
                </tr>
              )}
              {filasOrdenadas.map((e, i) => {
                const nivel = e.promedio === null ? null : nivelNota(e.promedio);
                return (
                  <tr key={e.id_matricula} className="border-b border-line transition-colors last:border-b-0 hover:bg-line/40">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar persona={e} indice={i} />
                        <div>
                          <p className="font-display font-semibold whitespace-nowrap text-white">{nombreCompleto(e)}</p>
                          <p className="font-mono text-[10px] text-gray-600">{e.codigo_nie}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><GradoSeccion grado="" seccion={e.seccion} /></td>
                    {resumen.asignaturas.map((a) => <Celda key={a.id} valor={e.materias[a.id]} />)}
                    <td className="px-3 py-2.5 text-center">
                      {nivel ? <Pill color={nivel.color}>{formatoNota(e.promedio)}</Pill> : <span className="text-gray-600">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold" style={{ color: colorPorcentaje(e.asistencia) }}>
                      {e.asistencia === null ? '—' : `${e.asistencia}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <BookOpen size={14} className="text-brand-soft" />
          <p className="font-display text-xs font-semibold text-white">
            {`Rendimiento por asignatura${hayFiltro ? ` · ${filas.length} estudiante(s) según los filtros` : ''}`}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-base">
                {['Asignatura', 'Docente(s)', 'Promedio', 'Estudiantes en riesgo', 'Asistencia'].map((h) => (
                  <ThOrden key={h} columna={h} tabla={tablaAsignaturas} className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400" />
                ))}
              </tr>
            </thead>
            <tbody>
              {tablaAsignaturas.ordenar(porAsignatura, VALORES_ASIGNATURAS).map((a) => (
                <tr key={a.id} className="border-b border-line transition-colors last:border-b-0 hover:bg-line/40">
                  <td className="px-4 py-2.5">
                    <p className="font-display font-semibold text-white">{a.nombre}</p>
                    <p className="font-mono text-[10px] text-brand-soft">{a.codigo}</p>
                  </td>
                  <td className="px-4 py-2.5 text-gray-400">{a.docentes.join(', ')}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${(a.promedio || 0) * 10}%`, background: colorNota(a.promedio) }}
                        />
                      </div>
                      <span className="font-semibold" style={{ color: colorNota(a.promedio) }}>{formatoNota(a.promedio)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5" style={{ color: a.enRiesgo ? '#F25555' : '#949bab' }}>{a.enRiesgo}</td>
                  <td className="px-4 py-2.5 font-semibold" style={{ color: colorPorcentaje(a.asistencia) }}>
                    {a.asistencia === null ? '—' : `${a.asistencia}%`}
                  </td>
                </tr>
              ))}
              {porAsignatura.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-gray-500">El grado aún no tiene asignaturas asignadas.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-[11px] text-gray-600">
        Vista de solo lectura. Cada docente registra las notas y la asistencia de su propia asignatura;
        la asistencia corresponde a todo el ciclo.
      </p>
    </div>
  );
}
