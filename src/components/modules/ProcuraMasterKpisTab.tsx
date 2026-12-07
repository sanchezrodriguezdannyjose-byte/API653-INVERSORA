import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Warehouse,
  X,
} from 'lucide-react';
import {
  PROCURA_STATUSES,
  ProcuraCatalogConfig,
  ProcuraCategory,
  ProcuraDepartment,
  ProcuraMasterItem,
  ProcuraPriority,
  ProcuraProcessStatus,
  ProcuraSupplierRecord,
  computeMasterBestTotalUsd,
  computeMasterBreakdowns,
  computeProcuraMasterKpis,
  computeResponseDays,
  recalculateMasterItem,
} from '../../utils/procuraMasterStorage';
import {
  GeneralInventoryItem,
  InventoryCoverageMatch,
  MatchableConsumableItem,
  matchRequirementAgainstInventory,
} from '../../utils/generalInventoryStorage';
import {
  exportProcuraMasterDocx,
  exportProcuraMasterPdf,
} from '../../utils/procuraExports';

interface ProcuraMasterKpisTabProps {
  items: ProcuraMasterItem[];
  suppliers: ProcuraSupplierRecord[];
  catalogs: ProcuraCatalogConfig;
  generalInventory?: GeneralInventoryItem[];
  criticalConsumables?: MatchableConsumableItem[];
  onChangeItems: (next: ProcuraMasterItem[]) => void;
  onExportXlsx: () => void;
  onNotify: (tone: 'ok' | 'err', message: string) => void;
}

function fmtUsd(val: number): string {
  return `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function statusBadgeClass(status: ProcuraProcessStatus): string {
  switch (status) {
    case 'Recibido':
    case 'Suministrado PDVSA':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    case 'Aprobado / OC':
      return 'border-sky-300 bg-sky-50 text-sky-900';
    case 'Cotizado':
    case 'Entrega Parcial':
      return 'border-indigo-300 bg-indigo-50 text-indigo-900';
    case 'En Cotización':
    case 'En Análisis Técnico':
      return 'border-amber-300 bg-amber-50 text-amber-900';
    case 'Cancelado':
      return 'border-rose-300 bg-rose-50 text-rose-900';
    default:
      return 'border-slate-300 bg-slate-100 text-slate-800';
  }
}

function priorityBadgeClass(prio: ProcuraPriority): string {
  switch (prio) {
    case 'Parada de Planta':
      return 'border-rose-300 bg-rose-50 text-rose-900';
    case 'Urgente':
      return 'border-amber-300 bg-amber-50 text-amber-900';
    case 'Alta':
      return 'border-sky-300 bg-sky-50 text-sky-900';
    default:
      return 'border-slate-300 bg-slate-50 text-slate-700';
  }
}

export function ProcuraMasterKpisTab({
  items,
  suppliers,
  catalogs,
  generalInventory = [],
  criticalConsumables = [],
  onChangeItems,
  onExportXlsx,
  onNotify,
}: ProcuraMasterKpisTabProps) {
  const [search, setSearch] = useState('');
  const [filterReq, setFilterReq] = useState('Todas');
  const [filterDept, setFilterDept] = useState<'Todos' | string>('Todos');
  const [filterStatus, setFilterStatus] = useState<'Todos' | ProcuraProcessStatus>('Todos');
  const [filterPriority, setFilterPriority] = useState<'Todas' | string>('Todas');
  const [filterCategory, setFilterCategory] = useState<'Todas' | string>('Todas');
  const [onlyNetNeeded, setOnlyNetNeeded] = useState(false);
  const [paperSize, setPaperSize] = useState<'letter' | 'legal'>('letter');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const nextItemNumber = useMemo(
    () => items.reduce((m, it) => Math.max(m, it.itemNumber), 0) + 1,
    [items]
  );

  const [draft, setDraft] = useState<Omit<ProcuraMasterItem, 'id' | 'itemNumber' | 'totalEstimatedUsd'>>({
    requisitionNumber: 'ILE-00407',
    department: (catalogs.departments[0] ?? 'Operaciones') as ProcuraDepartment,
    category: (catalogs.categories[1] ?? 'Materiales Industriales') as ProcuraCategory,
    description: '',
    priority: 'Alta',
    requestDateYmd: new Date().toISOString().slice(0, 10),
    responseDateYmd: '',
    quantity: 1,
    unit: catalogs.units[0] ?? 'Pza',
    quote1Usd: 0,
    quote2Usd: 0,
    quote3Usd: 0,
    status: 'Pendiente',
    selectedSupplier: 'Por Adjudicar',
    observations: '',
  });

  const draftPreviewDays = useMemo(
    () => computeResponseDays(draft.requestDateYmd, draft.responseDateYmd),
    [draft.requestDateYmd, draft.responseDateYmd]
  );

  const draftPreviewTotal = useMemo(
    () =>
      draft.status === 'Cancelado'
        ? 0
        : computeMasterBestTotalUsd({
            quantity: draft.quantity,
            quote1Usd: draft.quote1Usd,
            quote2Usd: draft.quote2Usd,
            quote3Usd: draft.quote3Usd,
          }),
    [draft.status, draft.quantity, draft.quote1Usd, draft.quote2Usd, draft.quote3Usd]
  );

  const kpis = useMemo(() => computeProcuraMasterKpis(items), [items]);
  const breakdowns = useMemo(() => computeMasterBreakdowns(items, catalogs), [items, catalogs]);

  const coverageByItemId = useMemo(() => {
    const map = new Map<string, InventoryCoverageMatch>();
    items.forEach((it) => {
      map.set(
        it.id,
        matchRequirementAgainstInventory({
          description: it.description,
          partNumber: it.requisitionNumber,
          requiredQty: it.quantity,
          generalItems: generalInventory,
          criticalConsumables,
        })
      );
    });
    return map;
  }, [items, generalInventory, criticalConsumables]);

  const inventoryAudit = useMemo(() => {
    let coveredItems = 0;
    let fullyCoveredItems = 0;
    let avoidedSpendUsd = 0;
    let netToBuyUsd = 0;
    items.forEach((it) => {
      if (it.status === 'Cancelado') return;
      const cov = coverageByItemId.get(it.id);
      const totalEst = it.totalEstimatedUsd > 0 ? it.totalEstimatedUsd : computeMasterBestTotalUsd(it);
      const bestUnit = it.quantity > 0 ? totalEst / it.quantity : 0;
      if (!cov) {
        netToBuyUsd += bestUnit * it.quantity;
        return;
      }
      if (cov.coveredQty > 0) {
        coveredItems += 1;
        avoidedSpendUsd += cov.coveredQty * bestUnit;
        if (cov.netToBuyQty === 0) {
          fullyCoveredItems += 1;
        }
      }
      netToBuyUsd += cov.netToBuyQty * bestUnit;
    });
    return {
      coveredItems,
      fullyCoveredItems,
      avoidedSpendUsd: Math.round(avoidedSpendUsd * 100) / 100,
      netToBuyUsd: Math.round(netToBuyUsd * 100) / 100,
    };
  }, [items, coverageByItemId]);

  const draftCoverage = useMemo(() => {
    if (!draft.description.trim()) return null;
    return matchRequirementAgainstInventory({
      description: draft.description,
      partNumber: draft.requisitionNumber,
      requiredQty: draft.quantity,
      generalItems: generalInventory,
      criticalConsumables,
    });
  }, [draft.description, draft.requisitionNumber, draft.quantity, generalInventory, criticalConsumables]);

  const hasAnyWarehouseStock = useMemo(
    () =>
      generalInventory.some((g) => g.currentStock > 0) ||
      criticalConsumables.some((c) => c.stockInitialized !== false && c.currentStock > 0),
    [generalInventory, criticalConsumables]
  );

  const uniqueRequisitionsList = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) => {
      if (it.requisitionNumber.trim()) set.add(it.requisitionNumber.trim());
    });
    return Array.from(set).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (filterReq !== 'Todas' && it.requisitionNumber !== filterReq) return false;
      if (filterDept !== 'Todos' && it.department !== filterDept) return false;
      if (filterStatus !== 'Todos' && it.status !== filterStatus) return false;
      if (filterPriority !== 'Todas' && it.priority !== filterPriority) return false;
      if (filterCategory !== 'Todas' && it.category !== filterCategory) return false;
      if (onlyNetNeeded) {
        const cov = coverageByItemId.get(it.id);
        if (it.status === 'Cancelado' || (cov && cov.netToBuyQty <= 0)) return false;
      }
      if (!q) return true;
      return (
        String(it.itemNumber).includes(q) ||
        it.requisitionNumber.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.selectedSupplier.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q)
      );
    });
  }, [items, search, filterReq, filterDept, filterStatus, filterPriority, filterCategory, onlyNetNeeded, coverageByItemId]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, currentPage]);

  const handleCreateOrUpdateItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.description.trim()) {
      onNotify('err', 'Ingresa la descripción técnica del ítem.');
      return;
    }

    const totalEstimatedUsd = draftPreviewTotal;

    if (editingId) {
      const next = items.map((it) =>
        it.id === editingId
          ? recalculateMasterItem({
              ...it,
              ...draft,
              totalEstimatedUsd,
            })
          : it
      );
      onChangeItems(next);
      onNotify('ok', `Ítem actualizado en Control Maestro.`);
      setEditingId(null);
      setShowAddForm(false);
    } else {
      const created: ProcuraMasterItem = recalculateMasterItem({
        id: `m-item-${Date.now()}`,
        itemNumber: nextItemNumber,
        ...draft,
        totalEstimatedUsd,
      });
      onChangeItems([...items, created]);
      onNotify('ok', `Ítem #${created.itemNumber} agregado a la Base Consolidada.`);
      setDraft({
        ...draft,
        description: '',
        quote1Usd: 0,
        quote2Usd: 0,
        quote3Usd: 0,
        observations: '',
      });
      setShowAddForm(false);
    }
  };

  const handleStartEdit = (it: ProcuraMasterItem) => {
    setEditingId(it.id);
    setDraft({
      requisitionNumber: it.requisitionNumber,
      department: it.department,
      category: it.category,
      description: it.description,
      priority: it.priority,
      requestDateYmd: it.requestDateYmd,
      responseDateYmd: it.responseDateYmd,
      quantity: it.quantity,
      unit: it.unit,
      quote1Usd: it.quote1Usd,
      quote2Usd: it.quote2Usd,
      quote3Usd: it.quote3Usd,
      status: it.status,
      selectedSupplier: it.selectedSupplier,
      observations: it.observations,
    });
    setShowAddForm(true);
  };

  const handleQuickStatusChange = (id: string, nextStatus: ProcuraProcessStatus) => {
    const today = new Date().toISOString().slice(0, 10);
    const next = items.map((it) => {
      if (it.id !== id) return it;
      const shouldSetResp =
        !it.responseDateYmd &&
        ['Cotizado', 'Aprobado / OC', 'Entrega Parcial', 'Suministrado PDVSA', 'Recibido'].includes(nextStatus);
      return recalculateMasterItem({
        ...it,
        status: nextStatus,
        responseDateYmd: shouldSetResp ? today : it.responseDateYmd,
      });
    });
    onChangeItems(next);
  };

  const handleDeleteItem = (id: string, itemNum: number) => {
    onChangeItems(items.filter((it) => it.id !== id));
    onNotify('ok', `Ítem #${itemNum} eliminado del Control Maestro.`);
  };

  const handleAdjustItemToNetMissing = (it: ProcuraMasterItem, cov: InventoryCoverageMatch) => {
    const today = new Date().toISOString().slice(0, 10);
    const next = items.map((row) => {
      if (row.id !== it.id) return row;
      if (cov.netToBuyQty <= 0) {
        return recalculateMasterItem({
          ...row,
          status: 'Cancelado',
          observations: `${row.observations ? `${row.observations} · ` : ''}Cubierto en almacén (${cov.matchedItemCode || 'Stock'}: ${cov.availableStock} disp.) [${today}]`,
        });
      }
      return recalculateMasterItem({
        ...row,
        quantity: cov.netToBuyQty,
        observations: `${row.observations ? `${row.observations} · ` : ''}Ajustado a faltante neto (${cov.netToBuyQty}) tras descontar ${cov.coveredQty} de ${cov.matchedItemCode || 'Almacén'}`,
      });
    });
    onChangeItems(next);
    onNotify(
      'ok',
      cov.netToBuyQty <= 0
        ? `Ítem #${it.itemNumber} marcado como cubierto por inventario (no requiere compra).`
        : `Ítem #${it.itemNumber} ajustado al faltante neto de ${cov.netToBuyQty} ${it.unit}.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Executive Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
            Módulo 1 · Control Maestro e Indicadores (KPIs)
          </h3>
          <p className="text-xs text-slate-600">
            Formato <span className="font-mono font-semibold text-slate-800">Control_Indicadores_Procura_Master_2026</span> · Base Consolidada en tiempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Formato de hoja PDF"
            value={paperSize}
            onChange={(e) => setPaperSize(e.target.value as 'letter' | 'legal')}
            className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
          >
            <option value="letter">Hoja Carta (Letter)</option>
            <option value="legal">Hoja Oficio (Legal)</option>
          </select>

          <button
            type="button"
            onClick={() => {
              exportProcuraMasterPdf(filteredItems, paperSize, catalogs);
              onNotify('ok', `PDF de Control Maestro (${paperSize === 'letter' ? 'Carta' : 'Oficio'}) descargado.`);
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-700 px-3 text-xs font-bold text-white hover:bg-rose-800"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar PDF
          </button>

          <button
            type="button"
            onClick={() => {
              void exportProcuraMasterDocx(filteredItems, catalogs).then(() =>
                onNotify('ok', 'Word (.docx) de Control Maestro descargado.')
              );
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-800 px-3 text-xs font-bold text-white hover:bg-blue-700"
          >
            <FileText className="h-3.5 w-3.5" />
            Exportar Word (.docx)
          </button>

          <button
            type="button"
            onClick={onExportXlsx}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel (.xlsx)
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setShowAddForm((prev) => !prev);
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo Ítem (#{nextItemNumber})
          </button>
        </div>
      </div>

      {/* 6 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <span>Total Ítems Solicitados</span>
            <Package className="h-4 w-4 text-sky-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {kpis.totalItems}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">Base Consolidada Activa</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <span>Requisiciones Únicas</span>
            <Layers className="h-4 w-4 text-indigo-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {kpis.uniqueRequisitions}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {uniqueRequisitionsList.length > 0
              ? `Rango ${uniqueRequisitionsList[0]} a ${uniqueRequisitionsList[uniqueRequisitionsList.length - 1]}`
              : 'Sin requisiciones'}
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-800">
            <span>En Gestión Cotiz./Análisis</span>
            <Filter className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-amber-950 tabular-nums">
            {kpis.inManagementCount}
          </div>
          <p className="mt-0.5 text-[11px] text-amber-800">Pendientes, Cotiz. y OC</p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            <span>Con Respuesta / Entregados</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-emerald-950 tabular-nums">
            {kpis.respondedOrDeliveredCount}
          </div>
          <p className="mt-0.5 text-[11px] text-emerald-800">Recibidos y PDVSA</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <span>Tiempo Resp. Promedio</span>
            <Clock className="h-4 w-4 text-sky-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {kpis.avgResponseDays.toFixed(2)} <span className="text-xs font-semibold text-slate-500">días</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">Cálculo automático de ciclo</p>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-sky-900">
            <span>Monto Total Estimado</span>
            <DollarSign className="h-4 w-4 text-sky-700" />
          </div>
          <div className="mt-2 font-mono text-xl font-extrabold text-sky-950 tabular-nums">
            {fmtUsd(kpis.totalEstimatedUsd)}
          </div>
          <p className="mt-0.5 text-[11px] text-sky-800">USD · Mejor cotización</p>
        </div>
      </div>

      {/* 4 Dynamic Summary Sub-Tables */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Subtable 1: Etapa / Estatus del Proceso */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-800">
            1) Resumen por Etapa / Estatus del Proceso
          </div>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Etapa / Estatus</th>
                  <th className="px-3 py-2 text-right">Ítems</th>
                  <th className="px-3 py-2 text-right">%</th>
                  <th className="px-3 py-2 text-right">Monto Est. (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {breakdowns.byStatus.map((row) => (
                  <tr
                    key={row.label}
                    onClick={() => {
                      setFilterStatus(filterStatus === row.label ? 'Todos' : (row.label as ProcuraProcessStatus));
                      setPage(1);
                    }}
                    className={`cursor-pointer hover:bg-sky-50/70 ${filterStatus === row.label ? 'bg-sky-50 font-semibold' : ''}`}
                  >
                    <td className="px-3 py-1.5">
                      <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(row.label as ProcuraProcessStatus)}`}>
                        {row.label}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono font-bold tabular-nums text-slate-800">
                      {row.count}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500">
                      {row.pct.toFixed(1)}%
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">
                      {fmtUsd(row.totalUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Subtable 2 & 3 stacked neatly */}
        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-800">
              2) Resumen por Departamento Solicitante
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Departamento</th>
                  <th className="px-3 py-2 text-right">Ítems</th>
                  <th className="px-3 py-2 text-right">%</th>
                  <th className="px-3 py-2 text-right">Monto Est. (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {breakdowns.byDepartment.map((row) => (
                  <tr
                    key={row.label}
                    onClick={() => {
                      setFilterDept(filterDept === row.label ? 'Todos' : row.label);
                      setPage(1);
                    }}
                    className={`cursor-pointer hover:bg-sky-50/70 ${filterDept === row.label ? 'bg-sky-50 font-semibold' : ''}`}
                  >
                    <td className="px-3 py-1.5 font-semibold text-slate-800">{row.label}</td>
                    <td className="px-3 py-1.5 text-right font-mono font-bold tabular-nums">{row.count}</td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500">{row.pct.toFixed(1)}%</td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">{fmtUsd(row.totalUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-800">
              3) Resumen por Nivel de Prioridad
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Prioridad</th>
                  <th className="px-3 py-2 text-right">Ítems</th>
                  <th className="px-3 py-2 text-right">%</th>
                  <th className="px-3 py-2 text-right">Monto Est. (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {breakdowns.byPriority.map((row) => (
                  <tr
                    key={row.label}
                    onClick={() => {
                      setFilterPriority(filterPriority === row.label ? 'Todas' : row.label);
                      setPage(1);
                    }}
                    className={`cursor-pointer hover:bg-sky-50/70 ${filterPriority === row.label ? 'bg-sky-50 font-semibold' : ''}`}
                  >
                    <td className="px-3 py-1.5">
                      <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${priorityBadgeClass(row.label as ProcuraPriority)}`}>
                        {row.label}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono font-bold tabular-nums">{row.count}</td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500">{row.pct.toFixed(1)}%</td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">{fmtUsd(row.totalUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Subtable 4: Categoría Técnica / Rubro */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-800">
          4) Resumen por Categoría Técnica / Rubro ({breakdowns.byCategory.length} Rubros)
        </div>
        <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {breakdowns.byCategory.map((cat) => (
            <button
              key={cat.label}
              type="button"
              onClick={() => {
                setFilterCategory(filterCategory === cat.label ? 'Todas' : cat.label);
                setPage(1);
              }}
              className={`rounded-lg border p-2.5 text-left transition-colors ${
                filterCategory === cat.label
                  ? 'border-sky-600 bg-sky-50'
                  : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-bold text-slate-800">{cat.label}</span>
                <span className="shrink-0 font-mono text-[10px] font-semibold text-slate-500">{cat.pct.toFixed(1)}%</span>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2 font-mono text-xs tabular-nums">
                <span className="font-extrabold text-sky-800">{cat.count} ítems</span>
                <span className="text-[11px] text-slate-600">{fmtUsd(cat.totalUsd)}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Add / Edit Item Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateOrUpdateItem}
          className="space-y-3 rounded-xl border border-sky-300 bg-sky-50/50 p-4 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-sky-200 pb-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wide text-sky-950">
              {editingId ? 'Editar Ítem Consolidado' : `Registrar Nuevo Ítem (#${nextItemNumber})`}
            </h4>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setEditingId(null);
              }}
              className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">N° Requisición (ILE)</label>
              <input
                type="text"
                required
                value={draft.requisitionNumber}
                onChange={(e) => setDraft({ ...draft, requisitionNumber: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Departamento Solicitante</label>
              <select
                value={draft.department}
                onChange={(e) => setDraft({ ...draft, department: e.target.value as ProcuraDepartment })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {catalogs.departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Categoría Técnica</label>
              <select
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value as ProcuraCategory })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {catalogs.categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Prioridad</label>
              <select
                value={draft.priority}
                onChange={(e) => setDraft({ ...draft, priority: e.target.value as ProcuraPriority })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {catalogs.priorities.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Descripción Técnica y Equivalencias</label>
              <input
                type="text"
                required
                placeholder="Ej: Filtro Separador WIX 33405 / Equiv. Donaldson P551000..."
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              {draftCoverage && draftCoverage.availableStock > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-950">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Warehouse className="h-3.5 w-3.5 text-emerald-700" />
                    Existencia detectada en {draftCoverage.matchedItemCode || 'Almacén'}:{' '}
                    <strong>{draftCoverage.availableStock}</strong> disp. ·{' '}
                    {draftCoverage.netToBuyQty === 0
                      ? 'Ítem cubierto al 100% (No hace falta comprar).'
                      : `Solo faltante neto por comprar: ${draftCoverage.netToBuyQty}.`}
                  </span>
                  {draftCoverage.netToBuyQty > 0 && draftCoverage.netToBuyQty !== draft.quantity && (
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, quantity: draftCoverage.netToBuyQty })}
                      className="rounded border border-emerald-400 bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-900 hover:bg-emerald-100"
                    >
                      Ajustar a Faltante ({draftCoverage.netToBuyQty})
                    </button>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Fecha Solicitud</label>
              <input
                type="date"
                value={draft.requestDateYmd}
                onChange={(e) => setDraft({ ...draft, requestDateYmd: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Fecha Resp./Cotización</label>
              <input
                type="date"
                value={draft.responseDateYmd}
                onChange={(e) => setDraft({ ...draft, responseDateYmd: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">Cant.</label>
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  value={draft.quantity}
                  onChange={(e) => setDraft({ ...draft, quantity: Number(e.target.value) || 0 })}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">Und.</label>
                <input
                  type="text"
                  list="procura-master-units-list"
                  value={draft.unit}
                  onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <datalist id="procura-master-units-list">
                  {catalogs.units.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Estatus del Proceso</label>
              <select
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as ProcuraProcessStatus })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {PROCURA_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Cotiz. 1 Unit. ($)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={draft.quote1Usd}
                onChange={(e) => setDraft({ ...draft, quote1Usd: Number(e.target.value) || 0 })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Cotiz. 2 Unit. ($)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={draft.quote2Usd}
                onChange={(e) => setDraft({ ...draft, quote2Usd: Number(e.target.value) || 0 })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Cotiz. 3 Unit. ($)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={draft.quote3Usd}
                onChange={(e) => setDraft({ ...draft, quote3Usd: Number(e.target.value) || 0 })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Proveedor Seleccionado</label>
              <select
                value={draft.selectedSupplier}
                onChange={(e) => setDraft({ ...draft, selectedSupplier: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Por Adjudicar">Por Adjudicar</option>
                <option value="Suministro Directo PDVSA">Suministro Directo PDVSA</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.businessName}>{s.businessName}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Observaciones</label>
              <input
                type="text"
                value={draft.observations}
                onChange={(e) => setDraft({ ...draft, observations: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                <strong className="text-slate-600">Tiempo Resp. Calculado:</strong>{' '}
                <span className="font-mono font-bold text-slate-900">
                  {draftPreviewDays !== null ? `${draftPreviewDays} días` : 'Pendiente por fecha de resp.'}
                </span>
              </span>
              <span>
                <strong className="text-slate-600">Total Estimado Calculado:</strong>{' '}
                <span className="font-mono font-extrabold text-sky-800">{fmtUsd(draftPreviewTotal)}</span>
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setEditingId(null);
                }}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-md bg-sky-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-sky-800"
              >
                {editingId ? 'Guardar Cambios' : `Guardar Ítem #${nextItemNumber}`}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Multi-Filters Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por ítem, ILE, descripción técnica o proveedor..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-md border border-slate-300 bg-white pr-3 pl-8 text-xs focus:border-sky-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filtrar por Requisición"
            value={filterReq}
            onChange={(e) => {
              setFilterReq(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="Todas">Req.: Todas ({uniqueRequisitionsList.length})</option>
            {uniqueRequisitionsList.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>

          <select
            aria-label="Filtrar por Departamento"
            value={filterDept}
            onChange={(e) => {
              setFilterDept(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="Todos">Depto.: Todos</option>
            {catalogs.departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select
            aria-label="Filtrar por Estatus"
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value as 'Todos' | ProcuraProcessStatus);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="Todos">Estatus: Todos</option>
            {PROCURA_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            aria-label="Filtrar por Prioridad"
            value={filterPriority}
            onChange={(e) => {
              setFilterPriority(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="Todas">Prioridad: Todas</option>
            {catalogs.priorities.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-900">
            <input
              type="checkbox"
              checked={onlyNetNeeded}
              onChange={(e) => {
                setOnlyNetNeeded(e.target.checked);
                setPage(1);
              }}
            />
            Solo Faltantes por Comprar
          </label>

          {(search || filterReq !== 'Todas' || filterDept !== 'Todos' || filterStatus !== 'Todos' || filterPriority !== 'Todas' || filterCategory !== 'Todas' || onlyNetNeeded) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilterReq('Todas');
                setFilterDept('Todos');
                setFilterStatus('Todos');
                setFilterPriority('Todas');
                setFilterCategory('Todas');
                setOnlyNetNeeded(false);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-300 bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Limpiar Filtros
            </button>
          )}
        </div>

        {/* Anti-Duplicate Warehouse Coverage Bar */}
        <div
          className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
            inventoryAudit.coveredItems > 0
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-slate-200 bg-slate-50 text-slate-700'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {inventoryAudit.coveredItems > 0 ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <Warehouse className="h-4 w-4 shrink-0 text-slate-500" />
            )}
            {inventoryAudit.coveredItems > 0 ? (
              <span>
                <strong>Cruce Anti-Duplicidad con Almacén:</strong>{' '}
                {inventoryAudit.coveredItems} ítem(s) tienen existencia ({inventoryAudit.fullyCoveredItems} cubiertos al 100%) ·{' '}
                Ahorro evitado: <strong className="font-mono">{fmtUsd(inventoryAudit.avoidedSpendUsd)}</strong> ·{' '}
                Faltante neto estimado por comprar: <strong className="font-mono">{fmtUsd(inventoryAudit.netToBuyUsd)}</strong>.
              </span>
            ) : (
              <span>
                <strong>Cruce con Inventario General Activo:</strong>{' '}
                {hasAnyWarehouseStock
                  ? 'Ningún ítem de la base coincide actualmente con existencias positivas en almacén.'
                  : 'Inventario General y Consumibles en cero (registros por ingresarse). Al cargar existencias, Procura evitará compras duplicadas automáticamente.'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Consolidated Master Table (18 exact columns) */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <span className="text-xs font-bold text-slate-800">
            Base Consolidada Editable ({filteredItems.length} registros mostrados de {items.length})
          </span>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="font-mono font-bold tabular-nums text-slate-700">
              Pág. {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1760px] border-collapse text-left text-[11px]">
            <thead className="bg-slate-800 text-[10px] font-bold uppercase tracking-wider text-white">
              <tr>
                <th className="px-2 py-2.5 text-center">Ítem</th>
                <th className="px-2 py-2.5">N° Requisición</th>
                <th className="px-2 py-2.5">Departamento</th>
                <th className="px-2 py-2.5">Categoría</th>
                <th className="px-2 py-2.5">Descripción Técnica y Equivalencias</th>
                <th className="px-2 py-2.5">Prioridad</th>
                <th className="px-2 py-2.5 text-center">F. Solicitud</th>
                <th className="px-2 py-2.5 text-center">F. Resp./Cotiz.</th>
                <th className="px-2 py-2.5 text-center">Días</th>
                <th className="px-2 py-2.5 text-right">Cant.</th>
                <th className="px-2 py-2.5 text-center">Und.</th>
                <th className="px-2 py-2.5">Almacén / Faltante</th>
                <th className="px-2 py-2.5 text-right">Cotiz. 1 ($)</th>
                <th className="px-2 py-2.5 text-right">Cotiz. 2 ($)</th>
                <th className="px-2 py-2.5 text-right">Cotiz. 3 ($)</th>
                <th className="px-2 py-2.5 text-right">Total Est. ($)</th>
                <th className="px-2 py-2.5">Estatus del Proceso</th>
                <th className="px-2 py-2.5">Proveedor Seleccionado</th>
                <th className="px-2 py-2.5">Observaciones</th>
                <th className="px-2 py-2.5 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedItems.map((it, idx) => {
                const days = computeResponseDays(it.requestDateYmd, it.responseDateYmd);
                const cov = coverageByItemId.get(it.id);
                return (
                  <tr key={it.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                    <td className="px-2 py-2 text-center font-mono font-bold text-slate-900 tabular-nums">
                      {it.itemNumber}
                    </td>
                    <td className="px-2 py-2 font-mono font-bold text-sky-800 whitespace-nowrap">
                      {it.requisitionNumber}
                    </td>
                    <td className="px-2 py-2 text-slate-700 whitespace-nowrap">{it.department}</td>
                    <td className="px-2 py-2 text-slate-700 whitespace-nowrap">{it.category}</td>
                    <td className="max-w-[300px] px-2 py-2 font-medium text-slate-900">{it.description}</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${priorityBadgeClass(it.priority)}`}>
                        {it.priority}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-center font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {it.requestDateYmd}
                    </td>
                    <td className="px-2 py-2 text-center font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {it.responseDateYmd || '—'}
                    </td>
                    <td className="px-2 py-2 text-center font-mono font-bold tabular-nums text-slate-800">
                      {days !== null ? days : '—'}
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-semibold tabular-nums">
                      {it.quantity}
                    </td>
                    <td className="px-2 py-2 text-center text-slate-600">{it.unit}</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {cov && cov.coverageStatus === 'cubierto' ? (
                        <div className="flex items-center gap-1">
                          <span className="rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                            En Stock ({cov.availableStock}) · No Comprar
                          </span>
                          {it.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => handleAdjustItemToNetMissing(it, cov)}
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
                          {it.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => handleAdjustItemToNetMissing(it, cov)}
                              className="rounded border border-amber-400 bg-white px-1.5 py-0.5 text-[10px] font-bold text-amber-900 hover:bg-amber-100"
                            >
                              Usar {cov.netToBuyQty}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400">Sin stock (0)</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-700">
                      {it.quote1Usd > 0 ? fmtUsd(it.quote1Usd) : '—'}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-700">
                      {it.quote2Usd > 0 ? fmtUsd(it.quote2Usd) : '—'}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-700">
                      {it.quote3Usd > 0 ? fmtUsd(it.quote3Usd) : '—'}
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-extrabold tabular-nums text-sky-900">
                      {fmtUsd(it.totalEstimatedUsd)}
                    </td>
                    <td className="px-2 py-2">
                      <select
                        aria-label={`Estatus ítem ${it.itemNumber}`}
                        value={it.status}
                        onChange={(e) => handleQuickStatusChange(it.id, e.target.value as ProcuraProcessStatus)}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${statusBadgeClass(it.status)}`}
                      >
                        {PROCURA_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="max-w-[180px] truncate px-2 py-2 font-medium text-slate-800" title={it.selectedSupplier}>
                      {it.selectedSupplier || 'Por Adjudicar'}
                    </td>
                    <td className="max-w-[180px] truncate px-2 py-2 text-slate-600" title={it.observations}>
                      {it.observations || '—'}
                    </td>
                    <td className="px-2 py-2 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(it)}
                          title="Editar ítem"
                          className="rounded border border-slate-300 bg-white p-1 text-slate-700 hover:border-sky-500 hover:text-sky-700"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(it.id, it.itemNumber)}
                          title="Eliminar ítem"
                          className="rounded border border-slate-300 bg-white p-1 text-rose-600 hover:border-rose-400 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
