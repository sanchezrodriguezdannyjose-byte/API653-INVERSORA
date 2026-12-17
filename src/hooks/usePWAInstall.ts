import { useEffect, useState } from 'react';
import { withBaseUrl } from '../data/activitiesData';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface WindowWithPwaGlobals extends Window {
  __sgmDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  __sgmAppInstalled?: boolean;
  MSStream?: unknown;
}

export type IOSBrowserType =
  | 'safari'
  | 'chrome'
  | 'edge'
  | 'firefox'
  | 'in-app'
  | 'other';

export type DesktopBrowserType =
  | 'edge'
  | 'chrome'
  | 'brave'
  | 'safari'
  | 'firefox'
  | 'other';

export type PWAInstallStatus =
  | 'idle'
  | 'prompting'
  | 'installing'
  | 'installed'
  | 'dismissed'
  | 'error';

export function resolveAppStandaloneUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return new URL(withBaseUrl(''), window.location.origin).toString();
  } catch {
    return `${window.location.origin}/`;
  }
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function detectInAppBrowser(userAgentLower: string): boolean {
  return /fban|fbav|instagram|whatsapp|line\/|micromessenger|snapchat|tiktok|bytedancewebview|\bwv\b|\bgsa\//.test(
    userAgentLower
  );
}

function detectIOSBrowser(userAgentLower: string): IOSBrowserType {
  if (detectInAppBrowser(userAgentLower)) {
    return 'in-app';
  }
  if (userAgentLower.includes('crios')) return 'chrome';
  if (userAgentLower.includes('edgios')) return 'edge';
  if (userAgentLower.includes('fxios')) return 'firefox';
  if (
    userAgentLower.includes('safari') &&
    !userAgentLower.includes('opios') &&
    !userAgentLower.includes('duckduckgo') &&
    !userAgentLower.includes('brave')
  ) {
    return 'safari';
  }
  return 'other';
}

function detectDesktopBrowser(userAgentLower: string): DesktopBrowserType {
  if (
    userAgentLower.includes('edg/') ||
    userAgentLower.includes('edge/') ||
    userAgentLower.includes('edga/')
  ) {
    return 'edge';
  }
  if (userAgentLower.includes('firefox/') || userAgentLower.includes('fxios')) {
    return 'firefox';
  }
  if (
    userAgentLower.includes('brave') ||
    (typeof navigator !== 'undefined' &&
      Boolean((navigator as unknown as { brave?: unknown }).brave))
  ) {
    return 'brave';
  }
  if (
    (userAgentLower.includes('chrome/') || userAgentLower.includes('chromium/')) &&
    !userAgentLower.includes('opr/') &&
    !userAgentLower.includes('opera') &&
    !userAgentLower.includes('samsungbrowser')
  ) {
    return 'chrome';
  }
  if (
    userAgentLower.includes('safari/') &&
    !userAgentLower.includes('chrome/') &&
    !userAgentLower.includes('chromium/') &&
    !userAgentLower.includes('opr/')
  ) {
    return 'safari';
  }
  return 'other';
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [isAndroid, setIsAndroid] = useState<boolean>(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState<boolean>(false);
  const [iosBrowser, setIosBrowser] = useState<IOSBrowserType>('other');
  const [desktopBrowser, setDesktopBrowser] =
    useState<DesktopBrowserType>('other');
  const [isInIframe, setIsInIframe] = useState<boolean>(false);
  const [standaloneUrl, setStandaloneUrl] = useState<string>('');
  const [installStatus, setInstallStatus] = useState<PWAInstallStatus>('idle');

  useEffect(() => {
    const win = window as WindowWithPwaGlobals;
    const displayModeQueries = [
      '(display-mode: standalone)',
      '(display-mode: minimal-ui)',
      '(display-mode: window-controls-overlay)',
    ].map((query) => window.matchMedia(query));

    const checkStandalone = () =>
      displayModeQueries.some((media) => media.matches) ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;

    const alreadyStandalone = checkStandalone();
    setIsInstalled(alreadyStandalone || Boolean(win.__sgmAppInstalled));
    if (!alreadyStandalone && win.__sgmDeferredInstallPrompt) {
      setDeferredPrompt(win.__sgmDeferredInstallPrompt);
    }

    setIsInIframe(detectInIframe());
    setStandaloneUrl(resolveAppStandaloneUrl());

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isClassicIOS = /iphone|ipad|ipod/.test(userAgent);
    const isIPadOS =
      (window.navigator.platform === 'MacIntel' ||
        userAgent.includes('macintosh')) &&
      window.navigator.maxTouchPoints > 1;
    const isIOSDevice = (isClassicIOS || isIPadOS) && !win.MSStream;
    const isAndroidDevice = !isIOSDevice && userAgent.includes('android');

    setIsIOS(isIOSDevice);
    setIsAndroid(isAndroidDevice);
    setIsInAppBrowser(detectInAppBrowser(userAgent));
    if (isIOSDevice) {
      setIosBrowser(detectIOSBrowser(userAgent));
    } else if (!isAndroidDevice) {
      setDesktopBrowser(detectDesktopBrowser(userAgent));
    }

    const handleDisplayModeChange = () => {
      if (checkStandalone()) {
        setIsInstalled(true);
        setDeferredPrompt(null);
        win.__sgmDeferredInstallPrompt = null;
      } else {
        setIsInstalled(Boolean(win.__sgmAppInstalled));
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      win.__sgmDeferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      win.__sgmAppInstalled = true;
      win.__sgmDeferredInstallPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallStatus('installed');
    };

    displayModeQueries.forEach((media) =>
      media.addEventListener('change', handleDisplayModeChange)
    );
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      displayModeQueries.forEach((media) =>
        media.removeEventListener('change', handleDisplayModeChange)
      );
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const win =
      typeof window !== 'undefined' ? (window as WindowWithPwaGlobals) : null;
    const promptToUse = deferredPrompt ?? win?.__sgmDeferredInstallPrompt ?? null;
    if (!promptToUse) return false;
    try {
      setInstallStatus('prompting');
      await promptToUse.prompt();
      const { outcome } = await promptToUse.userChoice;
      // BeforeInstallPromptEvent can only be prompted once per browser spec.
      setDeferredPrompt(null);
      if (win) {
        win.__sgmDeferredInstallPrompt = null;
      }
      if (outcome === 'accepted') {
        setInstallStatus('installing');
        return true;
      }
      setInstallStatus('dismissed');
      return false;
    } catch {
      setDeferredPrompt(null);
      if (win) {
        win.__sgmDeferredInstallPrompt = null;
      }
      setInstallStatus('error');
      return false;
    }
  };

  const resetInstallStatus = () => {
    setInstallStatus('idle');
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    isDesktop: !isIOS && !isAndroid,
    isInAppBrowser,
    iosBrowser,
    desktopBrowser,
    isInIframe,
    standaloneUrl,
    installStatus,
    install,
    resetInstallStatus,
  };
}
