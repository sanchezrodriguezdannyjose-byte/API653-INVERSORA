import { useMemo, useRef, useState } from 'react';
import ExcelJS from 'exceljs';
import {
  Boxes,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  PackageMinus,
  PackagePlus,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  GENERAL_INVENTORY_CATEGORIES,
  GeneralInventoryCondition,
  GeneralInventoryItem,
  formatNextGeneralInventoryCode,
} from '../../utils/generalInventoryStorage';
import { PROCURA_CORPORATE_META } from '../../utils/procuraMasterStorage';

interface ProcuraGeneralInventoryTabProps {
  items: GeneralInventoryItem[];
  onChangeItems: (next: GeneralInventoryItem[]) => void;
  onNotify?: (tone: 'ok' | 'err', message: string) => void;
  compactHeader?: boolean;
  readOnly?: boolean;
}

export function ProcuraGeneralInventoryTab({
  items,
  onChangeItems,
  onNotify,
  compactHeader = false,
  readOnly = false,
}: ProcuraGeneralInventoryTabProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [onlyInStock, setOnlyInStock] = useState<boolean>(false);
  const [showForm, setShowForm] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmClearZero, setConfirmClearZero] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const todayYmd = new Date().toISOString().slice(0, 10);

  const [draft, setDraft] = useState<{
    code: string;
    description: string;
    category: string;
    unit: string;
    currentStock: string;
    minStock: string;
    location: string;
    condition: GeneralInventoryCondition;
    lastCountDateYmd: string;
    notes: string;
  }>({
    code: formatNextGeneralInventoryCode(items),
    description: '',
    category: GENERAL_INVENTORY_CATEGORIES[1] ?? 'Materiales Industriales',
    unit: 'Und',
    currentStock: '0',
    minStock: '0',
    location: 'Almacén General Terrinca',
    condition: 'Nuevo',
    lastCountDateYmd: todayYmd,
    notes: '',
  });

  const stats = useMemo(() => {
    const withStock = items.filter((i) => i.currentStock > 0).length;
    const totalUnits = Math.round(items.reduce((s, i) => s + Math.max(0, i.currentStock), 0) * 100) / 100;
    const lowStock = items.filter((i) => i.minStock > 0 && i.currentStock <= i.minStock).length;
    return { total: items.length, withStock, totalUnits, lowStock };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (categoryFilter !== 'Todas' && it.category !== categoryFilter) return false;
      if (onlyInStock && it.currentStock <= 0) return false;
      if (!q) return true;
      return (
        it.code.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        it.location.toLowerCase().includes(q) ||
        it.notes.toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter, onlyInStock]);

  const openCreateForm = () => {
    if (readOnly) {
      onNotify?.('err', 'Tu cuenta es de Solo Lectura. No puedes ingresar existencias en Almacén.');
      return;
    }
    setEditingId(null);
    setDraft({
      code: formatNextGeneralInventoryCode(items),
      description: '',
      category: GENERAL_INVENTORY_CATEGORIES[1] ?? 'Materiales Industriales',
      unit: 'Und',
      currentStock: '1',
      minStock: '0',
      location: 'Almacén General Terrinca',
      condition: 'Nuevo',
      lastCountDateYmd: todayYmd,
      notes: '',
    });
    setShowForm(true);
  };

  const openEditForm = (item: GeneralInventoryItem) => {
    if (readOnly) {
      onNotify?.('err', 'Tu cuenta es de Solo Lectura. No puedes editar existencias en Almacén.');
      return;
    }
    setEditingId(item.id);
    setDraft({
      code: item.code,
      description: item.description,
      category: item.category,
      unit: item.unit,
      currentStock: String(item.currentStock),
      minStock: String(item.minStock),
      location: item.location,
      condition: item.condition,
      lastCountDateYmd: item.lastCountDateYmd || todayYmd,
      notes: item.notes,
    });
    setShowForm(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onNotify?.('err', 'Tu cuenta es de Solo Lectura. No puedes modificar el Almacén.');
      return;
    }
    if (!draft.description.trim()) {
      onNotify?.('err', 'Ingresa la descripción técnica del material o equipo.');
      return;
    }

    const stockNum = Math.max(0, Math.round((Number(draft.currentStock) || 0) * 100) / 100);
    const minNum = Math.max(0, Math.round((Number(draft.minStock) || 0) * 100) / 100);
    const nowIso = new Date().toISOString();

    if (editingId) {
      const next = items.map((it) =>
        it.id === editingId
          ? {
              ...it,
              code: draft.code.trim() || it.code,
              description: draft.description.trim(),
              category: draft.category,
              unit: draft.unit.trim() || 'Und',
              currentStock: stockNum,
              minStock: minNum,
              location: draft.location.trim() || 'Almacén General Terrinca',
              condition: draft.condition,
              lastCountDateYmd: draft.lastCountDateYmd || todayYmd,
              notes: draft.notes.trim(),
              updatedAtIso: nowIso,
            }
          : it
      );
      onChangeItems(next);
      onNotify?.('ok', `Existencia de "${draft.description.trim()}" actualizada en Inventario General.`);
    } else {
      const created: GeneralInventoryItem = {
        id: `ginv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: draft.code.trim() || formatNextGeneralInventoryCode(items),
        description: draft.description.trim(),
        category: draft.category,
        unit: draft.unit.trim() || 'Und',
        currentStock: stockNum,
        minStock: minNum,
        location: draft.location.trim() || 'Almacén General Terrinca',
        condition: draft.condition,
        lastCountDateYmd: draft.lastCountDateYmd || todayYmd,
        notes: draft.notes.trim(),
        updatedAtIso: nowIso,
      };
      onChangeItems([created, ...items]);
      onNotify?.(
        'ok',
        `${created.code} registrado en Inventario General (${created.currentStock} ${created.unit}). Se descontará automáticamente al planificar compras.`
      );
    }

    setEditingId(null);
    setShowForm(false);
  };

  const handleAdjustStock = (itemId: string, nextStock: number) => {
    if (readOnly) return;
    const clamped = Math.max(0, Math.round(nextStock * 100) / 100);
    const nowIso = new Date().toISOString();
    onChangeItems(
      items.map((it) =>
        it.id === itemId
          ? { ...it, currentStock: clamped, lastCountDateYmd: todayYmd, updatedAtIso: nowIso }
          : it
      )
    );
  };

  const handleDeleteItem = (itemId: string) => {
    if (readOnly) return;
    onChangeItems(items.filter((it) => it.id !== itemId));
    onNotify?.('ok', 'Registro eliminado del Inventario General.');
  };

  const handleResetToZero = () => {
    if (readOnly) return;
    onChangeItems([]);
    setConfirmClearZero(false);
    setShowForm(false);
    onNotify?.('ok', 'Almacén reiniciado a cero (0 registros por ingresar).');
  };

  const handleExportXlsx = async () => {
    const wb = new ExcelJS.Workbook();
    wb.creator = PROCURA_CORPORATE_META.empresa;
    const ws = wb.addWorksheet('Inventario_General');

    ws.columns = [
      { header: 'Código / N° Parte', key: 'code', width: 18 },
      { header: 'Descripción Técnica', key: 'description', width: 44 },
      { header: 'Categoría', key: 'category', width: 22 },
      { header: 'Unidad', key: 'unit', width: 10 },
      { header: 'Existencia Física', key: 'currentStock', width: 16 },
      { header: 'Stock Mínimo', key: 'minStock', width: 14 },
      { header: 'Ubicación Almacén', key: 'location', width: 26 },
      { header: 'Condición', key: 'condition', width: 14 },
      { header: 'Último Conteo', key: 'lastCountDateYmd', width: 14 },
      { header: 'Observaciones', key: 'notes', width: 32 },
    ];

    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1B365D' },
    };

    items.forEach((it) => {
      ws.addRow({
        code: it.code,
        description: it.description,
        category: it.category,
        unit: it.unit,
        currentStock: it.currentStock,
        minStock: it.minStock,
        location: it.location,
        condition: it.condition,
        lastCountDateYmd: it.lastCountDateYmd,
        notes: it.notes,
      });
    });

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Inventario_General_Almacen_${todayYmd}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('ok', `Inventario General exportado a Excel (${items.length} registros).`);
  };

  const handleImportXlsx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const wb = new ExcelJS.Workbook();
      const buf = await file.arrayBuffer();
      await wb.xlsx.load(buf);
      const ws = wb.worksheets[0];
      if (!ws) throw new Error('Archivo Excel sin hojas.');

      const imported: GeneralInventoryItem[] = [];
      let cursor = items.length;
      const nowIso = new Date().toISOString();

      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const codeCell = String(row.getCell(1).value ?? '').trim();
        const descCell = String(row.getCell(2).value ?? '').trim();
        if (!descCell && !codeCell) return;
        cursor += 1;
        imported.push({
          id: `ginv-imp-${Date.now()}-${cursor}`,
          code: codeCell || `INV-${String(cursor).padStart(4, '0')}`,
          description: descCell || codeCell,
          category: String(row.getCell(3).value ?? '').trim() || 'Materiales Industriales',
          unit: String(row.getCell(4).value ?? '').trim() || 'Und',
          currentStock: Math.max(0, Number(row.getCell(5).value) || 0),
          minStock: Math.max(0, Number(row.getCell(6).value) || 0),
          location: String(row.getCell(7).value ?? '').trim() || 'Almacén General Terrinca',
          condition: 'Nuevo',
          lastCountDateYmd: String(row.getCell(9).value ?? '').trim() || todayYmd,
          notes: String(row.getCell(10).value ?? '').trim(),
          updatedAtIso: nowIso,
        });
      });

      if (imported.length === 0) {
        onNotify?.('err', 'No se encontraron filas válidas en el Excel.');
        return;
      }

      onChangeItems([...imported, ...items]);
      onNotify?.('ok', `${imported.length} ítem(s) importados al Inventario General.`);
    } catch {
      onNotify?.('err', 'No se pudo leer el archivo Excel de Inventario General.');
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Boxes className="h-4 w-4 shrink-0 text-sky-700" />
            <h4 className={compactHeader ? 'text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm' : 'text-sm font-extrabold uppercase tracking-wide text-slate-900'}>
              Almacén e Inventario General — Inicio desde Cero
            </h4>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                items.length === 0
                  ? 'border border-slate-300 bg-slate-100 text-slate-800'
                  : 'bg-emerald-100 text-emerald-900'
              }`}
            >
              {items.length === 0
                ? 'Almacén en Cero · Registros por Ingresar'
                : `${items.length} Registrados · ${stats.withStock} Con Existencia`}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Ingrese aquí lo que existe físicamente en almacén. Todo registro con stock se cruza automáticamente con{' '}
            <strong>Control Maestro, Requisiciones COT, Órdenes de Compra y Procura Normativa</strong> para evitar compras duplicadas (solo comprar el faltante real).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            onChange={(e) => void handleImportXlsx(e)}
            className="hidden"
          />
          {!readOnly && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Ingresar lo que hay en Almacén
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5 text-sky-700" />
              Importar Excel
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleExportXlsx()}
            disabled={items.length === 0}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            Exportar Excel
          </button>

          {!readOnly &&
            items.length > 0 &&
            (confirmClearZero ? (
              <div className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-1">
                <span className="text-[11px] font-bold text-rose-900">¿Vaciar?</span>
                <button
                  type="button"
                  onClick={handleResetToZero}
                  className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-rose-800"
                >
                  Sí, Cero
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearZero(false)}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearZero(true)}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Vaciar a Cero
              </button>
            ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-slate-500">Ítems en Inventario</div>
          <div className="mt-0.5 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
            {stats.total}
          </div>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-emerald-800">Con Stock Disponible</div>
          <div className="mt-0.5 font-mono text-lg font-extrabold text-emerald-800 tabular-nums">
            {stats.withStock}
          </div>
        </div>
        <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-sky-900">Unidades Totales</div>
          <div className="mt-0.5 font-mono text-lg font-extrabold text-sky-950 tabular-nums">
            {stats.totalUnits}
          </div>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-amber-800">Bajo Mínimo</div>
          <div className="mt-0.5 font-mono text-lg font-extrabold text-amber-800 tabular-nums">
            {stats.lowStock}
          </div>
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSaveItem}
          className="space-y-3 rounded-lg border border-emerald-300 bg-emerald-50/40 p-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-extrabold uppercase tracking-wide text-emerald-950">
              {editingId ? 'Editar Registro de Inventario General' : 'Nuevo Registro de Existencia en Almacén'}
            </span>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700"
            >
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="font-bold text-slate-700">Código / N° de Parte</span>
              <input
                type="text"
                value={draft.code}
                onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))}
                placeholder="Ej. INV-0001 o WIX 51792"
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="font-bold text-slate-700">Descripción Técnica (Material / Repuesto / Equipo)</span>
              <input
                type="text"
                required
                value={draft.description}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                placeholder="Ej. Filtro aceite WIX 51792 / Aceite SAE 15W-40 / Batería 900 AP..."
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <label className="block">
              <span className="font-bold text-slate-700">Categoría</span>
              <select
                value={draft.category}
                onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                {GENERAL_INVENTORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-bold text-slate-700">Existencia Física Actual</span>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={draft.currentStock}
                onChange={(e) => setDraft((d) => ({ ...d, currentStock: e.target.value }))}
                className="mt-1 w-full rounded border border-emerald-400 bg-white px-2.5 py-1.5 font-mono text-xs font-extrabold text-emerald-900"
              />
            </label>

            <label className="block">
              <span className="font-bold text-slate-700">Unidad</span>
              <input
                type="text"
                value={draft.unit}
                onChange={(e) => setDraft((d) => ({ ...d, unit: e.target.value }))}
                placeholder="Und, Pza, L, kg, gal..."
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <label className="block">
              <span className="font-bold text-slate-700">Stock Mínimo (Opcional)</span>
              <input
                type="number"
                min={0}
                step="any"
                value={draft.minStock}
                onChange={(e) => setDraft((d) => ({ ...d, minStock: e.target.value }))}
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </label>

            <label className="block">
              <span className="font-bold text-slate-700">Ubicación Física</span>
              <input
                type="text"
                value={draft.location}
                onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))}
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>

            <label className="block">
              <span className="font-bold text-slate-700">Condición</span>
              <select
                value={draft.condition}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, condition: e.target.value as GeneralInventoryCondition }))
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Nuevo">Nuevo</option>
                <option value="Operativo">Operativo</option>
                <option value="En Revisión">En Revisión</option>
              </select>
            </label>

            <label className="block">
              <span className="font-bold text-slate-700">Fecha de Conteo</span>
              <input
                type="date"
                value={draft.lastCountDateYmd}
                onChange={(e) => setDraft((d) => ({ ...d, lastCountDateYmd: e.target.value }))}
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="font-bold text-slate-700">Observaciones / Lote / Referencia</span>
              <input
                type="text"
                value={draft.notes}
                onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                placeholder="Ej. Verificado en estante B-2, evita recompra en COT..."
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {editingId ? 'Guardar Cambios' : 'Guardar en Inventario General'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar código, descripción, ubicación..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs"
              />
            </div>
            <select
              aria-label="Filtrar categoría de inventario general"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="Todas">Todas las Categorías</option>
              {GENERAL_INVENTORY_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(e) => setOnlyInStock(e.target.checked)}
              />
              Solo con existencia (&gt; 0)
            </label>
          </div>
        </div>
      )}

      {/* Empty State vs Table */}
      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center">
          <ShieldCheck className="mx-auto h-8 w-8 text-slate-400" />
          <div className="mt-2 text-xs font-bold text-slate-800 sm:text-sm">
            Almacén en Cero (0 registros ingresados)
          </div>
          <p className="mx-auto mt-1 max-w-xl text-xs text-slate-600">
            El apartado de almacén comienza desde cero. Ingrese aquí los materiales, filtros, repuestos, herramientas o insumos disponibles físicamente en almacén para evitar compras duplicadas en Procura y calcular solo el faltante real.
          </p>
          {!readOnly && (
            <button
              type="button"
              onClick={openCreateForm}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#1B365D] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Ingresar Primer Material en Almacén
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead className="bg-[#1B365D] text-[10.5px] font-bold uppercase tracking-wider text-white">
              <tr>
                <th className="px-3 py-2.5">Código / N° Parte</th>
                <th className="px-3 py-2.5">Descripción Técnica</th>
                <th className="px-3 py-2.5">Categoría</th>
                <th className="px-3 py-2.5">Ubicación</th>
                <th className="px-3 py-2.5 text-right">Existencia Física</th>
                <th className="px-3 py-2.5 text-right">Stock Mín.</th>
                <th className="px-3 py-2.5 text-center">Estado</th>
                <th className="px-3 py-2.5 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {filteredItems.map((it) => {
                const isLow = it.minStock > 0 && it.currentStock <= it.minStock;
                return (
                  <tr key={it.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-[#1B365D]">
                      {it.code}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900">{it.description}</div>
                      {it.notes && <div className="text-[11px] text-slate-500">{it.notes}</div>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">{it.category}</td>
                    <td className="px-3 py-2 text-slate-600">{it.location}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">
                      <div className="inline-flex items-center gap-1">
                        {!readOnly && (
                          <button
                            type="button"
                            title="Descontar 1"
                            onClick={() => handleAdjustStock(it.id, it.currentStock - 1)}
                            className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <PackageMinus className="h-3 w-3" />
                          </button>
                        )}
                        <input
                          type="number"
                          min={0}
                          step="any"
                          disabled={readOnly}
                          aria-label={`Existencia ${it.code}`}
                          value={it.currentStock}
                          onChange={(e) => handleAdjustStock(it.id, Number(e.target.value) || 0)}
                          className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-xs font-extrabold text-slate-900 disabled:bg-slate-100"
                        />
                        <span className="text-[11px] text-slate-500">{it.unit}</span>
                        {!readOnly && (
                          <button
                            type="button"
                            title="Sumar 1"
                            onClick={() => handleAdjustStock(it.id, it.currentStock + 1)}
                            className="rounded border border-emerald-300 bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100"
                          >
                            <PackagePlus className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-600 tabular-nums">
                      {it.minStock} {it.unit}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-center">
                      {it.currentStock <= 0 ? (
                        <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                          SIN EXISTENCIA
                        </span>
                      ) : isLow ? (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          BAJO MÍNIMO
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                          EN EXISTENCIA (NO COMPRAR)
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-center">
                      {!readOnly ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(it)}
                            className="mr-1 rounded border border-slate-300 bg-white p-1 text-slate-700 hover:bg-slate-100"
                            title="Editar"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(it.id)}
                            className="rounded border border-slate-300 bg-white p-1 text-rose-600 hover:bg-rose-50"
                            title="Eliminar"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400">Solo lectura</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
