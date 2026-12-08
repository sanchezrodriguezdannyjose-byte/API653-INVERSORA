import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Download,
  FileText,
  Landmark,
  Plus,
  RefreshCw,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { OfficialLogo } from '../OfficialLogo';
import {
  BcvRateSnapshot,
  getCaracasTodayYmd,
} from '../../utils/bcvRateService';
import {
  PROCURA_CORPORATE_META,
  ProcuraCatalogConfig,
  ProcuraPurchaseOrderDoc,
  ProcuraPurchaseOrderLine,
  ProcuraSupplierRecord,
  PurchaseOrderStatus,
  allocateNextPurchaseOrderCode,
  computePurchaseOrderTotals,
  formatNextPurchaseOrderCode,
  loadSavedOcCorrelative,
  syncServerOcCorrelative,
} from '../../utils/procuraMasterStorage';
import {
  exportProcuraPurchaseOrderDocx,
  exportProcuraPurchaseOrderPdf,
} from '../../utils/procuraExports';

interface ProcuraPurchaseOrderTabProps {
  purchaseOrders: ProcuraPurchaseOrderDoc[];
  suppliers: ProcuraSupplierRecord[];
  catalogs: ProcuraCatalogConfig;
  activeOrderIdFromParent?: string | null;
  liveBcvRate?: BcvRateSnapshot | null;
  bcvRefreshing?: boolean;
  onRefreshBcvRate?: (force?: boolean, silent?: boolean) => Promise<BcvRateSnapshot | null>;
  onAllocateOcCode?: () => Promise<{ code: string; seq: number }>;
  onChangePurchaseOrders: (next: ProcuraPurchaseOrderDoc[]) => void;
  onNotify: (tone: 'ok' | 'err', message: string) => void;
}

function fmtUsd(val: number): string {
  return `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtVes(val: number): string {
  return `Bs. ${Number(val || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function ocStatusBadge(status: PurchaseOrderStatus): string {
  switch (status) {
    case 'Aprobada':
      return 'border-sky-300 bg-sky-50 text-sky-900';
    case 'Entregada':
    case 'Cerrada':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    case 'Anulada':
      return 'border-rose-300 bg-rose-50 text-rose-900';
    default:
      return 'border-amber-300 bg-amber-50 text-amber-900';
  }
}

export function ProcuraPurchaseOrderTab({
  purchaseOrders,
  suppliers,
  catalogs,
  activeOrderIdFromParent,
  liveBcvRate,
  bcvRefreshing = false,
  onRefreshBcvRate,
  onAllocateOcCode,
  onChangePurchaseOrders,
  onNotify,
}: ProcuraPurchaseOrderTabProps) {
  const [subMode, setSubMode] = useState<'editor' | 'control'>('editor');
  const [creatingOc, setCreatingOc] = useState(false);
  const [selectedOcId, setSelectedOcId] = useState<string>(
    purchaseOrders[0]?.id ?? ''
  );
  const [paperSize, setPaperSize] = useState<'letter' | 'legal'>('letter');

  useEffect(() => {
    if (activeOrderIdFromParent) {
      setSelectedOcId(activeOrderIdFromParent);
      setSubMode('editor');
    }
  }, [activeOrderIdFromParent]);

  const activeOc = useMemo(
    () => purchaseOrders.find((o) => o.id === selectedOcId) ?? purchaseOrders[0],
    [purchaseOrders, selectedOcId]
  );

  const totals = useMemo(
    () => (activeOc ? computePurchaseOrderTotals(activeOc) : null),
    [activeOc]
  );

  const controlSummary = useMemo(() => {
    let activeUsd = 0;
    let activeCount = 0;
    purchaseOrders.forEach((oc) => {
      if (oc.status !== 'Anulada') {
        activeUsd += computePurchaseOrderTotals(oc).totalUsd;
        activeCount += 1;
      }
    });
    return { activeUsd: Math.round(activeUsd * 100) / 100, activeCount };
  }, [purchaseOrders]);

  const updateActiveOc = (patch: Partial<ProcuraPurchaseOrderDoc>) => {
    if (!activeOc) return;
    onChangePurchaseOrders(
      purchaseOrders.map((o) => (o.id === activeOc.id ? { ...o, ...patch } : o))
    );
  };

  const updateOcById = (ocId: string, patch: Partial<ProcuraPurchaseOrderDoc>) => {
    onChangePurchaseOrders(
      purchaseOrders.map((o) => (o.id === ocId ? { ...o, ...patch } : o))
    );
  };

  const handleDeleteOc = (oc: ProcuraPurchaseOrderDoc) => {
    if (purchaseOrders.length <= 1) {
      onNotify('err', 'Debe permanecer al menos una Orden de Compra registrada.');
      return;
    }
    const next = purchaseOrders.filter((o) => o.id !== oc.id);
    onChangePurchaseOrders(next);
    if (selectedOcId === oc.id && next[0]) {
      setSelectedOcId(next[0].id);
    }
    onNotify('ok', `Orden de Compra ${oc.ocNumber} eliminada.`);
  };

  const updateLine = (lineId: string, patch: Partial<ProcuraPurchaseOrderLine>) => {
    if (!activeOc) return;
    updateActiveOc({
      lines: activeOc.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l)),
    });
  };

  const handleSelectSupplierFromDirectory = (supplierId: string) => {
    const sup = suppliers.find((s) => s.id === supplierId);
    if (!sup) return;
    updateActiveOc({
      supplierId: sup.id,
      supplierName: sup.businessName,
      supplierRif: sup.rif,
      supplierFiscalAddress: sup.fiscalAddress,
      supplierContact: sup.contactName,
      supplierPhoneEmail: `${sup.phone} / ${sup.email}`,
      paymentCondition: sup.paymentTerms,
      bankAccountToTransfer: `${sup.bankName} ${sup.bankAccount}`,
      bankHolderOrMobilePay: `${sup.businessName} (${sup.rif}) / ${sup.mobilePayInfo}`,
    });
  };

  const handleCreateNewOc = async () => {
    if (creatingOc) return;
    setCreatingOc(true);
    try {
      let nextCode: string;
      if (onAllocateOcCode) {
        const allocated = await onAllocateOcCode();
        nextCode = allocated.code;
      } else {
        const localAllocated = allocateNextPurchaseOrderCode(purchaseOrders);
        nextCode = localAllocated.code;
        void syncServerOcCorrelative('allocate', localAllocated.seq);
      }
      const todayYmd = getCaracasTodayYmd();
      const activeBcvVes = liveBcvRate?.rateVes ?? catalogs.defaultBcvRateVes;
      const activeBcvDate = liveBcvRate?.effectiveDateYmd ?? catalogs.defaultBcvDateYmd ?? todayYmd;
      const defaultSup = suppliers[0];
      const created: ProcuraPurchaseOrderDoc = {
        id: `oc-${Date.now()}`,
        ocNumber: nextCode,
        requisitionCode: 'COT-2026-EXP-00001',
        supplierId: defaultSup?.id ?? '',
        supplierName: defaultSup?.businessName ?? 'Proveedor por Definir',
        supplierRif: defaultSup?.rif ?? '',
        supplierFiscalAddress: defaultSup?.fiscalAddress ?? '',
        supplierContact: defaultSup?.contactName ?? '',
        supplierPhoneEmail: defaultSup ? `${defaultSup.phone} / ${defaultSup.email}` : '',
        paymentCondition: defaultSup?.paymentTerms ?? catalogs.defaultPaymentTerms,
        deliveryAddress: PROCURA_CORPORATE_META.lugarEntrega,
        companyReceiver: PROCURA_CORPORATE_META.receptorEmpresa,
        issueDateYmd: todayYmd,
        bankAccountToTransfer: defaultSup ? `${defaultSup.bankName} ${defaultSup.bankAccount}` : '',
        bankHolderOrMobilePay: defaultSup?.mobilePayInfo ?? '',
        supplierQuoteRef: '',
        currency: 'USD ($)',
        bcvRateVes: activeBcvVes,
        bcvRateDateYmd: activeBcvDate,
        autoSyncBcv: true,
        status: 'Emitida',
        deliveryDeadline: catalogs.defaultDeliveryDeadline,
        freightUsd: 0,
        applyIva: true,
        billingClause: `Facturación fiscal obligatoria a nombre de ${PROCURA_CORPORATE_META.empresa}, RIF ${PROCURA_CORPORATE_META.rif}, indicando el N° de OC (${nextCode}) y Contrato ${PROCURA_CORPORATE_META.contrato}.`,
        warrantyClause:
          'Garantía contra defectos de fabricación y verificación técnica conforme al recibir en almacén Terrinca.',
        lines: [
          {
            id: `ocl-${Date.now()}`,
            itemNumber: 1,
            partNumber: 'PART-001',
            description: 'Descripción técnica del suministro o servicio',
            equipmentApplication: 'Tanques PD Guatire',
            quantity: 1,
            unit: catalogs.units[0] ?? 'Pza',
            unitPriceUsd: 0,
            discountPct: 0,
          },
        ],
      };
      onChangePurchaseOrders([...purchaseOrders, created]);
      setSelectedOcId(created.id);
      setSubMode('editor');
      if (onRefreshBcvRate && !liveBcvRate) {
        void onRefreshBcvRate(false, true);
      }
      onNotify('ok', `Orden de Compra ${nextCode} guardada con correlativo consecutivo.`);
    } finally {
      setCreatingOc(false);
    }
  };

  const handleAddLine = () => {
    if (!activeOc) return;
    const nextNum = activeOc.lines.reduce((m, l) => Math.max(m, l.itemNumber), 0) + 1;
    updateActiveOc({
      lines: [
        ...activeOc.lines,
        {
          id: `ocl-${Date.now()}-${nextNum}`,
          itemNumber: nextNum,
          partNumber: '',
          description: 'Nuevo renglón técnico',
          equipmentApplication: 'PD Guatire',
          quantity: 1,
          unit: catalogs.units[0] ?? 'Pza',
          unitPriceUsd: 0,
          discountPct: 0,
        },
      ],
    });
  };

  if (!activeOc || !totals) return null;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
              Módulo 3 · Orden de Compra / Servicio y Control de Órdenes
            </h3>
            <p className="text-xs text-slate-600">
              Formato <span className="font-mono font-semibold">Orden de compra Exp-00001</span> · Generación continua y tasa BCV en vivo.
            </p>
          </div>

          <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setSubMode('editor')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                subMode === 'editor'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Formato OC ({activeOc.ocNumber})
            </button>
            <button
              type="button"
              onClick={() => setSubMode('control')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                subMode === 'control'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Control Maestro de Órdenes ({purchaseOrders.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Seleccionar Orden de Compra"
            value={activeOc.id}
            onChange={(e) => {
              setSelectedOcId(e.target.value);
              setSubMode('editor');
            }}
            className="h-9 rounded-md border border-sky-300 bg-sky-50 px-3 font-mono text-xs font-bold text-sky-950"
          >
            {purchaseOrders.map((oc) => (
              <option key={oc.id} value={oc.id}>
                {oc.ocNumber} · {oc.supplierName.slice(0, 22)}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={creatingOc}
            onClick={() => void handleCreateNewOc()}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            {creatingOc
              ? 'Generando OC...'
              : `Nueva OC (${formatNextPurchaseOrderCode(purchaseOrders)})`}
          </button>

          <select
            aria-label="Formato hoja PDF"
            value={paperSize}
            onChange={(e) => setPaperSize(e.target.value as 'letter' | 'legal')}
            className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
          >
            <option value="letter">Carta</option>
            <option value="legal">Oficio</option>
          </select>

          <button
            type="button"
            onClick={() => {
              exportProcuraPurchaseOrderPdf(activeOc, paperSize);
              onNotify('ok', `PDF ${activeOc.ocNumber} descargado.`);
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-700 px-3 text-xs font-bold text-white hover:bg-rose-800"
          >
            <Download className="h-3.5 w-3.5" />
            PDF
          </button>

          <button
            type="button"
            onClick={() => {
              void exportProcuraPurchaseOrderDocx(activeOc).then(() =>
                onNotify('ok', `Word ${activeOc.ocNumber}.docx descargado.`)
              );
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-800 px-3 text-xs font-bold text-white hover:bg-blue-700"
          >
            <FileText className="h-3.5 w-3.5" />
            Word (.docx)
          </button>
        </div>
      </div>

      {subMode === 'control' ? (
        /* Control Maestro de Órdenes de Compra */
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-slate-500">Órdenes Activas / Emitidas</div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                {controlSummary.activeCount}
              </div>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-sky-900">Monto Comprometido Total (USD)</div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-sky-950 tabular-nums">
                {fmtUsd(controlSummary.activeUsd)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-slate-500">Próximo Correlativo Guardado</div>
              <div className="mt-1 font-mono text-xl font-extrabold text-emerald-700">
                {formatNextPurchaseOrderCode(purchaseOrders)}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Último emitido guardado: #{String(loadSavedOcCorrelative(purchaseOrders)).padStart(5, '0')}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-extrabold uppercase text-slate-800">
              Historial Consolidado de Órdenes de Compra
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-800 text-[11px] font-bold uppercase text-white">
                  <tr>
                    <th className="px-3 py-2.5">N° Orden</th>
                    <th className="px-3 py-2.5">Fecha</th>
                    <th className="px-3 py-2.5">Proveedor Adjudicado</th>
                    <th className="px-3 py-2.5">RIF</th>
                    <th className="px-3 py-2.5">Req. Origen</th>
                    <th className="px-3 py-2.5 text-right">Base Neto ($)</th>
                    <th className="px-3 py-2.5 text-right">IVA 16% ($)</th>
                    <th className="px-3 py-2.5 text-right">Total OC ($)</th>
                    <th className="px-3 py-2.5 text-right">Equiv. VES</th>
                    <th className="px-3 py-2.5 text-center">Estatus</th>
                    <th className="px-3 py-2.5 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseOrders.map((oc) => {
                    const t = computePurchaseOrderTotals(oc);
                    return (
                      <tr key={oc.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono font-extrabold text-sky-800">{oc.ocNumber}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">{oc.issueDateYmd}</td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{oc.supplierName}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-700">{oc.supplierRif}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-700">{oc.requisitionCode || '—'}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{fmtUsd(t.netTaxableUsd)}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{fmtUsd(t.ivaUsd)}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-extrabold tabular-nums text-slate-900">
                          {fmtUsd(t.totalUsd)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                          {oc.bcvRateVes > 0 ? fmtVes(t.equivalentVes) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <select
                            aria-label={`Estatus ${oc.ocNumber}`}
                            value={oc.status}
                            onChange={(e) =>
                              updateOcById(oc.id, { status: e.target.value as PurchaseOrderStatus })
                            }
                            className={`rounded border px-2 py-0.5 text-[10px] font-bold ${ocStatusBadge(oc.status)}`}
                          >
                            <option value="Emitida">Emitida</option>
                            <option value="Aprobada">Aprobada</option>
                            <option value="Entregada">Entregada</option>
                            <option value="Cerrada">Cerrada</option>
                            <option value="Anulada">Anulada</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOcId(oc.id);
                              setSubMode('editor');
                            }}
                            className="mr-1.5 rounded border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
                          >
                            Abrir / Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => exportProcuraPurchaseOrderPdf(oc, paperSize)}
                            className="mr-1.5 rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-100"
                          >
                            PDF
                          </button>
                          <button
                            type="button"
                            title="Eliminar Orden de Compra"
                            onClick={() => handleDeleteOc(oc)}
                            className="rounded border border-slate-300 bg-white p-1 text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Interactive Corporate OC Sheet Matching PDF / Word Format */
        <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
          {/* 3-Column Framed Corporate Header */}
          <div className="grid grid-cols-1 border-b border-slate-300 lg:grid-cols-12">
            <div className="flex items-center justify-center border-b border-slate-300 bg-white p-3 lg:col-span-2 lg:border-r lg:border-b-0">
              <OfficialLogo framed={false} heightPx={50} />
            </div>

            <div className="flex flex-col border-b border-slate-300 lg:col-span-8 lg:border-r lg:border-b-0">
              <div className="bg-[#1B365D] px-4 py-2.5 text-center text-white">
                <h4 className="text-base font-extrabold uppercase tracking-wide">
                  ORDEN DE COMPRA / SERVICIO
                </h4>
              </div>
              <div className="bg-white px-4 py-2 text-center text-slate-900">
                <div className="text-xs font-extrabold">
                  {PROCURA_CORPORATE_META.empresa}  |  RIF: {PROCURA_CORPORATE_META.rif}
                </div>
                <div className="text-[11px] text-slate-600">
                  Dirección Fiscal: Guatire, Edo. Miranda, Venezuela  |  Dpto. de Procura y Logística
                </div>
              </div>
            </div>

            <div className="flex flex-col lg:col-span-2">
              <div className="bg-[#1B365D] px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-white">
                N° ORDEN DE COMPRA
              </div>
              <div className="flex flex-1 items-center justify-center bg-white px-3 py-2 font-mono text-base font-extrabold text-[#B91C1C]">
                {activeOc.ocNumber}
              </div>
            </div>
          </div>

          {/* 2-Column Formal Metadata Grid */}
          <div className="grid grid-cols-1 gap-4 border-b border-slate-300 bg-white p-4 text-xs lg:grid-cols-2">
            {/* Left Block: Supplier */}
            <div className="overflow-hidden rounded border border-slate-300">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1B365D] px-3 py-1.5 text-white">
                <span className="text-[11px] font-extrabold uppercase tracking-wide">
                  DATOS DEL PROVEEDOR ADJUDICADO
                </span>
                <select
                  aria-label="Cargar proveedor del directorio"
                  value={activeOc.supplierId}
                  onChange={(e) => handleSelectSupplierFromDirectory(e.target.value)}
                  className="rounded border border-white/30 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white"
                >
                  <option value="" className="text-slate-900">Cargar del Directorio...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id} className="text-slate-900">
                      {s.code} · {s.businessName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-slate-200">
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">Razón Social:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="text"
                      value={activeOc.supplierName}
                      onChange={(e) => updateActiveOc({ supplierName: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5 font-bold text-slate-900"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">RIF / ID Fiscal:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="text"
                      value={activeOc.supplierRif}
                      onChange={(e) => updateActiveOc({ supplierRif: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5 font-mono font-semibold"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">Dirección Fiscal:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="text"
                      value={activeOc.supplierFiscalAddress}
                      onChange={(e) => updateActiveOc({ supplierFiscalAddress: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">Persona Contacto:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="text"
                      value={activeOc.supplierContact}
                      onChange={(e) => updateActiveOc({ supplierContact: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">Teléfono / Email:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="text"
                      value={activeOc.supplierPhoneEmail}
                      onChange={(e) => updateActiveOc({ supplierPhoneEmail: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">Condición de Pago:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="text"
                      value={activeOc.paymentCondition}
                      onChange={(e) => updateActiveOc({ paymentCondition: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Block: Issuance, Bank & Currency */}
            <div className="overflow-hidden rounded border border-slate-300">
              <div className="flex items-center gap-2 bg-[#1B365D] px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wide text-white">
                <Landmark className="h-3.5 w-3.5" />
                CONTROL DE EMISIÓN, DATOS BANCARIOS Y MONEDA
              </div>

              <div className="divide-y divide-slate-200">
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">Fecha de Emisión:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="date"
                      value={activeOc.issueDateYmd}
                      onChange={(e) => updateActiveOc({ issueDateYmd: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5 text-center font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">Cuenta a Transferir:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="text"
                      value={activeOc.bankAccountToTransfer}
                      onChange={(e) => updateActiveOc({ bankAccountToTransfer: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5 text-center font-mono font-semibold text-slate-900"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">Titular / Pago Móvil:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="text"
                      value={activeOc.bankHolderOrMobilePay}
                      onChange={(e) => updateActiveOc({ bankHolderOrMobilePay: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5 text-center"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">N° Cotización Prov.:</div>
                  <div className="col-span-8 p-1">
                    <input
                      type="text"
                      value={activeOc.supplierQuoteRef}
                      onChange={(e) => updateActiveOc({ supplierQuoteRef: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5 text-center font-mono font-bold text-sky-700"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">
                    Moneda / Tasa Ref.:
                  </div>
                  <div className="col-span-8 space-y-1 p-1">
                    <div className="grid grid-cols-12 gap-1.5">
                      <input
                        type="text"
                        value={activeOc.currency}
                        onChange={(e) => updateActiveOc({ currency: e.target.value })}
                        className="col-span-4 rounded border border-slate-200 px-2 py-0.5 text-center font-semibold"
                      />
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="Tasa BCV Bs/$"
                        value={activeOc.bcvRateVes}
                        onChange={(e) =>
                          updateActiveOc({
                            bcvRateVes: Number(e.target.value) || 0,
                            autoSyncBcv: false,
                          })
                        }
                        className="col-span-5 rounded border border-sky-300 bg-sky-50 px-2 py-0.5 text-center font-mono font-bold text-sky-950"
                      />
                      <button
                        type="button"
                        disabled={bcvRefreshing}
                        onClick={() => {
                          if (onRefreshBcvRate) {
                            void onRefreshBcvRate(true, false).then((snap) => {
                              if (snap) {
                                updateActiveOc({
                                  bcvRateVes: snap.rateVes,
                                  bcvRateDateYmd: snap.effectiveDateYmd,
                                  autoSyncBcv: true,
                                });
                              }
                            });
                          }
                        }}
                        title="Actualizar a tasa oficial BCV de hoy"
                        className="col-span-3 inline-flex items-center justify-center gap-1 rounded border border-sky-300 bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-900 hover:bg-sky-200 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3 w-3 ${bcvRefreshing ? 'animate-spin' : ''}`} />
                        BCV
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 px-0.5 text-[10px]">
                      <span className="font-mono font-semibold text-sky-800">
                        Tasa Ref. BCV ({activeOc.bcvRateDateYmd || liveBcvRate?.effectiveDateYmd || getCaracasTodayYmd()}):{' '}
                        {activeOc.bcvRateVes > 0 ? `${activeOc.bcvRateVes.toFixed(2)} Bs/$` : 'Sin sincronizar'}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={activeOc.autoSyncBcv !== false}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            updateActiveOc({
                              autoSyncBcv: checked,
                              ...(checked && liveBcvRate
                                ? {
                                    bcvRateVes: liveBcvRate.rateVes,
                                    bcvRateDateYmd: liveBcvRate.effectiveDateYmd,
                                  }
                                : {}),
                            });
                          }}
                        />
                        Auto BCV Hoy
                      </label>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-12">
                  <div className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700">Estatus de la Orden:</div>
                  <div className="col-span-8 grid grid-cols-2 gap-1.5 p-1">
                    <select
                      value={activeOc.status}
                      onChange={(e) => updateActiveOc({ status: e.target.value as PurchaseOrderStatus })}
                      className="w-full rounded border border-slate-200 bg-white px-2 py-0.5 text-center font-bold text-sky-700"
                    >
                      <option value="Emitida">Emitida</option>
                      <option value="Aprobada">Aprobada</option>
                      <option value="Entregada">Entregada</option>
                      <option value="Cerrada">Cerrada</option>
                      <option value="Anulada">Anulada</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Req. Origen"
                      value={activeOc.requisitionCode}
                      onChange={(e) => updateActiveOc({ requisitionCode: e.target.value })}
                      className="w-full rounded border border-slate-200 px-2 py-0.5 text-center font-mono text-[11px] font-semibold text-slate-700"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width Delivery Address + Receiver + Deadline Row */}
            <div className="overflow-hidden rounded border border-slate-300 lg:col-span-2">
              <div className="grid grid-cols-12 border-b border-slate-200">
                <div className="col-span-12 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700 sm:col-span-2">
                  Lugar de Entrega:
                </div>
                <div className="col-span-12 p-1 sm:col-span-10">
                  <input
                    type="text"
                    value={activeOc.deliveryAddress}
                    onChange={(e) => updateActiveOc({ deliveryAddress: e.target.value })}
                    className="w-full rounded border border-slate-200 px-2 py-0.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-12">
                <div className="col-span-12 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700 sm:col-span-2">
                  Recibe por la Empresa :
                </div>
                <div className="col-span-12 p-1 sm:col-span-4">
                  <input
                    type="text"
                    value={activeOc.companyReceiver}
                    onChange={(e) => updateActiveOc({ companyReceiver: e.target.value })}
                    className="w-full rounded border border-slate-200 px-2 py-0.5 font-semibold"
                  />
                </div>
                <div className="col-span-12 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-700 sm:col-span-2">
                  Plazo de Entrega:
                </div>
                <div className="col-span-12 p-1 sm:col-span-4">
                  <input
                    type="text"
                    value={activeOc.deliveryDeadline}
                    onChange={(e) => updateActiveOc({ deliveryDeadline: e.target.value })}
                    className="w-full rounded border border-slate-200 px-2 py-0.5 text-center font-semibold"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2">
            <button
              type="button"
              onClick={handleAddLine}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              <Plus className="h-3.5 w-3.5 text-sky-700" />
              Agregar Ítem a la OC
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] border-collapse text-left text-xs">
              <thead className="bg-[#1B365D] text-[10px] font-bold uppercase tracking-wider text-white">
                <tr>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">Ítem</th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">N° de Parte</th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5">Descripción Técnica y Especificaciones</th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">Equipo / Aplicación</th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">Cant.</th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">Unidad</th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-right">Precio Unit. ($)</th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">Desc. (%)</th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-right">Subtotal Neto ($)</th>
                  <th className="border border-slate-400/40 px-2.5 py-2.5 text-center">Quitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeOc.lines.map((l, idx) => {
                  const net = l.quantity * l.unitPriceUsd * (1 - Math.min(100, Math.max(0, l.discountPct)) / 100);
                  return (
                    <tr key={l.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="border border-slate-200 px-2.5 py-2 text-center font-mono font-bold">{l.itemNumber}</td>
                      <td className="border border-slate-200 px-2 py-1.5">
                        <input
                          type="text"
                          value={l.partNumber}
                          onChange={(e) => updateLine(l.id, { partNumber: e.target.value })}
                          className="w-28 rounded border border-slate-200 px-1.5 py-1 text-center font-mono text-xs font-bold"
                        />
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5">
                        <input
                          type="text"
                          value={l.description}
                          onChange={(e) => updateLine(l.id, { description: e.target.value })}
                          className="w-72 rounded border border-slate-200 px-1.5 py-1 text-xs font-medium"
                        />
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5">
                        <input
                          type="text"
                          value={l.equipmentApplication}
                          onChange={(e) => updateLine(l.id, { equipmentApplication: e.target.value })}
                          className="w-52 rounded border border-slate-200 px-1.5 py-1 text-center text-xs"
                        />
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-center">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={l.quantity}
                          onChange={(e) => updateLine(l.id, { quantity: Number(e.target.value) || 0 })}
                          className="w-16 rounded border border-slate-200 px-1.5 py-1 text-center font-mono text-xs"
                        />
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-center">
                        <input
                          type="text"
                          list="procura-oc-units-list"
                          value={l.unit}
                          onChange={(e) => updateLine(l.id, { unit: e.target.value })}
                          className="w-14 rounded border border-slate-200 px-1 py-1 text-center text-xs"
                        />
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={l.unitPriceUsd}
                          onChange={(e) => updateLine(l.id, { unitPriceUsd: Number(e.target.value) || 0 })}
                          className="w-24 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-xs"
                        />
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          value={l.discountPct}
                          onChange={(e) => updateLine(l.id, { discountPct: Number(e.target.value) || 0 })}
                          className="w-16 rounded border border-slate-200 px-1.5 py-1 text-center font-mono text-xs"
                        />
                      </td>
                      <td className="border border-slate-200 px-2.5 py-2 text-right font-mono font-extrabold tabular-nums text-[#1B365D]">
                        {fmtUsd(net)}
                      </td>
                      <td className="border border-slate-200 px-2.5 py-2 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveOc({
                              lines: activeOc.lines.filter((x) => x.id !== l.id),
                            })
                          }
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <datalist id="procura-oc-units-list">
              {catalogs.units.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </div>

          {/* Bottom Split Block Matching Corporate PDF: Clauses (Left) + 7-Row Totals (Right) */}
          <div className="grid grid-cols-1 gap-4 border-t border-slate-300 bg-white p-4 lg:grid-cols-12">
            <div className="overflow-hidden rounded border border-slate-300 text-xs lg:col-span-7">
              <div className="bg-[#1B365D] px-3 py-2 text-[11px] font-extrabold uppercase tracking-wide text-white">
                CLÁUSULAS Y CONDICIONES GENERALES DE LA ORDEN DE COMPRA
              </div>
              <div className="space-y-2.5 p-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    1. FACTURACIÓN Y PAGO:
                  </label>
                  <textarea
                    rows={2}
                    value={activeOc.billingClause}
                    onChange={(e) => updateActiveOc({ billingClause: e.target.value })}
                    className="w-full rounded border border-slate-300 p-2 text-xs text-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    2. GARANTÍA Y CALIDAD:
                  </label>
                  <textarea
                    rows={2}
                    value={activeOc.warrantyClause}
                    onChange={(e) => updateActiveOc({ warrantyClause: e.target.value })}
                    className="w-full rounded border border-slate-300 p-2 text-xs text-slate-800"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded border border-slate-300 text-xs lg:col-span-5">
              <div className="divide-y divide-slate-200">
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="font-bold text-slate-700">SUBTOTAL BRUTO (USD)</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900">{fmtUsd(totals.grossSubtotalUsd)}</span>
                </div>
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-slate-700">DESCUENTO COMERCIAL (-)</span>
                  <span className="font-mono font-semibold text-rose-700 tabular-nums">
                    {fmtUsd(totals.totalDiscountUsd)}
                  </span>
                </div>
                <div className="flex items-center justify-between bg-slate-100 px-3 py-2 font-bold">
                  <span className="text-slate-900">BASE IMPONIBLE / NETO (USD)</span>
                  <span className="font-mono tabular-nums text-slate-900">{fmtUsd(totals.netTaxableUsd)}</span>
                </div>
                <div className="flex items-center justify-between px-3 py-1.5">
                  <span className="text-slate-700">FLETE / TRANSPORTE (+)</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={activeOc.freightUsd}
                    onChange={(e) => updateActiveOc({ freightUsd: Number(e.target.value) || 0 })}
                    className="w-24 rounded border border-slate-300 px-2 py-0.5 text-right font-mono font-semibold"
                  />
                </div>
                <div className="flex items-center justify-between px-3 py-2">
                  <label className="flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={activeOc.applyIva}
                      onChange={(e) => updateActiveOc({ applyIva: e.target.checked })}
                    />
                    IVA (16%) — SENIAT
                  </label>
                  <span className="font-mono font-bold tabular-nums text-slate-900">{fmtUsd(totals.ivaUsd)}</span>
                </div>
                <div className="flex items-center justify-between bg-[#1B365D] px-3 py-2.5 text-white">
                  <span className="font-extrabold uppercase">TOTAL ORDEN DE COMPRA (USD)</span>
                  <span className="font-mono text-sm font-extrabold tabular-nums">{fmtUsd(totals.totalUsd)}</span>
                </div>
                <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-slate-900">
                  <span className="font-bold">EQUIVALENTE REFERENCIAL (VES)</span>
                  <span className="font-mono font-extrabold tabular-nums">
                    {activeOc.bcvRateVes > 0 ? fmtVes(totals.equivalentVes) : 'Bs. 0.00'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
