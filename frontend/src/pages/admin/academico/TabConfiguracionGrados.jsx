import { useState } from 'react';
import {
  Calendar, CalendarRange, GraduationCap, LoaderCircle, UserCheck,
} from 'lucide-react';
import SectionTitle from '../../../components/ui/SectionTitle';
import SelectFiltro from '../../../components/ui/SelectFiltro';
import { guardarEncargadoGrado, guardarPeriodosGrado } from '../../../services/academico';
import { mensajeError } from '../../../services/api';
import { nombreCiclo } from '../../../utils/formato';
import {
  MAXIMO_PERIODOS, PERIODOS_POR_DEFECTO, nombrePeriodo, tipoPeriodo,
} from '../../../utils/notas';

const CANTIDADES = Array.from({ length: MAXIMO_PERIODOS }, (_, i) => i + 1);

function resumenPeriodos(cantidad) {
  const tipo = tipoPeriodo(cantidad).toLowerCase();
  return `${cantidad} ${cantidad === 1 ? 'período' : `${tipo === 'período' ? 'períodos' : `${tipo}s`}`}`;
}

// Por ciclo y grado: cuántos períodos de evaluación tiene y qué docente es su encargado.
// Los cambios se guardan al elegir una opción y se reflejan en el panel docente.
export default function TabConfiguracionGrados({ datos, onCambio, onError }) {
  const [idCiclo, setIdCiclo] = useState(String(datos.cicloActivo?.id || datos.ciclos[0]?.id || ''));
  const [guardando, setGuardando] = useState('');

  const ciclo = datos.ciclos.find((c) => String(c.id) === idCiclo);
  const docentesActivos = datos.docentes.filter((d) => d.activo);
  const nombreDocente = (d) => `${d.nombres} ${d.apellidos}`;
  const docentePorId = Object.fromEntries(datos.docentes.map((d) => [d.id, d]));

  async function guardar(clave, accion, mensaje) {
    setGuardando(clave);
    try {
      await accion();
      await onCambio(mensaje);
    } catch (e) {
      onError(mensajeError(e, 'No se pudo guardar el cambio.'));
    } finally {
      setGuardando('');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle>{`Períodos y docentes encargados — ${nombreCiclo(ciclo)}`}</SectionTitle>
        <SelectFiltro id="ciclo-configuracion-grados" etiqueta="Ciclo" icono={Calendar} valor={idCiclo} onChange={(v) => v && setIdCiclo(v)}>
          {datos.ciclos.map((c) => <option key={c.id} value={c.id}>{`${nombreCiclo(c)}${c.activo ? ' (activo)' : ''}`}</option>)}
        </SelectFiltro>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-base">
                {['Grado', 'Secciones', 'Períodos de evaluación', 'Docente encargado'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {datos.grados.map((g) => {
                const periodos = datos.periodosGrado.find((p) => String(p.id_ciclo) === idCiclo && p.id_grado === g.id);
                const cantidad = periodos?.cantidad_periodos ?? PERIODOS_POR_DEFECTO;
                const encargado = datos.encargadosGrado
                  .find((e) => String(e.id_ciclo) === idCiclo && e.id_grado === g.id);
                const secciones = datos.secciones.filter((s) => s.id_grado === g.id && String(s.id_ciclo) === idCiclo);
                const docenteActual = encargado && docentePorId[encargado.id_docente];
                return (
                  <tr key={g.id} className="border-b border-line align-top transition-colors last:border-b-0 hover:bg-line/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/15">
                          <GraduationCap size={14} className="text-brand-soft" />
                        </div>
                        <p className="font-display font-semibold whitespace-nowrap text-white">{g.nombre}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-400">
                      {secciones.length ? secciones.map((s) => s.nombre).join(', ') : 'Sin secciones'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <CalendarRange size={13} className="text-gray-500" />
                        <label htmlFor={`periodos-${g.id}`} className="sr-only">{`Períodos de ${g.nombre}`}</label>
                        <select
                          id={`periodos-${g.id}`}
                          className="input-field w-20"
                          value={cantidad}
                          disabled={guardando !== ''}
                          onChange={(e) => {
                            const nueva = Number(e.target.value);
                            guardar(
                              `p${g.id}`,
                              () => guardarPeriodosGrado(periodos, Number(idCiclo), g.id, nueva),
                              `${g.nombre}: ahora tiene ${resumenPeriodos(nueva)} en ${nombreCiclo(ciclo)}.`,
                            );
                          }}
                        >
                          {CANTIDADES.map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                        {guardando === `p${g.id}` && <LoaderCircle size={13} className="animate-spin text-brand" />}
                      </div>
                      <p className="mt-1.5 text-[10px] text-gray-500">
                        {CANTIDADES.slice(0, cantidad).map((p) => nombrePeriodo(p, cantidad)).join(' · ')}
                        {!periodos && ' (por defecto)'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <UserCheck size={13} className={encargado ? 'text-[#10B981]' : 'text-gray-500'} />
                        <label htmlFor={`encargado-${g.id}`} className="sr-only">{`Docente encargado de ${g.nombre}`}</label>
                        <select
                          id={`encargado-${g.id}`}
                          className="input-field min-w-52"
                          value={encargado?.id_docente || ''}
                          disabled={guardando !== ''}
                          onChange={(e) => {
                            const idDocente = e.target.value;
                            const nombre = idDocente ? nombreDocente(docentePorId[idDocente]) : '';
                            guardar(
                              `e${g.id}`,
                              () => guardarEncargadoGrado(encargado, Number(idCiclo), g.id, idDocente),
                              idDocente ? `${nombre} es ahora encargado de ${g.nombre}.` : `${g.nombre} quedó sin docente encargado.`,
                            );
                          }}
                        >
                          <option value="">Sin encargado</option>
                          {docenteActual && !docenteActual.activo && (
                            <option value={docenteActual.id}>{`${nombreDocente(docenteActual)} (inactivo)`}</option>
                          )}
                          {docentesActivos.map((d) => <option key={d.id} value={d.id}>{nombreDocente(d)}</option>)}
                        </select>
                        {guardando === `e${g.id}` && <LoaderCircle size={13} className="animate-spin text-brand" />}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-1 text-[11px] text-gray-600">
        <p>
          Los períodos definen en cuántos cortes evalúan los docentes del grado (2 = semestres, 3 = trimestres).
          No se pueden reducir por debajo del último período que ya tenga evaluaciones.
        </p>
        <p>
          El docente encargado puede consultar en su panel el rendimiento y la asistencia de todo el grado,
          en todas las asignaturas.
        </p>
      </div>
    </div>
  );
}
