import { useState } from 'react';
import {
  BookOpen, Clock, Layers, Users,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Buscador from '../../components/ui/Buscador';
import Cargando from '../../components/ui/Cargando';
import Drawer from '../../components/ui/Drawer';
import StatCard from '../../components/ui/StatCard';
import { DIAS_SEMANA, cargarContextoDocente } from '../../services/portalDocente';
import { nombreCiclo, nombreCompleto } from '../../utils/formato';
import {
  Avatar, SelectorCiclo, Vacio, delCiclo, useCarga,
} from './comunes';

function ListaEstudiantes({ seccion, onClose }) {
  const [buscar, setBuscar] = useState('');
  const termino = buscar.trim().toLowerCase();
  const lista = seccion.estudiantes.filter((e) => !termino
    || nombreCompleto(e).toLowerCase().includes(termino) || e.codigo_nie.includes(termino));
  return (
    <Drawer
      titulo={`${seccion.grado} — Sección ${seccion.nombre}`}
      subtitulo={`${seccion.estudiantes.length} estudiante(s) matriculados · ${nombreCiclo(seccion.ciclo)}`}
      encabezado={(
        <div className="bg-brand-gradient flex h-10 w-10 items-center justify-center rounded-xl font-display text-sm font-bold text-white">
          {seccion.nombre}
        </div>
      )}
      onClose={onClose}
    >
      <div className="space-y-3 p-6">
        <Buscador id="buscar-en-seccion" placeholder="Buscar estudiante..." valor={buscar} onChange={setBuscar} />
        <div className="overflow-hidden rounded-xl border border-line">
          {lista.map((e, i) => (
            <div key={e.idMatricula} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
              <span className="w-5 text-right font-mono text-[10px] text-gray-600">{i + 1}</span>
              <Avatar persona={e} indice={i} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-xs font-semibold text-white">{`${e.apellidos}, ${e.nombres}`}</p>
                <p className="truncate text-[10px] text-gray-500">{e.correo || 'Sin correo'}</p>
              </div>
              <span className="font-mono text-[10px] text-gray-500">{e.codigo_nie}</span>
            </div>
          ))}
          {lista.length === 0 && <p className="px-4 py-6 text-center text-xs text-gray-500">Sin resultados</p>}
        </div>
      </div>
    </Drawer>
  );
}

// Secciones (grupos) donde el docente imparte al menos una clase.
export default function SeccionesDocente() {
  const { datos, error } = useCarga(cargarContextoDocente, 'No se pudieron cargar sus secciones.');
  const [ciclo, setCiclo] = useState(null);
  const [abierta, setAbierta] = useState(null);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando secciones..." />;

  const idCiclo = ciclo ?? String(datos.cicloActivo?.id || '');
  const secciones = delCiclo(datos.secciones, idCiclo);
  const totalEstudiantes = secciones.reduce((s, x) => s + x.estudiantes.length, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={Layers} etiqueta="Secciones" valor={secciones.length} color="#c2416b" />
        <StatCard icono={Users} etiqueta="Estudiantes en total" valor={totalEstudiantes} color="#10B981" />
        <StatCard icono={BookOpen} etiqueta="Clases impartidas" valor={secciones.reduce((s, x) => s + x.clases.length, 0)} color="#A78BFA" />
        <StatCard
          icono={Clock}
          etiqueta="Promedio por sección"
          valor={secciones.length ? Math.round(totalEstudiantes / secciones.length) : 0}
          color="#F59E0B"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <SelectorCiclo id="ciclo-secciones-docente" ciclos={datos.ciclos} valor={idCiclo} onChange={setCiclo} />
        <span className="ml-auto text-xs text-gray-500">{`${secciones.length} sección(es)`}</span>
      </div>

      {secciones.length === 0 ? (
        <Vacio icono={Layers} titulo="No tiene secciones en este ciclo" detalle="Las secciones aparecen cuando se le asigna una clase en ellas." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {secciones.map((s) => {
            const ocupacion = s.capacidad
              ? Math.min(100, Math.round((s.estudiantes.length / s.capacidad) * 100))
              : null;
            const sesiones = s.clases.flatMap((c) => c.horarios);
            return (
              <div key={s.id} className="flex flex-col rounded-xl border border-line bg-card p-5 transition-all hover:border-brand/40">
                <div className="mb-4 flex items-center gap-3">
                  <div className="bg-brand-gradient flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl font-display text-lg font-bold text-white">
                    {s.nombre}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-bold text-white">{s.grado}</p>
                    <p className="text-[11px] text-gray-500">{`Sección ${s.nombre} · ${nombreCiclo(s.ciclo)}`}</p>
                  </div>
                </div>

                <div className="mb-4">
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="text-gray-400">Matriculados</span>
                    <span className="font-semibold text-white">{`${s.estudiantes.length}${s.capacidad ? ` / ${s.capacidad}` : ''}`}</span>
                  </div>
                  {ocupacion !== null && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-line">
                      <div className="bg-brand-gradient h-full rounded-full" style={{ width: `${ocupacion}%` }} />
                    </div>
                  )}
                </div>

                <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-gray-600 uppercase">Sus clases en esta sección</p>
                <div className="mb-4 space-y-1.5">
                  {s.clases.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg border border-line bg-base px-3 py-2">
                      <span className="flex items-center gap-1.5 text-xs text-gray-200"><BookOpen size={11} className="text-brand-soft" />{c.asignatura.nombre}</span>
                      <span className="text-[10px] text-gray-500">{`${c.horarios.length} clase(s)/sem.`}</span>
                    </div>
                  ))}
                </div>

                <div className="mb-4 flex gap-1">
                  {DIAS_SEMANA.map((d) => {
                    const cantidad = sesiones.filter((h) => h.dia === d).length;
                    return (
                      <div
                        key={d}
                        title={`${d}: ${cantidad} clase(s)`}
                        className={`flex-1 rounded py-1 text-center text-[10px] font-semibold
                          ${cantidad ? 'bg-brand/15 text-brand-soft' : 'bg-line/50 text-gray-600'}`}
                      >
                        {d.slice(0, 2)}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setAbierta(s)}
                  className="mt-auto flex items-center justify-center gap-1.5 rounded-lg border border-line py-2 font-display text-[11px]
                    font-semibold text-gray-300 transition-colors hover:bg-line hover:text-white"
                >
                  <Users size={12} />Ver estudiantes
                </button>
              </div>
            );
          })}
        </div>
      )}

      {abierta && <ListaEstudiantes seccion={abierta} onClose={() => setAbierta(null)} />}
    </div>
  );
}
