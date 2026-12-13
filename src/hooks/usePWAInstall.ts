import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type IOSBrowserType =
  | 'safari'
  | 'chrome'
  | 'edge'
  | 'firefox'
  | 'in-app'
  | 'other';

export type PWAInstallStatus =
  | 'idle'
  | 'prompting'
  | 'installing'
  | 'installed'
  | 'dismissed'
  | 'error';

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

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [isAndroid, setIsAndroid] = useState<boolean>(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState<boolean>(false);
  const [iosBrowser, setIosBrowser] = useState<IOSBrowserType>('other');
  const [isInIframe, setIsInIframe] = useState<boolean>(false);
  const [standaloneUrl, setStandaloneUrl] = useState<string>('');
  const [installStatus, setInstallStatus] = useState<PWAInstallStatus>('idle');

  useEffect(() => {
    const standaloneMedia = window.matchMedia('(display-mode: standalone)');
    const checkStandalone = () =>
      standaloneMedia.matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;

    setIsInstalled(checkStandalone());
    setIsInIframe(detectInIframe());
    setStandaloneUrl(`${window.location.origin}/`);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isClassicIOS = /iphone|ipad|ipod/.test(userAgent);
    const isIPadOS =
      (window.navigator.platform === 'MacIntel' ||
        userAgent.includes('macintosh')) &&
      window.navigator.maxTouchPoints > 1;
    const isIOSDevice =
      (isClassicIOS || isIPadOS) &&
      !(window as unknown as { MSStream?: unknown }).MSStream;

    setIsIOS(isIOSDevice);
    setIsAndroid(!isIOSDevice && userAgent.includes('android'));
    setIsInAppBrowser(detectInAppBrowser(userAgent));
    if (isIOSDevice) {
      setIosBrowser(detectIOSBrowser(userAgent));
    }

    const handleDisplayModeChange = () => {
      setIsInstalled(checkStandalone());
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallStatus('installed');
    };

    standaloneMedia.addEventListener('change', handleDisplayModeChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      standaloneMedia.removeEventListener('change', handleDisplayModeChange);
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      setInstallStatus('prompting');
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
        setInstallStatus('installing');
        return true;
      }
      setInstallStatus('dismissed');
      return false;
    } catch {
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
    isInAppBrowser,
    iosBrowser,
    isInIframe,
    standaloneUrl,
    installStatus,
    install,
    resetInstallStatus,
  };
}
