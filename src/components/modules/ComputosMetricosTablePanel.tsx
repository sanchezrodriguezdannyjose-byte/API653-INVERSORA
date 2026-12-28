import { Fragment, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_DOCUMENT_META,
  COMPUTOS_METRICOS_CHAPTERS,
  ComputoMetricChapter,
  ComputoMetricItem,
  ComputoMetricOverridesMap,
  ComputoPricingMap,
  buildComputosMetricosExcelBlob,
  buildComputosMetricosJsonArray,
  buildComputosMetricosPdfBlob,
  loadComputosOverridesMap,
  loadComputosPricingMap,
  resetComputosPricingToZero,
  saveComputosOverridesMap,
  saveComputosPricingMap,
} from '../../data/computosMetricosData';
import {
  NEW_PARTIDA_YELLOW_BADGE,
  NEW_PARTIDA_YELLOW_ROW,
  useLivePartidasCatalog,
} from '../../utils/livePartidasCatalog';

interface ComputosMetricosTablePanelProps {
  filteredChapters: {
    chapter: ComputoMetricChapter;
    items: ComputoMetricItem[];
  }[];
  onSelectPartidaDetail?: (chapterCode: string, partidaCode: string) => void;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1800);
}

function formatUsd(value: number): string {
  return `$ ${value.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function normalizeImportedItemCode(rawItem: string): string {
  return rawItem.trim().split(/\s+/)[0] ?? '';
}

export function ComputosMetricosTablePanel({
  filteredChapters,
  onSelectPartidaDetail,
}: ComputosMetricosTablePanelProps) {
  const [pricingMap, setPricingMap] = useState<ComputoPricingMap>(() =>
    loadComputosPricingMap()
  );
  const [overridesMap, setOverridesMap] = useState<ComputoMetricOverridesMap>(() =>
    loadComputosOverridesMap()
  );
  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({});
  const liveCatalog = useLivePartidasCatalog();
  const [busyAction, setBusyAction] = useState<'excel' | 'pdf' | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  // JSON Import modal state
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [importText, setImportText] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const updatePricingField = (
    code: string,
    patch: { executedQty?: number; unitPriceUsd?: number; notes?: string }
  ) => {
    setPricingMap((prev) => {
      const current = prev[code] ?? { unitPriceUsd: 0, executedQty: 0 };
      const next: ComputoPricingMap = {
        ...prev,
        [code]: {
          unitPriceUsd:
            patch.unitPriceUsd !== undefined
              ? Math.max(0, Number.isFinite(patch.unitPriceUsd) ? patch.unitPriceUsd : 0)
              : current.unitPriceUsd,
          executedQty:
            patch.executedQty !== undefined
              ? Math.max(0, Number.isFinite(patch.executedQty) ? patch.executedQty : 0)
              : current.executedQty,
          notes: patch.notes !== undefined ? patch.notes : current.notes,
        },
      };
      saveComputosPricingMap(next);
      return next;
    });
  };

  const getEffectiveItem = (item: ComputoMetricItem) => {
    const ov = overridesMap[item.codigo];
    return {
      descripcion: ov?.descripcion ?? item.descripcion,
      unidad: ov?.unidad ?? item.unidad,
      cantidad: ov?.cantidad ?? item.cantidad,
      hasOverride: Boolean(ov),
    };
  };

  const totals = useMemo(() => {
    let totalContratoUsd = 0;
    let totalEjecutadoUsd = 0;
    let partidasConAvance = 0;
    let sumPctAvance = 0;
    let totalPartidas = 0;

    liveCatalog.items.forEach((it) => {
      totalPartidas += 1;
      const ov = overridesMap[it.codigo];
      const effQty = ov?.cantidad ?? it.cantidad;
      const entry = pricingMap[it.codigo] ?? { unitPriceUsd: 0, executedQty: 0 };
      totalContratoUsd += effQty * entry.unitPriceUsd;
      totalEjecutadoUsd += entry.executedQty * entry.unitPriceUsd;
      const pct = effQty > 0 ? Math.min(100, (entry.executedQty / effQty) * 100) : 0;
      sumPctAvance += pct;
      if (entry.executedQty > 0) partidasConAvance += 1;
    });

    const avanceFisicoPromedio = totalPartidas > 0 ? sumPctAvance / totalPartidas : 0;
    const avanceFinanciero =
      totalContratoUsd > 0 ? Math.min(100, (totalEjecutadoUsd / totalContratoUsd) * 100) : 0;

    return {
      totalContratoUsd,
      totalEjecutadoUsd,
      partidasConAvance,
      avanceFisicoPromedio,
      avanceFinanciero,
      totalPartidas,
    };
  }, [pricingMap, overridesMap, liveCatalog.items]);

  const visibleCount = useMemo(
    () => filteredChapters.reduce((sum, blk) => sum + blk.items.length, 0),
    [filteredChapters]
  );

  const handleExportExcel = async () => {
    setBusyAction('excel');
    try {
      const blob = await buildComputosMetricosExcelBlob(
        pricingMap,
        overridesMap,
        liveCatalog.chapters,
        liveCatalog.newCodeSet
      );
      triggerBlobDownload(
        blob,
        `Computos_Metricos_${COMPUTOS_DOCUMENT_META.codigoDocumento}_${COMPUTOS_DOCUMENT_META.revision.replace(/\s+/g, '')}.xlsx`
      );
      showNotice('Excel (.xlsx) de cómputos métricos descargado.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportPdf = () => {
    setBusyAction('pdf');
    try {
      const blob = buildComputosMetricosPdfBlob(
        pricingMap,
        overridesMap,
        liveCatalog.chapters,
        liveCatalog.newCodeSet
      );
      triggerBlobDownload(
        blob,
        `Computos_Metricos_${COMPUTOS_DOCUMENT_META.codigoDocumento}_${COMPUTOS_DOCUMENT_META.revision.replace(/\s+/g, '')}.pdf`
      );
      showNotice('PDF de cómputos métricos descargado.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportJson = () => {
    const data = buildComputosMetricosJsonArray(
      overridesMap,
      liveCatalog.chapters,
      liveCatalog.newCodeSet
    );
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerBlobDownload(blob, 'Computos_Metricos_6_1_a_6_20_TK23-01.json');
    showNotice('JSON de cómputos métricos (6.1–6.20) exportado.');
  };

  const handleApplyJsonImport = () => {
    setImportError(null);
    try {
      const parsed: unknown = JSON.parse(importText);
      if (!Array.isArray(parsed)) {
        setImportError('El JSON debe ser un arreglo ([ ... ]) de partidas.');
        return;
      }

      const validCodes = new Set(liveCatalog.items.map((it) => it.codigo));
      const nextOverrides: ComputoMetricOverridesMap = { ...overridesMap };
      let updatedCount = 0;

      for (const row of parsed) {
        if (!row || typeof row !== 'object') continue;
        const rec = row as Record<string, unknown>;
        const rawItem = typeof rec.item === 'string' ? rec.item : '';
        const code = normalizeImportedItemCode(rawItem);
        if (!code || !validCodes.has(code)) continue;

        const desc = typeof rec.descripcion === 'string' ? rec.descripcion.trim() : undefined;
        const unit = typeof rec.unidad === 'string' ? rec.unidad.trim() : undefined;
        const qtyRaw = rec.cantidad;
        const qty =
          typeof qtyRaw === 'number' && Number.isFinite(qtyRaw)
            ? Math.max(0, qtyRaw)
            : undefined;
        const cat = typeof rec.categoria === 'string' ? rec.categoria.trim() : undefined;

        if (desc === '' && unit === '' && qty === undefined) continue;
        nextOverrides[code] = {
          descripcion: desc || undefined,
          unidad: unit || undefined,
          cantidad: qty,
          categoria: cat || undefined,
        };
        updatedCount += 1;
      }

      if (updatedCount === 0) {
        setImportError(
          'No se encontraron códigos de partida válidos (ej. 6.1.1 a 6.20.1) en el JSON.'
        );
        return;
      }

      setOverridesMap(nextOverrides);
      saveComputosOverridesMap(nextOverrides);
      setIsImportOpen(false);
      setImportText('');
      showNotice(`Actualizadas ${updatedCount} partidas desde JSON correctamente.`);
    } catch {
      setImportError('Formato JSON inválido. Verifica comillas, llaves y comas.');
    }
  };

  const handleConfirmReset = () => {
    const empty = resetComputosPricingToZero();
    setPricingMap(empty);
    setConfirmReset(false);
    showNotice('Cantidades ejecutadas y precios unitarios restablecidos a cero.');
  };

  const toggleChapter = (codigo: string) => {
    setCollapsedChapters((prev) => ({ ...prev, [codigo]: !prev[codigo] }));
  };

  const setAllCollapsed = (collapsed: boolean) => {
    const next: Record<string, boolean> = {};
    COMPUTOS_METRICOS_CHAPTERS.forEach((c) => {
      next[c.codigo] = collapsed;
    });
    setCollapsedChapters(next);
  };

  const overrideCount = Object.keys(overridesMap).length;

  return (
    <div className="min-w-0 space-y-4">
      {/* KPI Summary & Action Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-950">
              Tabla Maestra de Cómputos Métricos (Capítulos 6.1 – 6.20)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
              {COMPUTOS_METRICOS_CHAPTERS.length} categorías · {totals.totalPartidas} partidas contractuales ·{' '}
              Mostrando <strong className="text-slate-900">{visibleCount}</strong> partidas. Los valores editados se guardan automáticamente en este dispositivo.
              {overrideCount > 0 ? ` (${overrideCount} actualizadas por JSON)` : ''}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {busyAction === 'excel' ? 'Generando...' : 'Excel (.xlsx)'}
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {busyAction === 'pdf' ? 'Generando...' : 'PDF'}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
            >
              <FileJson className="h-3.5 w-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setImportError(null);
                setIsImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100"
            >
              <Upload className="h-3.5 w-3.5" />
              Actualizar JSON
            </button>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-400 hover:text-rose-700"
                title="Reiniciar cantidades ejecutadas y precios a cero"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reiniciar
              </button>
            ) : (
              <div className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px]">
                <span className="font-semibold text-rose-800">¿Poner a 0?</span>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className="rounded bg-rose-700 px-2 py-0.5 font-semibold text-white hover:bg-rose-800"
                >
                  Sí
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded px-1.5 py-0.5 font-semibold text-slate-700 hover:bg-white"
                >
                  No
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Summary KPI Grid */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3.5 sm:grid-cols-4">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Partidas con Avance</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
              {totals.partidasConAvance} / {totals.totalPartidas}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Avance Físico Prom.</div>
            <div className="mt-0.5 font-mono text-base font-bold text-sky-800 tabular-nums">
              {totals.avanceFisicoPromedio.toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Monto Contrato (USD)</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
              {formatUsd(totals.totalContratoUsd)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Monto Ejecutado ({totals.avanceFinanciero.toFixed(1)}%)
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-700 tabular-nums">
              {formatUsd(totals.totalEjecutadoUsd)}
            </div>
          </div>
        </div>

        {/* Notice & Expand/Collapse */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
          <div className="flex items-center gap-2 text-slate-600">
            <button
              type="button"
              onClick={() => setAllCollapsed(false)}
              className="font-semibold text-sky-700 hover:underline"
            >
              Expandir todo
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setAllCollapsed(true)}
              className="font-semibold text-slate-600 hover:underline"
            >
              Contraer todo
            </button>
          </div>
          {statusMsg && (
            <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{statusMsg}</span>
            </div>
          )}
        </div>
      </section>

      {/* Main Editable Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-900 text-[11px] font-semibold text-white">
                <th className="w-28 px-3 py-2.5">Ítem</th>
                <th className="min-w-[260px] px-3 py-2.5">Descripción de Partida / Categoría</th>
                <th className="w-20 px-2 py-2.5 text-center">Unidad</th>
                <th className="w-24 px-2 py-2.5 text-right">Cant. Cont.</th>
                <th className="w-28 px-2 py-2.5 text-right">Cant. Ejec.</th>
                <th className="w-24 px-2 py-2.5 text-center">% Avance</th>
                <th className="w-28 px-2 py-2.5 text-right">P.U. (USD)</th>
                <th className="w-28 px-2 py-2.5 text-right">Subt. Contrato</th>
                <th className="w-28 px-2 py-2.5 text-right">Subt. Ejec.</th>
                <th className="w-40 px-2 py-2.5">Observaciones</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {filteredChapters.map(({ chapter, items }) => {
                const isCollapsed = Boolean(collapsedChapters[chapter.codigo]);
                const chapTitle =
                  chapter.codigo === '6.19'
                    ? `${chapter.titulo} (6.18 en doc.)`
                    : chapter.titulo;

                let chapContrato = 0;
                let chapEjecutado = 0;
                items.forEach((it) => {
                  const eff = getEffectiveItem(it);
                  const entry = pricingMap[it.codigo] ?? { unitPriceUsd: 0, executedQty: 0 };
                  chapContrato += eff.cantidad * entry.unitPriceUsd;
                  chapEjecutado += entry.executedQty * entry.unitPriceUsd;
                });

                return (
                  <Fragment key={chapter.codigo}>
                    {/* Chapter Header Row */}
                    <tr
                      className="cursor-pointer border-y border-sky-200 bg-sky-50/90 hover:bg-sky-100/70"
                      onClick={() => toggleChapter(chapter.codigo)}
                    >
                      <td className="px-3 py-2 font-mono text-xs font-bold text-sky-900">
                        <div className="inline-flex items-center gap-1">
                          {isCollapsed ? (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{chapter.codigo}</span>
                        </div>
                      </td>
                      <td colSpan={6} className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sky-950">{chapTitle}</span>
                          <span className="font-mono text-[11px] font-medium text-sky-800">
                            ({items.length} {items.length === 1 ? 'partida' : 'partidas'})
                          </span>
                        </div>
                        {chapter.notaCapitulo && (
                          <div className="mt-0.5 text-[10px] font-normal text-sky-800/90">
                            {chapter.notaCapitulo}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[11px] font-bold text-sky-950 tabular-nums">
                        {formatUsd(chapContrato)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[11px] font-bold text-emerald-800 tabular-nums">
                        {formatUsd(chapEjecutado)}
                      </td>
                      <td className="px-2 py-2 text-[10px] text-sky-800">
                        {isCollapsed ? 'Mostrar partidas' : ''}
                      </td>
                    </tr>

                    {/* Line Item Rows */}
                    {!isCollapsed &&
                      items.map((item) => {
                        const eff = getEffectiveItem(item);
                        const entry = pricingMap[item.codigo] ?? {
                          unitPriceUsd: 0,
                          executedQty: 0,
                          notes: '',
                        };
                        const pct =
                          eff.cantidad > 0
                            ? Math.min(100, (entry.executedQty / eff.cantidad) * 100)
                            : 0;
                        const subtContrato = eff.cantidad * entry.unitPriceUsd;
                        const subtEjecutado = entry.executedQty * entry.unitPriceUsd;

                        const isNewPartida = liveCatalog.isNewCode(item.codigo);
                        return (
                          <tr
                            key={item.codigo}
                            className={
                              isNewPartida ? NEW_PARTIDA_YELLOW_ROW : 'hover:bg-slate-50/80'
                            }
                          >
                            <td
                              className={`whitespace-nowrap px-3 py-2 align-top font-mono font-bold ${
                                isNewPartida ? 'text-yellow-950' : 'text-sky-800'
                              }`}
                            >
                              <div>{item.codigo}</div>
                              {isNewPartida && (
                                <span
                                  className={`mt-0.5 inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}
                                >
                                  NUEVA
                                </span>
                              )}
                              {item.codigoTablaPdf && (
                                <div className="mt-0.5 text-[10px] font-normal text-slate-500">
                                  ({item.codigoTablaPdf} en doc.)
                                </div>
                              )}
                            </td>

                            <td className="px-3 py-2 align-top text-slate-900">
                              <div className="flex items-start justify-between gap-2">
                                <span className="leading-snug">
                                  {eff.descripcion}
                                  {eff.hasOverride && (
                                    <span className="ml-1.5 font-mono text-[10px] font-semibold text-amber-700">
                                      [JSON]
                                    </span>
                                  )}
                                </span>
                                {onSelectPartidaDetail && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSelectPartidaDetail(chapter.codigo, item.codigo)
                                    }
                                    title="Ver ficha técnica, alcance y PIE"
                                    className="shrink-0 rounded p-1 text-slate-400 hover:bg-sky-50 hover:text-sky-700"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-2 py-2 text-center align-top font-mono text-[11px] font-semibold text-slate-700">
                              {eff.unidad}
                            </td>

                            <td className="whitespace-nowrap px-2 py-2 text-right align-top font-mono font-bold text-slate-900 tabular-nums">
                              {eff.cantidad.toLocaleString('es-VE')}
                            </td>

                            <td className="px-2 py-1.5 align-top">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                aria-label={`Cantidad ejecutada ${item.codigo}`}
                                value={entry.executedQty === 0 ? '' : entry.executedQty}
                                placeholder="0"
                                onChange={(e) =>
                                  updatePricingField(item.codigo, {
                                    executedQty: parseFloat(e.target.value) || 0,
                                  })
                                }
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                              />
                            </td>

                            <td className="px-2 py-2 align-top">
                              <div className="text-center font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                                {pct.toFixed(1)}%
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className={`h-full transition-all ${
                                    pct >= 100
                                      ? 'bg-emerald-600'
                                      : pct > 0
                                      ? 'bg-sky-600'
                                      : 'bg-transparent'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </td>

                            <td className="px-2 py-1.5 align-top">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                aria-label={`Precio unitario USD ${item.codigo}`}
                                value={entry.unitPriceUsd === 0 ? '' : entry.unitPriceUsd}
                                placeholder="0.00"
                                onChange={(e) =>
                                  updatePricingField(item.codigo, {
                                    unitPriceUsd: parseFloat(e.target.value) || 0,
                                  })
                                }
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                              />
                            </td>

                            <td className="whitespace-nowrap px-2 py-2 text-right align-top font-mono text-[11px] font-semibold text-slate-800 tabular-nums">
                              {formatUsd(subtContrato)}
                            </td>

                            <td className="whitespace-nowrap px-2 py-2 text-right align-top font-mono text-[11px] font-semibold text-emerald-700 tabular-nums">
                              {formatUsd(subtEjecutado)}
                            </td>

                            <td className="px-2 py-1.5 align-top">
                              <input
                                type="text"
                                aria-label={`Observaciones ${item.codigo}`}
                                value={entry.notes ?? ''}
                                placeholder="Nota / valuación..."
                                onChange={(e) =>
                                  updatePricingField(item.codigo, { notes: e.target.value })
                                }
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                              />
                            </td>
                          </tr>
                        );
                      })}
                  </Fragment>
                );
              })}
            </tbody>

            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-100 text-xs font-bold text-slate-950">
                <td colSpan={7} className="px-3 py-3 text-right">
                  TOTAL GENERAL CÓMPUTOS MÉTRICOS ({totals.totalPartidas} PARTIDAS ·{' '}
                  {COMPUTOS_METRICOS_CHAPTERS.length} CAPÍTULOS):
                </td>
                <td className="whitespace-nowrap px-2 py-3 text-right font-mono tabular-nums">
                  {formatUsd(totals.totalContratoUsd)}
                </td>
                <td className="whitespace-nowrap px-2 py-3 text-right font-mono text-emerald-800 tabular-nums">
                  {formatUsd(totals.totalEjecutadoUsd)}
                </td>
                <td className="px-2 py-3 font-mono text-[11px] text-slate-600 tabular-nums">
                  Av. Fin.: {totals.avanceFinanciero.toFixed(1)}%
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Fullscreen-capable JSON Import Modal */}
      {isImportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Importar o actualizar cómputos métricos JSON"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 sm:p-4"
        >
          <div className="flex h-full w-full flex-col bg-white sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h4 className="text-sm font-bold text-slate-950">
                  Importar / Actualizar Cómputos Métricos (JSON)
                </h4>
                <p className="text-[11px] text-slate-600">
                  Pega el arreglo JSON con campos: item, categoria, descripcion, unidad, cantidad.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Cerrar modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={12}
                placeholder='[ { "item": "6.1.1", "categoria": "MOVILIZACIÓN Y DESMOVILIZACIÓN", "descripcion": "Comprende la instalación de equipos", "unidad": "act", "cantidad": 1 } ]'
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
              {importError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {importError}
                </div>
              )}
              {overrideCount > 0 && (
                <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <span>Actualmente hay {overrideCount} partidas con ajuste JSON activo.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setOverridesMap({});
                      saveComputosOverridesMap({});
                      showNotice('Ajustes JSON revertidos al catálogo base GTEC Rev. 4.');
                    }}
                    className="font-semibold text-amber-900 underline hover:text-amber-950"
                  >
                    Revertir al catálogo base
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-4 py-3">
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleApplyJsonImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Aplicar Actualización
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
