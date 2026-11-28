import { ReactNode, useEffect } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { DesignerCredit } from './DesignerCredit';

interface ModuleWindowProps {
  isOpen: boolean;
  isChildModalOpen?: boolean;
  title: string;
  subtitle: string;
  icon: ReactNode;
  onClose: () => void;
  children: ReactNode;
  headerActions?: ReactNode;
}

export function ModuleWindow({
  isOpen,
  isChildModalOpen = false,
  title,
  subtitle,
  icon,
  onClose,
  children,
  headerActions,
}: ModuleWindowProps) {
  useEffect(() => {
    if (!isOpen || isChildModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isChildModalOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-40 flex items-center justify-center bg-slate-900/65 p-2 sm:p-4 md:p-5 print:static print:inset-auto print:block print:bg-white print:p-0 ${
        isChildModalOpen ? 'no-print' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex h-[94vh] w-full max-w-[1360px] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-2xl sm:h-[92vh] print:h-auto print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:bg-white print:shadow-none">
        {/* External Window Header with Back to Main Menu & Close */}
        <div className="no-print flex flex-col gap-2.5 border-b border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-700 text-white">
              {icon}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {title}
              </h2>
              <p className="truncate text-xs text-slate-600">{subtitle}</p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {headerActions}

            <button
              type="button"
              onClick={onClose}
              className="sgm-btn-secondary py-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Volver al Menú Principal</span>
              <span className="sm:hidden">Menú Principal</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="sgm-btn-dark py-1.5"
              aria-label="Cerrar ventana"
            >
              <X className="h-3.5 w-3.5" />
              Cerrar
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 print:overflow-visible print:p-0">
          {children}
        </div>
        <DesignerCredit />
      </div>
    </div>
  );
}
