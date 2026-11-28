import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  UserCheck,
  X,
} from 'lucide-react';
import { WorkOrder } from '../data/activitiesData';
import { UserOrderStatusChangeItem } from '../types/fieldState';
import {
  InAppPushNotification,
  formatShortRelativeOrClock,
} from '../utils/userNotifications';

interface PushToastStackProps {
  toasts: InAppPushNotification[];
  onOpenWorkOrderByCode: (otCode: string) => void;
  onDismissToast: (id: string) => void;
}

export function PushToastStack({
  toasts,
  onOpenWorkOrderByCode,
  onDismissToast,
}: PushToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notificaciones de cambio de estatus"
      className="no-print pointer-events-none fixed bottom-4 right-4 z-[70] flex w-full max-w-sm flex-col gap-2.5 px-3 sm:px-0"
    >
      {toasts.slice(0, 3).map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto rounded-lg border border-sky-300 bg-white p-3.5 shadow-lg ring-1 ring-slate-900/5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sky-700 text-white">
                <BellRing className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-sky-800">
                  <span>Push · OT Asignada</span>
                  <span className="font-mono text-slate-400">·</span>
                  <span className="font-mono text-slate-500">
                    {formatShortRelativeOrClock(toast.updatedAt)}
                  </span>
                </div>
                <div className="truncate font-mono text-xs font-bold text-slate-900">
                  {toast.otCode} · {toast.tank}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDismissToast(toast.id)}
              aria-label="Cerrar notificación"
              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-1.5 line-clamp-2 text-xs font-medium text-slate-700">
            {toast.title}
          </p>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold">
              <span className="text-slate-500">{toast.previousStatus}</span>
              <ArrowRight className="h-3 w-3 text-sky-700" />
              <span
                className={
                  toast.newStatus === 'Completada'
                    ? 'text-emerald-700'
                    : toast.newStatus === 'En Ejecución'
                      ? 'text-sky-700'
                      : 'text-slate-700'
                }
              >
                {toast.newStatus}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                onOpenWorkOrderByCode(toast.otCode);
                onDismissToast(toast.id);
              }}
              className="inline-flex items-center gap-1 rounded bg-sky-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-sky-800"
            >
              <span>Abrir OT</span>
              <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

interface ModuleDynamicStatusBarProps {
  moduleTitle: string;
  activeUserName: string;
  items: UserOrderStatusChangeItem[];
  onSelectWorkOrder: (wo: WorkOrder) => void;
  onMarkModuleSeen: () => void;
}

export function ModuleDynamicStatusBar({
  moduleTitle,
  activeUserName,
  items,
  onSelectWorkOrder,
  onMarkModuleSeen,
}: ModuleDynamicStatusBarProps) {
  const [expanded, setExpanded] = useState(false);

  const unseenItems = items.filter((item) => item.isUnseen);
  if (items.length === 0) return null;

  const hasUnseen = unseenItems.length > 0;
  if (!hasUnseen) return null;

  return (
    <section
      aria-label={`Notificaciones de estatus en ${moduleTitle}`}
      className="no-print mb-4 rounded-lg border border-amber-300 bg-amber-50/70 transition-colors"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-600 text-white">
            <BellRing className="h-3.5 w-3.5" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                <UserCheck className="h-3.5 w-3.5 text-sky-700" />
                {activeUserName}:
              </span>
              <span className="font-bold text-amber-900 tabular-nums">
                {unseenItems.length}{' '}
                {unseenItems.length === 1
                  ? 'OT asignada cambió de estatus sin revisar'
                  : 'OT asignadas cambiaron de estatus sin revisar'}
              </span>
              {unseenItems[0] && (
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  · Últ. act. {formatShortRelativeOrClock(unseenItems[0].updatedAt)}
                </span>
              )}
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-sky-700">
            <span>{expanded ? 'Ocultar' : 'Ver detalle'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={onMarkModuleSeen}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 transition-colors hover:bg-amber-100"
        >
          <CheckCheck className="h-3.5 w-3.5 text-emerald-700" />
          <span>Marcar vistas</span>
        </button>
      </div>

      {expanded && (
        <div className="divide-y divide-slate-200/80 border-t border-slate-200 bg-white px-3.5 py-2 sm:px-4">
          {unseenItems.slice(0, 8).map((item) => (
            <button
              key={item.wo.otCode}
              type="button"
              onClick={() => onSelectWorkOrder(item.wo)}
              className="flex w-full flex-wrap items-center justify-between gap-2 py-2 text-left text-xs transition-colors hover:bg-sky-50/40"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-amber-600" />
                  <span className="font-mono font-bold text-sky-800">
                    {item.wo.otCode}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-600">
                    {item.wo.tank}
                  </span>
                  <span className="truncate font-semibold text-slate-900">
                    {item.wo.name}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 tabular-nums">
                  <span>{item.wo.phaseLabel}</span>
                  <span>·</span>
                  <span className="font-mono">
                    Actualizado: {item.updatedAt.replace('T', ' ').slice(0, 16)} (
                    {formatShortRelativeOrClock(item.updatedAt)})
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <span className="text-[11px] text-slate-400">
                    {item.previousStatus}
                  </span>
                  <ArrowRight className="h-3 w-3 text-slate-400" />
                  <span
                    className={
                      item.status === 'Completada'
                        ? 'text-emerald-700'
                        : item.status === 'En Ejecución'
                          ? 'text-sky-700'
                          : 'text-slate-700'
                    }
                  >
                    {item.status}
                  </span>
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-sky-700" />
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
