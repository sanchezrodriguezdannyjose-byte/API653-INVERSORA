import type { jsPDF } from 'jspdf';
import { INSTITUTIONAL_META } from '../data/activitiesData';

const LOGO_ASPECT_RATIO = 215 / 146; // Official clip_fc3f1d99.png dimensions

let cachedDataUrl: string | null = null;
let cachedImage: HTMLImageElement | null = null;
let loadPromise: Promise<string | null> | null = null;

export function warmOfficialLogoAsset(): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (cachedDataUrl) return Promise.resolve(cachedDataUrl);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<string | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cachedImage = img;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 215;
        canvas.height = img.naturalHeight || 146;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        cachedDataUrl = canvas.toDataURL('image/png');
        resolve(cachedDataUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = INSTITUTIONAL_META.officialLogoPath;
  });

  return loadPromise;
}

export function getOfficialLogoDataUrl(): string | null {
  if (!cachedDataUrl && typeof window !== 'undefined') {
    void warmOfficialLogoAsset();
  }
  return cachedDataUrl;
}

export function getOfficialLogoImageElement(): HTMLImageElement | null {
  if (!cachedImage && typeof window !== 'undefined') {
    void warmOfficialLogoAsset();
  }
  return cachedImage;
}

/**
 * Draws the official company logo inside a jsPDF document if already cached.
 * Returns the rendered width in mm (0 if not yet cached).
 */
export function drawOfficialLogoInPdf(
  doc: jsPDF,
  x: number,
  y: number,
  maxWidthMm: number,
  maxHeightMm: number,
  withWhiteFrame = true
): number {
  const dataUrl = getOfficialLogoDataUrl();
  if (!dataUrl) return 0;

  let renderW = maxWidthMm;
  let renderH = renderW / LOGO_ASPECT_RATIO;
  if (renderH > maxHeightMm) {
    renderH = maxHeightMm;
    renderW = renderH * LOGO_ASPECT_RATIO;
  }

  try {
    if (withWhiteFrame) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.roundedRect(x - 0.8, y - 0.8, renderW + 1.6, renderH + 1.6, 1.2, 1.2, 'FD');
    }
    doc.addImage(dataUrl, 'PNG', x, y, renderW, renderH);
    return renderW;
  } catch {
    return 0;
  }
}
