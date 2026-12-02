import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Play, RotateCcw, X } from 'lucide-react';
import {
  INSTITUTIONAL_META,
  addDaysToYmd,
  getCampaignEndDate,
  getTankWindowsForStart,
} from '../data/activitiesData';
import { DesignerCredit } from './DesignerCredit';

export interface ProgramStartState {
  isStarted: boolean;
  startDate: string; // YYYY-MM-DD
  startedAt: string | null; // ISO timestamp
}

interface ProgramStartModalProps {
  isOpen: boolean;
  programState: ProgramStartState;
  totalOrdersCount: number;
  totalHhCount: number;
  onConfirmStart: (startDate: string, resetAllToZero: boolean) => void;
  onResetToBaseline: () => void;
  onClose: () => void;
}

export function getTodayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ProgramStartModal({
  isOpen,
  programState,
  totalOrdersCount,
  totalHhCount,
  onConfirmStart,
  onResetToBaseline,
  onClose,
}: ProgramStartModalProps) {
  const todayYmd = getTodayLocalYmd();
  const [selectedDate, setSelectedDate] = useState<string>(
    programState.isStarted ? programState.startDate : todayYmd
  );
  const [resetOnUpdate, setResetOnUpdate] = useState<boolean>(false);

  const handlePickDate = (nextDate: string) => {
    setSelectedDate(nextDate);
    if (programState.isStarted && nextDate !== programState.startDate) {
      setResetOnUpdate(true);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSelectedDate(programState.isStarted ? programState.startDate : getTodayLocalYmd());
    setResetOnUpdate(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, programState.isStarted, programState.startDate, onClose]);

  const preview = useMemo(() => {
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)
      ? selectedDate
      : INSTITUTIONAL_META.inicioCampana;
    const tankWindows = getTankWindowsForStart(validDate);
    const campaignEnd = getCampaignEndDate(validDate);
    const cbmStart = addDaysToYmd(validDate, INSTITUTIONAL_META.totalCampanaDias - 8);
    return {
      validDate,
      tankWindows,
      campaignEnd,
      cbmStart,
    };
  }, [selectedDate]);

  if (!isOpen) return null;

  return (
    <div
      className="sgm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Inicio del Programa y Planificación del Sistema"
      onClick={onClose}
    >
      <div
        className="sgm-modal-panel max-w-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sgm-modal-header-light bg-slate-50">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Play className="h-4 w-4 shrink-0 text-emerald-700" />
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                {programState.isStarted
                  ? 'Reprogramar Inicio del Programa de Mantenimiento'
                  : 'Iniciar Programa de Mantenimiento Mayor'}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Al activar la programación desde el Día 1, todo el sistema ({totalOrdersCount} OT ·{' '}
              {totalHhCount.toLocaleString('es-VE')} HH), ventanas Fast-Tracking, Gantt y conteos
              interrelacionados inician sincronizados desde 0 en la fecha seleccionada.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de inicio de programa"
            className="sgm-close-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <label
              htmlFor="program-start-date-input"
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700"
            >
              <CalendarDays className="h-3.5 w-3.5 text-sky-700" />
              Fecha de Inicio del Programa (Día 1)
            </label>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <input
                id="program-start-date-input"
                type="date"
                value={selectedDate}
                onChange={(e) => handlePickDate(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
              />

              <button
                type="button"
                onClick={() => handlePickDate(todayYmd)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedDate === todayYmd
                    ? 'border-sky-700 bg-sky-50 text-sky-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-sky-600'
                }`}
              >
                Hoy ({todayYmd})
              </button>

              <button
                type="button"
                onClick={() => handlePickDate(INSTITUTIONAL_META.inicioCampana)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedDate === INSTITUTIONAL_META.inicioCampana
                    ? 'border-sky-700 bg-sky-50 text-sky-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-sky-600'
                }`}
              >
                Base Original ({INSTITUTIONAL_META.inicioCampana})
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200">
            <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              Proyección Prevista de Planificación para Todo el Sistema
            </div>
            <div className="divide-y divide-slate-200 text-xs">
              {INSTITUTIONAL_META.tanques.map((tId, idx) => {
                const win = preview.tankWindows[tId];
                return (
                  <div
                    key={tId}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">{win.displayCode}</span>
                      <span className="ml-2 text-slate-600">
                        {win.desfaseDias === 0
                          ? `Frente 1 (${win.fuelType} · ${win.roofType} · Base 55d)`
                          : `Frente ${idx + 1} (${win.fuelType} · ${win.roofType} · +${win.desfaseDias}d)`}
                      </span>
                    </div>
                    <div className="font-mono font-semibold text-sky-700 tabular-nums">
                      {win.ventanaInicio} → {win.ventanaFin}
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/50 px-3.5 py-2.5">
                <div>
                  <span className="font-bold text-slate-900">Rutinas CBM y Cierre Total</span>
                  <span className="ml-2 text-slate-600">
                    (Días {INSTITUTIONAL_META.totalCampanaDias - 7}–{INSTITUTIONAL_META.totalCampanaDias}{' '}
                    del Programa)
                  </span>
                </div>
                <div className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {preview.cbmStart} → {preview.campaignEnd}
                </div>
              </div>
            </div>
          </div>

          {programState.isStarted ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
              <input
                type="checkbox"
                checked={resetOnUpdate}
                onChange={(e) => setResetOnUpdate(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-amber-400 text-emerald-700 focus:ring-emerald-600"
              />
              <span>
                <strong>
                  Reiniciar todos los registros, conteos y el botón &ldquo;Empezar Actividades&rdquo; a 0
                </strong>{' '}
                (avance OT 0%, secuencia guiada en EDT 1.1, firmas I–IV, bitácoras, consumibles, SIAHO,
                procura, KPIs, SCADA y testigos) al ajustar esta fecha de inicio.
              </span>
            </label>
          ) : (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
              <strong>Inicio Limpio Interrelacionado (0):</strong> Al pulsar el botón de inicio, todos
              los módulos arrancan en <strong>0</strong> (0% avance OT, 0/4 firmas, 0 consumos en
              bitácora, 0 eventos SIAHO, 0 procura, 0 HH reales, 0 alarmas SCADA y 0 testigos) a
              partir del <strong>Día 1 ({preview.validDate})</strong>.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          {programState.isStarted ? (
            <button
              type="button"
              onClick={() => {
                onResetToBaseline();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restablecer Todo en 0
            </button>
          ) : (
            <span className="text-[11px] font-medium text-slate-600">
              Todos los conteos y módulos iniciarán sincronizados en 0.
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirmStart(preview.validDate, programState.isStarted ? resetOnUpdate : true);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {programState.isStarted
                ? resetOnUpdate
                  ? 'Reprogramar e Iniciar en 0'
                  : 'Actualizar Fecha de Inicio'
                : 'Iniciar Programación (Desde 0)'}
            </button>
          </div>
        </div>
        <DesignerCredit />
      </div>
    </div>
  );
}
