import { DigitalSignatureRecord } from '../data/cierreT2307Data';
import { MAX_SIGNATURE_DATA_URL_LENGTH } from './remoteSignatureSync';

const MAX_INPUT_FILE_BYTES = 12 * 1024 * 1024; // 12 MB
const TARGET_MAX_DATA_URL_LENGTH = Math.min(235_000, MAX_SIGNATURE_DATA_URL_LENGTH - 10_000);

export interface ProcessedSignatureImage {
  record: DigitalSignatureRecord;
  fileName: string;
  transparentBg: boolean;
}

export interface ProcessSignatureImageOptions {
  removeWhiteBackground?: boolean;
  /** Threshold 0–255 above which neutral light pixels become transparent. */
  whiteThreshold?: number;
  inkColorLabel?: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    img.src = src;
  });
}

function applyPaperBackgroundRemoval(
  imageData: ImageData,
  whiteThreshold: number
): boolean {
  const data = imageData.data;
  const totalPixels = data.length / 4;
  let clearedCount = 0;

  // Estimate whether the image already has meaningful transparency
  let transparentCount = 0;
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] < 200) transparentCount += 1;
  }
  const alreadyTransparent = transparentCount > (totalPixels / 4) * 0.08;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a <= 12) continue;

    // Perceived luminance + low saturation check so blue/black/colored ink stays intact
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;

    if (!alreadyTransparent && lum >= whiteThreshold && sat <= 46) {
      data[i + 3] = 0;
      clearedCount += 1;
    } else if (!alreadyTransparent && lum >= whiteThreshold - 36 && sat <= 48) {
      // Soft feathering on anti-aliased ink edges against white paper
      const ratio = (whiteThreshold - lum) / 36;
      const nextAlpha = Math.round(a * Math.max(0, Math.min(1, ratio)));
      if (nextAlpha < a) {
        data[i + 3] = nextAlpha;
        if (nextAlpha < 20) clearedCount += 1;
      }
    }
  }

  return alreadyTransparent || clearedCount > 0;
}

function findTrimBounds(
  canvas: HTMLCanvasElement,
  treatWhiteAsEmpty: boolean
): { sx: number; sy: number; sw: number; sh: number } {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { sx: 0, sy: 0, sw: canvas.width, sh: canvas.height };

  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const a = imgData[idx + 3];
      if (a <= 16) continue;
      if (treatWhiteAsEmpty) {
        const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
        if (lum >= 245) continue;
      }
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < minX || maxY < minY) {
    return { sx: 0, sy: 0, sw: width, sh: height };
  }

  const pad = 10;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const ex = Math.min(width, maxX + 1 + pad);
  const ey = Math.min(height, maxY + 1 + pad);

  return {
    sx,
    sy,
    sw: Math.max(24, ex - sx),
    sh: Math.max(24, ey - sy),
  };
}

function encodeCanvasWithinLimit(
  source: HTMLCanvasElement,
  allowTransparency: boolean
): { dataUrl: string; width: number; height: number } {
  const maxWidthSteps = [680, 560, 460, 380];

  for (const targetMaxW of maxWidthSteps) {
    const scale = Math.min(1, targetMaxW / source.width);
    const outW = Math.max(48, Math.round(source.width * scale));
    const outH = Math.max(28, Math.round(source.height * scale));

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const ctx = out.getContext('2d');
    if (!ctx) continue;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (!allowTransparency) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.drawImage(source, 0, 0, outW, outH);

    const pngUrl = out.toDataURL('image/png');
    if (pngUrl.length <= TARGET_MAX_DATA_URL_LENGTH) {
      return { dataUrl: pngUrl, width: outW, height: outH };
    }
  }

  // Fallback to crisp JPEG on white background so photo signatures always sync reliably
  const jpegScale = Math.min(1, 560 / source.width);
  const jw = Math.max(48, Math.round(source.width * jpegScale));
  const jh = Math.max(28, Math.round(source.height * jpegScale));
  const jpegCanvas = document.createElement('canvas');
  jpegCanvas.width = jw;
  jpegCanvas.height = jh;
  const jctx = jpegCanvas.getContext('2d');
  if (!jctx) {
    throw new Error('No se pudo procesar la imagen de firma.');
  }
  jctx.fillStyle = '#FFFFFF';
  jctx.fillRect(0, 0, jw, jh);
  jctx.drawImage(source, 0, 0, jw, jh);

  for (const quality of [0.85, 0.72, 0.58]) {
    const jpgUrl = jpegCanvas.toDataURL('image/jpeg', quality);
    if (jpgUrl.length <= TARGET_MAX_DATA_URL_LENGTH) {
      return { dataUrl: jpgUrl, width: jw, height: jh };
    }
  }

  throw new Error(
    'La imagen seleccionada es demasiado pesada. Intenta con una foto más recortada o en formato PNG.'
  );
}

export async function processSignatureImageFile(
  file: File,
  options: ProcessSignatureImageOptions = {}
): Promise<ProcessedSignatureImage> {
  const {
    removeWhiteBackground = true,
    whiteThreshold = 212,
    inkColorLabel = '#0F172A',
  } = options;

  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (PNG, JPG o WebP).');
  }

  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error('La imagen supera el límite de 12 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error('La imagen está dañada o no tiene dimensiones válidas.');
    }

    // Work at a balanced intermediate size for crisp ink detection & fast browser processing
    const workMaxDim = 960;
    const workScale = Math.min(1, workMaxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const workW = Math.max(32, Math.round(img.naturalWidth * workScale));
    const workH = Math.max(32, Math.round(img.naturalHeight * workScale));

    const workCanvas = document.createElement('canvas');
    workCanvas.width = workW;
    workCanvas.height = workH;
    const workCtx = workCanvas.getContext('2d');
    if (!workCtx) {
      throw new Error('No se pudo procesar la imagen en este navegador.');
    }

    workCtx.imageSmoothingEnabled = true;
    workCtx.imageSmoothingQuality = 'high';
    workCtx.drawImage(img, 0, 0, workW, workH);

    let transparentBg = false;
    if (removeWhiteBackground) {
      const imageData = workCtx.getImageData(0, 0, workW, workH);
      transparentBg = applyPaperBackgroundRemoval(imageData, whiteThreshold);
      workCtx.putImageData(imageData, 0, 0);
    }

    const bounds = findTrimBounds(workCanvas, !removeWhiteBackground);
    const trimmed = document.createElement('canvas');
    trimmed.width = bounds.sw;
    trimmed.height = bounds.sh;
    const trimCtx = trimmed.getContext('2d');
    if (!trimCtx) {
      throw new Error('No se pudo recortar la firma.');
    }
    trimCtx.drawImage(
      workCanvas,
      bounds.sx,
      bounds.sy,
      bounds.sw,
      bounds.sh,
      0,
      0,
      bounds.sw,
      bounds.sh
    );

    const encoded = encodeCanvasWithinLimit(trimmed, removeWhiteBackground);
    return {
      record: {
        dataUrl: encoded.dataUrl,
        width: encoded.width,
        height: encoded.height,
        signedAt: new Date().toISOString(),
        inkColor: inkColorLabel,
      },
      fileName: file.name,
      transparentBg,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
