import { useCallback, useMemo, useState } from 'react';
import {
  Ban, CheckCircle, Filter, Layers, Lock, Pencil, Plus, RotateCcw, ShieldAlert, Trash2, UserX, Users,
} from 'lucide-react';
import Alerta from '../../../components/ui/Alerta';
import Boton from '../../../components/ui/Boton';
import BotonIcono from '../../../components/ui/BotonIcono';
import Buscador from '../../../components/ui/Buscador';
import Cargando from '../../../components/ui/Cargando';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import Desplegable from '../../../components/ui/Desplegable';
import Field from '../../../components/ui/Field';
import ModalFormulario from '../../../components/ui/ModalFormulario';
import Paginacion from '../../../components/ui/Paginacion';
import Pill from '../../../components/ui/Pill';
import SelectFiltro from '../../../components/ui/SelectFiltro';
import StatCard from '../../../components/ui/StatCard';
import ThOrden from '../../../components/ui/ThOrden';
import useOrden from '../../../hooks/useOrden';
import { mensajeError } from '../../../services/api';
import {
  cambiarEstadoDemerito, eliminarDemerito, guardarDemerito, obtenerDemeritos, obtenerEstudiantesDemeritos,
} from '../../../services/demeritos';
import useAuthStore from '../../../store/authStore';
import { fechaDeInstante, nombreCompleto } from '../../../utils/formato';
import { Avatar, GradoSeccion, useCarga } from '../../docente/comunes';

const POR_PAGINA = 25;
const MAXIMO_MOTIVO = 1000;
const ESTADOS = {
  vigente: { etiqueta: 'Vigente', color: '#F25555', icono: ShieldAlert },
  anulado: { etiqueta: 'Anulado', color: '#9CA3AF', icono: Ban },
};

async function cargar() {
  const [demeritos, estudiantes] = await Promise.all([obtenerDemeritos(), obtenerEstudiantesDemeritos()]);
  return { demeritos, estudiantes };
}

function normalizar(texto) {
  return String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function claveSeccion(fila) {
  return fila.grado ? `${fila.grado}|${fila.seccion}` : '';
}

function DemeritoModal({
  demerito, estudiantes, onGuardar, onClose,
}) {
  const [form, setForm] = useState({
    idEstudiante: String(demerito.id_estudiante || ''),
    motivo: demerito.motivo || '',
    estado: demerito.estado ?? true,
  });
  // Agrupados por grado y sección; el buscador del desplegable filtra por nombre o NIE.
  const opciones = estudiantes.map((e) => ({
    valor: String(e.id),
    texto: `${e.apellidos}, ${e.nombres} · ${e.codigo_nie}`,
    resumen: `${nombreCompleto(e)}${e.grado ? ` — ${e.grado} ${e.seccion}` : ''}`,
    grupo: e.grado ? `${e.grado} — Sección ${e.seccion}` : 'Sin matrícula vigente',
  }));

  function validar() {
    if (!form.idEstudiante) return 'Seleccione el estudiante.';
    if (!form.motivo.trim()) return 'Escriba el motivo del demérito.';
    return '';
  }

  return (
    <ModalFormulario
      titulo={demerito.id ? 'Editar demérito' : 'Nuevo demérito'}
      subtitulo="Falta de conducta del estudiante. Queda registrado a su nombre con la fecha de hoy."
      textoGuardar={demerito.id ? 'Guardar cambios' : 'Registrar demérito'}
      ancho="max-w-xl"
      validar={validar}
      onGuardar={() => onGuardar({ ...form, id: demerito.id })}
      onClose={onClose}
    >
      <Field id="demerito-estudiante" etiqueta="Estudiante">
        <Desplegable
          id="demerito-estudiante"
          etiqueta="Seleccione un estudiante..."
          icono={Users}
          valor={form.idEstudiante}
          onChange={(v) => setForm({ ...form, idEstudiante: v })}
          opciones={opciones}
          completo
        />
      </Field>
      <Field id="demerito-motivo" etiqueta="Motivo">
        <textarea
          id="demerito-motivo"
          className="input-field min-h-28 resize-y"
          maxLength={MAXIMO_MOTIVO}
          placeholder="Ej.: Uso del celular durante la clase después de dos llamados de atención."
          value={form.motivo}
          onChange={(e) => setForm({ ...form, motivo: e.target.value })}
        />
        <p className="mt-1 text-right text-[10px] text-gray-600">{`${form.motivo.length}/${MAXIMO_MOTIVO}`}</p>
      </Field>
      {demerito.id && (
        <Field id="demerito-estado" etiqueta="Estado">
          <select
            id="demerito-estado"
            className="input-field"
            value={form.estado ? 'vigente' : 'anulado'}
            onChange={(e) => setForm({ ...form, estado: e.target.value === 'vigente' })}
          >
            <option value="vigente">Vigente (cuenta en el historial del estudiante)</option>
            <option value="anulado">Anulado (registrado por error o revocado)</option>
          </select>
        </Field>
      )}
    </ModalFormulario>
  );
}

// Valor por el que se ordena cada columna de la tabla.
const VALORES = {
  Estudiante: nombreCompleto,
  'Grado / Sección': (d) => d.grado && [d.grado, d.seccion],
  Motivo: (d) => d.motivo,
  'Registrado por': (d) => d.registrado_por_nombre,
  Fecha: (d) => d.created_at,
  Estado: (d) => (d.estado ? 'Vigente' : 'Anulado'),
};

// Deméritos de conducta. El administrador los gestiona para todos los estudiantes; el docente, para los
// estudiantes de sus secciones (y solo modifica los que él registró). La API aplica esas reglas.
export default function Demeritos() {
  const esDocente = useAuthStore((s) => s.usuario?.rol) === 'docente';
  const { datos, error, recargar } = useCarga(cargar, 'No se pudieron cargar los deméritos.');
  const [buscar, setBuscar] = useState('');
  const [seccion, setSeccion] = useState('');
  const [estado, setEstado] = useState('');
  const [soloMios, setSoloMios] = useState(false);
  const [pagina, setPagina] = useState(1);
  const tabla = useOrden(() => setPagina(1));
  const [modal, setModal] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [aviso, setAviso] = useState({ tipo: 'exito', texto: '' });

  const secciones = useMemo(() => {
    const unicas = new Map((datos?.estudiantes || []).filter((e) => e.grado).map((e) => [claveSeccion(e), e]));
    return [...unicas.values()].sort((a, b) => a.grado.localeCompare(b.grado, 'es', { numeric: true }) || a.seccion.localeCompare(b.seccion));
  }, [datos]);

  const filtrados = useMemo(() => {
    if (!datos) return [];
    const termino = normalizar(buscar.trim());
    return datos.demeritos
      .filter((d) => !seccion || claveSeccion(d) === seccion)
      .filter((d) => !estado || (estado === 'vigente') === d.estado)
      .filter((d) => !soloMios || d.puede_editar)
      .filter((d) => !termino || normalizar(`${d.nombres} ${d.apellidos} ${d.codigo_nie} ${d.motivo} ${d.registrado_por_nombre}`).includes(termino));
  }, [datos, buscar, seccion, estado, soloMios]);

  const filtrar = (cambiar) => (valor) => { cambiar(valor); setPagina(1); };

  const actualizar = useCallback(async (mensaje) => {
    await recargar();
    setAviso({ tipo: 'exito', texto: mensaje });
  }, [recargar]);

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando deméritos..." />;

  const vigentes = datos.demeritos.filter((d) => d.estado);
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = tabla.ordenar(filtrados, VALORES).slice((paginaActual - 1) * POR_PAGINA, paginaActual * POR_PAGINA);

  async function guardar(form) {
    await guardarDemerito(form);
    setModal(null);
    await actualizar(form.id ? 'Demérito actualizado.' : 'Demérito registrado.');
  }

  async function cambiarEstado(demerito) {
    try {
      await cambiarEstadoDemerito(demerito.id, !demerito.estado);
      await actualizar(demerito.estado ? 'Demérito anulado.' : 'Demérito reactivado.');
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo cambiar el estado.') });
    }
  }

  async function confirmarEliminar() {
    setProcesando(true);
    try {
      await eliminarDemerito(eliminando.id);
      await actualizar('Demérito eliminado.');
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e, 'No se pudo eliminar el demérito.') });
    } finally {
      setEliminando(null);
      setProcesando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={ShieldAlert} etiqueta="Deméritos vigentes" valor={vigentes.length} color="#F25555" />
        <StatCard icono={UserX} etiqueta="Estudiantes con deméritos" valor={new Set(vigentes.map((d) => d.id_estudiante)).size} color="#F59E0B" />
        <StatCard icono={Ban} etiqueta="Anulados" valor={datos.demeritos.length - vigentes.length} color="#9CA3AF" />
        <StatCard
          icono={Users}
          etiqueta={esDocente ? 'Estudiantes a su cargo' : 'Estudiantes registrados'}
          valor={datos.estudiantes.length}
          color="#e58fa8"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-4">
        <Buscador id="buscar-demerito" placeholder="Buscar estudiante, NIE o motivo..." valor={buscar} onChange={filtrar(setBuscar)} />
        <SelectFiltro id="seccion-demeritos" etiqueta="Todas las secciones" icono={Layers} valor={seccion} onChange={filtrar(setSeccion)}>
          {secciones.map((s) => <option key={claveSeccion(s)} value={claveSeccion(s)}>{`${s.grado} — Sección ${s.seccion}`}</option>)}
        </SelectFiltro>
        <SelectFiltro id="estado-demeritos" etiqueta="Todos los estados" icono={Filter} valor={estado} onChange={filtrar(setEstado)}>
          {Object.entries(ESTADOS).map(([valor, e]) => <option key={valor} value={valor}>{e.etiqueta}</option>)}
        </SelectFiltro>
        {esDocente && (
          <label htmlFor="solo-mios" className="flex cursor-pointer items-center gap-2 text-xs text-gray-300">
            <input id="solo-mios" type="checkbox" className="accent-brand" checked={soloMios} onChange={(e) => filtrar(setSoloMios)(e.target.checked)} />
            Solo los que registré
          </label>
        )}
        <Boton onClick={() => setModal({})} deshabilitado={datos.estudiantes.length === 0} className="ml-auto">
          <Plus size={13} />Nuevo demérito
        </Boton>
      </div>

      <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-base">
                {['Estudiante', 'Grado / Sección', 'Motivo', 'Registrado por', 'Fecha', 'Estado', ''].map((h) => (
                  <ThOrden key={h} columna={h} tabla={tabla} className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400" />
                ))}
              </tr>
            </thead>
            <tbody>
              {visibles.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-14 text-center">
                    <ShieldAlert size={36} className="mx-auto mb-3 text-gray-700" />
                    <p className="text-sm text-gray-500">
                      {datos.demeritos.length ? 'Ningún demérito coincide con los filtros' : 'No hay deméritos registrados'}
                    </p>
                    <p className="mt-1 text-xs text-gray-600">Use «Nuevo demérito» para registrar una falta de conducta.</p>
                  </td>
                </tr>
              )}
              {visibles.map((d, i) => {
                const info = d.estado ? ESTADOS.vigente : ESTADOS.anulado;
                return (
                  <tr key={d.id} className="group border-b border-line transition-colors hover:bg-line/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar persona={d} indice={i} />
                        <div>
                          <p className="font-display font-semibold whitespace-nowrap text-white">{nombreCompleto(d)}</p>
                          <p className="font-mono text-[10px] text-gray-600">{d.codigo_nie}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">{d.grado ? <GradoSeccion grado={d.grado} seccion={d.seccion} /> : <span className="text-gray-600">Sin matrícula</span>}</td>
                    <td className="max-w-md px-4 py-3">
                      <p className={`line-clamp-2 whitespace-pre-line ${d.estado ? 'text-gray-200' : 'text-gray-500 line-through'}`} title={d.motivo}>{d.motivo}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="text-gray-300">{d.puede_editar && esDocente ? 'Usted' : d.registrado_por_nombre}</p>
                      {d.rol_registro && <p className="text-[10px] text-gray-600">{d.rol_registro}</p>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-400">{fechaDeInstante(d.created_at)}</td>
                    <td className="px-4 py-3"><Pill color={info.color} icono={info.icono}>{info.etiqueta}</Pill></td>
                    <td className="px-4 py-3">
                      {d.puede_editar ? (
                        <div className="flex items-center justify-end gap-1">
                          <BotonIcono
                            icono={d.estado ? Ban : RotateCcw}
                            etiqueta={d.estado ? 'Anular' : 'Reactivar'}
                            color={d.estado ? '#9CA3AF' : '#10B981'}
                            onClick={() => cambiarEstado(d)}
                          />
                          <BotonIcono icono={Pencil} etiqueta="Editar" color="#e58fa8" onClick={() => setModal(d)} />
                          <BotonIcono icono={Trash2} etiqueta="Eliminar" color="#F25555" onClick={() => setEliminando(d)} />
                        </div>
                      ) : (
                        <span className="flex justify-end text-gray-600" title="Registrado por otro usuario: solo puede consultarlo">
                          <Lock size={13} />
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtrados.length > POR_PAGINA && (
          <Paginacion
            pagina={paginaActual}
            totalPaginas={totalPaginas}
            total={filtrados.length}
            porPagina={POR_PAGINA}
            onCambiar={setPagina}
            unidad="deméritos"
          />
        )}
      </div>

      {modal && (
        <DemeritoModal
          demerito={modal}
          estudiantes={datos.estudiantes}
          onGuardar={guardar}
          onClose={() => setModal(null)}
        />
      )}
      {eliminando && (
        <ConfirmDialog
          titulo="Eliminar demérito"
          mensaje={`¿Eliminar el demérito de ${nombreCompleto(eliminando)}? Si solo fue un error, puede anularlo para conservar el historial.`}
          textoConfirmar="Eliminar"
          procesando={procesando}
          onConfirm={confirmarEliminar}
          onCancel={() => setEliminando(null)}
        />
      )}
      <p className="flex items-center gap-1.5 text-[11px] text-gray-600">
        <CheckCircle size={11} />
        {esDocente
          ? 'Puede registrar deméritos a los estudiantes de sus secciones. '
            + 'Los registrados por otros usuarios son de solo lectura.'
          : 'Puede registrar y modificar deméritos de cualquier estudiante.'}
      </p>
    </div>
  );
}
