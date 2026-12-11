import { useMemo } from 'react';
import {
  INSTITUTIONAL_META,
  TankId,
  WORK_ORDERS,
  WorkOrder,
  getTankWindowsForStart,
} from '../data/activitiesData';
import { FieldStateMap, getOrderStatus } from '../types/fieldState';

interface TankCircularProgressProps {
  fieldStateMap: FieldStateMap;
  selectedTank: 'Todos' | TankId;
  workOrders?: WorkOrder[];
  programStartDate?: string;
  onSelectTank?: (tank: 'Todos' | TankId) => void;
}

interface TankStats {
  tankId: TankId;
  total: number;
  completed: number;
  inProgress: number;
  percentage: number;
}

export function TankCircularProgress({
  fieldStateMap,
  selectedTank,
  workOrders = WORK_ORDERS,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
  onSelectTank,
}: TankCircularProgressProps) {
  const tankWindows = useMemo(
    () => getTankWindowsForStart(programStartDate),
    [programStartDate]
  );
  const tankStats = useMemo<TankStats[]>(() => {
    return INSTITUTIONAL_META.tanques.map((tankId) => {
      const assigned = workOrders.filter((wo) => wo.tank === tankId);
      let completed = 0;
      let inProgress = 0;
      assigned.forEach((wo) => {
        const status = getOrderStatus(fieldStateMap[wo.otCode]);
        if (status === 'Completada') completed += 1;
        else if (status === 'En Ejecución') inProgress += 1;
      });
      const total = assigned.length;
      const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
      return { tankId, total, completed, inProgress, percentage };
    });
  }, [fieldStateMap, workOrders]);

  const size = 68;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <section
      aria-label="Progreso de órdenes completadas por tanque"
      className="no-print mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      {tankStats.map(({ tankId, total, completed, inProgress, percentage }) => {
        const info = tankWindows[tankId];
        const strokeDashoffset =
          circumference - (percentage / 100) * circumference;
        const isActiveFilter = selectedTank === tankId;
        const isComplete = percentage === 100;

        const strokeColor = isComplete
          ? '#059669'
          : percentage > 0
            ? '#0369A1'
            : '#94A3B8';

        return (
          <button
            key={tankId}
            type="button"
            onClick={() =>
              onSelectTank?.(isActiveFilter ? 'Todos' : tankId)
            }
            aria-pressed={isActiveFilter}
            className={`sgm-tank-card-interactive flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
              isActiveFilter
                ? 'border-sky-700 bg-sky-50/60 shadow-[0_8px_20px_-8px_rgba(3,105,161,0.35)] ring-1 ring-sky-600/35'
                : 'border-slate-200 bg-white hover:border-sky-600 hover:shadow-md'
            }`}
          >
            {/* Circular SVG Progress Ring */}
            <div className="relative flex h-[68px] w-[68px] shrink-0 items-center justify-center transition-transform duration-300 ease-out group-hover:scale-105">
              <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="-rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth={strokeWidth}
                />
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
                />
              </svg>
              <span className="absolute font-mono text-sm font-bold text-slate-900 tabular-nums">
                {percentage}%
              </span>
            </div>

            {/* Tank Metadata & Order Breakdown */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-slate-900">
                  {info.displayCode}
                </span>
                <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                  {info.desfaseDias === 0 ? 'Base' : `+${info.desfaseDias}d`}
                </span>
              </div>

              <div className="mt-0.5 truncate text-[10px] font-semibold text-slate-600">
                {info.fuelType} · Techo {info.roofType} · Ø {info.diameterM}m
              </div>

              <div className="mt-1 text-xs font-semibold text-slate-800 tabular-nums">
                <span className={isComplete ? 'text-emerald-700' : 'text-sky-700'}>
                  {completed}
                </span>{' '}
                / {total} órdenes
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px] text-slate-500 tabular-nums">
                <span>{inProgress} ejec.</span>
                <span>·</span>
                <span className="font-mono">
                  {info.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 0 })} Bbl
                </span>
                <span>·</span>
                <span className="font-mono">
                  {info.ventanaInicio} → {info.ventanaFin}
                </span>
              </div>
            </div>
          </button>
        );
      })}
    </section>
  );
}
