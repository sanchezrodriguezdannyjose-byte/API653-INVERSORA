import { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { IosSafariInstallModal } from './IosSafariInstallModal';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Instalar SGM API 653 como aplicación offline en este dispositivo"
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 sm:gap-1.5 sm:px-3 sm:text-xs"
      >
        <Download className="h-3.5 w-3.5 text-sky-400" />
        <span>Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Instalar SGM API 653 en iPhone o iPad (iOS)"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-sky-600 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 transition-colors hover:bg-sky-100 sm:gap-1.5 sm:px-3 sm:text-xs"
        >
          <Smartphone className="h-3.5 w-3.5 text-sky-700" />
          <span className="hidden sm:inline">Instalar en iPhone</span>
          <span className="sm:hidden">Instalar App</span>
        </button>

        <IosSafariInstallModal
          isOpen={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          autoDetect={false}
        />
      </>
    );
  }

  return null;
}
