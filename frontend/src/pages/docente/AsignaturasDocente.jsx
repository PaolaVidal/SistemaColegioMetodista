import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen, CalendarCheck, Clock, FileText, Layers, Users,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Buscador from '../../components/ui/Buscador';
import Cargando from '../../components/ui/Cargando';
import StatCard from '../../components/ui/StatCard';
import { cargarContextoDocente, cargarRendimientoDocente } from '../../services/portalDocente';
import { nombreCiclo } from '../../utils/formato';
import { nombrePeriodo } from '../../utils/notas';
import {
  GradoSeccion, SelectorCiclo, Vacio, delCiclo, useCarga,
} from './comunes';

const ABREVIATURA = {
  Lunes: 'Lun', Martes: 'Mar', Miércoles: 'Mié', Jueves: 'Jue', Viernes: 'Vie',
};

async function cargar() {
  const [contexto, { evaluaciones }] = await Promise.all([cargarContextoDocente(), cargarRendimientoDocente()]);
  return { ...contexto, evaluaciones };
}

// Asignaturas que imparte el docente: una tarjeta por clase (asignatura en un grado y sección).
export default function AsignaturasDocente() {
  const navegar = useNavigate();
  const { datos, error } = useCarga(cargar, 'No se pudieron cargar sus asignaturas.');
  const [ciclo, setCiclo] = useState(null);
  const [buscar, setBuscar] = useState('');

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando asignaturas..." />;

  const idCiclo = ciclo ?? String(datos.cicloActivo?.id || '');
  const termino = buscar.trim().toLowerCase();
  const clases = delCiclo(datos.clases, idCiclo).filter((c) => !termino
    || `${c.asignatura.nombre} ${c.asignatura.codigo} ${c.grado}`.toLowerCase().includes(termino));
  const cicloPorId = Object.fromEntries(datos.ciclos.map((c) => [c.id, c]));
  const horasSemana = clases.reduce((s, c) => s + c.horarios.length, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={BookOpen} etiqueta="Asignaturas distintas" valor={new Set(clases.map((c) => c.asignatura.id)).size} color="#c2416b" />
        <StatCard icono={Layers} etiqueta="Clases asignadas" valor={clases.length} color="#A78BFA" />
        <StatCard icono={Users} etiqueta="Estudiantes atendidos" valor={new Set(clases.flatMap((c) => c.estudiantes.map((e) => e.id))).size} color="#10B981" />
        <StatCard icono={Clock} etiqueta="Clases por semana" valor={horasSemana} color="#F59E0B" />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <Buscador id="buscar-asignatura-docente" placeholder="Buscar asignatura, código o grado..." valor={buscar} onChange={setBuscar} />
        <SelectorCiclo id="ciclo-asignaturas-docente" ciclos={datos.ciclos} valor={idCiclo} onChange={setCiclo} />
        <span className="ml-auto text-xs text-gray-500">{`${clases.length} clase(s)`}</span>
      </div>

      {clases.length === 0 ? (
        <Vacio icono={BookOpen} titulo="No tiene asignaturas en este ciclo" detalle="El administrador asigna las clases desde Gestión Académica." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {clases.map((c) => {
            const evaluaciones = datos.evaluaciones.filter((e) => e.id_asignacion_curso === c.id);
            const periodos = [...new Set(evaluaciones.map((e) => e.periodo))].sort();
            return (
              <div key={c.id} className="flex flex-col rounded-xl border border-line bg-card p-5 transition-all hover:border-brand/40">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="bg-brand-gradient flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl">
                      <BookOpen size={17} className="text-white" />
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-white">{c.asignatura.nombre}</p>
                      <p className="font-mono text-[10px] text-brand-soft">{c.asignatura.codigo}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-line px-2 py-0.5 text-[10px] whitespace-nowrap text-gray-400">{nombreCiclo(cicloPorId[c.idCiclo])}</span>
                </div>

                {c.asignatura.descripcion && <p className="mb-3 line-clamp-2 text-[11px] text-gray-400">{c.asignatura.descripcion}</p>}

                <div className="mb-3 flex items-center justify-between text-xs">
                  <GradoSeccion grado={c.grado} seccion={c.seccion} />
                  <span className="flex items-center gap-1 text-gray-400"><Users size={12} />{`${c.estudiantes.length} estudiantes`}</span>
                </div>

                <div className="mb-3">
                  <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-gray-600 uppercase">Horario</p>
                  {c.horarios.length === 0 ? (
                    <p className="text-[11px] text-gray-600">Sin horario asignado</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {c.horarios.map((h) => (
                        <span key={h.id} className="rounded-md border border-line bg-base px-2 py-1 font-mono text-[10px] text-gray-300">
                          {`${ABREVIATURA[h.dia] || h.dia} ${h.inicio}–${h.fin}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <p className="mb-4 text-[11px] text-gray-500">
                  {evaluaciones.length
                    ? `${evaluaciones.length} evaluación(es) · ${periodos.map((p) => nombrePeriodo(p, c.periodos)).join(', ')}`
                    : 'Sin evaluaciones creadas'}
                </p>

                <div className="mt-auto grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => navegar('/docente/asistencias', { state: { clase: c.id } })}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-line py-2 font-display text-[11px] font-semibold
                      text-gray-300 transition-colors hover:bg-line hover:text-white"
                  >
                    <CalendarCheck size={12} />Asistencia
                  </button>
                  <button
                    type="button"
                    onClick={() => navegar('/docente/calificaciones', { state: { clase: c.id } })}
                    className="bg-brand-gradient flex items-center justify-center gap-1.5 rounded-lg py-2 font-display text-[11px] font-semibold
                      text-white transition-opacity hover:opacity-90"
                  >
                    <FileText size={12} />Calificaciones
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
