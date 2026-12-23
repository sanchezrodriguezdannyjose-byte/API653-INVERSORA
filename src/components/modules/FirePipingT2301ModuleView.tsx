import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Camera,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Info,
  Layers,
  Loader2,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  ComponentCategory,
  FIELD_PHOTOS_T2301,
  FIRE_PIPING_COMPONENTS,
  FIRE_PIPING_DOC_CODE,
  FIRE_PIPING_ISSUE_DATE,
  FIRE_PIPING_REVISION,
  FIRE_PIPING_SYSTEM_META,
  FirePipingComponentSpec,
  SEVERITY_META,
} from '../../data/firePipingT2301Data';
import { ControlledDocHeader } from '../ControlledDocHeader';
import {
  FirePiping3DViewer,
  FirePiping3DViewerHandle,
} from '../FirePiping3DViewer';
import { FirePiping2DBlueprints } from '../FirePiping2DBlueprints';
import { exportFirePipingT2301Pdf } from '../../utils/firePipingT2301PdfExport';

type ModuleTab = '3d' | '2d' | 'bom' | 'fotos';

export const FirePipingT2301ModuleView: React.FC = () => {
  const viewerRef = useRef<FirePiping3DViewerHandle | null>(null);
  const [activeTab, setActiveTab] = useState<ModuleTab>('3d');
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [showDisclaimer, setShowDisclaimer] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ComponentCategory | 'todas'>('todas');
  const [zoomPhotoSrc, setZoomPhotoSrc] = useState<{ src: string; title: string; notes: string } | null>(null);

  useEffect(() => {
    if (!zoomPhotoSrc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomPhotoSrc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomPhotoSrc]);

  const filteredComponents = FIRE_PIPING_COMPONENTS.filter((c) => {
    if (categoryFilter !== 'todas' && c.category !== categoryFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.tag.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.brandOrStamp.toLowerCase().includes(q) ||
      c.material.toLowerCase().includes(q) ||
      c.observedCondition.toLowerCase().includes(q)
    );
  });

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    setPdfError(null);
    try {
      const snap =
        activeTab === '3d'
          ? viewerRef.current?.captureSnapshotDataUrl() ?? null
          : null;
      await exportFirePipingT2301Pdf({ snapshot3DDataUrl: snap });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo generar el PDF de los planos. Intente nuevamente.';
      setPdfError(msg);
      console.error('Error exportando PDF de planos T-23-01:', err);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleInspectIn3D = (spec: FirePipingComponentSpec) => {
    setSelectedComponentId(spec.id);
    setActiveTab('3d');
  };

  return (
    <div className="space-y-4">
      {/* Official Controlled Document Header */}
      <ControlledDocHeader
        title="Sistema de Tubería Contraincendios — Tanque T-23-01"
        subtitle={`${FIRE_PIPING_SYSTEM_META.contractRef} · ${FIRE_PIPING_SYSTEM_META.specRef} · Modelo 3D Táctil y Planos 2D Técnicos`}
        documentCode={FIRE_PIPING_DOC_CODE}
        revision={FIRE_PIPING_REVISION}
        issueDateLabel={FIRE_PIPING_ISSUE_DATE}
        pageLabel="1 de 7 (PDF)"
      />

      {/* Action Toolbar & Navigation Tabs */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: '3d' as const, label: 'Modelo 3D Táctil', icon: Box },
            { id: '2d' as const, label: 'Planos 2D (4 Láminas)', icon: Layers },
            { id: 'bom' as const, label: 'Especificaciones y BOM', icon: ClipboardList },
            { id: 'fotos' as const, label: 'Fotos de Campo (6)', icon: Camera },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'border-red-700 bg-red-700 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
          >
            {exportingPdf ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Generando PDF...
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                Descargar Planos PDF
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir
          </button>
        </div>
      </div>

      {/* PDF Error Notice (dismissible) */}
      {pdfError && (
        <div className="flex items-start justify-between gap-2 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
          <p>
            <strong>Error al exportar PDF:</strong> {pdfError}
          </p>
          <button
            type="button"
            aria-label="Cerrar aviso"
            onClick={() => setPdfError(null)}
            className="shrink-0 rounded p-0.5 text-red-700 hover:bg-red-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Engineering Disclaimer Banner (dismissible) */}
      {showDisclaimer && (
        <div className="flex items-start justify-between gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p>{FIRE_PIPING_SYSTEM_META.measurementDisclaimer}</p>
          </div>
          <button
            type="button"
            aria-label="Cerrar nota técnica"
            onClick={() => setShowDisclaimer(false)}
            className="shrink-0 rounded p-0.5 text-amber-800 hover:bg-amber-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1 — Interactive 3D Touch Viewer */}
      {activeTab === '3d' && (
        <div className="space-y-3">
          <FirePiping3DViewer
            ref={viewerRef}
            selectedComponentId={selectedComponentId}
            onSelectComponent={(c) => setSelectedComponentId(c?.id ?? null)}
          />

          {/* Quick Component Strip below 3D viewport */}
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Acceso rápido a componentes (toque para resaltar en 3D):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {FIRE_PIPING_COMPONENTS.map((comp) => {
                const isSel = selectedComponentId === comp.id;
                return (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => setSelectedComponentId(isSel ? null : comp.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                      isSel
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <span>{comp.tag}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2 — 2D Technical Blueprints (4 SVG Sheets) */}
      {activeTab === '2d' && <FirePiping2DBlueprints />}

      {/* TAB 3 — Complete Technical Specifications & BOM */}
      {activeTab === 'bom' && (
        <div className="space-y-3">
          {/* Filters */}
          <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por tag, marca (ANACO, V-86), material..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pr-3 pl-9 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as ComponentCategory | 'todas')
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="todas">Todas las categorías</option>
                {(Object.keys(CATEGORY_LABELS) as ComponentCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                {filteredComponents.length} ítems
              </span>
            </div>
          </div>

          {/* BOM Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-[980px] w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2.5 py-2.5 text-center font-bold">#</th>
                  <th className="px-2.5 py-2.5 font-bold">Tag</th>
                  <th className="px-2.5 py-2.5 font-bold">Componente / Función</th>
                  <th className="px-2.5 py-2.5 font-bold">Ø / Dim. Ref.</th>
                  <th className="px-2.5 py-2.5 font-bold">Material / Marca visible</th>
                  <th className="px-2.5 py-2.5 font-bold">Condición observada y Acción</th>
                  <th className="px-2.5 py-2.5 text-center font-bold">Prioridad</th>
                  <th className="px-2.5 py-2.5 text-center font-bold">3D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredComponents.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-2.5 py-2.5 text-center font-bold text-slate-700">
                      {c.callout}
                    </td>
                    <td className="px-2.5 py-2.5 font-extrabold text-slate-900 whitespace-nowrap">
                      {c.tag}
                    </td>
                    <td className="px-2.5 py-2.5">
                      <p className="font-bold text-slate-900">{c.name}</p>
                      <p className="text-[11px] text-slate-600">{c.functionDesc}</p>
                    </td>
                    <td className="px-2.5 py-2.5 text-[11px] text-slate-800 whitespace-nowrap">
                      <p className="font-semibold">{c.nominalSizeRef}</p>
                      <p className="text-slate-500">{c.ratingRef}</p>
                    </td>
                    <td className="px-2.5 py-2.5 text-[11px] text-slate-800">
                      <p className="font-semibold">{c.brandOrStamp}</p>
                      <p className="text-slate-600">{c.material}</p>
                      <p className="text-[10px] font-semibold text-slate-500">{c.normRef}</p>
                    </td>
                    <td className="px-2.5 py-2.5 text-[11px] text-slate-700">
                      <p>{c.observedCondition}</p>
                      <p className="mt-1 font-semibold text-red-700">
                        Acción: {c.recommendedAction}
                      </p>
                    </td>
                    <td className="px-2.5 py-2.5 text-center">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${SEVERITY_META[c.severity].badgeClass}`}
                      >
                        {SEVERITY_META[c.severity].label}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleInspectIn3D(c)}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800 hover:bg-slate-900 hover:text-white"
                      >
                        Ver
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Applicable Norms Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-2 text-xs font-extrabold tracking-wide text-slate-900 uppercase">
              Normas y Referencias de Ingeniería Aplicables
            </h3>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {FIRE_PIPING_SYSTEM_META.applicableNorms.map((norm) => (
                <div
                  key={norm}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
                >
                  {norm}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4 — Reference Field Photos (6) */}
      {activeTab === 'fotos' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FIELD_PHOTOS_T2301.map((photo) => (
            <div
              key={photo.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <button
                type="button"
                onClick={() =>
                  setZoomPhotoSrc({
                    src: photo.src,
                    title: photo.title,
                    notes: photo.notes,
                  })
                }
                className="block w-full overflow-hidden bg-slate-100"
              >
                <img
                  src={photo.src}
                  alt={photo.title}
                  loading="lazy"
                  className="h-52 w-full object-cover transition-transform duration-200 hover:scale-105"
                />
              </button>
              <div className="p-3">
                <p className="text-[10px] font-bold tracking-wider text-red-700 uppercase">
                  {photo.angle}
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-900">{photo.title}</p>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">{photo.notes}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Photo Lightbox Modal */}
      {zoomPhotoSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setZoomPhotoSrc(null)}
        >
          <div
            className="relative max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
              <p className="text-sm font-bold text-slate-900">{zoomPhotoSrc.title}</p>
              <button
                type="button"
                onClick={() => setZoomPhotoSrc(null)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-slate-900 p-2">
              <img
                src={zoomPhotoSrc.src}
                alt={zoomPhotoSrc.title}
                className="max-h-[72vh] w-auto object-contain"
              />
            </div>
            <p className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
              {zoomPhotoSrc.notes}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
