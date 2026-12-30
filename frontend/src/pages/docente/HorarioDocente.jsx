import { useState } from 'react';
import {
  BookOpen, CalendarDays, Clock, Layers, Printer,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Boton from '../../components/ui/Boton';
import Cargando from '../../components/ui/Cargando';
import StatCard from '../../components/ui/StatCard';
import { DIAS, minutos } from '../../services/horarios';
import { cargarContextoDocente, diaDeFecha, hoyISO } from '../../services/portalDocente';
import { nombreCiclo, nombreCompleto } from '../../utils/formato';
import CuadriculaHorario from '../admin/horarios/CuadriculaHorario';
import {
  GradoSeccion, SelectorCiclo, Vacio, delCiclo, useCarga,
} from './comunes';
import SemanaEvaluacionesDocente from './SemanaEvaluacionesDocente';

// Colores bien diferenciados entre sí (el docente suele tener pocas asignaturas a la vez).
const COLORES = ['#60A5FA', '#10B981', '#8B5CF6', '#F59E0B', '#c2416b', '#14B8A6', '#F97316', '#A3E635'];

function horasTexto(totalMinutos) {
  const h = Math.floor(totalMinutos / 60);
  const m = totalMinutos % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// Horario semanal del docente: todas sus clases del ciclo en la cuadrícula (solo lectura).
export default function HorarioDocente() {
  const { datos, error } = useCarga(cargarContextoDocente, 'No se pudo cargar su horario.');
  const [ciclo, setCiclo] = useState(null);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando horario..." />;

  const idCiclo = ciclo ?? String(datos.cicloActivo?.id || '');
  const clases = delCiclo(datos.clases, idCiclo);
  const asignaturas = [...new Set(clases.map((c) => c.asignatura.nombre))].sort();
  const colorDe = (nombre) => COLORES[asignaturas.indexOf(nombre) % COLORES.length];

  const bloques = clases.flatMap((c) => c.horarios.map((h) => ({
    id: h.id,
    dia_semana: h.dia,
    inicio: h.inicio,
    fin: h.fin,
    asignacion: {
      asignatura: c.asignatura.nombre, grado: c.grado, seccion: c.seccion, color: colorDe(c.asignatura.nombre),
    },
  })));
  const totalMinutos = bloques.reduce((s, b) => s + minutos(b.fin) - minutos(b.inicio), 0);
  const hoy = diaDeFecha(hoyISO());
  const deHoy = bloques.filter((b) => b.dia_semana === hoy).sort((a, b) => a.inicio.localeCompare(b.inicio));

  return (
    <div className="space-y-4">
      <SemanaEvaluacionesDocente />
      <div className="no-imprimir grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={BookOpen} etiqueta="Clases por semana" valor={bloques.length} color="#c2416b" />
        <StatCard icono={Clock} etiqueta="Horas frente a grupo" valor={horasTexto(totalMinutos)} color="#10B981" />
        <StatCard icono={CalendarDays} etiqueta="Días con clase" valor={new Set(bloques.map((b) => b.dia_semana)).size} color="#A78BFA" />
        <StatCard icono={Layers} etiqueta="Clases hoy" valor={deHoy.length} color="#F59E0B" />
      </div>

      <div className="no-imprimir flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <SelectorCiclo id="ciclo-horario-docente" ciclos={datos.ciclos} valor={idCiclo} onChange={setCiclo} />
        <div className="flex flex-wrap gap-1.5">
          {asignaturas.map((a) => (
            <span key={a} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[10px] text-gray-300">
              <span className="h-2 w-2 rounded-full" style={{ background: colorDe(a) }} />{a}
            </span>
          ))}
        </div>
        <Boton variante="secundario" onClick={() => window.print()} className="ml-auto"><Printer size={13} />Imprimir</Boton>
      </div>

      {bloques.length === 0 ? (
        <Vacio icono={CalendarDays} titulo="No tiene clases con horario en este ciclo" detalle="El administrador define los horarios en el módulo Horarios." />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
          <div className="zona-impresion overflow-hidden rounded-xl border border-line bg-card xl:col-span-3">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="font-display text-xs font-semibold text-white">
                {`Horario de ${datos.docente ? nombreCompleto(datos.docente) : 'clases'} · ${nombreCiclo(datos.ciclos.find((c) => String(c.id) === idCiclo))}`}
              </p>
            </div>
            <div className="overflow-x-auto">
              <CuadriculaHorario bloques={bloques} vista="docente" edicion={false} />
            </div>
          </div>

          <div className="no-imprimir space-y-4">
            <div className="rounded-xl border border-line bg-card p-4">
              <p className="mb-3 flex items-center gap-2 font-display text-xs font-semibold text-white">
                <Clock size={13} className="text-brand-soft" />{`Hoy · ${hoy}`}
              </p>
              {deHoy.length === 0 ? <p className="py-4 text-center text-[11px] text-gray-500">Sin clases hoy.</p> : deHoy.map((b) => (
                <div key={b.id} className="mb-2 rounded-lg border-l-2 bg-base px-3 py-2 last:mb-0" style={{ borderColor: b.asignacion.color }}>
                  <p className="font-mono text-[10px] text-gray-500">{`${b.inicio}–${b.fin}`}</p>
                  <p className="text-xs font-semibold text-white">{b.asignacion.asignatura}</p>
                  <div className="text-[11px]"><GradoSeccion grado={b.asignacion.grado} seccion={b.asignacion.seccion} /></div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-line bg-card p-4">
              <p className="mb-3 font-display text-xs font-semibold text-white">Carga por día</p>
              {DIAS.map((d) => {
                const delDia = bloques.filter((b) => b.dia_semana === d);
                const total = delDia.reduce((s, b) => s + minutos(b.fin) - minutos(b.inicio), 0);
                return (
                  <div key={d} className="mb-2 last:mb-0">
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className={d === hoy ? 'text-brand-soft' : 'text-gray-400'}>{d}</span>
                      <span className="text-gray-500">{`${delDia.length} clase(s) · ${horasTexto(total)}`}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-line">
                      <div className="bg-brand-gradient h-full rounded-full" style={{ width: `${Math.min(100, (total / 360) * 100)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
