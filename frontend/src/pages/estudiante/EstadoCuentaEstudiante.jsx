import { useState } from 'react';
import {
  Cell, Pie, PieChart, ResponsiveContainer, Tooltip,
} from 'recharts';
import {
  AlertTriangle, CheckCircle, Info, Receipt, Wallet,
} from 'lucide-react';
import Alerta from '../../components/ui/Alerta';
import Cargando from '../../components/ui/Cargando';
import Pill from '../../components/ui/Pill';
import StatCard from '../../components/ui/StatCard';
import ThOrden from '../../components/ui/ThOrden';
import useOrden from '../../hooks/useOrden';
import { comprometido } from '../../services/pagos';
import { dinero, fechaCorta } from '../../utils/formato';
import { ESTADOS_CUENTA, PRIORIDAD, iconoConcepto } from '../admin/pagos/estados';
import { Leyenda } from '../admin/dashboard/DashboardWidgets';
import { Vacio, usePortalEstudiante } from './comunes';

function TooltipMonto({ active, payload }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-base px-3 py-2 text-xs text-white">
      <p className="font-semibold">{payload[0].name}</p>
      <p>{dinero(payload[0].value)}</p>
    </div>
  );
}

// Valor por el que se ordena cada columna de "Mis cuotas".
const VALORES = {
  Concepto: (c) => c.concepto,
  Vencimiento: (c) => c.fecha_vencimiento,
  Monto: (c) => c.total,
  Pagado: (c) => c.abonado,
  Saldo: (c) => (c.estadoVisible === 'pagado' ? 0 : c.saldo),
  Estado: (c) => ESTADOS_CUENTA[c.estadoVisible].etiqueta,
};

// Estado de cuenta del estudiante: cuotas, saldos y pagos registrados (solo consulta).
export default function EstadoCuentaEstudiante() {
  const { datos, error } = usePortalEstudiante();
  const [abierta, setAbierta] = useState(null);
  const tabla = useOrden();

  if (!datos) return error ? <Alerta>{error}</Alerta> : <Cargando texto="Cargando estado de cuenta..." />;

  const cuentas = [...datos.cuentas].sort((a, b) => PRIORIDAD[a.estadoVisible] - PRIORIDAD[b.estadoVisible]
    || String(a.fecha_vencimiento).localeCompare(String(b.fecha_vencimiento)));
  const facturado = cuentas.reduce((s, c) => s + comprometido(c), 0);
  const pagado = cuentas.reduce((s, c) => s + c.abonado, 0);
  const saldo = cuentas.reduce((s, c) => s + (c.estadoVisible === 'pagado' ? 0 : c.saldo), 0);
  const vencido = cuentas.filter((c) => c.estadoVisible === 'vencido').reduce((s, c) => s + c.saldo, 0);
  const pagos = cuentas.flatMap((c) => c.pagos.map((p) => ({ ...p, cuenta: c })))
    .sort((a, b) => String(b.fecha_pago).localeCompare(String(a.fecha_pago)));
  const distribucion = [
    { nombre: 'Pagado', valor: Math.round(pagado * 100) / 100, color: ESTADOS_CUENTA.pagado.color },
    { nombre: 'Pendiente', valor: Math.round((saldo - vencido) * 100) / 100, color: ESTADOS_CUENTA.pendiente.color },
    { nombre: 'Vencido', valor: Math.round(vencido * 100) / 100, color: ESTADOS_CUENTA.vencido.color },
  ].filter((d) => d.valor > 0);

  let situacion = {
    texto: 'Al día', detalle: 'No tiene saldos pendientes.', color: '#10B981', icono: CheckCircle,
  };
  if (vencido > 0) {
    situacion = {
      texto: 'Con saldo vencido', detalle: `Tiene ${dinero(vencido)} vencido.`, color: '#EF4444', icono: AlertTriangle,
    };
  } else if (saldo > 0) {
    situacion = {
      texto: 'Con saldo pendiente', detalle: `Tiene ${dinero(saldo)} por pagar.`, color: '#F59E0B', icono: Wallet,
    };
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-xl border p-4" style={{ borderColor: `${situacion.color}40`, background: `${situacion.color}10` }}>
        <situacion.icono size={20} style={{ color: situacion.color }} />
        <div>
          <p className="font-display text-sm font-bold" style={{ color: situacion.color }}>{situacion.texto}</p>
          <p className="text-xs text-gray-400">{situacion.detalle}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icono={Receipt} etiqueta="Total facturado" valor={dinero(facturado)} color="#c2416b" />
        <StatCard icono={CheckCircle} etiqueta="Total pagado" valor={dinero(pagado)} color="#10B981" />
        <StatCard icono={Wallet} etiqueta="Saldo pendiente" valor={dinero(saldo)} color="#F59E0B" />
        <StatCard icono={AlertTriangle} etiqueta="Saldo vencido" valor={dinero(vencido)} color="#EF4444" />
      </div>

      {cuentas.length === 0 ? (
        <Vacio icono={Receipt} titulo="No tiene cuotas registradas" detalle="Aquí verá sus cuotas y pagos cuando secretaría los registre." />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="overflow-hidden rounded-xl border border-line bg-card xl:col-span-2">
            <div className="border-b border-line px-4 py-3">
              <p className="font-display text-xs font-semibold text-white">Mis cuotas</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-line bg-base">
                    {['Concepto', 'Vencimiento', 'Monto', 'Pagado', 'Saldo', 'Estado'].map((h) => (
                      <ThOrden key={h} columna={h} tabla={tabla} className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400" />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tabla.ordenar(cuentas, VALORES).map((c) => {
                    const info = ESTADOS_CUENTA[c.estadoVisible];
                    const Icono = iconoConcepto(c.concepto);
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setAbierta(abierta === c.id ? null : c.id)}
                        className={`cursor-pointer border-b border-line transition-colors last:border-b-0 hover:bg-line/40 ${abierta === c.id ? 'bg-brand/5' : ''}`}
                      >
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-2 text-white"><Icono size={13} className="text-brand-soft" />{c.concepto}</span>
                          {Number(c.monto_mora) > 0 && <span className="text-[10px] text-[#EF4444]">{`Incluye mora de ${dinero(c.monto_mora)}`}</span>}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-gray-400">{fechaCorta(c.fecha_vencimiento)}</td>
                        <td className="px-4 py-3 text-gray-300">{dinero(c.total)}</td>
                        <td className="px-4 py-3 text-[#10B981]">{dinero(c.abonado)}</td>
                        <td className="px-4 py-3 font-semibold text-white">{dinero(c.estadoVisible === 'pagado' ? 0 : c.saldo)}</td>
                        <td className="px-4 py-3">
                          <Pill color={info.color} icono={info.icono}>{info.etiqueta}</Pill>
                          {c.estado === 'cancelado' && <p className="mt-0.5 text-[10px] text-gray-500">Ya no se cobra</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-card p-5">
              <p className="mb-3 font-display text-xs font-semibold text-white">Resumen</p>
              {distribucion.length === 0 ? <p className="py-6 text-center text-xs text-gray-500">Sin montos.</p> : (
                <div className="flex items-center gap-4">
                  <ResponsiveContainer width={110} height={110}>
                    <PieChart>
                      <Pie data={distribucion} dataKey="valor" nameKey="nombre" innerRadius={32} outerRadius={50} strokeWidth={0}>
                        {distribucion.map((d) => <Cell key={d.nombre} fill={d.color} />)}
                      </Pie>
                      <Tooltip content={<TooltipMonto />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="flex-1"><Leyenda items={distribucion.map((d) => ({ ...d, valor: dinero(d.valor) }))} /></div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-line bg-card p-5">
              <p className="mb-3 font-display text-xs font-semibold text-white">
                {abierta ? 'Pagos de la cuota seleccionada' : 'Últimos pagos'}
              </p>
              {(() => {
                const lista = abierta ? pagos.filter((p) => p.id_cuenta_cobrar === abierta) : pagos.slice(0, 6);
                if (lista.length === 0) return <p className="py-4 text-center text-xs text-gray-500">Sin pagos registrados.</p>;
                return lista.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-white">{p.cuenta.concepto}</p>
                      <p className="text-[10px] text-gray-500">{`${fechaCorta(p.fecha_pago)} · ${p.numero_comprobante}`}</p>
                    </div>
                    <p className="font-display text-xs font-bold text-[#10B981]">{dinero(p.monto_pago)}</p>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      <p className="flex items-start gap-2 text-[11px] text-gray-500">
        <Info size={13} className="mt-px flex-shrink-0 text-brand-soft" />
        Los pagos se realizan en secretaría. Si encuentra una diferencia en su estado de cuenta,
        consúltela allí con su comprobante.
      </p>
    </div>
  );
}
