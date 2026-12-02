import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initServiceWorker} from './utils/offlineCache';
import {warmOfficialLogoAsset} from './utils/officialLogoAsset';

initServiceWorker();
void warmOfficialLogoAsset();

createRoot(document.getElementById('root')!).render(<App />);
