import {
  useCallback, useEffect, useMemo, useState,
} from 'react';
import {
  BadgePercent, Calendar, Lock, Pencil, Plus, Power, Tag, Trash2, UserPlus,
} from 'lucide-react';
import Alerta from '../../../../components/ui/Alerta';
import BotonIcono from '../../../../components/ui/BotonIcono';
import Buscador from '../../../../components/ui/Buscador';
import Cargando from '../../../../components/ui/Cargando';
import ConfirmDialog from '../../../../components/ui/ConfirmDialog';
import SelectFiltro from '../../../../components/ui/SelectFiltro';
import ThOrden from '../../../../components/ui/ThOrden';
import useOrden from '../../../../hooks/useOrden';
import {
  TIPOS_COBRO, cambiarEstadoArancel, cargarAranceles, eliminarArancel, eliminarDescuento,
} from '../../../../services/aranceles';
import { mensajeError } from '../../../../services/api';
import useAuthStore from '../../../../store/authStore';
import {
  dinero, fechaCorta, nombreCiclo, nombreCompleto,
} from '../../../../utils/formato';
import ArancelBloqueadoModal from './ArancelBloqueadoModal';
import ArancelModal from './ArancelModal';
import AsignarArancelModal from './AsignarArancelModal';
import DescuentoModal from './DescuentoModal';

// Valor por el que se ordena cada columna, según la pestaña.
const VALORES_ARANCELES = {
  Concepto: (a) => a.nombre_concepto,
  Tipo: (a) => TIPOS_COBRO[a.tipo_cobro] || a.tipo_cobro,
  Monto: (a) => Number(a.monto_estandar),
  Vence: (a) => a.fecha_vencimiento || `9999-${String(a.dia_vencimiento_mes).padStart(2, '0')}`,
  Mora: (a) => Number(a.recargo_mora),
  Ciclo: (a) => a.ciclo?.fecha_inicio,
  Cuentas: (a) => a.cuentas,
  Descuentos: (a) => a.descuentos,
  Estado: (a) => (a.activo ? 'Activo' : 'Desactivado'),
};
const VALORES_DESCUENTOS = {
  Estudiante: (d) => d.estudiante && nombreCompleto(d.estudiante),
  Arancel: (d) => d.arancel?.nombre_concepto,
  'Monto normal': (d) => Number(d.arancel?.monto_estandar),
  Descuento: (d) => Number(d.porcentaje_descuento),
  Pagará: (d) => Number(d.monto_fijo_ajustado),
  Motivo: (d) => d.motivo,
};

function Encabezado({ columnas, tabla }) {
  return (
    <thead>
      <tr className="border-b border-line bg-base">
        {columnas.map((h) => <ThOrden key={h} columna={h} tabla={tabla} className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400" />)}
      </tr>
    </thead>
  );
}

function mensajeEliminacion({ tipo, registro }) {
  if (tipo === 'descuento') {
    return `¿Eliminar el descuento de ${nombreCompleto(registro.estudiante)}? Sus cuotas pendientes volverán al monto normal.`;
  }
  const extras = [registro.cuentas && `${registro.cuentas} cuenta(s) por cobrar`, registro.descuentos && `${registro.descuentos} descuento(s)`]
    .filter(Boolean);
  return `¿Eliminar el arancel «${registro.nombre_concepto}»?${extras.length ? ` También se eliminarán ${extras.join(' y ')}.` : ''}`;
}

function mensajeEstado({
  nombre_concepto: nombre, activo, sinPagar, canceladas,
}) {
  if (activo) {
    return `¿Desactivar el arancel «${nombre}»? ${sinPagar
      ? `Sus ${sinPagar} cobro(s) sin pagar quedarán como «Cancelado» y ya no se cobrarán. No se eliminan, y los pagos ya recibidos se conservan.`
      : 'No tiene cobros sin pagar.'} Tampoco aparecerá en las matrículas nuevas. Puede activarlo de nuevo cuando quiera.`;
  }
  return `¿Activar el arancel «${nombre}»? ${canceladas
    ? `Sus ${canceladas} cobro(s) cancelados volverán a cobrarse con el saldo que tenían; los que ya vencieron llevarán su recargo por mora.`
    : 'Volverá a aparecer en las matrículas nuevas.'}`;
}

// Pestañas "Aranceles" y "Descuentos y becas" de la página de pagos.
export default function ArancelesDescuentos({ vista, onCambio, onVerPagos }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [idCiclo, setIdCiclo] = useState('');
  const [buscar, setBuscar] = useState('');
  const [modal, setModal] = useState(null); // { tipo: 'arancel' | 'descuento', registro }
  const [eliminando, setEliminando] = useState(null); // { tipo, registro }
  const [asignando, setAsignando] = useState(null); // { arancel, recienCreado }
  const [cambiando, setCambiando] = useState(null); // Arancel que se va a activar o desactivar
  const puedeEliminar = useAuthStore((s) => s.usuario?.rol === 'administrador'); // Secretaría solo desactiva
  const [bloqueado, setBloqueado] = useState(null); // Arancel que no se elimina porque tiene pagos
  const [procesando, setProcesando] = useState(false);
  const tabla = useOrden();

  const cargar = useCallback(async () => {
    try {
      const resultado = await cargarAranceles();
      setDatos(resultado);
      setIdCiclo((actual) => actual || String(resultado.cicloActivo?.id || ''));
      setError('');
    } catch (e) {
      setError(mensajeError(e, 'No se pudieron cargar los aranceles.'));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const termino = buscar.trim().toLowerCase();
  const aranceles = useMemo(() => (datos?.aranceles || [])
    .filter((a) => !idCiclo || String(a.id_ciclo) === idCiclo)
    .filter((a) => !termino || a.nombre_concepto.toLowerCase().includes(termino)), [datos, idCiclo, termino]);
  const descuentos = useMemo(() => (datos?.descuentos || [])
    .filter((d) => !idCiclo || String(d.arancel?.id_ciclo) === idCiclo)
    .filter((d) => !termino || nombreCompleto(d.estudiante).toLowerCase().includes(termino)
      || d.estudiante?.codigo_nie.includes(termino) || String(d.motivo).toLowerCase().includes(termino))
    .sort((a, b) => (a.estudiante?.apellidos || '').localeCompare(b.estudiante?.apellidos || '')), [datos, idCiclo, termino]);

  if (error && !datos) return <Alerta>{error}</Alerta>;
  if (!datos) return <Cargando texto="Cargando aranceles..." />;

  async function alGuardar(mensaje) {
    setModal(null);
    setAviso(mensaje);
    await cargar();
    onCambio?.();
  }

  async function confirmarEliminacion() {
    setProcesando(true);
    try {
      if (eliminando.tipo === 'arancel') await eliminarArancel(eliminando.registro.id);
      else await eliminarDescuento(eliminando.registro.id);
      setEliminando(null);
      await alGuardar(eliminando.tipo === 'arancel' ? 'Arancel eliminado.' : 'Descuento eliminado; las cuotas pendientes volvieron al monto normal.');
    } catch (e) {
      // Se registró un pago después de abrir la página.
      if (e?.response?.status === 409 && e.response.data?.pagos) {
        setBloqueado({ ...eliminando.registro, pagos: e.response.data.pagos });
        setEliminando(null);
        return;
      }
      setError(mensajeError(e, 'No se pudo eliminar.'));
      setEliminando(null);
    } finally {
      setProcesando(false);
    }
  }

  async function confirmarEstado() {
    setProcesando(true);
    try {
      const { activo, cobros } = await cambiarEstadoArancel(cambiando.id, !cambiando.activo);
      const detalle = activo ? `${cobros} cobro(s) volvieron a cobrarse.` : `${cobros} cobro(s) quedaron cancelados.`;
      await alGuardar(`Arancel ${activo ? 'activado' : 'desactivado'}.${cobros ? ` ${detalle}` : ''}`);
    } catch (e) {
      setError(mensajeError(e, 'No se pudo cambiar el estado del arancel.'));
    } finally {
      setCambiando(null);
      setProcesando(false);
    }
  }

  function pedirEliminarArancel(arancel) {
    setAviso('');
    if (arancel.pagos > 0) setBloqueado(arancel);
    else setEliminando({ tipo: 'arancel', registro: arancel });
  }

  const esAranceles = vista === 'aranceles';

  return (
    <div className="space-y-4">
      <Alerta tipo="exito">{aviso}</Alerta>
      <Alerta>{error}</Alerta>

      <div className="rounded-xl border border-line bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Buscador
            id="buscar-aranceles"
            etiqueta={esAranceles ? 'Buscar arancel' : 'Buscar descuento'}
            placeholder={esAranceles ? 'Buscar concepto...' : 'Buscar estudiante, NIE o motivo...'}
            valor={buscar}
            onChange={setBuscar}
          />
          <SelectFiltro id="filtro-ciclo-aranceles" etiqueta="Ciclo" icono={Calendar} valor={idCiclo} onChange={setIdCiclo}>
            {datos.ciclos.map((c) => <option key={c.id} value={c.id}>{nombreCiclo(c)}</option>)}
          </SelectFiltro>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-xs text-gray-500">{`${esAranceles ? aranceles.length : descuentos.length} registros`}</span>
            <button
              type="button"
              onClick={() => { setAviso(''); setModal({ tipo: esAranceles ? 'arancel' : 'descuento', registro: null }); }}
              className="bg-brand-gradient flex items-center gap-2 rounded-lg px-4 py-2 font-display text-xs font-semibold text-white hover:opacity-90"
            >
              <Plus size={14} />{esAranceles ? 'Nuevo arancel' : 'Nuevo descuento o beca'}
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            {esAranceles ? (
              <>
                <Encabezado tabla={tabla} columnas={['Concepto', 'Tipo', 'Monto', 'Vence', 'Mora', 'Ciclo', 'Cuentas', 'Descuentos', 'Estado', 'Acciones']} />
                <tbody>
                  {aranceles.length === 0 && (
                    <tr><td colSpan={10} className="px-4 py-14 text-center text-sm text-gray-500"><Tag size={32} className="mx-auto mb-3 text-gray-700" />Sin aranceles</td></tr>
                  )}
                  {tabla.ordenar(aranceles, VALORES_ARANCELES).map((a) => (
                    <tr key={a.id} className="group border-b border-line hover:bg-line/50">
                      <td className="px-4 py-3 font-display font-semibold text-white">
                        {a.nombre_concepto}
                        {a.protegido && <span className="ml-2 rounded bg-line px-1.5 py-0.5 text-[9px] font-normal text-gray-400">Base</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] ${a.tipo_cobro === 'mensual' ? 'bg-[#8B5CF620] text-[#A78BFA]' : 'bg-line text-gray-300'}`}>
                          {TIPOS_COBRO[a.tipo_cobro] || a.tipo_cobro}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-white">{dinero(a.monto_estandar)}</td>
                      <td className="px-4 py-3 text-gray-300">
                        {a.tipo_cobro === 'mensual' ? `Día ${a.dia_vencimiento_mes} de cada mes` : fechaCorta(a.fecha_vencimiento)}
                      </td>
                      <td className="px-4 py-3 text-[#F59E0B]">{Number(a.recargo_mora) > 0 ? dinero(a.recargo_mora) : '—'}</td>
                      <td className="px-4 py-3 text-gray-400">{nombreCiclo(a.ciclo)}</td>
                      <td className="px-4 py-3 text-gray-300">{a.cuentas}</td>
                      <td className="px-4 py-3 text-gray-300">{a.descuentos}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${a.activo ? 'bg-[#10B98120] text-[#10B981]' : 'bg-line text-gray-400'}`}>
                          {a.activo ? 'Activo' : 'Desactivado'}
                        </span>
                        {a.canceladas > 0 && <p className="mt-0.5 text-[10px] whitespace-nowrap text-gray-500">{`${a.canceladas} cobro(s) cancelados`}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-0.5">
                          {a.activo && (
                            <BotonIcono
                              icono={UserPlus}
                              etiqueta={`Asignar ${a.nombre_concepto}`}
                              color="#60A5FA"
                              onClick={() => { setAviso(''); setError(''); setAsignando({ arancel: a }); }}
                            />
                          )}
                          <BotonIcono icono={Pencil} etiqueta={`Editar ${a.nombre_concepto}`} color="#F59E0B" onClick={() => { setAviso(''); setModal({ tipo: 'arancel', registro: a }); }} />
                          {a.protegido ? (
                            <span title="Arancel base del sistema: no se puede desactivar ni eliminar" className="p-1.5 text-gray-600">
                              <Lock size={14} />
                            </span>
                          ) : (
                            <>
                              <BotonIcono
                                icono={Power}
                                etiqueta={`${a.activo ? 'Desactivar' : 'Activar'} ${a.nombre_concepto}`}
                                color={a.activo ? '#9CA3AF' : '#10B981'}
                                onClick={() => { setAviso(''); setError(''); setCambiando(a); }}
                              />
                              {puedeEliminar && (
                                <BotonIcono icono={Trash2} etiqueta={`Eliminar ${a.nombre_concepto}`} color="#EF4444" onClick={() => pedirEliminarArancel(a)} />
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </>
            ) : (
              <>
                <Encabezado tabla={tabla} columnas={['Estudiante', 'Arancel', 'Monto normal', 'Descuento', 'Pagará', 'Motivo', 'Acciones']} />
                <tbody>
                  {descuentos.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-14 text-center text-sm text-gray-500">
                        <BadgePercent size={32} className="mx-auto mb-3 text-gray-700" />Sin descuentos en este ciclo
                      </td>
                    </tr>
                  )}
                  {tabla.ordenar(descuentos, VALORES_DESCUENTOS).map((d) => (
                    <tr key={d.id} className="group border-b border-line hover:bg-line/50">
                      <td className="px-4 py-3">
                        <p className="font-display font-semibold text-white">{nombreCompleto(d.estudiante)}</p>
                        <p className="font-mono text-[10px] text-gray-500">{d.estudiante?.codigo_nie}</p>
                      </td>
                      <td className="px-4 py-3 text-gray-300">{d.arancel?.nombre_concepto}</td>
                      <td className="px-4 py-3 text-gray-500 line-through">{dinero(d.arancel?.monto_estandar)}</td>
                      <td className="px-4 py-3"><span className="rounded-full bg-[#10B98120] px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">{`${Number(d.porcentaje_descuento)}%`}</span></td>
                      <td className="px-4 py-3 font-semibold text-white">{dinero(d.monto_fijo_ajustado)}</td>
                      <td className="max-w-56 px-4 py-3 text-gray-400">{d.motivo}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-0.5">
                          <BotonIcono icono={Pencil} etiqueta="Editar descuento" color="#F59E0B" onClick={() => { setAviso(''); setModal({ tipo: 'descuento', registro: d }); }} />
                          <BotonIcono icono={Trash2} etiqueta="Eliminar descuento" color="#EF4444" onClick={() => setEliminando({ tipo: 'descuento', registro: d })} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
        </div>
      </div>

      {modal?.tipo === 'arancel' && (
        <ArancelModal
          arancel={modal.registro}
          aranceles={datos.aranceles}
          ciclos={datos.ciclos}
          cicloActivo={datos.cicloActivo}
          onClose={() => setModal(null)}
          onGuardado={(mensaje, creado) => {
            if (creado) setAsignando({ arancel: creado, recienCreado: true });
            return alGuardar(mensaje);
          }}
        />
      )}
      {asignando && (
        <AsignarArancelModal
          arancel={asignando.arancel}
          recienCreado={asignando.recienCreado}
          onClose={() => setAsignando(null)}
          onAsignado={(mensaje) => {
            setAsignando(null);
            return alGuardar(mensaje);
          }}
        />
      )}
      {modal?.tipo === 'descuento' && (
        <DescuentoModal registro={modal.registro} datos={datos} onClose={() => setModal(null)} onGuardado={alGuardar} />
      )}
      {cambiando && (
        <ConfirmDialog
          titulo={cambiando.activo ? 'Desactivar arancel' : 'Activar arancel'}
          mensaje={mensajeEstado(cambiando)}
          textoConfirmar={cambiando.activo ? 'Desactivar' : 'Activar'}
          procesando={procesando}
          onConfirm={confirmarEstado}
          onCancel={() => setCambiando(null)}
        />
      )}
      {bloqueado && (
        <ArancelBloqueadoModal
          arancel={bloqueado}
          onClose={() => setBloqueado(null)}
          onVerPagos={() => onVerPagos(bloqueado)}
        />
      )}
      {eliminando && (
        <ConfirmDialog
          titulo={eliminando.tipo === 'arancel' ? 'Eliminar arancel' : 'Eliminar descuento'}
          mensaje={mensajeEliminacion(eliminando)}
          textoConfirmar="Eliminar"
          procesando={procesando}
          onConfirm={confirmarEliminacion}
          onCancel={() => setEliminando(null)}
        />
      )}
    </div>
  );
}
