import type ExcelJS from 'exceljs';
import type { jsPDF } from 'jspdf';
import {
  OFFICIAL_LOGO_ASPECT_RATIO,
  OFFICIAL_LOGO_DATA_URL,
  OFFICIAL_LOGO_PNG_BASE64,
} from './officialLogoBase64';

let cachedImage: HTMLImageElement | null = null;
let loadPromise: Promise<string | null> | null = null;

export function warmOfficialLogoAsset(): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(OFFICIAL_LOGO_DATA_URL);
  }
  if (cachedImage) return Promise.resolve(OFFICIAL_LOGO_DATA_URL);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<string | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      cachedImage = img;
      resolve(OFFICIAL_LOGO_DATA_URL);
    };
    img.onerror = () => resolve(OFFICIAL_LOGO_DATA_URL);
    img.src = OFFICIAL_LOGO_DATA_URL;
  });

  return loadPromise;
}

export function getOfficialLogoDataUrl(): string {
  if (!cachedImage && typeof window !== 'undefined') {
    void warmOfficialLogoAsset();
  }
  return OFFICIAL_LOGO_DATA_URL;
}

export function getOfficialLogoBase64(): string {
  return OFFICIAL_LOGO_PNG_BASE64;
}

export function getOfficialLogoImageElement(): HTMLImageElement | null {
  if (!cachedImage && typeof window !== 'undefined') {
    void warmOfficialLogoAsset();
  }
  return cachedImage;
}

/**
 * Draws the official crisp HD company logo inside a jsPDF document synchronously.
 * Returns the rendered width in mm.
 */
export function drawOfficialLogoInPdf(
  doc: jsPDF,
  x: number,
  y: number,
  maxWidthMm: number,
  maxHeightMm: number,
  withWhiteFrame = true
): number {
  let renderW = maxWidthMm;
  let renderH = renderW / OFFICIAL_LOGO_ASPECT_RATIO;
  if (renderH > maxHeightMm) {
    renderH = maxHeightMm;
    renderW = renderH * OFFICIAL_LOGO_ASPECT_RATIO;
  }

  try {
    if (withWhiteFrame) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.roundedRect(x - 0.6, y - 0.5, renderW + 1.2, renderH + 1.0, 0.9, 0.9, 'FD');
    }
    doc.addImage(OFFICIAL_LOGO_DATA_URL, 'PNG', x, y, renderW, renderH, undefined, 'FAST');
    return renderW;
  } catch {
    return 0;
  }
}

/**
 * Embeds the crisp HD official PNG logo into an ExcelJS worksheet with exact aspect ratio.
 */
export function addOfficialLogoToExcelWorksheet(
  workbook: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  placement: {
    tlCol: number;
    tlRow: number;
    heightPx: number;
    widthPx?: number;
  }
): void {
  try {
    const imageId = workbook.addImage({
      base64: OFFICIAL_LOGO_PNG_BASE64,
      extension: 'png',
    });
    const width =
      placement.widthPx ?? Math.round(placement.heightPx * OFFICIAL_LOGO_ASPECT_RATIO);
    ws.addImage(imageId, {
      tl: { col: placement.tlCol, row: placement.tlRow },
      ext: { width, height: placement.heightPx },
      editAs: 'oneCell',
    });
  } catch {
    // Graceful no-op in unsupported Excel environments
  }
}
