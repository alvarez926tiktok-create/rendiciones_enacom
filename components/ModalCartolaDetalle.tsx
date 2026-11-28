'use client';

import { useState, useActionState, useEffect, useRef } from 'react';
import { formatFolioFondo, formatFolioGasto, formatFolioReembolso } from '@/lib/folios';
import {
  registrarAbonoReembolso,
  cerrarFolioDefinitivo,
  cerrarFondoDefinitivo,
  anularFondo,
  ajustarFondo,
  type FondoActionState,
} from '@/app/admin/fondos-actions';

export interface AbonoItem {
  id: string;
  gasto_id: string;
  admin_id?: string | null;
  nombre_admin?: string | null;
  email_admin?: string | null;
  monto_abonado: number;
  comprobante_pago_url: string | null;
  signedUrl?: string | null;
  notas?: string | null;
  created_at: string;
}

export interface RecargaFondoItem {
  id: string;
  fondo_id: string;
  admin_id?: string | null;
  nombre_admin?: string | null;
  email_admin?: string | null;
  monto: number;
  motivo?: string | null;
  tipo: 'inicial' | 'recarga' | 'ajuste';
  created_at: string;
}

export interface GastoDetalleItem {
  id: string;
  correlativo?: number | null;
  user_id: string;
  categoria: string;
  numero_comprobante: string;
  monto: number;
  foto_url: string;
  tipo_rendicion: 'anticipo' | 'reembolso';
  fondo_id: string | null;
  estado: 'pendiente' | 'aplicado_a_fondo' | 'por_pagar' | 'rechazado' | 'cerrado';
  motivo_rechazo?: string | null;
  revisado_por?: string | null;
  revisado_at?: string | null;
  nombre_revisor?: string | null;
  email_revisor?: string | null;
  comprobante_pago_url: string | null;
  created_at: string;
  nombre_empleado: string;
  email_empleado?: string;
  area_empleado: string;
  signedUrl?: string | null;
  signedPagoUrl?: string | null;
}

export interface FondoDetalleItem {
  id: string;
  correlativo?: number | null;
  user_id: string;
  admin_id?: string | null;
  nombre_admin?: string | null;
  email_admin?: string | null;
  motivo: string;
  monto_asignado: number;
  estado: 'activo' | 'por_devolver' | 'cerrado' | 'anulado';
  comprobante_devolucion_url: string | null;
  monto_devuelto: number;
  created_at: string;
  nombre_empleado?: string;
  email_empleado?: string;
  area_empleado?: string;
  signedDevolucionUrl?: string | null;
  motivo_anulacion?: string | null;
  anulado_at?: string | null;
  anulado_por?: string | null;
}

interface ModalCartolaDetalleProps {
  tipo: 'gasto' | 'fondo';
  gasto?: GastoDetalleItem | null;
  fondo?: FondoDetalleItem | null;
  abonos?: AbonoItem[];
  gastosVinculados?: GastoDetalleItem[];
  recargas?: RecargaFondoItem[];
  isAdmin?: boolean;
  onClose: () => void;
  onVerFoto?: (url: string, titulo: string) => void;
  onDevolverSobrante?: () => void;
}

export default function ModalCartolaDetalle({
  tipo,
  gasto,
  fondo,
  abonos = [],
  gastosVinculados = [],
  recargas = [],
  isAdmin = false,
  onClose,
  onVerFoto,
  onDevolverSobrante,
}: ModalCartolaDetalleProps) {
  const [mostrarFormAbono, setMostrarFormAbono] = useState<boolean>(false);
  const [montoAbonoInput, setMontoAbonoInput] = useState<number>(0);
  const abonoFormRef = useRef<HTMLFormElement>(null);

  // Server action para nuevo abono
  const [abonoState, abonoAction, isAbonando] = useActionState<FondoActionState | null, FormData>(
    registrarAbonoReembolso,
    null
  );

  // Server actions para cierre definitivo
  const [isCerrando, setIsCerrando] = useState<boolean>(false);
  const [cierreFeedback, setCierreFeedback] = useState<string | null>(null);

  // Estados para Ajuste y Anulación de Fondo
  const [mostrarFormAjusteFondo, setMostrarFormAjusteFondo] = useState<boolean>(false);
  const [montoAjusteInput, setMontoAjusteInput] = useState<number>(fondo?.monto_asignado || 0);
  const [motivoAjusteInput, setMotivoAjusteInput] = useState<string>('');
  const [isAjustando, setIsAjustando] = useState<boolean>(false);

  const [mostrarConfirmAnular, setMostrarConfirmAnular] = useState<boolean>(false);
  const [motivoAnularInput, setMotivoAnularInput] = useState<string>('');
  const [isAnulando, setIsAnulando] = useState<boolean>(false);

  const [fondoFeedback, setFondoFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (fondo) {
      setMontoAjusteInput(fondo.monto_asignado);
    }
  }, [fondo]);

  const handleAjustarFondo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fondo || !isAdmin) return;
    setIsAjustando(true);
    setFondoFeedback(null);
    try {
      const res = await ajustarFondo(fondo.id, montoAjusteInput, motivoAjusteInput);
      if (res.success) {
        setFondoFeedback({ type: 'success', message: res.message || 'Monto de fondo ajustado correctamente.' });
        setMostrarFormAjusteFondo(false);
      } else if (res.error) {
        setFondoFeedback({ type: 'error', message: res.error });
      }
    } finally {
      setIsAjustando(false);
    }
  };

  const handleAnularFondo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fondo || !isAdmin) return;
    setIsAnulando(true);
    setFondoFeedback(null);
    try {
      const res = await anularFondo(fondo.id, motivoAnularInput);
      if (res.success) {
        setFondoFeedback({ type: 'success', message: res.message || 'Fondo anulado correctamente.' });
        setMostrarConfirmAnular(false);
      } else if (res.error) {
        setFondoFeedback({ type: 'error', message: res.error });
      }
    } finally {
      setIsAnulando(false);
    }
  };

  const formatCLP = (amount: number) => {
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  // Cálculos matemáticos para Reembolsos (Gasto)
  const totalAbonado = abonos.reduce((sum, a) => sum + a.monto_abonado, 0);
  // Si fue cerrado anteriormente con comprobante directo y no tiene abonos en tabla
  const montoGastoEfectivo = gasto?.monto || 0;
  const totalPagadoReembolso =
    abonos.length > 0
      ? totalAbonado
      : gasto?.estado === 'cerrado' && gasto.comprobante_pago_url
      ? montoGastoEfectivo
      : 0;
  const saldoPendienteReembolso = Math.max(0, montoGastoEfectivo - totalPagadoReembolso);

  // Cálculos matemáticos para Fondos
  const gastosAprobadosFondo = gastosVinculados.filter(
    (g) => g.estado === 'aplicado_a_fondo' || g.estado === 'cerrado'
  );
  const totalRendidoEnFondo = gastosAprobadosFondo.reduce((sum, g) => sum + g.monto, 0);

  const gastosPendientesFondo = gastosVinculados.filter((g) => g.estado === 'pendiente');
  const totalPendienteEnFondo = gastosPendientesFondo.reduce((sum, g) => sum + g.monto, 0);

  const montoAsignadoFondo = fondo?.monto_asignado || 0;
  const montoDevueltoFondo = fondo?.monto_devuelto || 0;
  const saldoRestanteFondo = Math.max(0, montoAsignadoFondo - totalRendidoEnFondo - montoDevueltoFondo);

  useEffect(() => {
    if (gasto) {
      setMontoAbonoInput(saldoPendienteReembolso);
    }
  }, [gasto, saldoPendienteReembolso]);

  useEffect(() => {
    if (abonoState?.success) {
      setMostrarFormAbono(false);
      abonoFormRef.current?.reset();
    }
  }, [abonoState?.success]);

  const handleCerrarDefinitivo = async () => {
    if (!isAdmin) return;
    setIsCerrando(true);
    setCierreFeedback(null);
    try {
      if (tipo === 'gasto' && gasto) {
        const res = await cerrarFolioDefinitivo(gasto.id);
        if (res.success) {
          setCierreFeedback('Folio cerrado definitivamente.');
        }
      } else if (tipo === 'fondo' && fondo) {
        const res = await cerrarFondoDefinitivo(fondo.id);
        if (res.success) {
          setCierreFeedback('Fondo cerrado definitivamente.');
        }
      }
    } finally {
      setIsCerrando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative max-w-2xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 my-8 flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Header de Cartola */}
        <div className="bg-slate-900 text-white p-5 border-b border-slate-800 flex items-start justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg text-xs font-black tracking-wider bg-sky-500/20 text-sky-300 border border-sky-400/30 font-mono">
                {tipo === 'fondo'
                  ? formatFolioFondo(fondo?.correlativo, fondo?.id)
                  : gasto?.tipo_rendicion === 'reembolso'
                  ? formatFolioReembolso(gasto?.correlativo, gasto?.id)
                  : formatFolioGasto(gasto?.correlativo, gasto?.id)}
              </span>
              <span className="text-xs font-bold text-slate-300">
                {tipo === 'fondo'
                  ? 'Cartola de Fondo / Viático'
                  : gasto?.tipo_rendicion === 'reembolso'
                  ? 'Cartola de Reembolso (Gasto Propio)'
                  : 'Cartola de Rendición de Gasto'}
              </span>
              {tipo === 'gasto' && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                    gasto?.tipo_rendicion === 'anticipo'
                      ? 'bg-indigo-900/60 text-indigo-300 border border-indigo-700'
                      : 'bg-amber-900/60 text-amber-300 border border-amber-700'
                  }`}
                >
                  {gasto?.tipo_rendicion === 'anticipo' ? 'Anticipo / Fondo' : 'Reembolso Propio'}
                </span>
              )}
            </div>

            <h2 className="text-lg font-black text-white leading-tight">
              {tipo === 'fondo' ? fondo?.motivo : `${gasto?.categoria} (Doc #${gasto?.numero_comprobante})`}
            </h2>

            <p className="text-xs text-slate-400">
              Colaborador: <strong className="text-slate-200">{tipo === 'fondo' ? fondo?.nombre_empleado : gasto?.nombre_empleado}</strong> • {tipo === 'fondo' ? fondo?.area_empleado : gasto?.area_empleado}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white bg-white/10 hover:bg-white/20 rounded-xl p-2 text-sm font-bold transition-colors"
          >
            ✕
          </button>
        </div>

        {/* 2. Cuerpo desplazable */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Alertas */}
          {(abonoState?.error || fondoFeedback?.type === 'error') && (
            <div className="p-3.5 rounded-xl bg-red-50 text-red-800 border border-red-200 text-xs font-bold">
              ✕ {fondoFeedback?.message || abonoState?.error}
            </div>
          )}
          {(abonoState?.message || cierreFeedback || fondoFeedback?.type === 'success') && (
            <div className="p-3.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
              ✓ {fondoFeedback?.message || abonoState?.message || cierreFeedback}
            </div>
          )}

          {/* Tarjetas de Resumen Matemático */}
          {tipo === 'gasto' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Monto Total Boleta
                </span>
                <span className="text-xl font-black text-slate-900 block mt-0.5">
                  {formatCLP(montoGastoEfectivo)}
                </span>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                  Total Pagado / Abonado
                </span>
                <span className="text-xl font-black text-emerald-950 block mt-0.5">
                  {formatCLP(totalPagadoReembolso)}
                </span>
              </div>

              <div
                className={`rounded-2xl p-3.5 text-center border ${
                  saldoPendienteReembolso > 0
                    ? 'bg-amber-50/70 border-amber-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider block ${
                    saldoPendienteReembolso > 0 ? 'text-amber-700' : 'text-slate-500'
                  }`}
                >
                  Saldo Deuda Pendiente
                </span>
                <span
                  className={`text-xl font-black block mt-0.5 ${
                    saldoPendienteReembolso > 0 ? 'text-amber-900' : 'text-slate-600'
                  }`}
                >
                  {formatCLP(saldoPendienteReembolso)}
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-center">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Total Asignado</span>
                <span className="text-base font-black text-slate-900 block mt-0.5">
                  {formatCLP(montoAsignadoFondo)}
                </span>
                {recargas.filter((r) => r.fondo_id === fondo?.id && r.tipo === 'recarga').length > 0 && (
                  <span className="text-[10px] text-indigo-700 font-bold block">
                    (Con {recargas.filter((r) => r.fondo_id === fondo?.id && r.tipo === 'recarga').length} recargas)
                  </span>
                )}
              </div>
              <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3 text-center">
                <span className="text-[10px] font-bold uppercase text-sky-700 block">Rendido Aprobado</span>
                <span className="text-base font-black text-sky-950 block mt-0.5">
                  {formatCLP(totalRendidoEnFondo)}
                </span>
                {totalPendienteEnFondo > 0 && (
                  <span className="text-[10px] text-amber-700 font-bold block">
                    + {formatCLP(totalPendienteEnFondo)} por aprobar
                  </span>
                )}
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center">
                <span className="text-[10px] font-bold uppercase text-emerald-700 block">Devuelto</span>
                <span className="text-base font-black text-emerald-950 block mt-0.5">
                  {formatCLP(montoDevueltoFondo)}
                </span>
              </div>
              <div
                className={`rounded-2xl p-3 text-center border ${
                  saldoRestanteFondo > 0 ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span
                  className={`text-[10px] font-bold uppercase block ${
                    saldoRestanteFondo > 0 ? 'text-amber-700' : 'text-slate-500'
                  }`}
                >
                  Saldo a Devolver
                </span>
                <span
                  className={`text-base font-black block mt-0.5 ${
                    saldoRestanteFondo > 0 ? 'text-amber-900' : 'text-slate-600'
                  }`}
                >
                  {formatCLP(saldoRestanteFondo)}
                </span>
              </div>
            </div>
          )}

          {/* 3. LÍNEA DE TIEMPO / HISTORIAL CRONOLÓGICO */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <svg className="w-4 h-4 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Evolución y Trazabilidad Cronológica
            </h3>

            <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {tipo === 'gasto' && gasto && (
                <>
                  {/* Evento 1: Carga de Boleta */}
                  <div className="relative">
                    <span className="absolute -left-6 top-1 h-3 w-3 rounded-full bg-sky-500 ring-4 ring-white"></span>
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">
                          Rendición Registrada en Terreno
                        </span>
                        <span className="text-[11px] text-slate-400">{formatDate(gasto.created_at)}</span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Boleta #{gasto.numero_comprobante} por valor de <strong className="text-slate-900">{formatCLP(gasto.monto)}</strong> en categoría <strong>{gasto.categoria}</strong>.
                      </p>
                      <div className="flex items-center gap-2 flex-wrap pt-0.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            gasto.estado === 'por_pagar'
                              ? 'bg-amber-100 text-amber-900 border border-amber-200'
                              : gasto.estado === 'aplicado_a_fondo'
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                              : gasto.estado === 'pendiente'
                              ? 'bg-yellow-100 text-yellow-900 border border-yellow-200'
                              : gasto.estado === 'rechazado'
                              ? 'bg-red-100 text-red-900 border border-red-200'
                              : 'bg-slate-100 text-slate-800 border border-slate-200'
                          }`}
                        >
                          {gasto.estado === 'pendiente'
                            ? '⏳ Pendiente de Aprobación'
                            : gasto.estado === 'por_pagar'
                            ? '✓ Aprobado (Por Pagar)'
                            : gasto.estado === 'aplicado_a_fondo'
                            ? '✓ Aprobado (Aplicado a Fondo)'
                            : gasto.estado === 'rechazado'
                            ? '✕ Rechazada'
                            : '✓ Cerrado'}
                        </span>
                        {gasto.estado === 'rechazado' && gasto.motivo_rechazo && (
                          <span className="text-xs text-red-700 font-medium">
                            Motivo: &ldquo;{gasto.motivo_rechazo}&rdquo;
                          </span>
                        )}
                      </div>

                      {/* Auditoría / Trazabilidad de Aprobación o Rechazo */}
                      {gasto.revisado_at && (
                        <div className="pt-0.5">
                          {gasto.estado === 'rechazado' ? (
                            <span className="inline-block text-[11px] font-bold text-red-800 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
                              Rechazado por: <strong>{gasto.nombre_revisor || 'Administrador'}</strong> • {formatDate(gasto.revisado_at)}
                            </span>
                          ) : (
                            <span className="inline-block text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                              Aprobado por: <strong>{gasto.nombre_revisor || 'Administrador'}</strong> • {formatDate(gasto.revisado_at)}
                            </span>
                          )}
                        </div>
                      )}

                      {onVerFoto && (gasto.signedUrl || gasto.foto_url) && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => onVerFoto(gasto.signedUrl || gasto.foto_url, `Boleta #${gasto.numero_comprobante}`)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:text-sky-600 shadow-sm"
                          >
                            Ver Foto de Boleta
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Evento 2: Abonos Parciales Registrados */}
                  {abonos.map((abono, idx) => (
                    <div key={abono.id} className="relative">
                      <span className="absolute -left-6 top-1 h-3 w-3 rounded-full bg-emerald-500 ring-4 ring-white"></span>
                      <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-emerald-900">
                            Abono #{idx + 1} de la Empresa: +{formatCLP(abono.monto_abonado)}
                          </span>
                          <span className="text-[11px] text-slate-400">{formatDate(abono.created_at)}</span>
                        </div>
                        {abono.nombre_admin && (
                          <p className="text-[11px] text-emerald-800 font-bold">
                            Registrado por: <strong>{abono.nombre_admin}</strong>
                          </p>
                        )}
                        {abono.notas && (
                          <p className="text-xs text-slate-600 italic">
                            Nota: &ldquo;{abono.notas}&rdquo;
                          </p>
                        )}
                        {(abono.signedUrl || abono.comprobante_pago_url) && onVerFoto && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                onVerFoto(
                                  abono.signedUrl || abono.comprobante_pago_url!,
                                  `Comprobante Abono #${idx + 1}`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-50 shadow-sm"
                            >
                              Ver Transferencia Bancaria
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Si no hubo abonos en tabla pero se pagó directo */}
                  {abonos.length === 0 && gasto.comprobante_pago_url && (
                    <div className="relative">
                      <span className="absolute -left-6 top-1 h-3 w-3 rounded-full bg-emerald-500 ring-4 ring-white"></span>
                      <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-emerald-900">
                            Pago Completo de Reembolso: {formatCLP(gasto.monto)}
                          </span>
                          <span className="text-[11px] text-slate-400">Conciliado</span>
                        </div>
                        {onVerFoto && (gasto.signedPagoUrl || gasto.comprobante_pago_url) && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => onVerFoto(gasto.signedPagoUrl || gasto.comprobante_pago_url!, `Transferencia Reembolso`)}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-50 shadow-sm"
                            >
                              Ver Comprobante de Transferencia
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Estado Final */}
                  {saldoPendienteReembolso === 0 && (
                    <div className="relative">
                      <span className="absolute -left-6 top-1 h-3 w-3 rounded-full bg-slate-900 ring-4 ring-white"></span>
                      <div className="bg-slate-100 rounded-xl p-2.5 text-xs text-slate-700 font-bold flex items-center justify-between">
                        <span>✓ Cuenta 100% saldada y conciliada.</span>
                        <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded bg-white border border-slate-200">
                          Folio Cerrado
                        </span>
                      </div>
                    </div>
                  )}
                </>
              )}

              {tipo === 'fondo' && fondo && (
                <>
                  {/* Evento 1: Asignaciones y Recargas del Fondo */}
                  {(() => {
                    const recargasFondo = recargas.filter((r) => r.fondo_id === fondo.id);
                    if (recargasFondo.length > 0) {
                      return recargasFondo.map((recarga, idx) => (
                        <div key={recarga.id} className="relative">
                          <span
                            className={`absolute -left-6 top-1 h-3 w-3 rounded-full ${
                              recarga.tipo === 'inicial'
                                ? 'bg-sky-500'
                                : recarga.tipo === 'ajuste'
                                ? 'bg-amber-500'
                                : 'bg-indigo-600'
                            } ring-4 ring-white`}
                          ></span>
                          <div
                            className={`border rounded-2xl p-3.5 space-y-1 ${
                              recarga.tipo === 'inicial'
                                ? 'bg-slate-50 border-slate-200'
                                : recarga.tipo === 'ajuste'
                                ? 'bg-amber-50/60 border-amber-300'
                                : 'bg-indigo-50/50 border-indigo-200'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className={`text-xs font-black ${
                                  recarga.tipo === 'inicial'
                                    ? 'text-slate-900'
                                    : recarga.tipo === 'ajuste'
                                    ? 'text-amber-950'
                                    : 'text-indigo-950'
                                }`}
                              >
                                {recarga.tipo === 'inicial'
                                  ? 'Asignación Inicial de Fondo / Viático'
                                  : recarga.tipo === 'ajuste'
                                  ? 'Ajuste Administrativo de Saldo'
                                  : `Recarga a Fondo Asignado (#${idx})`}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {formatDate(recarga.created_at)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              Monto del movimiento:{' '}
                              <strong className={`font-black ${recarga.monto > 0 ? 'text-emerald-700' : 'text-amber-800'}`}>
                                {recarga.monto > 0 ? `+${formatCLP(recarga.monto)}` : `-${formatCLP(Math.abs(recarga.monto))}`}
                              </strong>
                              {recarga.motivo ? (
                                <>
                                  {' '}
                                  • Motivo: <em>&ldquo;{recarga.motivo}&rdquo;</em>
                                </>
                              ) : null}
                            </p>
                            {recarga.nombre_admin && (
                              <p className="text-[11px] text-slate-500 font-medium">
                                {recarga.tipo === 'ajuste' ? 'Ajustado por' : 'Asignado/Recargado por'}: <strong className="text-slate-800">{recarga.nombre_admin}</strong>
                              </p>
                            )}
                          </div>
                        </div>
                      ));
                    }

                    // Fallback si no hay registros en recargas_fondos aún
                    return (
                      <div className="relative">
                        <span className="absolute -left-6 top-1 h-3 w-3 rounded-full bg-sky-500 ring-4 ring-white"></span>
                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900">
                              Entrega de Fondo Asignado / Viático
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {formatDate(fondo.created_at)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            La empresa asignó{' '}
                            <strong className="text-slate-900">{formatCLP(fondo.monto_asignado)}</strong>{' '}
                            para: <em>&ldquo;{fondo.motivo}&rdquo;</em>.
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Evento 2: Boletas descontadas y estados */}
                  {gastosVinculados.length === 0 ? (
                    <div className="relative text-xs text-slate-400 italic py-1">
                      Aún no se han registrado boletas asociadas a este fondo.
                    </div>
                  ) : (
                    gastosVinculados.map((g) => {
                      const esAprobada = g.estado === 'aplicado_a_fondo' || g.estado === 'cerrado';
                      const esPendiente = g.estado === 'pendiente';
                      const esRechazada = g.estado === 'rechazado';

                      return (
                        <div key={g.id} className="relative">
                          <span
                            className={`absolute -left-6 top-1 h-3 w-3 rounded-full ${
                              esAprobada
                                ? 'bg-emerald-500'
                                : esPendiente
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                            } ring-4 ring-white`}
                          ></span>
                          <div
                            className={`border rounded-2xl p-3 space-y-1.5 ${
                              esAprobada
                                ? 'bg-emerald-50/30 border-emerald-200'
                                : esPendiente
                                ? 'bg-amber-50/40 border-amber-200'
                                : 'bg-red-50/30 border-red-200'
                            }`}
                          >
                            <div className="flex items-center justify-between flex-wrap gap-1">
                              <span className="text-xs font-bold text-slate-900">
                                {esAprobada
                                  ? `Descuento Boleta #${g.numero_comprobante} (${g.categoria}): -${formatCLP(g.monto)}`
                                  : `Boleta #${g.numero_comprobante} (${g.categoria}): ${formatCLP(g.monto)}`}
                              </span>
                              <span className="text-[11px] text-slate-400">{formatDate(g.created_at)}</span>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                  esAprobada
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : esPendiente
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-red-100 text-red-900'
                                }`}
                              >
                                {esAprobada
                                  ? '✓ Descontado (Aprobada)'
                                  : esPendiente
                                  ? '⏳ Pendiente de Aprobación'
                                  : '✕ Rechazada'}
                              </span>
                              {esPendiente && (
                                <span className="text-[11px] text-amber-800 font-medium italic">
                                  No descuenta saldo del fondo hasta ser aprobada por el admin
                                </span>
                              )}
                              {esRechazada && g.motivo_rechazo && (
                                <span className="text-[11px] text-red-800 font-medium">
                                  Motivo: &ldquo;{g.motivo_rechazo}&rdquo;
                                </span>
                              )}
                            </div>

                            {/* Auditoría de Revisión */}
                            {g.revisado_at && (
                              <div className="pt-0.5 text-[11px] font-bold">
                                {esRechazada ? (
                                  <span className="text-red-800">
                                    Rechazado por: <strong>{g.nombre_revisor || 'Administrador'}</strong> • {formatDate(g.revisado_at)}
                                  </span>
                                ) : esAprobada ? (
                                  <span className="text-emerald-800">
                                    Aprobado por: <strong>{g.nombre_revisor || 'Administrador'}</strong> • {formatDate(g.revisado_at)}
                                  </span>
                                ) : null}
                              </div>
                            )}

                            {onVerFoto && (g.signedUrl || g.foto_url) && (
                              <button
                                type="button"
                                onClick={() =>
                                  onVerFoto(g.signedUrl || g.foto_url, `Boleta #${g.numero_comprobante}`)
                                }
                                className="text-[11px] font-bold text-sky-700 hover:underline pt-0.5 block"
                              >
                                Ver Boleta Adjunta
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* Evento 3: Devolución de Sobrante */}
                  {fondo.monto_devuelto > 0 && (
                    <div className="relative">
                      <span className="absolute -left-6 top-1 h-3 w-3 rounded-full bg-emerald-500 ring-4 ring-white"></span>
                      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-emerald-950">
                            Devolución de Sobrante: {formatCLP(fondo.monto_devuelto)}
                          </span>
                          <span className="text-[11px] text-emerald-700 font-bold">Transferido a Empresa</span>
                        </div>
                        {onVerFoto && (fondo.signedDevolucionUrl || fondo.comprobante_devolucion_url) && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                onVerFoto(
                                  fondo.signedDevolucionUrl || fondo.comprobante_devolucion_url!,
                                  `Devolución de Sobrante - ${fondo.motivo}`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-50 shadow-sm"
                            >
                              Ver Comprobante Bancario
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Evento 4: Cierre del Fondo */}
                  {fondo.estado === 'cerrado' && (
                    <div className="relative">
                      <span className="absolute -left-6 top-1 h-3 w-3 rounded-full bg-slate-900 ring-4 ring-white"></span>
                      <div className="bg-slate-100 rounded-xl p-2.5 text-xs text-slate-700 font-bold flex items-center justify-between">
                        <span>✓ Fondo completamente conciliado y cerrado.</span>
                        <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded bg-white border border-slate-200">
                          Cerrado
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Evento 4.1: Anulación del Fondo */}
                  {fondo.estado === 'anulado' && (
                    <div className="relative">
                      <span className="absolute -left-6 top-1 h-3 w-3 rounded-full bg-red-600 ring-4 ring-white"></span>
                      <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-red-900">
                            ✕ Fondo Anulado por Administración
                          </span>
                          <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded bg-red-100 text-red-900 border border-red-300">
                            Anulado
                          </span>
                        </div>
                        {fondo.motivo_anulacion && (
                          <p className="text-xs text-red-700">
                            Motivo: &ldquo;{fondo.motivo_anulacion}&rdquo;
                          </p>
                        )}
                        {fondo.anulado_at && (
                          <span className="text-[11px] text-slate-400 block">
                            Fecha de anulación: {formatDate(fondo.anulado_at)}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* 4. FORMULARIO PARA REGISTRAR ABONO PARCIAL (Solo Admin y si hay saldo) */}
          {isAdmin && tipo === 'gasto' && gasto && saldoPendienteReembolso > 0 && mostrarFormAbono && (
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-300 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-amber-900">
                  Registrar Abono / Pago Parcial
                </h4>
                <button
                  type="button"
                  onClick={() => setMostrarFormAbono(false)}
                  className="text-xs font-bold text-amber-800 hover:text-amber-950"
                >
                  Cancelar
                </button>
              </div>

              <form ref={abonoFormRef} action={abonoAction} className="space-y-3">
                <input type="hidden" name="gastoId" value={gasto.id} />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Monto a Abonar ($ CLP) *
                    </label>
                    <input
                      type="number"
                      name="montoAbonado"
                      required
                      min="1"
                      max={saldoPendienteReembolso}
                      step="1"
                      value={montoAbonoInput}
                      onChange={(e) => setMontoAbonoInput(parseInt(e.target.value, 10) || 0)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 font-black focus:border-amber-500 focus:outline-none bg-white"
                    />
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Máximo disponible: {formatCLP(saldoPendienteReembolso)}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nota / Detalle (Opcional)
                    </label>
                    <input
                      type="text"
                      name="notas"
                      placeholder="Ej: Pago 50% quincena"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Comprobante de Transferencia Bancaria *
                  </label>
                  <input
                    type="file"
                    name="comprobantePago"
                    accept="image/*"
                    required
                    className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-amber-100 file:text-amber-900 hover:file:bg-amber-200"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isAbonando}
                    className="px-4 py-2 rounded-xl text-xs font-black text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 shadow-sm"
                  >
                    {isAbonando ? 'Registrando Abono...' : 'Guardar Abono Bancario'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4.1 FORMULARIO PARA AJUSTAR MONTO ASIGNADO DE UN FONDO (Solo Admin) */}
          {isAdmin && tipo === 'fondo' && fondo && mostrarFormAjusteFondo && (
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-300 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-amber-900">
                  Ajustar Monto Asignado al Fondo / Viático
                </h4>
                <button
                  type="button"
                  onClick={() => setMostrarFormAjusteFondo(false)}
                  className="text-xs font-bold text-amber-800 hover:text-amber-950"
                >
                  Cancelar
                </button>
              </div>

              <form onSubmit={handleAjustarFondo} className="space-y-3">
                <div className="text-xs text-slate-600 bg-white/80 p-3 rounded-xl border border-amber-200 space-y-1">
                  <p>
                    <strong>Monto asignado actual:</strong> {formatCLP(fondo.monto_asignado)}
                  </p>
                  <p>
                    <strong>Mínimo permitido:</strong> {formatCLP(totalRendidoEnFondo + montoDevueltoFondo)}{' '}
                    <span className="text-[11px] text-slate-500">
                      (correspondiente a gastos ya aprobados + devoluciones recibidas)
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nuevo Monto Total Asignado ($ CLP) *
                    </label>
                    <input
                      type="number"
                      required
                      min={totalRendidoEnFondo + montoDevueltoFondo}
                      step="1"
                      value={montoAjusteInput}
                      onChange={(e) => setMontoAjusteInput(parseInt(e.target.value, 10) || 0)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 font-black focus:border-amber-500 focus:outline-none bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Motivo del Ajuste (Obligatorio) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: Corrección de digitación en asignación inicial"
                      value={motivoAjusteInput}
                      onChange={(e) => setMotivoAjusteInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none bg-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMostrarFormAjusteFondo(false)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isAjustando || !motivoAjusteInput.trim() || montoAjusteInput < (totalRendidoEnFondo + montoDevueltoFondo)}
                    className="px-4 py-2 rounded-xl text-xs font-black text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 shadow-sm"
                  >
                    {isAjustando ? 'Guardando Ajuste...' : 'Guardar Ajuste de Monto'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4.2 CONFIRMACIÓN DE ANULACIÓN DE FONDO (Solo Admin) */}
          {isAdmin && tipo === 'fondo' && fondo && mostrarConfirmAnular && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-300 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-red-900 flex items-center gap-1.5">
                  <span>✕</span> Anular Fondo Erróneo
                </h4>
                <button
                  type="button"
                  onClick={() => setMostrarConfirmAnular(false)}
                  className="text-xs font-bold text-red-800 hover:text-red-950"
                >
                  Cancelar
                </button>
              </div>

              {gastosAprobadosFondo.length > 0 || (fondo.monto_devuelto || 0) > 0 ? (
                <div className="text-xs text-red-700 bg-white/80 p-3 rounded-xl border border-red-200 space-y-1">
                  <p className="font-bold">No es posible anular este fondo.</p>
                  <p>
                    Este fondo ya registra {gastosAprobadosFondo.length} boleta(s) aprobada(s) o devoluciones registradas.
                    Para corregir el monto, utiliza la opción <strong>Ajustar Monto Asignado</strong>, o rechaza/elimina previamente las rendiciones correspondientes.
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setMostrarConfirmAnular(false)}
                      className="px-3 py-1.5 rounded-lg bg-red-100 text-red-800 font-bold text-xs"
                    >
                      Entendido
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleAnularFondo} className="space-y-3">
                  <div className="text-xs text-red-800 bg-white/80 p-3 rounded-xl border border-red-200 space-y-1">
                    <p className="font-bold">¿Estás seguro de anular este fondo?</p>
                    <p>
                      El fondo quedará marcado como <strong>Anulado</strong> con registro de auditoría y no podrá ser utilizado por el colaborador.
                    </p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-red-900 mb-1">
                      Motivo de Anulación (Obligatorio) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: Fondo asignado por error a colaborador equivocado"
                      value={motivoAnularInput}
                      onChange={(e) => setMotivoAnularInput(e.target.value)}
                      className="w-full rounded-xl border border-red-300 px-3 py-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none bg-white"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setMostrarConfirmAnular(false)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isAnulando || !motivoAnularInput.trim()}
                      className="px-4 py-2 rounded-xl text-xs font-black text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 shadow-sm"
                    >
                      {isAnulando ? 'Anulando Fondo...' : 'Confirmar Anulación de Fondo'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* 5. Footer con Acciones Rápidas */}
        <div className="bg-slate-50 p-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Si es Admin viendo un Gasto con saldo pendiente */}
            {isAdmin && tipo === 'gasto' && gasto && saldoPendienteReembolso > 0 && !mostrarFormAbono && (
              <button
                type="button"
                onClick={() => setMostrarFormAbono(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-sm transition-colors"
              >
                + Registrar Abono / Pago Parcial
              </button>
            )}

            {/* Si es Admin viendo un Fondo no cerrado ni anulado */}
            {isAdmin && tipo === 'fondo' && fondo && fondo.estado !== 'cerrado' && fondo.estado !== 'anulado' && (
              <>
                {!mostrarFormAjusteFondo && (
                  <button
                    type="button"
                    onClick={() => {
                      setMostrarFormAjusteFondo(true);
                      setMostrarConfirmAnular(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-sm transition-colors"
                  >
                    Ajustar Monto Asignado
                  </button>
                )}

                {!mostrarConfirmAnular && (
                  <button
                    type="button"
                    onClick={() => {
                      setMostrarConfirmAnular(true);
                      setMostrarFormAjusteFondo(false);
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-red-300 bg-white hover:bg-red-50 text-red-700 font-bold text-xs shadow-sm transition-colors"
                  >
                    ✕ Anular Fondo Erróneo
                  </button>
                )}
              </>
            )}

            {/* Si es Admin, botón para Cerrar Folio Definitivamente */}
            {isAdmin && ((tipo === 'gasto' && gasto?.estado !== 'cerrado') || (tipo === 'fondo' && fondo?.estado !== 'cerrado' && fondo?.estado !== 'anulado')) && (
              <button
                type="button"
                disabled={isCerrando}
                onClick={handleCerrarDefinitivo}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs shadow-sm transition-colors disabled:opacity-50"
              >
                {isCerrando ? 'Cerrando...' : 'Cerrar Folio Definitivamente'}
              </button>
            )}

            {/* Si es Empleado viendo un Fondo con saldo a favor de empresa */}
            {!isAdmin && tipo === 'fondo' && fondo && fondo.estado !== 'anulado' && saldoRestanteFondo > 0 && onDevolverSobrante && (
              <button
                type="button"
                onClick={onDevolverSobrante}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-sm transition-colors"
              >
                Devolver Sobrante y Cerrar Fondo
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition-colors ml-auto"
          >
            Cerrar Ventana
          </button>
        </div>
      </div>
    </div>
  );
}
