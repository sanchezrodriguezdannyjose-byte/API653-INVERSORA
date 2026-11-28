import { ReactNode, useEffect } from 'react';
import { Eye, EyeOff, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { DesignerCredit } from './DesignerCredit';

export interface ConfigurableModuleItem<T extends string = string> {
  id: T;
  title: string;
  subtitle: string;
  meta: string;
  icon: ReactNode;
}

interface MenuSettingsModalProps<T extends string> {
  isOpen: boolean;
  modules: ConfigurableModuleItem<T>[];
  hiddenModules: T[];
  onToggleModule: (id: T) => void;
  onShowAll: () => void;
  onClose: () => void;
}

export function MenuSettingsModal<T extends string>({
  isOpen,
  modules,
  hiddenModules,
  onToggleModule,
  onShowAll,
  onClose,
}: MenuSettingsModalProps<T>) {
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

  const hiddenSet = new Set(hiddenModules);
  const visibleCount = modules.length - hiddenModules.length;

  return (
    <div
      className="sgm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Configuración de visibilidad de módulos del menú principal"
      onClick={onClose}
    >
      <div
        className="sgm-modal-panel max-w-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sgm-modal-header-light">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-700 text-white">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Configuración de Módulos del Menú Principal
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Active o desactive los módulos visibles en la pantalla de inicio. Su selección se
                guarda automáticamente en este navegador.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración de menú"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary & Quick Restore Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs">
          <span className="font-medium text-slate-700 tabular-nums">
            Mostrando <strong className="font-mono text-sky-700">{visibleCount}</strong> de{' '}
            <strong className="font-mono text-slate-900">{modules.length}</strong> módulos en el
            menú principal
            {hiddenModules.length > 0 && (
              <span className="ml-1.5 text-slate-500">
                ({hiddenModules.length}{' '}
                {hiddenModules.length === 1 ? 'oculto' : 'ocultos'})
              </span>
            )}
          </span>

          <button
            type="button"
            onClick={onShowAll}
            disabled={hiddenModules.length === 0}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Mostrar Todos
          </button>
        </div>

        {/* Module Visibility List */}
        <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden divide-y divide-slate-200">
          {modules.map((mod) => {
            const isVisible = !hiddenSet.has(mod.id);
            return (
              <div
                key={mod.id}
                className={`flex items-center justify-between gap-3 px-5 py-3 transition-colors ${
                  isVisible ? 'bg-white' : 'bg-slate-50/80'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      isVisible
                        ? 'bg-sky-50 text-sky-700'
                        : 'bg-slate-200/70 text-slate-400'
                    }`}
                  >
                    {mod.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-xs font-bold sm:text-sm ${
                        isVisible ? 'text-slate-900' : 'text-slate-500 line-through'
                      }`}
                    >
                      {mod.title}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {mod.subtitle} · <span className="font-mono">{mod.meta}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isVisible}
                  aria-label={`${isVisible ? 'Ocultar' : 'Mostrar'} módulo ${mod.title}`}
                  onClick={() => onToggleModule(mod.id)}
                  className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                    isVisible
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300 hover:bg-emerald-100/70'
                      : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900'
                  }`}
                >
                  {isVisible ? (
                    <>
                      <Eye className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Visible</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                      <span>Oculto</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="text-[11px] text-slate-500">
            Los módulos ocultos mantienen intactos sus datos, órdenes y registros.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-sky-700 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
          >
            Aplicar y Cerrar
          </button>
        </div>
        <DesignerCredit />
      </div>
    </div>
  );
}
