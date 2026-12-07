import { useMemo, useState } from 'react';
import {
  Download,
  FileCheck2,
  FileText,
  Import,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { OfficialLogo } from '../OfficialLogo';
import {
  PROCURA_CATEGORIES,
  PROCURA_CORPORATE_META,
  PROCURA_DEPARTMENTS,
  PROCURA_PRIORITIES,
  ProcuraCategory,
  ProcuraDepartment,
  ProcuraMasterItem,
  ProcuraPriority,
  ProcuraRequisitionDoc,
  ProcuraRequisitionLine,
  ProcuraSupplierRecord,
  computeRequisitionLineBestUnitUsd,
  computeRequisitionTotals,
  formatNextRequisitionCode,
} from '../../utils/procuraMasterStorage';
import {
  exportProcuraRequisitionDocx,
  exportProcuraRequisitionPdf,
} from '../../utils/procuraExports';

interface ProcuraRequisitionTabProps {
  requisitions: ProcuraRequisitionDoc[];
  masterItems: ProcuraMasterItem[];
  suppliers: ProcuraSupplierRecord[];
  onChangeRequisitions: (next: ProcuraRequisitionDoc[]) => void;
  onGeneratePurchaseOrderFromReq: (req: ProcuraRequisitionDoc, supplierName: string) => void;
  onNotify: (tone: 'ok' | 'err', message: string) => void;
}

function fmtUsd(val: number): string {
  return `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function ProcuraRequisitionTab({
  requisitions,
  masterItems,
  suppliers,
  onChangeRequisitions,
  onGeneratePurchaseOrderFromReq,
  onNotify,
}: ProcuraRequisitionTabProps) {
  const [selectedReqId, setSelectedReqId] = useState<string>(
    requisitions[0]?.id ?? ''
  );
  const [paperSize, setPaperSize] = useState<'letter' | 'legal'>('letter');
  const [showImportMaster, setShowImportMaster] = useState(false);
  const [selectedMasterIds, setSelectedMasterIds] = useState<Record<string, boolean>>({});

  const activeReq = useMemo(
    () => requisitions.find((r) => r.id === selectedReqId) ?? requisitions[0],
    [requisitions, selectedReqId]
  );

  const totals = useMemo(
    () => (activeReq ? computeRequisitionTotals(activeReq) : null),
    [activeReq]
  );

  const awardedSuppliersInReq = useMemo(() => {
    if (!activeReq) return [];
    const set = new Set<string>();
    activeReq.lines.forEach((l) => {
      if (l.awardedSupplier && l.awardedSupplier !== 'Por Definir') {
        set.add(l.awardedSupplier);
      }
    });
    return Array.from(set);
  }, [activeReq]);

  const updateActiveReq = (patch: Partial<ProcuraRequisitionDoc>) => {
    if (!activeReq) return;
    onChangeRequisitions(
      requisitions.map((r) => (r.id === activeReq.id ? { ...r, ...patch } : r))
    );
  };

  const updateLine = (lineId: string, patch: Partial<ProcuraRequisitionLine>) => {
    if (!activeReq) return;
    const nextLines = activeReq.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l));
    updateActiveReq({ lines: nextLines });
  };

  const handleCreateNewRequisition = () => {
    const nextCode = formatNextRequisitionCode(requisitions);
    const created: ProcuraRequisitionDoc = {
      id: `req-${Date.now()}`,
      code: nextCode,
      issueDateYmd: new Date().toISOString().slice(0, 10),
      executionWeek: 'Semana Activa — 2026',
      requestingArea: 'Operaciones',
      priority: 'Alta',
      currency: 'USD ($)',
      applyIva: true,
      technicalNotes:
        'Validez de ofertas comparadas: 5 días hábiles. Verificación técnica obligatoria previa a recepción en almacén Terrinca.',
      lines: [
        {
          id: `rl-${Date.now()}`,
          itemNumber: 1,
          requisitionRef: 'ILE-00407',
          description: 'Nuevo ítem requerido — especificar descripción técnica y equivalencias',
          category: 'Materiales Industriales',
          quantity: 1,
          unit: 'Pza',
          supplier1: suppliers[0]?.businessName ?? '',
          quote1UnitUsd: 0,
          supplier2: suppliers[1]?.businessName ?? '',
          quote2UnitUsd: 0,
          supplier3: '',
          quote3UnitUsd: 0,
          awardedSupplier: 'Por Definir',
          status: 'Pendiente por Cotizar',
        },
      ],
      signatories: {
        solicitadoNombre: PROCURA_CORPORATE_META.firmas.solicitadoPor.nombre,
        solicitadoCargo: PROCURA_CORPORATE_META.firmas.solicitadoPor.cargo,
        elaboradoNombre: PROCURA_CORPORATE_META.firmas.elaboradoPor.nombre,
        elaboradoCargo: PROCURA_CORPORATE_META.firmas.elaboradoPor.cargo,
        verificadoNombre: PROCURA_CORPORATE_META.firmas.verificadoPor.nombre,
        verificadoCargo: PROCURA_CORPORATE_META.firmas.verificadoPor.cargo,
        aprobadoNombre: PROCURA_CORPORATE_META.firmas.aprobadoPor.nombre,
        aprobadoCargo: PROCURA_CORPORATE_META.firmas.aprobadoPor.cargo,
      },
    };
    onChangeRequisitions([...requisitions, created]);
    setSelectedReqId(created.id);
    onNotify('ok', `Requisición ${nextCode} creada.`);
  };

  const handleAddLine = () => {
    if (!activeReq) return;
    const nextItemNum = activeReq.lines.reduce((m, l) => Math.max(m, l.itemNumber), 0) + 1;
    const newLine: ProcuraRequisitionLine = {
      id: `rl-${Date.now()}-${nextItemNum}`,
      itemNumber: nextItemNum,
      requisitionRef: 'ILE-00406',
      description: 'Nuevo ítem técnico',
      category: 'Repuestos',
      quantity: 1,
      unit: 'Pza',
      supplier1: '',
      quote1UnitUsd: 0,
      supplier2: '',
      quote2UnitUsd: 0,
      supplier3: '',
      quote3UnitUsd: 0,
      awardedSupplier: 'Por Definir',
      status: 'Pendiente por Cotizar',
    };
    updateActiveReq({ lines: [...activeReq.lines, newLine] });
  };

  const handleImportSelectedFromMaster = () => {
    if (!activeReq) return;
    const picked = masterItems.filter((it) => selectedMasterIds[it.id]);
    if (picked.length === 0) {
      onNotify('err', 'Selecciona al menos un ítem de la Base Consolidada.');
      return;
    }
    let cursor = activeReq.lines.reduce((m, l) => Math.max(m, l.itemNumber), 0);
    const importedLines: ProcuraRequisitionLine[] = picked.map((it) => {
      cursor += 1;
      return {
        id: `rl-imp-${Date.now()}-${cursor}`,
        itemNumber: cursor,
        requisitionRef: it.requisitionNumber,
        description: it.description,
        category: it.category,
        quantity: it.quantity,
        unit: it.unit,
        supplier1: it.selectedSupplier || suppliers[0]?.businessName || '',
        quote1UnitUsd: it.quote1Usd,
        supplier2: suppliers[1]?.businessName || '',
        quote2UnitUsd: it.quote2Usd,
        supplier3: suppliers[2]?.businessName || '',
        quote3UnitUsd: it.quote3Usd,
        awardedSupplier: it.selectedSupplier || 'Por Definir',
        status: it.quote1Usd > 0 ? 'Cotizado' : 'Pendiente por Cotizar',
      };
    });
    updateActiveReq({ lines: [...activeReq.lines, ...importedLines] });
    setSelectedMasterIds({});
    setShowImportMaster(false);
    onNotify('ok', `${importedLines.length} ítems importados desde Control Maestro a ${activeReq.code}.`);
  };

  if (!activeReq || !totals) return null;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
              Módulo 2 · Solicitud de Requerimientos y Análisis de Procura
            </h3>
            <p className="text-xs text-slate-600">
              Comparativa de 3 cotizaciones por ítem · Formato <span className="font-mono font-semibold">Requisición de Procura 00001</span>
            </p>
          </div>
          <select
            aria-label="Seleccionar Requisición"
            value={activeReq.id}
            onChange={(e) => setSelectedReqId(e.target.value)}
            className="h-9 rounded-md border border-sky-300 bg-sky-50 px-3 font-mono text-xs font-bold text-sky-950"
          >
            {requisitions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} ({r.lines.length} ítems)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleCreateNewRequisition}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva Requisición ({formatNextRequisitionCode(requisitions)})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Formato de hoja PDF"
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
              exportProcuraRequisitionPdf(activeReq, paperSize);
              onNotify('ok', `PDF ${activeReq.code} descargado.`);
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-700 px-3 text-xs font-bold text-white hover:bg-rose-800"
          >
            <Download className="h-3.5 w-3.5" />
            PDF ({paperSize === 'letter' ? 'Carta' : 'Oficio'})
          </button>
          <button
            type="button"
            onClick={() => {
              void exportProcuraRequisitionDocx(activeReq).then(() =>
                onNotify('ok', `Word ${activeReq.code}.docx descargado.`)
              );
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-800 px-3 text-xs font-bold text-white hover:bg-blue-700"
          >
            <FileText className="h-3.5 w-3.5" />
            Word (.docx)
          </button>
        </div>
      </div>

      {/* Corporate Header Sheet Preview */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-300 bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-white p-1.5">
              <OfficialLogo framed={false} heightPx={44} />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
                {PROCURA_CORPORATE_META.empresa} · RIF: {PROCURA_CORPORATE_META.rif} · {PROCURA_CORPORATE_META.departamento}
              </div>
              <h4 className="text-base font-extrabold uppercase tracking-tight">
                SOLICITUD DE REQUERIMIENTOS Y ANÁLISIS DE PROCURA
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-300">
                Proyecto: {PROCURA_CORPORATE_META.proyecto} · Contrato: {PROCURA_CORPORATE_META.contrato}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-sky-400/50 bg-sky-800 px-4 py-2 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200">
              N° DE REQUISICIÓN
            </div>
            <div className="font-mono text-base font-extrabold text-white">{activeReq.code}</div>
          </div>
        </div>

        {/* Editable Metadata Strip */}
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <span className="block text-[10px] font-bold uppercase text-slate-500">Ubicación</span>
            <span className="font-semibold text-slate-800">{PROCURA_CORPORATE_META.ubicacion}</span>
          </div>
          <div>
            <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Fecha de Emisión</label>
            <input
              type="date"
              value={activeReq.issueDateYmd}
              onChange={(e) => updateActiveReq({ issueDateYmd: e.target.value })}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Semana de Ejecución</label>
            <input
              type="text"
              value={activeReq.executionWeek}
              onChange={(e) => updateActiveReq({ executionWeek: e.target.value })}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Área Solicitante</label>
            <select
              value={activeReq.requestingArea}
              onChange={(e) => updateActiveReq({ requestingArea: e.target.value as ProcuraDepartment })}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
            >
              {PROCURA_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-0.5 block text-[10px] font-bold uppercase text-slate-500">Prioridad / Moneda</label>
            <div className="flex gap-1.5">
              <select
                value={activeReq.priority}
                onChange={(e) => updateActiveReq({ priority: e.target.value as ProcuraPriority })}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
              >
                {PROCURA_PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <span className="inline-flex items-center rounded border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-700">
                USD
              </span>
            </div>
          </div>
        </div>

        {/* Action Strip inside Sheet */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddLine}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5 text-sky-700" />
              Agregar Fila
            </button>
            <button
              type="button"
              onClick={() => setShowImportMaster((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
            >
              <Import className="h-3.5 w-3.5" />
              Importar Ítems de Base Consolidada
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {awardedSuppliersInReq.map((sup) => (
              <button
                key={sup}
                type="button"
                onClick={() => onGeneratePurchaseOrderFromReq(activeReq, sup)}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                Generar OC para {sup.slice(0, 26)}
              </button>
            ))}
          </div>
        </div>

        {/* Import Picker Drawer */}
        {showImportMaster && (
          <div className="border-b border-sky-200 bg-sky-50/70 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-sky-950">
                Selecciona ítems de Control Maestro (Módulo 1) para incorporar a {activeReq.code}:
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportMaster(false)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={handleImportSelectedFromMaster}
                  className="rounded bg-sky-700 px-3 py-1 text-xs font-bold text-white hover:bg-sky-800"
                >
                  Importar Seleccionados
                </button>
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto rounded border border-slate-200 bg-white">
              {masterItems.slice(0, 50).map((it) => (
                <label
                  key={it.id}
                  className="flex cursor-pointer items-center gap-2.5 border-b border-slate-100 px-3 py-1.5 text-xs hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(selectedMasterIds[it.id])}
                    onChange={(e) =>
                      setSelectedMasterIds((prev) => ({ ...prev, [it.id]: e.target.checked }))
                    }
                  />
                  <span className="font-mono font-bold text-sky-800">#{it.itemNumber} · {it.requisitionNumber}</span>
                  <span className="flex-1 truncate text-slate-800">{it.description}</span>
                  <span className="font-mono text-slate-600">{it.quantity} {it.unit}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* 16-Column 3-Quote Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1680px] border-collapse text-left text-[11px]">
            <thead className="bg-slate-800 text-[10px] font-bold uppercase tracking-wider text-white">
              <tr>
                <th className="px-2 py-2.5 text-center">Ítem</th>
                <th className="px-2 py-2.5">N° Requisición</th>
                <th className="px-2 py-2.5">Descripción Técnica y Equivalencias</th>
                <th className="px-2 py-2.5">Categoría</th>
                <th className="px-2 py-2.5 text-right">Cant.</th>
                <th className="px-2 py-2.5 text-center">Und.</th>
                <th className="px-2 py-2.5">Proveedor Cotiz. 1</th>
                <th className="px-2 py-2.5 text-right">Cotiz. 1 ($)</th>
                <th className="px-2 py-2.5">Proveedor Cotiz. 2</th>
                <th className="px-2 py-2.5 text-right">Cotiz. 2 ($)</th>
                <th className="px-2 py-2.5">Proveedor Cotiz. 3</th>
                <th className="px-2 py-2.5 text-right">Cotiz. 3 ($)</th>
                <th className="px-2 py-2.5 text-right">Mejor Unit. ($)</th>
                <th className="px-2 py-2.5 text-right">Total Est. ($)</th>
                <th className="px-2 py-2.5">Proveedor Adjudicado</th>
                <th className="px-2 py-2.5">Estatus</th>
                <th className="px-2 py-2.5 text-center">Quitar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeReq.lines.map((l, idx) => {
                const best = computeRequisitionLineBestUnitUsd(l);
                const rowTotal = Math.round(best * l.quantity * 100) / 100;
                return (
                  <tr key={l.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                    <td className="px-2 py-2 text-center font-mono font-bold text-slate-900">
                      {l.itemNumber}
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={l.requisitionRef}
                        onChange={(e) => updateLine(l.id, { requisitionRef: e.target.value })}
                        className="w-24 rounded border border-slate-200 px-1.5 py-1 font-mono text-[11px] font-bold text-sky-900"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={l.description}
                        onChange={(e) => updateLine(l.id, { description: e.target.value })}
                        className="w-64 rounded border border-slate-200 px-1.5 py-1 text-[11px] font-medium text-slate-900"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={l.category}
                        onChange={(e) => updateLine(l.id, { category: e.target.value as ProcuraCategory })}
                        className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                      >
                        {PROCURA_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={l.quantity}
                        onChange={(e) => updateLine(l.id, { quantity: Number(e.target.value) || 0 })}
                        className="w-14 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2 text-center">
                      <input
                        type="text"
                        value={l.unit}
                        onChange={(e) => updateLine(l.id, { unit: e.target.value })}
                        className="w-12 rounded border border-slate-200 px-1 py-1 text-center text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        list="procura-suppliers-list"
                        value={l.supplier1}
                        onChange={(e) => updateLine(l.id, { supplier1: e.target.value })}
                        className="w-36 rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={l.quote1UnitUsd}
                        onChange={(e) => updateLine(l.id, { quote1UnitUsd: Number(e.target.value) || 0 })}
                        className="w-20 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        list="procura-suppliers-list"
                        value={l.supplier2}
                        onChange={(e) => updateLine(l.id, { supplier2: e.target.value })}
                        className="w-36 rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={l.quote2UnitUsd}
                        onChange={(e) => updateLine(l.id, { quote2UnitUsd: Number(e.target.value) || 0 })}
                        className="w-20 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        list="procura-suppliers-list"
                        value={l.supplier3}
                        onChange={(e) => updateLine(l.id, { supplier3: e.target.value })}
                        className="w-32 rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={l.quote3UnitUsd}
                        onChange={(e) => updateLine(l.id, { quote3UnitUsd: Number(e.target.value) || 0 })}
                        className="w-20 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-bold tabular-nums text-emerald-800">
                      {best > 0 ? fmtUsd(best) : '—'}
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-extrabold tabular-nums text-sky-900">
                      {rowTotal > 0 ? fmtUsd(rowTotal) : '—'}
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        list="procura-suppliers-list"
                        value={l.awardedSupplier}
                        onChange={(e) => updateLine(l.id, { awardedSupplier: e.target.value })}
                        className="w-40 rounded border border-slate-200 px-1.5 py-1 text-[11px] font-semibold"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={l.status}
                        onChange={(e) =>
                          updateLine(l.id, {
                            status: e.target.value as ProcuraRequisitionLine['status'],
                          })
                        }
                        className={`rounded border px-1.5 py-1 text-[10px] font-bold ${
                          l.status === 'Adjudicado'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                            : l.status === 'Cotizado'
                              ? 'border-sky-300 bg-sky-50 text-sky-900'
                              : l.status === 'Pendiente por Cotizar'
                                ? 'border-amber-300 bg-amber-50 text-amber-900'
                                : 'border-rose-300 bg-rose-50 text-rose-900'
                        }`}
                      >
                        <option value="Adjudicado">Adjudicado</option>
                        <option value="Cotizado">Cotizado</option>
                        <option value="Pendiente por Cotizar">Pendiente por Cotizar</option>
                        <option value="Cancelado">Cancelado</option>
                      </select>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveReq({
                            lines: activeReq.lines.filter((x) => x.id !== l.id),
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
          <datalist id="procura-suppliers-list">
            {suppliers.map((s) => (
              <option key={s.id} value={s.businessName} />
            ))}
          </datalist>
        </div>

        {/* Footer: Left Summary, Center Notes, Right Totals */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-300 bg-slate-50 p-5 lg:grid-cols-12">
          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3.5 text-xs lg:col-span-3">
            <div className="flex items-center gap-1.5 font-extrabold uppercase text-slate-800">
              <FileCheck2 className="h-4 w-4 text-sky-700" />
              Resumen de Ítems
            </div>
            <div className="flex justify-between border-b border-slate-100 py-1">
              <span className="text-slate-600">Total Ítems Requeridos:</span>
              <span className="font-mono font-bold text-slate-900">{totals.totalItems}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 py-1">
              <span className="text-slate-600">Cotizados / Adjudicados:</span>
              <span className="font-mono font-bold text-emerald-700">{totals.quotedOrAwardedCount}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">Pendientes por Cotizar:</span>
              <span className="font-mono font-bold text-amber-700">{totals.pendingCount}</span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3.5 lg:col-span-5">
            <label className="mb-1 block text-xs font-extrabold uppercase text-slate-800">
              Observaciones Técnicas y Justificación de Adjudicación
            </label>
            <textarea
              rows={3}
              value={activeReq.technicalNotes}
              onChange={(e) => updateActiveReq({ technicalNotes: e.target.value })}
              className="w-full rounded border border-slate-300 p-2 text-xs text-slate-800"
            />
          </div>

          <div className="rounded-lg border border-sky-200 bg-white p-3.5 text-xs lg:col-span-4">
            <div className="flex items-center justify-between border-b border-slate-100 py-1.5">
              <span className="font-bold text-slate-700">SUBTOTAL ESTIMADO:</span>
              <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                {fmtUsd(totals.subtotalUsd)}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 py-1.5">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={activeReq.applyIva}
                  onChange={(e) => updateActiveReq({ applyIva: e.target.checked })}
                />
                IVA (16%) — SI APLICA:
              </label>
              <span className="font-mono text-sm font-bold text-slate-800 tabular-nums">
                {fmtUsd(totals.ivaUsd)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-md bg-slate-900 px-3 py-2 text-white">
              <span className="font-extrabold uppercase">TOTAL GENERAL ESTIMADO:</span>
              <span className="font-mono text-base font-extrabold tabular-nums">
                {fmtUsd(totals.totalUsd)}
              </span>
            </div>
          </div>
        </div>

        {/* 4 Official Signature Blocks */}
        <div className="grid grid-cols-1 gap-3 border-t border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { role: 'SOLICITADO POR', name: activeReq.signatories.solicitadoNombre, title: activeReq.signatories.solicitadoCargo },
            { role: 'ELABORADO / REVISADO POR', name: activeReq.signatories.elaboradoNombre, title: activeReq.signatories.elaboradoCargo },
            { role: 'VERIFICADO POR ING. RESIDENTE', name: activeReq.signatories.verificadoNombre, title: activeReq.signatories.verificadoCargo },
            { role: 'APROBADO POR', name: activeReq.signatories.aprobadoNombre, title: activeReq.signatories.aprobadoCargo },
          ].map((sig) => (
            <div key={sig.role} className="rounded-lg border border-slate-300 bg-slate-50/70 p-3 text-center">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                {sig.role}
              </div>
              <div className="mt-7 border-t border-slate-400 pt-1.5 text-xs font-extrabold text-slate-900">
                {sig.name}
              </div>
              <div className="text-[11px] font-medium text-slate-600">{sig.title}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
