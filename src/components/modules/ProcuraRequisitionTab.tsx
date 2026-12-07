import { useMemo, useState } from 'react';
import {
  Download,
  FileCheck2,
  FileText,
  Import,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Warehouse,
} from 'lucide-react';
import { OfficialLogo } from '../OfficialLogo';
import {
  PROCURA_CORPORATE_META,
  ProcuraCatalogConfig,
  ProcuraCategory,
  ProcuraDepartment,
  ProcuraMasterItem,
  ProcuraPriority,
  ProcuraRequisitionDoc,
  ProcuraRequisitionLine,
  ProcuraSupplierRecord,
  computeRequisitionLineBestOffer,
  computeRequisitionLineBestUnitUsd,
  computeRequisitionTotals,
  formatNextRequisitionCode,
} from '../../utils/procuraMasterStorage';
import {
  GeneralInventoryItem,
  InventoryCoverageMatch,
  MatchableConsumableItem,
  matchRequirementAgainstInventory,
} from '../../utils/generalInventoryStorage';
import {
  exportProcuraRequisitionDocx,
  exportProcuraRequisitionPdf,
} from '../../utils/procuraExports';

interface ProcuraRequisitionTabProps {
  requisitions: ProcuraRequisitionDoc[];
  masterItems: ProcuraMasterItem[];
  suppliers: ProcuraSupplierRecord[];
  catalogs: ProcuraCatalogConfig;
  generalInventory?: GeneralInventoryItem[];
  criticalConsumables?: MatchableConsumableItem[];
  onChangeRequisitions: (next: ProcuraRequisitionDoc[]) => void;
  onPushRequisitionToMaster?: (req: ProcuraRequisitionDoc) => void;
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
  catalogs,
  generalInventory = [],
  criticalConsumables = [],
  onChangeRequisitions,
  onPushRequisitionToMaster,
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

  const coverageByLineId = useMemo(() => {
    const map = new Map<string, InventoryCoverageMatch>();
    if (!activeReq) return map;
    activeReq.lines.forEach((line) => {
      map.set(
        line.id,
        matchRequirementAgainstInventory({
          description: line.description,
          partNumber: line.requisitionRef,
          requiredQty: line.quantity,
          generalItems: generalInventory,
          criticalConsumables,
        })
      );
    });
    return map;
  }, [activeReq, generalInventory, criticalConsumables]);

  const inventoryAudit = useMemo(() => {
    if (!activeReq) {
      return { linesWithStock: 0, fullyCoveredLines: 0, avoidedCostUsd: 0 };
    }
    let linesWithStock = 0;
    let fullyCoveredLines = 0;
    let avoidedCostUsd = 0;
    activeReq.lines.forEach((l) => {
      if (l.status === 'Cancelado') return;
      const cov = coverageByLineId.get(l.id);
      if (cov && cov.coveredQty > 0) {
        linesWithStock += 1;
        if (cov.netToBuyQty === 0) fullyCoveredLines += 1;
        avoidedCostUsd += cov.coveredQty * computeRequisitionLineBestUnitUsd(l);
      }
    });
    return {
      linesWithStock,
      fullyCoveredLines,
      avoidedCostUsd: Math.round(avoidedCostUsd * 100) / 100,
    };
  }, [activeReq, coverageByLineId]);

  const hasAnyWarehouseStock = useMemo(
    () =>
      generalInventory.some((g) => g.currentStock > 0) ||
      criticalConsumables.some((c) => c.stockInitialized !== false && c.currentStock > 0),
    [generalInventory, criticalConsumables]
  );

  const awardedSuppliersInReq = useMemo(() => {
    if (!activeReq) return [];
    const set = new Set<string>();
    activeReq.lines.forEach((l) => {
      if (l.status !== 'Cancelado' && l.awardedSupplier && l.awardedSupplier !== 'Por Definir') {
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

  const updateSignatory = (
    field: keyof ProcuraRequisitionDoc['signatories'],
    value: string
  ) => {
    if (!activeReq) return;
    updateActiveReq({
      signatories: {
        ...activeReq.signatories,
        [field]: value,
      },
    });
  };

  const updateLine = (lineId: string, patch: Partial<ProcuraRequisitionLine>) => {
    if (!activeReq) return;
    const nextLines = activeReq.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l));
    updateActiveReq({ lines: nextLines });
  };

  const handleAutoAwardLine = (line: ProcuraRequisitionLine) => {
    const { bestUnitUsd, bestSupplier } = computeRequisitionLineBestOffer(line);
    if (bestUnitUsd <= 0) {
      onNotify('err', `El ítem #${line.itemNumber} no tiene cotizaciones válidas (> 0) aún.`);
      return;
    }
    updateLine(line.id, {
      awardedSupplier: bestSupplier || line.awardedSupplier,
      status: 'Adjudicado',
    });
    onNotify('ok', `Ítem #${line.itemNumber} adjudicado a ${bestSupplier || 'menor oferente'} (${fmtUsd(bestUnitUsd)}).`);
  };

  const handleAutoAwardAllLines = () => {
    if (!activeReq) return;
    let updatedCount = 0;
    const nextLines = activeReq.lines.map((l) => {
      if (l.status === 'Cancelado') return l;
      const { bestUnitUsd, bestSupplier } = computeRequisitionLineBestOffer(l);
      if (bestUnitUsd > 0 && bestSupplier) {
        updatedCount += 1;
        return {
          ...l,
          awardedSupplier: bestSupplier,
          status: 'Adjudicado' as const,
        };
      }
      return l;
    });
    updateActiveReq({ lines: nextLines });
    onNotify('ok', `${updatedCount} renglón(es) adjudicados automáticamente al menor precio.`);
  };

  const handleApplyNetMissingQuantities = () => {
    if (!activeReq) return;
    let adjustedCount = 0;
    let cancelledCount = 0;
    const nextLines = activeReq.lines.map((l) => {
      if (l.status === 'Cancelado') return l;
      const cov = coverageByLineId.get(l.id);
      if (!cov || cov.coveredQty <= 0) return l;
      if (cov.netToBuyQty <= 0) {
        cancelledCount += 1;
        return {
          ...l,
          status: 'Cancelado' as const,
        };
      }
      if (cov.netToBuyQty < l.quantity) {
        adjustedCount += 1;
        return {
          ...l,
          quantity: cov.netToBuyQty,
        };
      }
      return l;
    });

    if (adjustedCount === 0 && cancelledCount === 0) {
      onNotify('ok', 'Todos los renglones ya reflejan el faltante neto por comprar.');
      return;
    }

    updateActiveReq({ lines: nextLines });
    onNotify(
      'ok',
      `Stock descontado: ${cancelledCount} ítem(s) cubiertos omitidos y ${adjustedCount} ajustados al faltante neto.`
    );
  };

  const handleCreateNewRequisition = () => {
    const nextCode = formatNextRequisitionCode(requisitions);
    const created: ProcuraRequisitionDoc = {
      id: `req-${Date.now()}`,
      code: nextCode,
      issueDateYmd: new Date().toISOString().slice(0, 10),
      executionWeek: 'Semana Activa — 2026',
      requestingArea: (catalogs.departments[0] ?? 'Operaciones') as ProcuraDepartment,
      priority: 'Alta',
      currency: 'USD ($)',
      applyIva: true,
      technicalNotes:
        '• Todo proveedor debe consignar cotización formal con validez mínima de 5 días hábiles, disponibilidad inmediata y tiempo de entrega en PD Guatire.\n• La columna "Proveedor Adjudicado" selecciona automáticamente la oferta de menor precio; si se adjudica por disponibilidad o tiempo de entrega, indicar justificación en observaciones.',
      lines: [
        {
          id: `rl-${Date.now()}`,
          itemNumber: 1,
          requisitionRef: 'ILE-00407',
          description: 'Nuevo ítem requerido — especificar descripción técnica y equivalencias',
          category: (catalogs.categories[1] ?? 'Materiales Industriales') as ProcuraCategory,
          quantity: 1,
          unit: catalogs.units[0] ?? 'Pza',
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
    onNotify('ok', `Requisición ${nextCode} creada y lista para edición y exportación.`);
  };

  const handleAddLine = () => {
    if (!activeReq) return;
    const nextItemNum = activeReq.lines.reduce((m, l) => Math.max(m, l.itemNumber), 0) + 1;
    const newLine: ProcuraRequisitionLine = {
      id: `rl-${Date.now()}-${nextItemNum}`,
      itemNumber: nextItemNum,
      requisitionRef: activeReq.lines[activeReq.lines.length - 1]?.requisitionRef || 'ILE-00407',
      description: 'Nuevo ítem técnico',
      category: (catalogs.categories[6] ?? 'Repuestos') as ProcuraCategory,
      quantity: 1,
      unit: catalogs.units[0] ?? 'Pza',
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
        supplier1: it.selectedSupplier && it.selectedSupplier !== 'Por Adjudicar' ? it.selectedSupplier : suppliers[0]?.businessName || '',
        quote1UnitUsd: it.quote1Usd,
        supplier2: suppliers[1]?.businessName || '',
        quote2UnitUsd: it.quote2Usd,
        supplier3: suppliers[2]?.businessName || '',
        quote3UnitUsd: it.quote3Usd,
        awardedSupplier: it.selectedSupplier || 'Por Definir',
        status: it.quote1Usd > 0 || it.quote2Usd > 0 || it.quote3Usd > 0 ? 'Cotizado' : 'Pendiente por Cotizar',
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
              Comparativa de 3 cotizaciones por ítem · Actualización automática en vista, PDF y Word (.docx)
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
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#1B365D] px-3 text-xs font-bold text-white hover:bg-slate-800"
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
              onNotify('ok', `PDF ${activeReq.code} descargado con los datos actualizados.`);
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
                onNotify('ok', `Word ${activeReq.code}.docx descargado con los datos actualizados.`)
              );
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-800 px-3 text-xs font-bold text-white hover:bg-blue-700"
          >
            <FileText className="h-3.5 w-3.5" />
            Word (.docx)
          </button>
        </div>
      </div>

      {/* Corporate Sheet Matching PDF / Word Format */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
        {/* 3-Column Framed Corporate Header */}
        <div className="grid grid-cols-1 border-b border-slate-300 lg:grid-cols-12">
          <div className="flex items-center justify-center border-b border-slate-300 bg-white p-3 lg:col-span-2 lg:border-r lg:border-b-0">
            <OfficialLogo framed={false} heightPx={48} />
          </div>

          <div className="flex flex-col border-b border-slate-300 lg:col-span-8 lg:border-r lg:border-b-0">
            <div className="bg-[#1B365D] px-4 py-2.5 text-center text-white">
              <h4 className="text-sm font-extrabold uppercase tracking-wide sm:text-base">
                SOLICITUD DE REQUERIMIENTOS Y ANÁLISIS DE PROCURA
              </h4>
            </div>
            <div className="bg-white px-4 py-2 text-center text-[11px] font-bold text-slate-900">
              {PROCURA_CORPORATE_META.empresa}  |  RIF: {PROCURA_CORPORATE_META.rif}  |  {PROCURA_CORPORATE_META.departamento}
            </div>
          </div>

          <div className="flex flex-col lg:col-span-2">
            <div className="bg-[#1B365D] px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-white">
              N° DE REQUISICIÓN
            </div>
            <div className="flex flex-1 items-center justify-center bg-white px-3 py-2 font-mono text-sm font-extrabold text-[#1B365D]">
              {activeReq.code}
            </div>
          </div>
        </div>

        {/* 3-Row Structured Metadata Grid */}
        <div className="grid grid-cols-1 border-b border-slate-300 text-xs lg:grid-cols-12">
          {/* Row 1 */}
          <div className="border-b border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800 lg:col-span-2">
            PROYECTO / OBRA:
          </div>
          <div className="border-b border-slate-200 bg-white px-3 py-2 font-medium text-slate-900 lg:col-span-7">
            {PROCURA_CORPORATE_META.proyecto}
          </div>
          <div className="border-b border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800 lg:col-span-1">
            CONTRATO:
          </div>
          <div className="border-b border-slate-200 bg-white px-3 py-2 text-center font-mono font-bold text-slate-900 lg:col-span-2">
            {PROCURA_CORPORATE_META.contrato}
          </div>

          {/* Row 2 */}
          <div className="border-b border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800 lg:col-span-2">
            UBICACIÓN / FRENTE:
          </div>
          <div className="border-b border-slate-200 bg-white px-3 py-2 text-slate-900 lg:col-span-4">
            {PROCURA_CORPORATE_META.ubicacion}
          </div>
          <div className="border-b border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800 lg:col-span-1">
            F. EMISIÓN:
          </div>
          <div className="border-b border-slate-200 bg-white px-2 py-1.5 lg:col-span-2">
            <input
              type="date"
              value={activeReq.issueDateYmd}
              onChange={(e) => updateActiveReq({ issueDateYmd: e.target.value })}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-semibold text-slate-900"
            />
          </div>
          <div className="border-b border-slate-200 bg-slate-100 px-3 py-2 font-bold text-slate-800 lg:col-span-1">
            SEMANA:
          </div>
          <div className="border-b border-slate-200 bg-white px-2 py-1.5 lg:col-span-2">
            <input
              type="text"
              value={activeReq.executionWeek}
              onChange={(e) => updateActiveReq({ executionWeek: e.target.value })}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
            />
          </div>

          {/* Row 3 */}
          <div className="bg-slate-100 px-3 py-2 font-bold text-slate-800 lg:col-span-2">
            ÁREA SOLICITANTE:
          </div>
          <div className="bg-white px-2 py-1.5 lg:col-span-4">
            <select
              value={activeReq.requestingArea}
              onChange={(e) => updateActiveReq({ requestingArea: e.target.value as ProcuraDepartment })}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
            >
              {catalogs.departments.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="bg-slate-100 px-3 py-2 font-bold text-slate-800 lg:col-span-1">
            PRIORIDAD:
          </div>
          <div className="bg-white px-2 py-1.5 lg:col-span-2">
            <select
              value={activeReq.priority}
              onChange={(e) => updateActiveReq({ priority: e.target.value as ProcuraPriority })}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
            >
              {catalogs.priorities.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="bg-slate-100 px-3 py-2 font-bold text-slate-800 lg:col-span-1">
            MONEDA:
          </div>
          <div className="bg-white px-2 py-1.5 lg:col-span-2">
            <input
              type="text"
              value={activeReq.currency}
              onChange={(e) => updateActiveReq({ currency: e.target.value })}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold text-slate-900"
            />
          </div>
        </div>

        {/* Action Strip inside Sheet */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddLine}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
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
              Importar de Control Maestro
            </button>
            {onPushRequisitionToMaster && (
              <button
                type="button"
                onClick={() => onPushRequisitionToMaster(activeReq)}
                className="inline-flex items-center gap-1.5 rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Registrar Nuevos en Control Maestro
              </button>
            )}
            <button
              type="button"
              onClick={handleAutoAwardAllLines}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Auto-Adjudicar Menor Precio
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
                Generar OC para {sup.slice(0, 24)}
              </button>
            ))}
          </div>
        </div>

        {/* Anti-Duplicate Warehouse Coverage Alert Strip */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs ${
            inventoryAudit.linesWithStock > 0
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-slate-200 bg-white text-slate-600'
          }`}
        >
          <div className="flex items-center gap-2">
            {inventoryAudit.linesWithStock > 0 ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <Warehouse className="h-4 w-4 shrink-0 text-slate-400" />
            )}
            {inventoryAudit.linesWithStock > 0 ? (
              <span>
                <strong>Control Anti-Duplicidad de Compras:</strong>{' '}
                {inventoryAudit.linesWithStock} renglón(es) con existencia en almacén ({inventoryAudit.fullyCoveredLines} cubierto(s) al 100%) — Ahorro evitado estimado:{' '}
                <strong className="font-mono">{fmtUsd(inventoryAudit.avoidedCostUsd)}</strong>.
              </span>
            ) : (
              <span>
                <strong>Cruce con Almacén:</strong>{' '}
                {hasAnyWarehouseStock
                  ? 'Sin coincidencias en existencia para los renglones actuales.'
                  : 'Inventario General y Consumibles en cero (registros por ingresarse).'}
              </span>
            )}
          </div>
          {inventoryAudit.linesWithStock > 0 && (
            <button
              type="button"
              onClick={handleApplyNetMissingQuantities}
              className="rounded-md bg-emerald-700 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-800"
            >
              Aplicar Faltante Neto (Solo lo que Falta)
            </button>
          )}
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
              {masterItems.slice(0, 80).map((it) => (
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

        {/* 18-Column 2-Tier Grouped Header Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1860px] border-collapse text-left text-[11px]">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-wider text-white">
                <th colSpan={6} className="border border-slate-400/40 bg-[#1B365D] px-2 py-1.5 text-center">
                  DATOS DEL REQUERIMIENTO TÉCNICO
                </th>
                <th colSpan={2} className="border border-slate-400/40 bg-[#2B4C7E] px-2 py-1.5 text-center">
                  COTIZACIÓN 1
                </th>
                <th colSpan={2} className="border border-slate-400/40 bg-[#2B4C7E] px-2 py-1.5 text-center">
                  COTIZACIÓN 2
                </th>
                <th colSpan={2} className="border border-slate-400/40 bg-[#2B4C7E] px-2 py-1.5 text-center">
                  COTIZACIÓN 3
                </th>
                <th colSpan={6} className="border border-slate-400/40 bg-[#1B365D] px-2 py-1.5 text-center">
                  ADJUDICACIÓN Y CONTROL DE PROCURA
                </th>
              </tr>
              <tr className="bg-[#1B365D] text-[10px] font-bold text-white">
                <th className="border border-slate-400/40 px-2 py-2 text-center">Ítem</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">N° de Requisición</th>
                <th className="border border-slate-400/40 px-2 py-2">Descripción Técnica y Equivalencias</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Categoría</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Cant.</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Und.</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Proveedor Cotiz. 1</th>
                <th className="border border-slate-400/40 px-2 py-2 text-right">Cotiz. 1 (Unit. $)</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Proveedor Cotiz. 2</th>
                <th className="border border-slate-400/40 px-2 py-2 text-right">Cotiz. 2 (Unit. $)</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Proveedor Cotiz. 3</th>
                <th className="border border-slate-400/40 px-2 py-2 text-right">Cotiz. 3 (Unit. $)</th>
                <th className="border border-slate-400/40 px-2 py-2 text-right">Mejor Precio Unit. ($)</th>
                <th className="border border-slate-400/40 px-2 py-2 text-right">Total Estimado ($)</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Existencia / Comprar</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Proveedor Adjudicado</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Estatus</th>
                <th className="border border-slate-400/40 px-2 py-2 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeReq.lines.map((l, idx) => {
                const best = computeRequisitionLineBestUnitUsd(l);
                const rowTotal = l.status === 'Cancelado' ? 0 : Math.round(best * l.quantity * 100) / 100;
                const isWin = (q: number) => q > 0 && best > 0 && Math.abs(q - best) < 0.005;
                const cov = coverageByLineId.get(l.id);
                return (
                  <tr key={l.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                    <td className="border border-slate-200 px-2 py-1.5 text-center font-mono font-bold text-slate-900">
                      {l.itemNumber}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5">
                      <input
                        type="text"
                        value={l.requisitionRef}
                        onChange={(e) => updateLine(l.id, { requisitionRef: e.target.value })}
                        className="w-24 rounded border border-slate-200 px-1.5 py-1 font-mono text-[11px] font-bold text-[#1B365D]"
                      />
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5">
                      <input
                        type="text"
                        value={l.description}
                        onChange={(e) => updateLine(l.id, { description: e.target.value })}
                        className="w-64 rounded border border-slate-200 px-1.5 py-1 text-[11px] font-medium text-slate-900"
                      />
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5">
                      <select
                        value={l.category}
                        onChange={(e) => updateLine(l.id, { category: e.target.value as ProcuraCategory })}
                        className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                      >
                        {catalogs.categories.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5 text-right">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={l.quantity}
                        onChange={(e) => updateLine(l.id, { quantity: Number(e.target.value) || 0 })}
                        className="w-14 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-[11px]"
                      />
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5 text-center">
                      <input
                        type="text"
                        list="procura-req-units-list"
                        value={l.unit}
                        onChange={(e) => updateLine(l.id, { unit: e.target.value })}
                        className="w-14 rounded border border-slate-200 px-1 py-1 text-center text-[11px]"
                      />
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5">
                      <input
                        type="text"
                        list="procura-suppliers-list"
                        value={l.supplier1}
                        onChange={(e) => updateLine(l.id, { supplier1: e.target.value })}
                        className="w-36 rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                      />
                    </td>
                    <td className={`border border-slate-200 px-1.5 py-1.5 text-right ${isWin(l.quote1UnitUsd) ? 'bg-[#DCFCE7]' : ''}`}>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={l.quote1UnitUsd}
                        onChange={(e) => updateLine(l.id, { quote1UnitUsd: Number(e.target.value) || 0 })}
                        className={`w-20 rounded border px-1.5 py-1 text-right font-mono text-[11px] ${
                          isWin(l.quote1UnitUsd)
                            ? 'border-emerald-400 bg-transparent font-bold text-[#166534]'
                            : 'border-slate-200 bg-white'
                        }`}
                      />
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5">
                      <input
                        type="text"
                        list="procura-suppliers-list"
                        value={l.supplier2}
                        onChange={(e) => updateLine(l.id, { supplier2: e.target.value })}
                        className="w-36 rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                      />
                    </td>
                    <td className={`border border-slate-200 px-1.5 py-1.5 text-right ${isWin(l.quote2UnitUsd) ? 'bg-[#DCFCE7]' : ''}`}>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={l.quote2UnitUsd}
                        onChange={(e) => updateLine(l.id, { quote2UnitUsd: Number(e.target.value) || 0 })}
                        className={`w-20 rounded border px-1.5 py-1 text-right font-mono text-[11px] ${
                          isWin(l.quote2UnitUsd)
                            ? 'border-emerald-400 bg-transparent font-bold text-[#166534]'
                            : 'border-slate-200 bg-white'
                        }`}
                      />
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5">
                      <input
                        type="text"
                        list="procura-suppliers-list"
                        value={l.supplier3}
                        onChange={(e) => updateLine(l.id, { supplier3: e.target.value })}
                        className="w-32 rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                      />
                    </td>
                    <td className={`border border-slate-200 px-1.5 py-1.5 text-right ${isWin(l.quote3UnitUsd) ? 'bg-[#DCFCE7]' : ''}`}>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={l.quote3UnitUsd}
                        onChange={(e) => updateLine(l.id, { quote3UnitUsd: Number(e.target.value) || 0 })}
                        className={`w-20 rounded border px-1.5 py-1 text-right font-mono text-[11px] ${
                          isWin(l.quote3UnitUsd)
                            ? 'border-emerald-400 bg-transparent font-bold text-[#166534]'
                            : 'border-slate-200 bg-white'
                        }`}
                      />
                    </td>
                    <td className="border border-slate-200 px-2 py-1.5 text-right font-mono font-bold tabular-nums text-slate-900">
                      {best > 0 ? fmtUsd(best) : '—'}
                    </td>
                    <td className="border border-slate-200 px-2 py-1.5 text-right font-mono font-extrabold tabular-nums text-[#1B365D]">
                      {rowTotal > 0 ? fmtUsd(rowTotal) : l.status === 'Cancelado' ? '$0.00' : '—'}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5 whitespace-nowrap">
                      {cov && cov.coverageStatus === 'cubierto' ? (
                        <div className="flex items-center gap-1">
                          <span className="rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                            En Stock ({cov.availableStock}) · Comprar 0
                          </span>
                          {l.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => updateLine(l.id, { status: 'Cancelado' })}
                              className="rounded border border-emerald-400 bg-white px-1.5 py-0.5 text-[10px] font-bold text-emerald-900 hover:bg-emerald-100"
                            >
                              Omitir
                            </button>
                          )}
                        </div>
                      ) : cov && cov.coverageStatus === 'parcial' ? (
                        <div className="flex items-center gap-1">
                          <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            Disp: {cov.availableStock} · Falta: {cov.netToBuyQty}
                          </span>
                          {l.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => updateLine(l.id, { quantity: cov.netToBuyQty })}
                              className="rounded border border-amber-400 bg-white px-1.5 py-0.5 text-[10px] font-bold text-amber-900 hover:bg-amber-100"
                            >
                              Solo {cov.netToBuyQty}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400">
                          0 disp. · Comprar {l.quantity}
                        </span>
                      )}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5">
                      <input
                        type="text"
                        list="procura-suppliers-list"
                        value={l.awardedSupplier}
                        onChange={(e) => updateLine(l.id, { awardedSupplier: e.target.value })}
                        className="w-40 rounded border border-slate-200 px-1.5 py-1 text-[11px] font-semibold"
                      />
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1.5">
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
                    <td className="border border-slate-200 px-2 py-1.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        title="Adjudicar al menor precio"
                        onClick={() => handleAutoAwardLine(l)}
                        className="mr-1 rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        Auto
                      </button>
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
          <datalist id="procura-req-units-list">
            {catalogs.units.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </div>

        {/* Summary Counts (Left) + Financial Totals (Right) matching corporate PDF */}
        <div className="grid grid-cols-1 border-t border-slate-300 text-xs lg:grid-cols-12">
          <div className="divide-y divide-slate-200 border-b border-slate-300 bg-white lg:col-span-8 lg:border-r lg:border-b-0">
            <div className="px-4 py-2 font-bold text-slate-900">
              Total Ítems Requeridos: <span className="font-mono">{totals.totalItems}</span>
            </div>
            <div className="px-4 py-2 font-bold text-slate-900">
              Ítems Cotizados / Adjudicados: <span className="font-mono text-emerald-800">{totals.quotedOrAwardedCount}</span>
            </div>
            <div className="px-4 py-2 font-bold text-slate-900">
              Ítems Pendientes por Cotizar: <span className="font-mono text-amber-700">{totals.pendingCount}</span>
              {totals.cancelledCount > 0 && (
                <span className="ml-4 text-rose-700">
                  | Cancelados: <span className="font-mono">{totals.cancelledCount}</span>
                </span>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-200 bg-white lg:col-span-4">
            <div className="flex items-center justify-between px-4 py-2">
              <span className="font-bold text-slate-700">SUBTOTAL ESTIMADO (USD)</span>
              <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                {fmtUsd(totals.subtotalUsd)}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-2">
              <label className="flex items-center gap-2 font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={activeReq.applyIva}
                  onChange={(e) => updateActiveReq({ applyIva: e.target.checked })}
                />
                IVA (16%) — SI APLICA
              </label>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {fmtUsd(totals.ivaUsd)}
              </span>
            </div>
            <div className="flex items-center justify-between bg-[#1B365D] px-4 py-2.5 text-white">
              <span className="font-extrabold uppercase">TOTAL GENERAL ESTIMADO (USD)</span>
              <span className="font-mono text-sm font-extrabold tabular-nums">
                {fmtUsd(totals.totalUsd)}
              </span>
            </div>
          </div>
        </div>

        {/* Full-Width Navy Header Observations Block */}
        <div className="border-t border-slate-300">
          <div className="bg-[#1B365D] px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-white">
            OBSERVACIONES TÉCNICAS Y CONDICIONES DE COMPRA
          </div>
          <div className="bg-white p-3">
            <textarea
              rows={3}
              value={activeReq.technicalNotes}
              onChange={(e) => updateActiveReq({ technicalNotes: e.target.value })}
              className="w-full rounded border border-slate-300 p-2 text-xs text-slate-800"
            />
          </div>
        </div>

        {/* 4 Official Editable Signature Blocks */}
        <div className="grid grid-cols-1 border-t border-slate-300 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              role: 'SOLICITADO POR:',
              nameField: 'solicitadoNombre' as const,
              cargoField: 'solicitadoCargo' as const,
              nameVal: activeReq.signatories.solicitadoNombre,
              cargoVal: activeReq.signatories.solicitadoCargo,
              prefix: 'Cargo / Dpto.:',
            },
            {
              role: 'ELABORADO / REVISADO POR:',
              nameField: 'elaboradoNombre' as const,
              cargoField: 'elaboradoCargo' as const,
              nameVal: activeReq.signatories.elaboradoNombre,
              cargoVal: activeReq.signatories.elaboradoCargo,
              prefix: 'Cargo / Dpto.:',
            },
            {
              role: 'VERIFICADO POR ING. RESIDENTE:',
              nameField: 'verificadoNombre' as const,
              cargoField: 'verificadoCargo' as const,
              nameVal: activeReq.signatories.verificadoNombre,
              cargoVal: activeReq.signatories.verificadoCargo,
              prefix: 'Cargo /',
            },
            {
              role: 'APROBADO POR:',
              nameField: 'aprobadoNombre' as const,
              cargoField: 'aprobadoCargo' as const,
              nameVal: activeReq.signatories.aprobadoNombre,
              cargoVal: activeReq.signatories.aprobadoCargo,
              prefix: 'Cargo /',
            },
          ].map((sig, idx) => (
            <div
              key={sig.role}
              className={`border-b border-slate-300 bg-white text-center lg:border-b-0 ${
                idx < 3 ? 'lg:border-r' : ''
              }`}
            >
              <div className="border-b border-slate-200 bg-slate-100 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-800">
                {sig.role}
              </div>
              <div className="px-3 pt-8 pb-2">
                <input
                  type="text"
                  value={sig.nameVal}
                  onChange={(e) => updateSignatory(sig.nameField, e.target.value)}
                  className="w-full border-t border-slate-400 pt-1 text-center text-xs font-extrabold text-slate-900 focus:outline-none"
                />
                <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-slate-600">
                  <span>{sig.prefix}</span>
                  <input
                    type="text"
                    value={sig.cargoVal}
                    onChange={(e) => updateSignatory(sig.cargoField, e.target.value)}
                    className="w-28 border-b border-transparent text-center text-[10px] font-medium text-slate-700 hover:border-slate-300 focus:border-sky-500 focus:outline-none"
                  />
                  <span>| Fecha: ____/____/2026</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
