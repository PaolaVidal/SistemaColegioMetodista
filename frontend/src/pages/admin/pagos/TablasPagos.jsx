import {
  CalendarClock, CheckCircle, DollarSign, Eye, Trash2, Users, Wallet,
} from 'lucide-react';
import BotonIcono from '../../../components/ui/BotonIcono';
import Pill from '../../../components/ui/Pill';
import ThOrden from '../../../components/ui/ThOrden';
import { diasVencido, porCobrar } from '../../../services/pagos';
import {
  dinero, fechaCorta, iniciales, nombreCompleto,
} from '../../../utils/formato';
import { ESTADOS_CUENTA, iconoConcepto } from './estados';

// Valor por el que se ordena cada columna, según la tabla. Pagos.jsx ordena antes de paginar.
const VALORES_CUENTAS = {
  Estudiante: (c) => c.estudiante && nombreCompleto(c.estudiante),
  Concepto: (c) => c.concepto,
  Vencimiento: (c) => c.fecha_vencimiento,
  Monto: (c) => c.total,
  Saldo: (c) => c.saldo,
  Estado: (c) => ESTADOS_CUENTA[c.estadoVisible].etiqueta,
};
export const VALORES_PAGOS = {
  cuentas: VALORES_CUENTAS,
  pendientes: VALORES_CUENTAS,
  estados: {
    Estudiante: nombreCompleto,
    'Total comprometido': (e) => e.total,
    Pagado: (e) => e.pagado,
    Pendiente: (e) => e.pendiente,
    Vencido: (e) => e.vencido,
    Progreso: (e) => (e.total > 0 ? e.pagado / e.total : 0),
  },
  recibidos: {
    Estudiante: (p) => p.estudiante && nombreCompleto(p.estudiante),
    Concepto: (p) => p.concepto,
    Cuenta: (p) => p.cuenta?.concepto,
    'Fecha de pago': (p) => p.fecha_pago,
    Comprobante: (p) => p.numero_comprobante,
    Monto: (p) => Number(p.monto_pago),
  },
};

function Encabezados({ columnas, tabla }) {
  return (
    <thead>
      <tr className="border-b border-line bg-base">
        {columnas.map((h) => (
          <ThOrden key={h} columna={h} tabla={tabla} className="px-4 py-3 text-left font-display font-semibold whitespace-nowrap text-gray-400" />
        ))}
      </tr>
    </thead>
  );
}

function FilaVacia({ columnas, icono: Icono, texto }) {
  return (
    <tr>
      <td colSpan={columnas} className="px-4 py-14 text-center">
        <Icono size={36} className="mx-auto mb-3 text-gray-700" />
        <p className="text-sm text-gray-500">{texto}</p>
      </td>
    </tr>
  );
}

function CeldaEstudiante({ estudiante, alerta }) {
  let fondo = 'bg-brand-gradient';
  if (alerta === 'vencido') fondo = 'bg-[#B91C1C]';
  else if (alerta === 'pendiente') fondo = 'bg-[#D97706]';
  return (
    <div className="flex items-center gap-2.5">
      <div className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${fondo}`}>
        {iniciales(estudiante?.nombres, estudiante?.apellidos)}
      </div>
      <div>
        <p className="font-display font-semibold text-white">{nombreCompleto(estudiante)}</p>
        <p className="text-[10px] text-gray-500">
          {estudiante?.grado ? `${estudiante.grado} · Sec. ${estudiante.seccion}` : estudiante?.codigo_nie}
        </p>
      </div>
    </div>
  );
}

function BotonesCuenta({
  cuenta, onVer, onPagar, onReagendar, onQuitar,
}) {
  return (
    <div className="flex items-center gap-1">
      {porCobrar(cuenta) && (
        <>
          <BotonIcono
            icono={Wallet}
            etiqueta={`Registrar pago de ${nombreCompleto(cuenta.estudiante)}`}
            texto="Registrar pago"
            color="#10B981"
            onClick={() => onPagar(cuenta)}
          />
          <BotonIcono
            icono={CalendarClock}
            etiqueta={`Reagendar cobro de ${nombreCompleto(cuenta.estudiante)}`}
            color="#F59E0B"
            onClick={() => onReagendar(cuenta)}
          />
          <BotonIcono
            icono={Trash2}
            etiqueta={`Quitar cobro a ${nombreCompleto(cuenta.estudiante)}`}
            color="#EF4444"
            onClick={() => onQuitar(cuenta)}
          />
        </>
      )}
      <BotonIcono
        icono={Eye}
        etiqueta={`Ver estado de cuenta de ${nombreCompleto(cuenta.estudiante)}`}
        texto="Ver cuenta"
        color="#e58fa8"
        onClick={() => onVer(cuenta.id_estudiante)}
      />
    </div>
  );
}

// Cuentas por cobrar (pestañas "Cuentas" y "Pendientes").
export function TablaCuentas({
  cuentas, tabla, onVer, onPagar, onReagendar, onQuitar, vacio = 'Sin resultados',
}) {
  return (
    <table className="w-full text-xs">
      <Encabezados tabla={tabla} columnas={['Estudiante', 'Concepto', 'Vencimiento', 'Monto', 'Saldo', 'Estado', '']} />
      <tbody>
        {cuentas.length === 0 && <FilaVacia columnas={7} icono={CheckCircle} texto={vacio} />}
        {cuentas.map((c) => {
          const Icono = iconoConcepto(c.concepto);
          const estado = ESTADOS_CUENTA[c.estadoVisible];
          return (
            <tr key={c.id} className="group border-b border-line transition-colors hover:bg-line/30">
              <td className="px-4 py-3"><CeldaEstudiante estudiante={c.estudiante} alerta={c.estado} /></td>
              <td className="px-4 py-3">
                <span className="flex items-center gap-2 text-gray-300">
                  <Icono size={12} className="text-brand-soft" />{c.concepto}
                  {c.conDescuento && <span className="rounded-full bg-[#10B98120] px-1.5 py-0.5 text-[9px] font-semibold text-[#10B981]">Descuento</span>}
                </span>
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-gray-400">{fechaCorta(c.fecha_vencimiento)}</td>
              <td className="px-4 py-3">
                <p className={`font-display font-bold ${c.estado === 'cancelado' ? 'text-gray-500 line-through' : 'text-white'}`}>
                  {dinero(c.total)}
                </p>
                {c.abonado > 0 && c.estado !== 'pagado' && (
                  <p className="text-[10px] text-brand-soft">{`Abonado ${dinero(c.abonado)}`}</p>
                )}
              </td>
              <td className="px-4 py-3 font-display font-bold" style={{ color: c.saldo > 0 ? estado.color : '#6B7280' }}>
                {dinero(c.saldo)}
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <Pill color={estado.color} icono={estado.icono}>{estado.etiqueta}</Pill>
                  {c.estado === 'vencido' && (
                    <p className="ml-1 text-[10px] text-[#EF4444]">{`${diasVencido(c.fecha_vencimiento)} días vencido`}</p>
                  )}
                  {c.estado === 'cancelado' && <p className="ml-1 text-[10px] text-gray-500">Arancel desactivado</p>}
                </div>
              </td>
              <td className="px-4 py-3">
                <BotonesCuenta
                  cuenta={c}
                  onVer={onVer}
                  onPagar={onPagar}
                  onReagendar={onReagendar}
                  onQuitar={onQuitar}
                />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function TablaEstados({ estados, tabla, onVer }) {
  return (
    <table className="w-full text-xs">
      <Encabezados tabla={tabla} columnas={['Estudiante', 'Total comprometido', 'Pagado', 'Pendiente', 'Vencido', 'Progreso', '']} />
      <tbody>
        {estados.length === 0 && <FilaVacia columnas={7} icono={Users} texto="Sin resultados" />}
        {estados.map((e) => {
          const avance = e.total > 0 ? Math.min(100, (e.pagado / e.total) * 100) : 0;
          let alerta = 'pagado';
          if (e.vencido > 0) alerta = 'vencido';
          else if (e.pendiente > 0) alerta = 'pendiente';
          let colorBarra = '#F59E0B';
          if (avance === 100) colorBarra = '#10B981';
          else if (avance > 60) colorBarra = '#c2416b';
          return (
            <tr key={e.id} className="group border-b border-line transition-colors hover:bg-line/30">
              <td className="px-4 py-3"><CeldaEstudiante estudiante={e} alerta={alerta} /></td>
              <td className="px-4 py-3 font-display font-semibold text-white">{dinero(e.total)}</td>
              <td className="px-4 py-3 font-display font-semibold text-[#10B981]">{dinero(e.pagado)}</td>
              <td className={`px-4 py-3 font-display font-semibold ${e.pendiente > 0 ? 'text-[#F59E0B]' : 'text-gray-500'}`}>
                {dinero(e.pendiente)}
              </td>
              <td className={`px-4 py-3 font-display font-semibold ${e.vencido > 0 ? 'text-[#EF4444]' : 'text-gray-500'}`}>
                {dinero(e.vencido)}
              </td>
              <td className="min-w-36 px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                    <div className="h-1.5 rounded-full" style={{ width: `${avance}%`, background: colorBarra }} />
                  </div>
                  <span className="text-[10px] whitespace-nowrap text-gray-500">{`${avance.toFixed(0)}%`}</span>
                </div>
              </td>
              <td className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => onVer(e.id)}
                  className="flex items-center gap-1 rounded-lg bg-brand/10 px-2.5 py-1.5 text-[11px] font-medium text-brand-soft
                    opacity-70 transition-all group-hover:opacity-100"
                >
                  <Eye size={11} />Historial
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function TablaPagosRecibidos({
  pagos, tabla, onVer, onEliminar,
}) {
  return (
    <table className="w-full text-xs">
      <Encabezados tabla={tabla} columnas={['Estudiante', 'Concepto', 'Cuenta', 'Fecha de pago', 'Comprobante', 'Monto', 'Acciones']} />
      <tbody>
        {pagos.length === 0 && <FilaVacia columnas={7} icono={DollarSign} texto="Sin pagos registrados" />}
        {pagos.map((p) => (
          <tr key={p.id} className="group border-b border-line transition-colors hover:bg-line/30">
            <td className="px-4 py-3"><CeldaEstudiante estudiante={p.estudiante} /></td>
            <td className="px-4 py-3 text-gray-300">{p.concepto}</td>
            <td className="px-4 py-3 text-gray-400">{p.cuenta?.concepto || '—'}</td>
            <td className="px-4 py-3 whitespace-nowrap text-gray-400">{fechaCorta(p.fecha_pago)}</td>
            <td className="px-4 py-3 font-mono text-[11px] text-gray-400">{p.numero_comprobante}</td>
            <td className="px-4 py-3 font-display font-bold text-[#10B981]">{dinero(p.monto_pago)}</td>
            <td className="px-4 py-3">
              <div className="flex items-center gap-0.5">
                {p.cuenta && (
                  <BotonIcono
                    icono={Eye}
                    etiqueta={`Ver estado de cuenta de ${nombreCompleto(p.estudiante)}`}
                    texto="Ver cuenta"
                    color="#e58fa8"
                    onClick={() => onVer(p.cuenta.id_estudiante)}
                  />
                )}
                <BotonIcono
                  icono={Trash2}
                  etiqueta={`Eliminar pago ${p.numero_comprobante}`}
                  color="#EF4444"
                  onClick={() => onEliminar(p)}
                />
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
