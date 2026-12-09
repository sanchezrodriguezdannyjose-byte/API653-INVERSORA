import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_DOCUMENT_META,
  COMPUTOS_METRICOS_CHAPTERS,
  ComputoPricingMap,
  buildComputosMetricosExcelBlob,
  buildComputosMetricosPdfBlob,
  loadComputosPricingMap,
  resetComputosPricingToZero,
  saveComputosPricingMap,
} from '../../data/computosMetricosData';
import {
  buildGtecPartidaFormatPacketPdfBlob,
  getGtecProfileForChapter,
  getGtecProfileForPartida,
} from '../../data/gtecCorrectiveIntegration';
import { INSTITUTIONAL_META } from '../../data/activitiesData';
import { createDefaultPackage, loadOperationalPackages } from '../../utils/operationalFormatsData';

interface ComputosMetricosSectionProps {
  programEpoch?: number;
  onOpenOfficialPdf?: () => void;
  onLaunchFormats?: (target: { chapterCode: string; partidaCode?: string }) => void;
  onLaunchTestigos?: (target: { chapterCode: string; partidaCode?: string }) => void;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function ComputosMetricosSection({
  programEpoch = 0,
  onOpenOfficialPdf,
  onLaunchFormats,
  onLaunchTestigos,
}: ComputosMetricosSectionProps) {
  const [pricingMap, setPricingMap] = useState<ComputoPricingMap>(loadComputosPricingMap);
  const [searchQuery, setSearchQuery] = useState('');
  const [chapterFilter, setChapterFilter] = useState<string>('ALL');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [showSpecsPanel, setShowSpecsPanel] = useState<boolean>(false);
  const [expandedItemCode, setExpandedItemCode] = useState<string | null>(null);
  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({});
  const [exportingKind, setExportingKind] = useState<'excel' | 'pdf' | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleDownloadPacket = async (chapterCode: string, partidaCode?: string) => {
    const tank = INSTITUTIONAL_META.tanques[0];
    const pkgs = loadOperationalPackages();
    const pkg =
      pkgs.find((p) => p.tank === tank) ??
      createDefaultPackage(tank, `PKG-${tank.replace('T-', '')}-001`);
    const { blob, fileName } = await buildGtecPartidaFormatPacketPdfBlob({
      tank,
      chapterCode,
      partidaCode,
      pkg,
    });
    triggerDownload(blob, fileName);
  };

  useEffect(() => {
    if (programEpoch > 0) {
      setPricingMap(loadComputosPricingMap());
    }
  }, [programEpoch]);

  const updatePricing = (
    codigo: string,
    patch: Partial<{ unitPriceUsd: number; executedQty: number }>
  ) => {
    setPricingMap((prev) => {
      const current = prev[codigo] ?? { unitPriceUsd: 0, executedQty: 0 };
      const next: ComputoPricingMap = {
        ...prev,
        [codigo]: {
          ...current,
          ...patch,
        },
      };
      saveComputosPricingMap(next);
      return next;
    });
  };

  const handleResetPricing = () => {
    const empty = resetComputosPricingToZero();
    setPricingMap(empty);
    setConfirmReset(false);
  };

  const uniqueUnits = useMemo(() => {
    const set = new Set<string>();
    ALL_COMPUTOS_METRICOS_ITEMS.forEach((item) => set.add(item.unidad));
    return Array.from(set);
  }, []);

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return COMPUTOS_METRICOS_CHAPTERS.filter(
      (chap) => chapterFilter === 'ALL' || chap.codigo === chapterFilter
    )
      .map((chap) => {
        const items = chap.items.filter((item) => {
          if (unitFilter !== 'ALL' && item.unidad !== unitFilter) return false;
          if (!q) return true;
          return (
            item.codigo.toLowerCase().includes(q) ||
            (item.codigoTablaPdf?.toLowerCase().includes(q) ?? false) ||
            item.descripcion.toLowerCase().includes(q) ||
            item.unidad.toLowerCase().includes(q) ||
            (item.alcanceTecnico?.toLowerCase().includes(q) ?? false) ||
            (item.formaPagoNota?.toLowerCase().includes(q) ?? false) ||
            chap.titulo.toLowerCase().includes(q)
          );
        });
        return { ...chap, items };
      })
      .filter((chap) => chap.items.length > 0);
  }, [searchQuery, chapterFilter, unitFilter]);

  const visibleItemsCount = useMemo(
    () => filteredChapters.reduce((sum, c) => sum + c.items.length, 0),
    [filteredChapters]
  );

  const totals = useMemo(() => {
    let totalContractUsd = 0;
    let totalExecutedUsd = 0;
    let itemsWithPrice = 0;
    let itemsWithExec = 0;
    let progressSum = 0;

    ALL_COMPUTOS_METRICOS_ITEMS.forEach((item) => {
      const entry = pricingMap[item.codigo];
      const pu = entry?.unitPriceUsd ?? 0;
      const exec = entry?.executedQty ?? 0;
      if (pu > 0) itemsWithPrice += 1;
      if (exec > 0) itemsWithExec += 1;
      totalContractUsd += item.cantidad * pu;
      totalExecutedUsd += exec * pu;
      progressSum += item.cantidad > 0 ? Math.min(1, exec / item.cantidad) : 0;
    });

    const avgPhysicalPct =
      ALL_COMPUTOS_METRICOS_ITEMS.length > 0
        ? (progressSum / ALL_COMPUTOS_METRICOS_ITEMS.length) * 100
        : 0;

    return {
      totalContractUsd,
      totalExecutedUsd,
      itemsWithPrice,
      itemsWithExec,
      avgPhysicalPct,
    };
  }, [pricingMap]);

  const handleExportExcel = async () => {
    setExportingKind('excel');
    try {
      const blob = await buildComputosMetricosExcelBlob(pricingMap);
      triggerDownload(
        blob,
        `Computos_Metricos_${COMPUTOS_DOCUMENT_META.codigoDocumento}_${COMPUTOS_DOCUMENT_META.tanqueReferencia.replace(/\s+/g, '_')}.xlsx`
      );
    } finally {
      setExportingKind(null);
    }
  };

  const handleExportPdf = () => {
    setExportingKind('pdf');
    try {
      const blob = buildComputosMetricosPdfBlob(pricingMap);
      triggerDownload(
        blob,
        `Computos_Metricos_${COMPUTOS_DOCUMENT_META.codigoDocumento}_Resumen.pdf`
      );
    } finally {
      setExportingKind(null);
    }
  };

  const toggleChapter = (codigo: string) => {
    setCollapsedChapters((prev) => ({
      ...prev,
      [codigo]: !prev[codigo],
    }));
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Official Document Metadata Header */}
      <section className="min-w-0 rounded-lg border border-sky-200 bg-sky-50/70 p-4 text-xs text-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {COMPUTOS_DOCUMENT_META.codigoDocumento}
              </span>
              <span className="rounded border border-sky-300 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-sky-900">
                {COMPUTOS_DOCUMENT_META.revision} · {COMPUTOS_DOCUMENT_META.fechaEmision}
              </span>
              <span className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-900">
                Sello Comisión: {COMPUTOS_DOCUMENT_META.fechaSelloComision}
              </span>
            </div>

            <h3 className="text-sm font-bold text-slate-950">
              {COMPUTOS_DOCUMENT_META.titulo}
            </h3>

            <p className="text-xs leading-relaxed text-slate-700">
              <strong className="text-slate-900">{COMPUTOS_DOCUMENT_META.organizacion}</strong> ·
              Equipo:{' '}
              <span className="font-mono font-bold">{COMPUTOS_DOCUMENT_META.tanqueReferencia}</span>{' '}
              ({COMPUTOS_DOCUMENT_META.tipoTecho} · Ø {COMPUTOS_DOCUMENT_META.diametroM} m × H{' '}
              {COMPUTOS_DOCUMENT_META.alturaM} m · Producto: {COMPUTOS_DOCUMENT_META.producto} ·{' '}
              Coordenadas: {COMPUTOS_DOCUMENT_META.coordenadas}) · Duración contractual:{' '}
              {COMPUTOS_DOCUMENT_META.duracionContractualMeses} meses (hasta{' '}
              {COMPUTOS_DOCUMENT_META.frentesSimultaneosMax} frentes simultáneos).
            </p>

            <p className="text-[11px] text-slate-600">
              Elaboró: <strong>{COMPUTOS_DOCUMENT_META.elaboradoPor}</strong> · Revisó:{' '}
              <strong>{COMPUTOS_DOCUMENT_META.revisadoPor}</strong> · Aprobó:{' '}
              <strong>{COMPUTOS_DOCUMENT_META.aprobadoPor}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenOfficialPdf ? (
              <button
                type="button"
                onClick={onOpenOfficialPdf}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-800"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Ver PDF Oficial (250 págs.)</span>
              </button>
            ) : (
              <a
                href={COMPUTOS_DOCUMENT_META.pdfPath}
                download="Computos_Metricos_GTEC_IM_ET_2023_009_Rev4.pdf"
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Descargar PDF Original</span>
              </a>
            )}

            <button
              type="button"
              disabled={exportingKind !== null}
              onClick={() => void handleExportExcel()}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-50 disabled:opacity-60"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              <span>{exportingKind === 'excel' ? 'Generando...' : 'Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              disabled={exportingKind !== null}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              <FileText className="h-3.5 w-3.5 text-rose-700" />
              <span>{exportingKind === 'pdf' ? 'Generando...' : 'PDF Resumen'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Capítulos y Partidas (Cero Omisiones)</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
            {COMPUTOS_METRICOS_CHAPTERS.length} Cap. · {ALL_COMPUTOS_METRICOS_ITEMS.length} Partidas
          </div>
          <div className="mt-0.5 text-xs text-slate-600">Secciones 6.1 a 6.20 · Rev. 4</div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Monto Contratado Cómputos</div>
          <div className="mt-1 break-words font-mono text-xl font-bold text-sky-700 tabular-nums sm:text-2xl">
            $ {totals.totalContractUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            {totals.itemsWithPrice} / {ALL_COMPUTOS_METRICOS_ITEMS.length} partidas con P.U.
          </div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Monto Valuado / Ejecutado</div>
          <div className="mt-1 break-words font-mono text-xl font-bold text-emerald-700 tabular-nums sm:text-2xl">
            $ {totals.totalExecutedUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            {totals.itemsWithExec} partidas con avance cargado
          </div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Avance Físico Promedio (Partidas)</div>
          <div className="mt-1 font-mono text-xl font-bold text-indigo-700 tabular-nums sm:text-2xl">
            {totals.avgPhysicalPct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            Control cuantitativo TK 23-01 PD Guatire
          </div>
        </div>
      </div>

      {/* Coating & General Specs Toggle Panel */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setShowSpecsPanel((s) => !s)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-slate-800 hover:bg-slate-50"
        >
          <span className="inline-flex items-center gap-2">
            <Layers className="h-4 w-4 text-sky-700" />
            <span>
              Especificaciones Técnicas de Recubrimiento (Sistema 9B Externo · Sistema 14B Interno) y Notas de Revisión
            </span>
          </span>
          {showSpecsPanel ? (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {showSpecsPanel && (
          <div className="grid grid-cols-1 gap-3 border-t border-slate-200 bg-slate-50/60 p-4 text-xs md:grid-cols-2">
            {COMPUTOS_DOCUMENT_META.sistemasPintura.map((sys) => (
              <div key={sys.codigo} className="rounded-md border border-slate-200 bg-white p-3">
                <div className="font-bold text-sky-900">{sys.codigo}</div>
                <p className="mt-1 text-slate-700">
                  <strong>Aplicación:</strong> {sys.aplicacion}
                </p>
                <p className="mt-0.5 text-slate-700">
                  <strong>Preparación:</strong> {sys.preparacion}
                </p>
                <p className="mt-0.5 text-slate-700">
                  <strong>Esquema:</strong> {sys.esquemaCapas}
                </p>
                <p className="mt-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                  Espesor total: {sys.espesorTotalMils}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Search & Filters Toolbar */}
      <section className="sgm-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Tabla Integral de Cómputos Métricos ({visibleItemsCount} de{' '}
              {ALL_COMPUTOS_METRICOS_ITEMS.length} Partidas)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Ingrese la cantidad ejecutada y el precio unitario (USD) por partida; los totales se guardan automáticamente en este dispositivo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar partida (ej. 6.10.1, epoxi, espárrago)..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              aria-label="Filtrar por capítulo de cómputos métricos"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">Todos los capítulos (20)</option>
              {COMPUTOS_METRICOS_CHAPTERS.map((chap) => (
                <option key={chap.codigo} value={chap.codigo}>
                  {chap.codigo} · {chap.titulo} ({chap.items.length})
                </option>
              ))}
            </select>

            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              aria-label="Filtrar por unidad de medida"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">Todas las unidades</option>
              {uniqueUnits.map((u) => (
                <option key={u} value={u}>
                  Unidad: {u}
                </option>
              ))}
            </select>

            {confirmReset ? (
              <div className="flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-2 py-1 text-[11px]">
                <span className="font-semibold text-rose-900">¿Reiniciar P.U. y avances?</span>
                <button
                  type="button"
                  onClick={handleResetPricing}
                  className="rounded bg-rose-700 px-2 py-0.5 font-bold text-white hover:bg-rose-800"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-700"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reiniciar Montos</span>
              </button>
            )}
          </div>
        </div>

        {/* Chapters & Items Table */}
        {filteredChapters.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No se encontraron partidas que coincidan con el filtro actual.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="sgm-table-head">
                  <th className="w-28 px-3 py-2.5">Partida</th>
                  <th className="px-3 py-2.5">Descripción de Partida</th>
                  <th className="w-20 px-3 py-2.5 text-center">Unidad</th>
                  <th className="w-28 px-3 py-2.5 text-right">Cant. Contrato</th>
                  <th className="w-36 px-3 py-2.5 text-right">Cant. Ejecutada</th>
                  <th className="w-20 px-3 py-2.5 text-right">% Avance</th>
                  <th className="w-32 px-3 py-2.5 text-right">P.U. (USD)</th>
                  <th className="w-32 px-3 py-2.5 text-right">Monto Contrato</th>
                  <th className="w-32 px-3 py-2.5 text-right">Monto Ejecutado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredChapters.map((chap) => {
                  const isCollapsed = Boolean(collapsedChapters[chap.codigo]);
                  const chapContractUsd = chap.items.reduce(
                    (s, it) => s + it.cantidad * (pricingMap[it.codigo]?.unitPriceUsd ?? 0),
                    0
                  );
                  const chapExecutedUsd = chap.items.reduce(
                    (s, it) =>
                      s +
                      (pricingMap[it.codigo]?.executedQty ?? 0) *
                        (pricingMap[it.codigo]?.unitPriceUsd ?? 0),
                    0
                  );

                  return (
                    <Fragment key={`chap-${chap.codigo}`}>
                      <tr
                        className="border-t border-sky-200 bg-sky-50/90 text-sky-950"
                      >
                        <td colSpan={7} className="px-3 py-2.5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleChapter(chap.codigo)}
                              className="flex min-w-0 flex-1 items-start gap-2 text-left"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-sky-800" />
                              ) : (
                                <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-sky-800" />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 font-bold">
                                  <span className="font-mono text-sky-800">{chap.codigo}</span>
                                  <span>{chap.titulo}</span>
                                  <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
                                    {chap.items.length}{' '}
                                    {chap.items.length === 1 ? 'partida' : 'partidas'}
                                  </span>
                                  {(() => {
                                    const chProf = getGtecProfileForChapter(chap.codigo);
                                    return chProf ? (
                                      <span className="rounded border border-sky-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-800">
                                        OT: {chProf.linkedArchetypeCodes.join(', ')}
                                      </span>
                                    ) : null;
                                  })()}
                                </div>
                                <p className="mt-0.5 text-[11px] font-normal text-slate-600">
                                  {chap.descripcionCapitulo}
                                </p>
                                {chap.notaCapitulo && (
                                  <p className="mt-0.5 text-[11px] font-medium text-amber-800">
                                    {chap.notaCapitulo}
                                  </p>
                                )}
                              </div>
                            </button>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              {onLaunchFormats && (
                                <button
                                  type="button"
                                  onClick={() => onLaunchFormats({ chapterCode: chap.codigo })}
                                  className="inline-flex items-center gap-1 rounded border border-sky-700 bg-sky-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-sky-800"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  Generar Formatos Cap.
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleDownloadPacket(chap.codigo)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                              >
                                <Download className="h-3 w-3" />
                                PDF PIE
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-slate-800 tabular-nums">
                          $ {chapContractUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-emerald-800 tabular-nums">
                          $ {chapExecutedUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>

                      {!isCollapsed &&
                        chap.items.map((item) => {
                          const entry = pricingMap[item.codigo] ?? {
                            unitPriceUsd: 0,
                            executedQty: 0,
                          };
                          const pct =
                            item.cantidad > 0
                              ? Math.min(100, (entry.executedQty / item.cantidad) * 100)
                              : 0;
                          const subtotalContrato = item.cantidad * entry.unitPriceUsd;
                          const subtotalEjecutado = entry.executedQty * entry.unitPriceUsd;
                          const itemGtecProfile =
                            getGtecProfileForPartida(item.codigo).profile ??
                            getGtecProfileForChapter(chap.codigo);
                          const isExpanded = expandedItemCode === item.codigo;

                          return (
                            <tr
                              key={item.codigo}
                              className="transition-colors hover:bg-slate-50/90"
                            >
                              <td className="whitespace-nowrap px-3 py-2 align-top font-mono font-bold text-sky-800">
                                <div>{item.codigo}</div>
                                {item.codigoTablaPdf && (
                                  <div className="mt-0.5 text-[10px] font-medium text-amber-700">
                                    Tabla PDF: {item.codigoTablaPdf}
                                  </div>
                                )}
                              </td>

                              <td className="px-3 py-2 align-top text-slate-900">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="leading-relaxed">{item.descripcion}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedItemCode(isExpanded ? null : item.codigo)
                                    }
                                    title="Ver Ficha GTEC, PIE, formatos y acciones automáticas"
                                    className="inline-flex shrink-0 items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 hover:bg-sky-100"
                                  >
                                    <Info className="h-3 w-3" />
                                    <span>Ficha</span>
                                  </button>
                                </div>
                                {isExpanded && (
                                  <div className="mt-2 space-y-2 rounded border border-sky-200 bg-sky-50/70 p-2.5 text-[11px] text-slate-700">
                                    {item.alcanceTecnico && (
                                      <p>
                                        <strong>Alcance técnico:</strong> {item.alcanceTecnico}
                                      </p>
                                    )}
                                    {item.formaPagoNota && (
                                      <p className="text-emerald-900">
                                        <strong>Medición / Forma de Pago:</strong>{' '}
                                        {item.formaPagoNota}
                                      </p>
                                    )}
                                    {itemGtecProfile && (
                                      <div className="space-y-1.5 border-t border-sky-200/80 pt-1.5">
                                        <div>
                                          <strong>Normas &amp; Seguridad:</strong>{' '}
                                          {itemGtecProfile.normasAplicables} ·{' '}
                                          <span className="font-semibold text-amber-900">
                                            {itemGtecProfile.permitType}
                                          </span>
                                        </div>
                                        <div>
                                          <strong>Controles SIHO-A:</strong>{' '}
                                          {itemGtecProfile.controlesSihoAmbiente}
                                        </div>
                                        <div>
                                          <strong>Criterios QC / PIE:</strong>{' '}
                                          {itemGtecProfile.criteriosQcPie.join(' · ')}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                          <span className="font-bold text-slate-800">OT/EDT:</span>
                                          {itemGtecProfile.linkedArchetypeCodes.map((c) => (
                                            <span
                                              key={c}
                                              className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                                            >
                                              {c}
                                            </span>
                                          ))}
                                          <span className="ml-1 font-bold text-slate-800">FMT:</span>
                                          {itemGtecProfile.linkedFormatIds.map((f) => (
                                            <span
                                              key={f}
                                              className="rounded border border-sky-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-900"
                                            >
                                              {f}
                                            </span>
                                          ))}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                          {onLaunchFormats && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onLaunchFormats({
                                                  chapterCode: chap.codigo,
                                                  partidaCode: item.codigo,
                                                })
                                              }
                                              className="inline-flex items-center gap-1 rounded bg-sky-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-sky-800"
                                            >
                                              <Sparkles className="h-3 w-3" />
                                              Generar en 10 Formatos
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleDownloadPacket(chap.codigo, item.codigo)
                                            }
                                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                                          >
                                            <Download className="h-3 w-3" />
                                            Paquete PIE PDF
                                          </button>
                                          {onLaunchTestigos && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onLaunchTestigos({
                                                  chapterCode: chap.codigo,
                                                  partidaCode: item.codigo,
                                                })
                                              }
                                              className="inline-flex items-center gap-1 rounded border border-emerald-600 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-700 hover:text-white"
                                            >
                                              Crear Testigo (.docx)
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>

                              <td className="whitespace-nowrap px-3 py-2 text-center align-top font-mono font-semibold text-slate-700">
                                {item.unidad}
                              </td>

                              <td className="whitespace-nowrap px-3 py-2 text-right align-top font-mono font-bold text-slate-900 tabular-nums">
                                {item.cantidad.toLocaleString('es-VE')}
                              </td>

                              <td className="whitespace-nowrap px-3 py-1.5 text-right align-top">
                                <div className="inline-flex items-center justify-end gap-1">
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={entry.executedQty || ''}
                                    placeholder="0"
                                    aria-label={`Cantidad ejecutada para ${item.codigo}`}
                                    onChange={(e) =>
                                      updatePricing(item.codigo, {
                                        executedQty: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    title="Marcar 100% ejecutado"
                                    onClick={() =>
                                      updatePricing(item.codigo, { executedQty: item.cantidad })
                                    }
                                    className="rounded border border-slate-200 bg-slate-50 p-1 text-slate-500 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>

                              <td className="whitespace-nowrap px-3 py-2 text-right align-top font-mono font-semibold tabular-nums">
                                <span
                                  className={
                                    pct >= 100
                                      ? 'text-emerald-700'
                                      : pct > 0
                                        ? 'text-sky-700'
                                        : 'text-slate-400'
                                  }
                                >
                                  {pct.toFixed(0)}%
                                </span>
                              </td>

                              <td className="whitespace-nowrap px-3 py-1.5 text-right align-top">
                                <div className="relative inline-flex items-center">
                                  <DollarSign className="pointer-events-none absolute left-1.5 h-3 w-3 text-slate-400" />
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={entry.unitPriceUsd || ''}
                                    placeholder="0.00"
                                    aria-label={`Precio unitario USD para ${item.codigo}`}
                                    onChange={(e) =>
                                      updatePricing(item.codigo, {
                                        unitPriceUsd: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    className="w-24 rounded border border-slate-300 bg-white py-1 pr-2 pl-5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                                  />
                                </div>
                              </td>

                              <td className="whitespace-nowrap px-3 py-2 text-right align-top font-mono font-semibold text-slate-900 tabular-nums">
                                $ {subtotalContrato.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>

                              <td className="whitespace-nowrap px-3 py-2 text-right align-top font-mono font-bold text-emerald-700 tabular-nums">
                                $ {subtotalEjecutado.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                            </tr>
                          );
                        })}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-900">
                  <td colSpan={7} className="px-3 py-3 text-right">
                    TOTAL GENERAL CÓMPUTOS MÉTRICOS ({ALL_COMPUTOS_METRICOS_ITEMS.length} PARTIDAS)
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-sky-800 tabular-nums">
                    $ {totals.totalContractUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-emerald-800 tabular-nums">
                    $ {totals.totalExecutedUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
