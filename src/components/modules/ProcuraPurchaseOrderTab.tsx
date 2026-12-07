import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Download,
  FileText,
  Landmark,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { OfficialLogo } from '../OfficialLogo';
import {
  PROCURA_CORPORATE_META,
  ProcuraPurchaseOrderDoc,
  ProcuraPurchaseOrderLine,
  ProcuraSupplierRecord,
  PurchaseOrderStatus,
  computePurchaseOrderTotals,
  formatNextPurchaseOrderCode,
} from '../../utils/procuraMasterStorage';
import {
  exportProcuraPurchaseOrderDocx,
  exportProcuraPurchaseOrderPdf,
} from '../../utils/procuraExports';

interface ProcuraPurchaseOrderTabProps {
  purchaseOrders: ProcuraPurchaseOrderDoc[];
  suppliers: ProcuraSupplierRecord[];
  activeOrderIdFromParent?: string | null;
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
  activeOrderIdFromParent,
  onChangePurchaseOrders,
  onNotify,
}: ProcuraPurchaseOrderTabProps) {
  const [subMode, setSubMode] = useState<'editor' | 'control'>('editor');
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

  const handleCreateNewOc = () => {
    const nextCode = formatNextPurchaseOrderCode(purchaseOrders);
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
      paymentCondition: defaultSup?.paymentTerms ?? 'Contado / Transferencia',
      deliveryAddress: PROCURA_CORPORATE_META.lugarEntrega,
      companyReceiver: PROCURA_CORPORATE_META.receptorEmpresa,
      issueDateYmd: new Date().toISOString().slice(0, 10),
      bankAccountToTransfer: defaultSup ? `${defaultSup.bankName} ${defaultSup.bankAccount}` : '',
      bankHolderOrMobilePay: defaultSup?.mobilePayInfo ?? '',
      supplierQuoteRef: '',
      currency: 'USD ($)',
      bcvRateVes: activeOc?.bcvRateVes ?? 64.5,
      status: 'Emitida',
      deliveryDeadline: '48 horas en Terrinca',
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
          unit: 'Pza',
          unitPriceUsd: 0,
          discountPct: 0,
        },
      ],
    };
    onChangePurchaseOrders([...purchaseOrders, created]);
    setSelectedOcId(created.id);
    setSubMode('editor');
    onNotify('ok', `Orden de Compra ${nextCode} creada.`);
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
          unit: 'Pza',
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
            onClick={handleCreateNewOc}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva OC ({formatNextPurchaseOrderCode(purchaseOrders)})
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
              <div className="text-[11px] font-bold uppercase text-slate-500">Próximo Correlativo Disponible</div>
              <div className="mt-1 font-mono text-xl font-extrabold text-emerald-700">
                {formatNextPurchaseOrderCode(purchaseOrders)}
              </div>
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
                          {fmtVes(t.equivalentVes)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold ${ocStatusBadge(oc.status)}`}>
                            {oc.status}
                          </span>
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
                            className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-100"
                          >
                            PDF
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
        /* Interactive Corporate OC Sheet */
        <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
          {/* Header Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-300 bg-slate-900 px-5 py-4 text-white">
            <div className="flex items-center gap-4">
              <div className="rounded-lg bg-white p-1.5">
                <OfficialLogo framed={false} heightPx={44} />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
                  {PROCURA_CORPORATE_META.empresa} · RIF: {PROCURA_CORPORATE_META.rif}
                </div>
                <h4 className="text-lg font-extrabold uppercase tracking-tight">
                  ORDEN DE COMPRA / SERVICIO
                </h4>
                <p className="text-[11px] text-slate-300">
                  Proyecto: Tanques PD Guatire · Contrato {PROCURA_CORPORATE_META.contrato}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-300">Estatus de Orden</label>
                <select
                  value={activeOc.status}
                  onChange={(e) => updateActiveOc({ status: e.target.value as PurchaseOrderStatus })}
                  className="mt-0.5 rounded border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-bold text-white"
                >
                  <option value="Emitida">Emitida</option>
                  <option value="Aprobada">Aprobada</option>
                  <option value="Entregada">Entregada</option>
                  <option value="Cerrada">Cerrada</option>
                  <option value="Anulada">Anulada</option>
                </select>
              </div>
              <div className="rounded-lg border border-sky-400/50 bg-sky-800 px-4 py-2 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200">N° ORDEN DE COMPRA</div>
                <div className="font-mono text-base font-extrabold text-white">{activeOc.ocNumber}</div>
              </div>
            </div>
          </div>

          {/* 2-Column Supplier & Bank Info */}
          <div className="grid grid-cols-1 gap-4 border-b border-slate-200 bg-slate-50/70 p-5 lg:grid-cols-2">
            {/* Left Column: Supplier & Delivery */}
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="font-extrabold uppercase text-slate-800">
                  Proveedor Adjudicado y Lugar de Entrega
                </span>
                <select
                  aria-label="Cargar proveedor del directorio"
                  value={activeOc.supplierId}
                  onChange={(e) => handleSelectSupplierFromDirectory(e.target.value)}
                  className="rounded border border-sky-300 bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-900"
                >
                  <option value="">Cargar del Directorio...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.code} · {s.businessName}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Razón Social</label>
                  <input
                    type="text"
                    value={activeOc.supplierName}
                    onChange={(e) => updateActiveOc({ supplierName: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">RIF / ID Fiscal</label>
                  <input
                    type="text"
                    value={activeOc.supplierRif}
                    onChange={(e) => updateActiveOc({ supplierRif: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Persona Contacto</label>
                  <input
                    type="text"
                    value={activeOc.supplierContact}
                    onChange={(e) => updateActiveOc({ supplierContact: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Dirección Fiscal</label>
                  <input
                    type="text"
                    value={activeOc.supplierFiscalAddress}
                    onChange={(e) => updateActiveOc({ supplierFiscalAddress: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Teléfono / Email</label>
                  <input
                    type="text"
                    value={activeOc.supplierPhoneEmail}
                    onChange={(e) => updateActiveOc({ supplierPhoneEmail: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Condición de Pago</label>
                  <input
                    type="text"
                    value={activeOc.paymentCondition}
                    onChange={(e) => updateActiveOc({ paymentCondition: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Lugar de Entrega</label>
                  <input
                    type="text"
                    value={activeOc.deliveryAddress}
                    onChange={(e) => updateActiveOc({ deliveryAddress: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Recibe por la Empresa</label>
                  <input
                    type="text"
                    value={activeOc.companyReceiver}
                    onChange={(e) => updateActiveOc({ companyReceiver: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-semibold"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Issuance & Bank Data */}
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-4 text-xs">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2 font-extrabold uppercase text-slate-800">
                <Landmark className="h-4 w-4 text-sky-700" />
                Emisión, Banco y Tasa BCV
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Fecha de Emisión</label>
                  <input
                    type="date"
                    value={activeOc.issueDateYmd}
                    onChange={(e) => updateActiveOc({ issueDateYmd: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Requisición Origen</label>
                  <input
                    type="text"
                    value={activeOc.requisitionCode}
                    onChange={(e) => updateActiveOc({ requisitionCode: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-mono font-bold text-sky-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Cuenta Bancaria a Transferir</label>
                  <input
                    type="text"
                    value={activeOc.bankAccountToTransfer}
                    onChange={(e) => updateActiveOc({ bankAccountToTransfer: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-mono font-semibold text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Titular / Pago Móvil</label>
                  <input
                    type="text"
                    value={activeOc.bankHolderOrMobilePay}
                    onChange={(e) => updateActiveOc({ bankHolderOrMobilePay: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">N° Cotización Proveedor</label>
                  <input
                    type="text"
                    value={activeOc.supplierQuoteRef}
                    onChange={(e) => updateActiveOc({ supplierQuoteRef: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1 font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Tasa BCV Editable (Bs / USD)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={activeOc.bcvRateVes}
                    onChange={(e) => updateActiveOc({ bcvRateVes: Number(e.target.value) || 0 })}
                    className="w-full rounded border border-sky-300 bg-sky-50 px-2 py-1 font-mono font-bold text-sky-950"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Plazo de Entrega</label>
                  <input
                    type="text"
                    value={activeOc.deliveryDeadline}
                    onChange={(e) => updateActiveOc({ deliveryDeadline: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="border-b border-slate-200 bg-white px-5 py-2.5">
            <button
              type="button"
              onClick={handleAddLine}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5 text-sky-700" />
              Agregar Ítem a la OC
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] border-collapse text-left text-xs">
              <thead className="bg-slate-800 text-[10px] font-bold uppercase tracking-wider text-white">
                <tr>
                  <th className="px-2.5 py-2.5 text-center">Ítem</th>
                  <th className="px-2.5 py-2.5">N° de Parte</th>
                  <th className="px-2.5 py-2.5">Descripción Técnica y Especificaciones</th>
                  <th className="px-2.5 py-2.5">Equipo / Aplicación</th>
                  <th className="px-2.5 py-2.5 text-right">Cant.</th>
                  <th className="px-2.5 py-2.5 text-center">Unidad</th>
                  <th className="px-2.5 py-2.5 text-right">Precio Unit. ($)</th>
                  <th className="px-2.5 py-2.5 text-right">Desc. (%)</th>
                  <th className="px-2.5 py-2.5 text-right">Subtotal Neto ($)</th>
                  <th className="px-2.5 py-2.5 text-center">Quitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeOc.lines.map((l, idx) => {
                  const net = l.quantity * l.unitPriceUsd * (1 - Math.min(100, Math.max(0, l.discountPct)) / 100);
                  return (
                    <tr key={l.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="px-2.5 py-2 text-center font-mono font-bold">{l.itemNumber}</td>
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={l.partNumber}
                          onChange={(e) => updateLine(l.id, { partNumber: e.target.value })}
                          className="w-28 rounded border border-slate-200 px-1.5 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={l.description}
                          onChange={(e) => updateLine(l.id, { description: e.target.value })}
                          className="w-72 rounded border border-slate-200 px-1.5 py-1 text-xs font-medium"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={l.equipmentApplication}
                          onChange={(e) => updateLine(l.id, { equipmentApplication: e.target.value })}
                          className="w-52 rounded border border-slate-200 px-1.5 py-1 text-xs"
                        />
                      </td>
                      <td className="px-2.5 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={l.quantity}
                          onChange={(e) => updateLine(l.id, { quantity: Number(e.target.value) || 0 })}
                          className="w-16 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-xs"
                        />
                      </td>
                      <td className="px-2.5 py-2 text-center">
                        <input
                          type="text"
                          value={l.unit}
                          onChange={(e) => updateLine(l.id, { unit: e.target.value })}
                          className="w-14 rounded border border-slate-200 px-1 py-1 text-center text-xs"
                        />
                      </td>
                      <td className="px-2.5 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={l.unitPriceUsd}
                          onChange={(e) => updateLine(l.id, { unitPriceUsd: Number(e.target.value) || 0 })}
                          className="w-24 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-xs"
                        />
                      </td>
                      <td className="px-2.5 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          value={l.discountPct}
                          onChange={(e) => updateLine(l.id, { discountPct: Number(e.target.value) || 0 })}
                          className="w-16 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-xs"
                        />
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-extrabold tabular-nums text-sky-900">
                        {fmtUsd(net)}
                      </td>
                      <td className="px-2.5 py-2 text-center">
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
          </div>

          {/* Clauses + Financial Totals */}
          <div className="grid grid-cols-1 gap-4 border-t border-slate-300 bg-slate-50 p-5 lg:grid-cols-12">
            <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-xs lg:col-span-7">
              <div>
                <label className="mb-1 block font-extrabold uppercase text-slate-800">
                  Cláusula de Facturación Fiscal
                </label>
                <textarea
                  rows={2}
                  value={activeOc.billingClause}
                  onChange={(e) => updateActiveOc({ billingClause: e.target.value })}
                  className="w-full rounded border border-slate-300 p-2 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-extrabold uppercase text-slate-800">
                  Cláusula de Garantía y Calidad
                </label>
                <textarea
                  rows={2}
                  value={activeOc.warrantyClause}
                  onChange={(e) => updateActiveOc({ warrantyClause: e.target.value })}
                  className="w-full rounded border border-slate-300 p-2 text-xs text-slate-800"
                />
              </div>
            </div>

            <div className="space-y-1.5 rounded-lg border border-sky-200 bg-white p-4 text-xs lg:col-span-5">
              <div className="flex justify-between py-1">
                <span className="text-slate-600">SUBTOTAL BRUTO:</span>
                <span className="font-mono font-bold tabular-nums">{fmtUsd(totals.grossSubtotalUsd)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-600">DESCUENTO COMERCIAL (-):</span>
                <span className="font-mono font-semibold text-rose-700 tabular-nums">
                  {fmtUsd(totals.totalDiscountUsd)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-100 py-1 font-bold">
                <span className="text-slate-800">BASE IMPONIBLE / NETO:</span>
                <span className="font-mono tabular-nums">{fmtUsd(totals.netTaxableUsd)}</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600">FLETE / TRANSPORTE (+):</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={activeOc.freightUsd}
                  onChange={(e) => updateActiveOc({ freightUsd: Number(e.target.value) || 0 })}
                  className="w-24 rounded border border-slate-300 px-2 py-0.5 text-right font-mono font-semibold"
                />
              </div>
              <div className="flex items-center justify-between py-1">
                <label className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={activeOc.applyIva}
                    onChange={(e) => updateActiveOc({ applyIva: e.target.checked })}
                  />
                  IVA (16%) — SENIAT:
                </label>
                <span className="font-mono font-bold tabular-nums">{fmtUsd(totals.ivaUsd)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between rounded-md bg-slate-900 px-3 py-2 text-white">
                <span className="font-extrabold uppercase">TOTAL ORDEN DE COMPRA:</span>
                <span className="font-mono text-base font-extrabold tabular-nums">{fmtUsd(totals.totalUsd)}</span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-sky-200 bg-sky-50 px-3 py-1.5 text-sky-950">
                <span className="font-bold">EQUIVALENTE REFERENCIAL (VES):</span>
                <span className="font-mono text-sm font-extrabold tabular-nums">
                  {fmtVes(totals.equivalentVes)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
