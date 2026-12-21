import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileDown, Printer, X } from 'lucide-react';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  INSTITUTIONAL_META,
  Modality,
  PHASE_GROUPS,
  PhaseId,
  TankId,
  WORK_ORDERS,
  WorkOrder,
} from '../data/activitiesData';
import {
  FieldStateMap,
  OrderStatus,
  getOrderProgress,
  getOrderStatus,
} from '../types/fieldState';
import { DevicePrintModal } from './DevicePrintModal';
import { DesignerCredit } from './DesignerCredit';
import { OfficialLogo } from './OfficialLogo';
import {
  generateStatusReportPdfBlob,
  generateStatusReportPrintHtml,
  isMobileOrEmbeddedDevice,
  tryNativeWindowPrint,
} from '../utils/mobilePrint';

export interface ReportFilterContext {
  granularity: '28' | '84';
  tankFilter: 'Todos' | TankId;
  phaseFilter: 'Todas' | PhaseId;
  modalityFilter: 'Todas' | Modality;
  searchQuery: string;
}

interface ExportReportContentProps {
  filters: ReportFilterContext;
  fieldStateMap: FieldStateMap;
  includeNotes: boolean;
  archetypes?: ActivityArchetype[];
  workOrders?: WorkOrder[];
}

function shortStatusLabel(status: OrderStatus): string {
  if (status === 'Completada') return 'Completada';
  if (status === 'En Ejecución') return 'En Ejecución';
  return 'Programada';
}

function compactTankStatusLabel(status: OrderStatus): string {
  if (status === 'Completada') return 'Comp.';
  if (status === 'En Ejecución') return 'Ejec.';
  return 'Prog.';
}

export function ExportReportContent({
  filters,
  fieldStateMap,
  includeNotes,
  archetypes = ACTIVITY_ARCHETYPES,
  workOrders = WORK_ORDERS,
}: ExportReportContentProps) {
  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const visiblePhases = useMemo(() => {
    if (filters.phaseFilter === 'Todas') return PHASE_GROUPS;
    return PHASE_GROUPS.filter((p) => p.id === filters.phaseFilter);
  }, [filters.phaseFilter]);

  const filteredArchetypes = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return archetypes.filter((arch) => {
      if (filters.phaseFilter !== 'Todas' && arch.phaseId !== filters.phaseFilter) return false;
      if (filters.modalityFilter !== 'Todas' && arch.modality !== filters.modalityFilter) return false;
      if (!q) return true;
      return (
        arch.code.toLowerCase().includes(q) ||
        arch.edt.toLowerCase().includes(q) ||
        arch.name.toLowerCase().includes(q) ||
        arch.shortName.toLowerCase().includes(q) ||
        arch.norma.toLowerCase().includes(q) ||
        arch.formatoNormativo.toLowerCase().includes(q) ||
        arch.permitType.toLowerCase().includes(q) ||
        (arch.mmSystemGroup ?? '').toLowerCase().includes(q) ||
        (arch.mmSopSection ?? '').toLowerCase().includes(q) ||
        (arch.mmProgramCodes ?? []).some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [archetypes, filters]);

  const filteredWorkOrders = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return workOrders.filter((wo) => {
      if (filters.tankFilter !== 'Todos' && wo.tank !== filters.tankFilter) return false;
      if (filters.phaseFilter !== 'Todas' && wo.phaseId !== filters.phaseFilter) return false;
      if (filters.modalityFilter !== 'Todas' && wo.modality !== filters.modalityFilter) return false;
      if (!q) return true;
      return (
        wo.otCode.toLowerCase().includes(q) ||
        wo.edt.toLowerCase().includes(q) ||
        wo.name.toLowerCase().includes(q) ||
        wo.norma.toLowerCase().includes(q) ||
        wo.permisoSiaho.toLowerCase().includes(q) ||
        wo.tank.toLowerCase().includes(q) ||
        (wo.mmSystemGroup ?? '').toLowerCase().includes(q) ||
        (wo.mmSopSection ?? '').toLowerCase().includes(q) ||
        (wo.mmProgramCodes ?? []).some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [workOrders, filters]);

  // Compute summary stats over filtered Work Orders (always grounded in real OT scope)
  const summaryStats = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let scheduled = 0;
    let totalHh = 0;

    filteredWorkOrders.forEach((wo) => {
      totalHh += wo.hh;
      const st = getOrderStatus(fieldStateMap[wo.otCode]);
      if (st === 'Completada') completed += 1;
      else if (st === 'En Ejecución') inProgress += 1;
      else scheduled += 1;
    });

    return {
      otCount: filteredWorkOrders.length,
      archetypeCount: filteredArchetypes.length,
      completed,
      inProgress,
      scheduled,
      totalHh,
    };
  }, [filteredWorkOrders, filteredArchetypes, fieldStateMap]);

  const isSingleTankMode = filters.tankFilter !== 'Todos';
  const showDetailedOtTable = filters.granularity === '84' || isSingleTankMode;

  const generatedTimestamp = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}`;
  }, []);

  const activePhaseLabel =
    filters.phaseFilter === 'Todas'
      ? 'Todas (Fases I–VI y Rutinas)'
      : PHASE_GROUPS.find((p) => p.id === filters.phaseFilter)?.roman ?? filters.phaseFilter;

  return (
    <div className="min-w-0 w-full bg-white text-slate-900">
      {/* Institutional Print Header */}
      <div className="border-b-2 border-slate-900 pb-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <OfficialLogo className="h-10 w-auto" frameClassName="px-1.5 py-1" heightPx={38} />
            <div className="min-w-0 flex-1">
              <div className="break-words text-[10px] font-bold uppercase tracking-wider text-sky-800">
                {INSTITUTIONAL_META.empresa} · {INSTITUTIONAL_META.sistema}
              </div>
              <h1 className="mt-0.5 break-words text-sm font-bold leading-snug text-slate-900 sm:text-base">
                REPORTE SIMPLIFICADO DE ESTADO ACTUAL DE ACTIVIDADES — T-23-01 a T-23-08 (GUATIRE)
              </h1>
              <p className="mt-0.5 break-words text-[11px] text-slate-600">
                Normativa Rectora: {INSTITUTIONAL_META.normativaRectora} · Documento Maestro:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {INSTITUTIONAL_META.documentoMaster}
                </span>
              </p>
            </div>
          </div>
          <div className="shrink-0 text-left text-[11px] text-slate-700 tabular-nums sm:text-right">
            <div>
              <span className="text-slate-500">Ing. Residente:</span>{' '}
              <span className="font-bold text-slate-900">{INSTITUTIONAL_META.residente}</span>
            </div>
            <div>
              <span className="text-slate-500">Planificadora Principal:</span>{' '}
              <span className="font-bold text-slate-900">{INSTITUTIONAL_META.planificador}</span>
            </div>
            <div>
              <span className="text-slate-500">Emisión Reporte:</span>{' '}
              <span className="font-mono font-semibold text-slate-900">{generatedTimestamp}</span>
            </div>
            <div>
              <span className="text-slate-500">Sello Control:</span>{' '}
              <span className="font-mono font-semibold text-slate-900">
                {INSTITUTIONAL_META.selloCodigo}
              </span>
            </div>
          </div>
        </div>

        {/* Active Scope / Filters Strip */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 pt-2 text-[11px] text-slate-700">
          <span>
            <strong className="text-slate-900">Vista:</strong>{' '}
            {showDetailedOtTable
              ? `Detalle por Orden de Trabajo (${summaryStats.otCount} OT)`
              : `Resumen Macro (${summaryStats.archetypeCount} Actividades Maestras)`}
          </span>
          <span>
            <strong className="text-slate-900">Tanque:</strong>{' '}
            {filters.tankFilter === 'Todos'
              ? `Todos (${INSTITUTIONAL_META.tanques.join(', ')})`
              : filters.tankFilter}
          </span>
          <span>
            <strong className="text-slate-900">Fase:</strong> {activePhaseLabel}
          </span>
          <span>
            <strong className="text-slate-900">Modalidad:</strong> {filters.modalityFilter}
          </span>
          {filters.searchQuery.trim() && (
            <span>
              <strong className="text-slate-900">Filtro Texto:</strong> &ldquo;
              {filters.searchQuery.trim()}&rdquo;
            </span>
          )}
        </div>
      </div>

      {/* Compact Summary Strip */}
      <div className="my-3 grid grid-cols-2 gap-px border border-slate-300 bg-slate-300 text-xs tabular-nums sm:grid-cols-3 md:grid-cols-5 print:grid-cols-5 print-avoid-break">
        <div className="min-w-0 bg-slate-50 px-3 py-2">
          <div className="truncate text-[10px] font-bold uppercase text-slate-500">
            Órdenes en Alcance
          </div>
          <div className="font-mono text-sm font-bold text-slate-900">{summaryStats.otCount} OT</div>
        </div>
        <div className="min-w-0 bg-slate-50 px-3 py-2">
          <div className="truncate text-[10px] font-bold uppercase text-slate-500">
            Carga Total HH
          </div>
          <div className="font-mono text-sm font-bold text-slate-900">
            {summaryStats.totalHh.toLocaleString('es-VE')} HH
          </div>
        </div>
        <div className="min-w-0 bg-slate-50 px-3 py-2">
          <div className="truncate text-[10px] font-bold uppercase text-emerald-700">
            Completadas
          </div>
          <div className="font-mono text-sm font-bold text-emerald-800">
            {summaryStats.completed} OT
          </div>
        </div>
        <div className="min-w-0 bg-slate-50 px-3 py-2">
          <div className="truncate text-[10px] font-bold uppercase text-sky-700">
            En Ejecución
          </div>
          <div className="font-mono text-sm font-bold text-sky-800">
            {summaryStats.inProgress} OT
          </div>
        </div>
        <div className="col-span-2 min-w-0 bg-slate-50 px-3 py-2 sm:col-span-1">
          <div className="truncate text-[10px] font-bold uppercase text-slate-500">
            Programadas
          </div>
          <div className="font-mono text-sm font-bold text-slate-700">
            {summaryStats.scheduled} OT
          </div>
        </div>
      </div>

      {/* Mode A: Simplified Activity Macro Table across all 8 Guatire Tanks */}
      {!showDetailedOtTable && (
        <div className="w-full overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[920px] border-collapse border border-slate-300 text-left text-[10px] print:min-w-0 print:table-fixed print:text-[7.5px]">
            <colgroup>
              <col className="w-[8%]" />
              <col className="w-[15%]" />
              <col className="w-[10%]" />
              <col className="w-[7%]" />
              <col className="w-[10%]" />
              {INSTITUTIONAL_META.tanques.map((tId) => (
                <col key={tId} className="w-[6.25%]" />
              ))}
            </colgroup>
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-[9px] font-bold uppercase tracking-wider text-slate-700 print:text-[7px]">
              <th className="border-r border-slate-300 px-1.5 py-2 print:px-1 print:py-1">Cód. / EDT</th>
              <th className="border-r border-slate-300 px-1.5 py-2 print:px-1 print:py-1">Actividad Normativa</th>
              <th className="border-r border-slate-300 px-1.5 py-2 print:px-1 print:py-1">Modalidad / Norma</th>
              <th className="border-r border-slate-300 px-1.5 py-2 text-right print:px-1 print:py-1">Días · HH</th>
              <th className="border-r border-slate-300 px-1.5 py-2 print:px-1 print:py-1">Permiso SIAHO</th>
              {INSTITUTIONAL_META.tanques.map((tId, tIdx) => (
                <th
                  key={tId}
                  className={`px-1 py-2 text-center print:px-0.5 print:py-1 ${
                    tIdx < INSTITUTIONAL_META.tanques.length - 1 ? 'border-r border-slate-300' : ''
                  }`}
                >
                  {tId}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visiblePhases.map((phase) => {
              const items = filteredArchetypes.filter((a) => a.phaseId === phase.id);
              if (items.length === 0) return null;
              const totalCols = 5 + INSTITUTIONAL_META.tanques.length;

              return (
                <Fragment key={phase.id}>
                  <tr className="border-y border-slate-300 bg-slate-100/90 font-bold text-slate-900">
                    <td colSpan={totalCols} className="px-2 py-1.5 text-[9.5px] uppercase tracking-wide print:text-[7.5px]">
                      {phase.isRoutine ? 'RUTINAS EN SERVICIO / CBM' : `EDT ${phase.edt}`} ·{' '}
                      {phase.roman}: {phase.title} ({phase.norma})
                    </td>
                  </tr>
                  {items.map((arch) => {
                    const tankCells = INSTITUTIONAL_META.tanques.map((tId) => {
                      const wo = workOrders.find(
                        (w) => w.archetypeCode === arch.code && w.tank === tId
                      );
                      const state = wo ? fieldStateMap[wo.otCode] : undefined;
                      const st = getOrderStatus(state);
                      const prog = getOrderProgress(arch, state);
                      return { tId, wo, st, prog, notes: state?.notes?.trim() ?? '' };
                    });

                    const notesWithText = includeNotes
                      ? tankCells.filter((c) => c.notes.length > 0)
                      : [];

                    return (
                      <Fragment key={arch.code}>
                        <tr className="border-b border-slate-200 print-avoid-break">
                          <td className="border-r border-slate-200 px-1.5 py-1 font-mono font-bold text-slate-900 tabular-nums break-words print:px-1 print:py-0.5">
                            {arch.code} · {arch.edt}
                          </td>
                          <td className="border-r border-slate-200 px-1.5 py-1 font-medium text-slate-900 break-words print:px-1 print:py-0.5">
                            {arch.shortName}
                          </td>
                          <td className="border-r border-slate-200 px-1.5 py-1 text-slate-700 break-words print:px-1 print:py-0.5">
                            <span className="font-semibold">{arch.modality}</span> · {arch.norma}
                          </td>
                          <td className="whitespace-nowrap border-r border-slate-200 px-1.5 py-1 text-right font-mono tabular-nums print:whitespace-normal print:px-1 print:py-0.5">
                            {arch.days}d · {arch.hh} HH
                          </td>
                          <td className="border-r border-slate-200 px-1.5 py-1 text-slate-700 break-words print:px-1 print:py-0.5">
                            {arch.permitType}
                          </td>
                          {tankCells.map((cell, idx) => (
                            <td
                              key={cell.tId}
                              className={`whitespace-nowrap px-1 py-1 text-center font-mono text-[9px] tabular-nums print:whitespace-normal print:px-0.5 print:py-0.5 print:text-[7px] ${
                                idx < tankCells.length - 1 ? 'border-r border-slate-200' : ''
                              } ${
                                cell.st === 'Completada'
                                  ? 'font-bold text-emerald-800'
                                  : cell.st === 'En Ejecución'
                                    ? 'font-bold text-sky-800'
                                    : 'text-slate-600'
                              }`}
                            >
                              <div>{compactTankStatusLabel(cell.st)}</div>
                              <div className="text-[8px] text-slate-500 print:text-[6.5px]">
                                {cell.prog.checked}/{cell.prog.total}·{cell.prog.signatures}/4F
                              </div>
                            </td>
                          ))}
                        </tr>
                        {notesWithText.length > 0 && (
                          <tr className="border-b border-slate-200 bg-slate-50/70 text-[9.5px] text-slate-700">
                            <td colSpan={totalCols} className="px-3 py-1">
                              <strong className="text-slate-900">Bitácora:</strong>{' '}
                              {notesWithText
                                .map((c) => `${c.tId}: ${c.notes}`)
                                .join(' | ')}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </Fragment>
              );
            })}
          </tbody>
          </table>
        </div>
      )}

      {/* Mode B: Simplified Detailed OT Table (Single tank selected or 84-OT mode) */}
      {showDetailedOtTable && (
        <div className="w-full overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[760px] border-collapse border border-slate-300 text-left text-[11px] print:min-w-0 print:table-fixed print:text-[8.5px]">
            <colgroup>
              <col className="w-[11%]" />
              <col className="w-[7%]" />
              <col className="w-[6%]" />
              <col className="w-[21%]" />
              <col className="w-[15%]" />
              <col className="w-[5%]" />
              <col className="w-[13%]" />
              <col className="w-[7%]" />
              <col className="w-[6%]" />
              <col className="w-[9%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-700 print:text-[8px]">
              <th className="border-r border-slate-300 px-2 py-2 print:px-1 print:py-1">Código OT</th>
              <th className="border-r border-slate-300 px-2 py-2 print:px-1 print:py-1">Tanque</th>
              <th className="border-r border-slate-300 px-2 py-2 print:px-1 print:py-1">EDT</th>
              <th className="border-r border-slate-300 px-2 py-2 print:px-1 print:py-1">Actividad</th>
              <th className="border-r border-slate-300 px-2 py-2 print:px-1 print:py-1">Ventana</th>
              <th className="border-r border-slate-300 px-2 py-2 text-right print:px-1 print:py-1">HH</th>
              <th className="border-r border-slate-300 px-2 py-2 print:px-1 print:py-1">Permiso SIAHO</th>
              <th className="border-r border-slate-300 px-2 py-2 text-center print:px-1 print:py-1">Pasos</th>
              <th className="border-r border-slate-300 px-2 py-2 text-center print:px-1 print:py-1">Firmas</th>
              <th className="px-2 py-2 print:px-1 print:py-1">Estado</th>
            </tr>
          </thead>
          <tbody>
            {visiblePhases.map((phase) => {
              const items = filteredWorkOrders.filter((w) => w.phaseId === phase.id);
              if (items.length === 0) return null;

              return (
                <Fragment key={phase.id}>
                  <tr className="border-y border-slate-300 bg-slate-100/90 font-bold text-slate-900">
                    <td colSpan={10} className="px-2.5 py-1.5 text-[10px] uppercase tracking-wide">
                      {phase.isRoutine ? 'RUTINAS EN SERVICIO / CBM' : `EDT ${phase.edt}`} ·{' '}
                      {phase.roman}: {phase.title}
                    </td>
                  </tr>
                  {items.map((wo: WorkOrder) => {
                    const arch = archetypeByCode.get(wo.archetypeCode);
                    const state = fieldStateMap[wo.otCode];
                    const st = getOrderStatus(state);
                    const prog = arch
                      ? getOrderProgress(arch, state)
                      : { checked: 0, total: 0, signatures: 0 };
                    const noteText = includeNotes ? state?.notes?.trim() ?? '' : '';

                    return (
                      <Fragment key={wo.otCode}>
                        <tr className="border-b border-slate-200 print-avoid-break">
                          <td className="whitespace-nowrap border-r border-slate-200 px-2 py-1.5 font-mono font-bold text-slate-900 tabular-nums print:whitespace-normal print:break-words print:px-1 print:py-1">
                            {wo.otCode}
                          </td>
                          <td className="whitespace-nowrap border-r border-slate-200 px-2 py-1.5 font-mono font-semibold text-slate-800 print:whitespace-normal print:px-1 print:py-1">
                            {wo.tank}
                          </td>
                          <td className="whitespace-nowrap border-r border-slate-200 px-2 py-1.5 font-mono text-slate-700 tabular-nums print:whitespace-normal print:px-1 print:py-1">
                            {wo.edt}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-1.5 font-medium text-slate-900 break-words print:px-1 print:py-1">
                            {arch?.shortName ?? wo.name}
                          </td>
                          <td className="whitespace-nowrap border-r border-slate-200 px-2 py-1.5 font-mono text-[10px] text-slate-700 tabular-nums print:whitespace-normal print:break-words print:px-1 print:py-1 print:text-[8px]">
                            {wo.startDate === wo.endDate
                              ? wo.startDate
                              : `${wo.startDate} → ${wo.endDate}`}
                          </td>
                          <td className="whitespace-nowrap border-r border-slate-200 px-2 py-1.5 text-right font-mono font-semibold tabular-nums print:px-1 print:py-1">
                            {wo.hh}
                          </td>
                          <td className="whitespace-nowrap border-r border-slate-200 px-2 py-1.5 font-mono text-[10px] text-slate-700 print:whitespace-normal print:break-words print:px-1 print:py-1 print:text-[8px]">
                            {wo.permisoSiaho}
                          </td>
                          <td className="whitespace-nowrap border-r border-slate-200 px-2 py-1.5 text-center font-mono tabular-nums print:px-1 print:py-1">
                            {prog.checked}/{prog.total}
                          </td>
                          <td className="whitespace-nowrap border-r border-slate-200 px-2 py-1.5 text-center font-mono tabular-nums print:px-1 print:py-1">
                            {prog.signatures}/4
                          </td>
                          <td
                            className={`whitespace-nowrap px-2 py-1.5 font-semibold print:whitespace-normal print:px-1 print:py-1 ${
                              st === 'Completada'
                                ? 'text-emerald-800'
                                : st === 'En Ejecución'
                                  ? 'text-sky-800'
                                  : 'text-slate-600'
                            }`}
                          >
                            {shortStatusLabel(st)}
                          </td>
                        </tr>
                        {noteText.length > 0 && (
                          <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] text-slate-700">
                            <td colSpan={10} className="px-3 py-1">
                              <strong className="text-slate-900">Bitácora ({wo.otCode}):</strong>{' '}
                              {noteText}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </Fragment>
              );
            })}
          </tbody>
          </table>
        </div>
      )}

      {((!showDetailedOtTable && filteredArchetypes.length === 0) ||
        (showDetailedOtTable && filteredWorkOrders.length === 0)) && (
        <div className="border border-slate-300 px-4 py-6 text-center text-xs text-slate-600">
          No hay actividades dentro del filtro actual para exportar.
        </div>
      )}

      {/* Institutional Print Footer & Signatures */}
      <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-300 pt-4 text-[11px] text-slate-700 sm:grid-cols-4 sm:gap-5 print:grid-cols-4 print-avoid-break">
        <div className="min-w-0">
          <div className="h-8 border-b border-slate-400" />
          <div className="mt-1 font-bold text-slate-900">{INSTITUTIONAL_META.residente}</div>
          <div className="text-[10px] text-slate-500">Ingeniero Residente · Dirección Técnica</div>
        </div>
        <div className="min-w-0">
          <div className="h-8 border-b border-slate-400" />
          <div className="mt-1 font-bold text-slate-900">{INSTITUTIONAL_META.planificador}</div>
          <div className="text-[10px] text-slate-500">Planificadora Principal · EDT y Gestión</div>
        </div>
        <div className="min-w-0">
          <div className="h-8 border-b border-slate-400" />
          <div className="mt-1 font-bold text-slate-900">Supervisor SIAHO</div>
          <div className="text-[10px] text-slate-500">Control Atmosférico y Permisología</div>
        </div>
        <div className="min-w-0">
          <div className="h-8 border-b border-slate-400" />
          <div className="mt-1 font-bold text-slate-900">Inspector QA/QC (API 653)</div>
          <div className="text-[10px] text-slate-500">
            Validación Técnica · {INSTITUTIONAL_META.selloCodigo}
          </div>
        </div>
      </div>

      <div className="mt-3 hidden border-t border-amber-200 pt-2 text-right text-[10px] font-bold text-amber-700 print:block">
        Sistema diseñado por: Ingeniero Sánchez Danny
      </div>
    </div>
  );
}

interface PrintableStatusReportModalProps {
  isOpen: boolean;
  initialFilters: ReportFilterContext;
  fieldStateMap: FieldStateMap;
  archetypes?: ActivityArchetype[];
  workOrders?: WorkOrder[];
  onClose: () => void;
}

export function PrintableStatusReportModal({
  isOpen,
  initialFilters,
  fieldStateMap,
  archetypes = ACTIVITY_ARCHETYPES,
  workOrders = WORK_ORDERS,
  onClose,
}: PrintableStatusReportModalProps) {
  const [granularity, setGranularity] = useState<'28' | '84'>(initialFilters.granularity);
  const [includeNotes, setIncludeNotes] = useState<boolean>(true);
  const [isDevicePrintOpen, setIsDevicePrintOpen] = useState<boolean>(false);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeFilters: ReportFilterContext = {
    ...initialFilters,
    granularity,
  };

  const handleDownloadOfflineHtml = () => {
    const contentHtml = reportRef.current?.innerHTML ?? '';
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fullDoc = `<!doctype html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Reporte Estado Actividades SGM API 653 - ${dateStamp}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #ffffff; margin: 16px; font-size: 11px; line-height: 1.4; }
  .flex { display: flex; }
  .flex-col { flex-direction: column; }
  .flex-wrap { flex-wrap: wrap; }
  .flex-1 { flex: 1 1 0%; }
  .min-w-0 { min-width: 0; }
  .items-start { align-items: flex-start; }
  .items-center { align-items: center; }
  .justify-between { justify-content: space-between; }
  .justify-center { justify-content: center; }
  .inline-flex { display: inline-flex; }
  .shrink-0 { flex-shrink: 0; }
  .gap-2\\.5 { gap: 10px; }
  .gap-3 { gap: 12px; }
  .gap-4 { gap: 16px; }
  .gap-x-4 { column-gap: 16px; }
  .gap-y-1 { row-gap: 4px; }
  .rounded-lg, .rounded-md { border-radius: 6px; }
  .border { border: 1px solid #cbd5e1; }
  .border-b-2 { border-bottom: 2px solid #0f172a; }
  .border-slate-900 { border-color: #0f172a; }
  .border-slate-200 { border-color: #e2e8f0; }
  .border-t { border-top: 1px solid #e2e8f0; }
  .bg-white { background: #ffffff; }
  .pb-3 { padding-bottom: 10px; }
  .pt-2 { padding-top: 8px; }
  .px-1\\.5 { padding-left: 6px; padding-right: 6px; }
  .py-1 { padding-top: 4px; padding-bottom: 4px; }
  .mt-0\\.5 { margin-top: 2px; }
  .mt-2\\.5 { margin-top: 8px; }
  .my-3 { margin-top: 10px; margin-bottom: 10px; }
  .tabular-nums { font-variant-numeric: tabular-nums; }
  .uppercase { text-transform: uppercase; }
  .tracking-wider { letter-spacing: 0.05em; }
  .leading-snug { line-height: 1.3; }
  .text-\\[10px\\] { font-size: 10px; }
  .text-\\[11px\\] { font-size: 11px; }
  .text-sm { font-size: 13px; }
  .text-base { font-size: 14.5px; }
  .sgm-official-logo-img { display: block; height: 38px !important; max-height: 38px !important; width: auto !important; object-fit: contain; }
  img { max-height: 44px; width: auto; object-fit: contain; }
  @media (min-width: 640px), print {
    .sm\\:flex-row { flex-direction: row; }
    .sm\\:items-start { align-items: flex-start; }
    .sm\\:justify-between { justify-content: space-between; }
    .sm\\:text-right { text-align: right; }
  }
  .overflow-x-auto { width: 100%; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; table-layout: fixed; font-size: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; vertical-align: top; overflow-wrap: anywhere; word-break: break-word; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th { background: #f1f5f9; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #334155; }
  .print-avoid-break { break-inside: avoid; page-break-inside: avoid; }
  .hidden { display: none; }
  .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .text-right { text-align: right; }
  .text-center { text-align: center; }
  .grid { display: grid; }
  .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; border: 1px solid #cbd5e1; margin: 12px 0; background: #cbd5e1; }
  .grid-cols-2 > div { padding: 8px 10px; background: #f8fafc; }
  .col-span-2 { grid-column: span 2; }
  .grid-cols-1 { grid-template-columns: 1fr; gap: 16px; margin-top: 24px; padding-top: 12px; border-top: 1px solid #cbd5e1; }
  @media (min-width: 640px), print {
    .sm\\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .sm\\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .sm\\:col-span-1 { grid-column: span 1 !important; }
  }
  @media (min-width: 768px), print {
    .md\\:grid-cols-5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  }
  @media print {
    .print\\:grid-cols-5 { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
  }
  .h-8 { height: 32px; border-bottom: 1px solid #94a3b8; }
  .font-bold { font-weight: 700; }
  .font-semibold { font-weight: 600; }
  .text-emerald-800, .text-emerald-700 { color: #065f46; }
  .text-sky-800, .text-sky-700 { color: #075985; }
  .text-slate-500, .text-slate-600 { color: #475569; }
  .text-amber-700 { color: #b8860b; }
  @media print {
    @page { size: letter portrait; margin: 12mm 14mm; }
    body { margin: 0; }
    .overflow-x-auto { overflow: visible; }
    .print\\:block { display: block !important; }
  }
</style>
</head>
<body>
${contentHtml}
</body>
</html>`;

    const blob = new Blob([fullDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reporte_Estado_SGM_API653_${dateStamp}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-stretch bg-slate-900 p-0 print:static print:inset-auto print:block print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Exportar o Imprimir Reporte Simplificado"
    >
      <div className="flex h-[100dvh] w-screen max-w-none min-w-0 flex-col overflow-hidden rounded-none border-0 bg-white shadow-none print:h-auto print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        {/* Modal Action Bar (omitted in print) */}
        <div className="no-print flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 sm:gap-3 sm:px-5 sm:py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileDown className="h-4 w-4 shrink-0 text-sky-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Exportación Simplificada e Impresión / PDF de Actividades
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Vista optimizada para impresión y guardado en PDF (omite barra superior, menús,
              buscadores y botones interactivos).
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
            <div className="flex flex-wrap rounded-md border border-slate-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setGranularity('28')}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  granularity === '28'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Resumen Macro ({archetypes.length})
              </button>
              <button
                type="button"
                onClick={() => setGranularity('84')}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  granularity === '84'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Detalle por OT ({workOrders.length})
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={includeNotes}
                onChange={(e) => setIncludeNotes(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
              />
              Incluir bitácora
            </label>

            <button
              type="button"
              onClick={handleDownloadOfflineHtml}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar Offline
            </button>

            <button
              type="button"
              onClick={() => {
                if (isMobileOrEmbeddedDevice()) {
                  setIsDevicePrintOpen(true);
                } else {
                  tryNativeWindowPrint(() => setIsDevicePrintOpen(true));
                }
              }}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir / Guardar PDF
            </button>

            <button
              type="button"
              onClick={onClose}
              className="sgm-close-btn"
              aria-label="Cerrar vista de exportación"
            >
              <X className="h-5 w-5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Preview Sheet (strictly contained inside paper bounds) */}
        <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-slate-100 p-2.5 sm:p-6 print:overflow-visible print:bg-white print:p-0">
          <div
            ref={reportRef}
            className="mx-auto w-full max-w-[1000px] min-w-0 overflow-hidden rounded-lg border border-slate-300 bg-white p-3.5 shadow-sm sm:p-6 print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none"
          >
            <ExportReportContent
              filters={activeFilters}
              fieldStateMap={fieldStateMap}
              includeNotes={includeNotes}
              archetypes={archetypes}
              workOrders={workOrders}
            />
          </div>
        </div>
        <DesignerCredit />
      </div>

      <DevicePrintModal
        isOpen={isDevicePrintOpen}
        title="Reporte de Estado Actual de Actividades — SGM API 653"
        subtitle={
          granularity === '84' || activeFilters.tankFilter !== 'Todos'
            ? `Detalle por OT (${activeFilters.tankFilter})`
            : `Resumen Macro (${archetypes.length} Actividades)`
        }
        documentName={`Reporte_Estado_SGM_API653_${new Date().toISOString().slice(0, 10)}`}
        buildPdfBlob={() =>
          generateStatusReportPdfBlob({
            granularity,
            tankFilter: activeFilters.tankFilter,
            phaseFilter: activeFilters.phaseFilter,
            modalityFilter: activeFilters.modalityFilter,
            searchQuery: activeFilters.searchQuery,
            includeNotes,
            fieldStateMap,
            archetypes,
            workOrders,
          })
        }
        buildPrintHtml={() =>
          generateStatusReportPrintHtml(
            reportRef.current?.innerHTML ?? '',
            `Reporte Estado Actividades SGM API 653 - ${new Date().toISOString().slice(0, 10)}`
          )
        }
        onClose={() => setIsDevicePrintOpen(false)}
      />
    </div>
  );
}
