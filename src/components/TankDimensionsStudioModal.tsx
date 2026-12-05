import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Columns2,
  Download,
  FileText,
  Ruler,
  Table2,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../data/activitiesData';
import { DesignerCredit } from './DesignerCredit';
import { OfficialLogo } from './OfficialLogo';
import { TankThreeDViewer } from './TankThreeDViewer';
import { TankTwoDBlueprint } from './TankTwoDBlueprint';

interface TankDimensionsStudioModalProps {
  isOpen: boolean;
  initialTank?: TankId;
  onOpenPdfDoc?: () => void;
  onClose: () => void;
}

type StudioViewMode = 'split' | '3d' | '2d' | 'table';

export function TankDimensionsStudioModal({
  isOpen,
  initialTank,
  onOpenPdfDoc,
  onClose,
}: TankDimensionsStudioModalProps) {
  const [selectedTankId, setSelectedTankId] = useState<TankId>(
    initialTank ?? INSTITUTIONAL_META.tanques[0]
  );
  const [viewMode, setViewMode] = useState<StudioViewMode>('split');
  const [sharedFillPct, setSharedFillPct] = useState<number>(68);

  useEffect(() => {
    if (isOpen && initialTank) {
      setSelectedTankId(initialTank);
    }
  }, [isOpen, initialTank]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const allTanks = useMemo(
    () => INSTITUTIONAL_META.tanques.map((id) => TANK_INFO[id]),
    []
  );

  const totals = useMemo(() => {
    return allTanks.reduce(
      (acc, t) => ({
        m3: acc.m3 + t.volumeM3,
        liters: acc.liters + t.volumeLiters,
        barrels: acc.barrels + t.volumeBarrels,
      }),
      { m3: 0, liters: 0, barrels: 0 }
    );
  }, [allTanks]);

  if (!isOpen) return null;

  const activeTank = TANK_INFO[selectedTankId] ?? TANK_INFO[INSTITUTIONAL_META.tanques[0]];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dimensiones, Capacidades y Planos 3D / 2D — Tanques Planta Guatire"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[94vh] w-full max-w-[1400px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Studio Header */}
        <header className="flex flex-col gap-2 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <OfficialLogo className="hidden h-8 w-auto sm:block" frameClassName="px-1.5 py-0.5" />
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-600/20 text-sky-300 ring-1 ring-sky-400/30">
              <Box className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold sm:text-base">
                Dimensiones, Capacidades y Planos 3D / 2D — Tanques Planta Guatire
              </h2>
              <p className="truncate text-[11px] text-slate-300">
                Planta de Distribución y Llenado Guatire, Edo. Miranda · 8 Tanques (T 23-01 a T 23-08) · Modelo CAD 3D y Plano Ortogonal 2D
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {onOpenPdfDoc && (
              <button
                type="button"
                onClick={onOpenPdfDoc}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-sky-400/40 bg-sky-600/25 px-3 py-1.5 text-xs font-semibold text-sky-100 transition-colors hover:bg-sky-600/40"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Ver PDF Oficial</span>
              </button>
            )}

            <a
              href={INSTITUTIONAL_META.pdfMedidasTanquesPath}
              download="MEDIDAS_TANQUES_PLANTA_GUATIRE.pdf"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Descargar PDF</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar visor 3D y 2D de tanques"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-200 transition-colors hover:bg-rose-600 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Tank Selector & View Mode Bar */}
        <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Tank Strip (8 Tanks) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {allTanks.map((t) => {
              const active = t.id === selectedTankId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTankId(t.id)}
                  className={`flex min-h-[36px] flex-col items-start justify-center rounded-md border px-2.5 py-1 text-left transition-colors ${
                    active
                      ? 'border-sky-600 bg-sky-700 text-white shadow-sm'
                      : 'border-slate-300 bg-white text-slate-800 hover:border-sky-400 hover:bg-sky-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <span className="font-mono">{t.displayCode}</span>
                    <span
                      className={`text-[10px] font-semibold ${
                        active ? 'text-sky-100' : 'text-slate-500'
                      }`}
                    >
                      {t.roofType}
                    </span>
                  </div>
                  <div
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-sky-100' : 'text-slate-600'
                    }`}
                  >
                    Ø {t.diameterM}m · {Math.round(t.volumeBarrels).toLocaleString('es-VE')} Bbl
                  </div>
                </button>
              );
            })}
          </div>

          {/* View Mode Switcher */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'split', label: '3D + 2D Completo', icon: Columns2 },
                { id: '3d', label: 'Modelo 3D', icon: Box },
                { id: '2d', label: 'Plano 2D', icon: Ruler },
                { id: 'table', label: 'Tabla PDF (8 Tanques)', icon: Table2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Workspace Content */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-100/70 p-3 sm:p-5">
          <div className="space-y-4">
            {/* Selected Tank Quick Dimension & Capacity Strip */}
            <section className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white text-xs sm:grid-cols-4 lg:grid-cols-8 lg:divide-y-0 tabular-nums">
              <div className="px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Tanque / Techo</div>
                <div className="mt-0.5 font-mono font-bold text-slate-900">
                  {activeTank.displayCode} · {activeTank.roofType}
                </div>
              </div>
              <div className="px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Combustible</div>
                <div className="mt-0.5 font-bold text-amber-800">{activeTank.fuelType}</div>
              </div>
              <div className="px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Diámetro (m)</div>
                <div className="mt-0.5 font-mono font-bold text-sky-800">
                  {activeTank.diameterM} m
                </div>
              </div>
              <div className="px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Radio (m)</div>
                <div className="mt-0.5 font-mono font-bold text-amber-700">
                  {activeTank.radiusM} m
                </div>
              </div>
              <div className="px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Altura (m)</div>
                <div className="mt-0.5 font-mono font-bold text-emerald-700">
                  {activeTank.heightM} m
                </div>
              </div>
              <div className="px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Volumen m³</div>
                <div className="mt-0.5 font-mono font-bold text-slate-900">
                  {activeTank.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 5 })} m³
                </div>
              </div>
              <div className="px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Volumen Litros</div>
                <div className="mt-0.5 font-mono font-bold text-slate-900">
                  {activeTank.volumeLiters.toLocaleString('es-VE', { maximumFractionDigits: 4 })} L
                </div>
              </div>
              <div className="px-3.5 py-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">Volumen Barriles</div>
                <div className="mt-0.5 font-mono font-bold text-emerald-800">
                  {activeTank.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 5 })} Bbl
                </div>
              </div>
            </section>

            {/* Primary Visualizers */}
            {viewMode === 'split' && (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <TankThreeDViewer tank={activeTank} className="h-[430px] sm:h-[510px]" />
                <TankTwoDBlueprint
                  tank={activeTank}
                  fillPct={sharedFillPct}
                  onChangeFillPct={setSharedFillPct}
                />
              </div>
            )}

            {viewMode === '3d' && (
              <TankThreeDViewer tank={activeTank} className="h-[500px] sm:h-[620px]" />
            )}

            {viewMode === '2d' && (
              <TankTwoDBlueprint
                tank={activeTank}
                fillPct={sharedFillPct}
                onChangeFillPct={setSharedFillPct}
              />
            )}

            {/* Complete Official PDF Table (Always visible in 'table' and below 'split' for full verification) */}
            {(viewMode === 'split' || viewMode === 'table') && (
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-col gap-1 border-b border-slate-200 bg-sky-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 sm:text-sm">
                      TANQUES PLANTA DE DISTRIBUCIÓN Y LLENADO GUATIRE, ESTADO MIRANDA
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      Datos exactos del documento oficial PDF · Haga clic en cualquier fila para inspeccionar su modelo 3D y plano 2D
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-sky-800 tabular-nums">
                    Total Capacidad: {totals.barrels.toLocaleString('es-VE', { maximumFractionDigits: 2 })} Bbl
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] border-collapse text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        <th className="px-3.5 py-2.5">Tanques</th>
                        <th className="px-3.5 py-2.5">Tipo de Techo</th>
                        <th className="px-3.5 py-2.5">Combustible</th>
                        <th className="px-3.5 py-2.5 text-right">Diámetro (m)</th>
                        <th className="px-3.5 py-2.5 text-right">Radio (m)</th>
                        <th className="px-3.5 py-2.5 text-right">Altura (m)</th>
                        <th className="px-3.5 py-2.5 text-right">Volumen m³</th>
                        <th className="px-3.5 py-2.5 text-right">Volumen Litros</th>
                        <th className="px-3.5 py-2.5 text-right">Volumen Barriles</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {allTanks.map((t) => {
                        const isSelected = t.id === selectedTankId;
                        return (
                          <tr
                            key={t.id}
                            onClick={() => {
                              setSelectedTankId(t.id);
                              if (viewMode === 'table') setViewMode('split');
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-sky-50 font-semibold ring-1 ring-inset ring-sky-300'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="whitespace-nowrap px-3.5 py-2.5 font-mono font-bold text-sky-800">
                              {t.displayCode}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 uppercase text-slate-800">
                              {t.roofType}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 uppercase text-slate-800">
                              {t.fuelType}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.diameterM.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.radiusM.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.heightM.toLocaleString('es-VE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 7 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-900">
                              {t.volumeLiters.toLocaleString('es-VE', { maximumFractionDigits: 4 })}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-bold text-emerald-800">
                              {t.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 5 })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-900 font-bold text-white">
                        <td colSpan={6} className="px-3.5 py-2.5 text-right uppercase tracking-wider text-[11px]">
                          Totales Consolidados Planta Guatire (8 Tanques)
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-sky-300">
                          {totals.m3.toLocaleString('es-VE', { maximumFractionDigits: 5 })} m³
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-slate-200">
                          {totals.liters.toLocaleString('es-VE', { maximumFractionDigits: 2 })} L
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono text-emerald-300">
                          {totals.barrels.toLocaleString('es-VE', { maximumFractionDigits: 5 })} Bbl
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Footer Credit */}
        <footer className="border-t border-slate-200 bg-white px-4 py-2">
          <DesignerCredit />
        </footer>
      </div>
    </div>
  );
}
