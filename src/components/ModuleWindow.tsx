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
      className={`fixed inset-0 z-40 flex items-stretch justify-stretch bg-slate-900 p-0 print:static print:inset-auto print:block print:bg-white print:p-0 ${
        isChildModalOpen ? 'no-print' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex h-[100dvh] w-screen max-w-none min-w-0 flex-col overflow-hidden rounded-none border-0 bg-slate-50 shadow-none print:h-auto print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:bg-white print:shadow-none">
        {/* Fixed Uniform Top Window Header with Single Top-Right Close Button */}
        <div className="no-print sgm-window-header">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-700 text-white sm:h-9 sm:w-9">
              {icon}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xs font-bold text-slate-900 sm:text-base">
                {title}
              </h2>
              <p className="hidden truncate text-xs text-slate-600 sm:block">{subtitle}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {headerActions}

            <div className="hidden sm:block">
              <OfficialLogo
                className="h-7 w-auto"
                frameClassName="inline-flex px-1 py-0.5"
                heightPx={26}
              />
            </div>

            <button
              type="button"
              onClick={onClose}
              className="sgm-close-btn"
              aria-label="Cerrar ventana"
              title="Cerrar y volver al menú principal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 print:overflow-visible print:p-0">
          {children}
        </div>
        <DesignerCredit />
      </div>
    </div>
  );
}
