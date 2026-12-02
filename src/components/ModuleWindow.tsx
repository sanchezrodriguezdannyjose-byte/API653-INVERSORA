import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';
import { DesignerCredit } from './DesignerCredit';
import { OfficialLogo } from './OfficialLogo';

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
      <div className="flex h-[95vh] w-full max-w-[1360px] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-2xl sm:h-[92vh] print:h-auto print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:bg-white print:shadow-none">
        {/* Fixed Uniform Top Window Header with Single Top-Right Close Button */}
        <div className="no-print sgm-window-header">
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

          <div className="flex shrink-0 items-center gap-2">
            {headerActions}

            <OfficialLogo
              className="h-7 w-auto"
              frameClassName="inline-flex px-1 py-0.5"
              heightPx={26}
            />

            <button
              type="button"
              onClick={onClose}
              className="sgm-close-btn"
              aria-label="Cerrar ventana"
              title="Cerrar y volver al menú principal"
            >
              <X className="h-5 w-5 sm:h-4 sm:w-4" />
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
