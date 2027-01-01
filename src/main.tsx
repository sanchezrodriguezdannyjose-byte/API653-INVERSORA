import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initServiceWorker} from './utils/offlineCache';
import {warmOfficialLogoAsset} from './utils/officialLogoAsset';
import {installGeneratedDocCapture} from './utils/emailDocumentRegistry';

(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

installGeneratedDocCapture();
initServiceWorker();
void warmOfficialLogoAsset();

createRoot(document.getElementById('root')!).render(<App />);
