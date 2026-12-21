export interface LibroObrasRecord {
  id: string;
  folioNumero: string;
  fechaObra: string; // YYYY-MM-DD (top right box)
  fechaFirma: string; // YYYY-MM-DD (bottom right box)
  tanqueRef: string; // optional metadata tag for archive/search (not printed inside form unless user writes it)
  movimientoPersonal: string;
  personalInspeccion: string;
  maquinariaEquipo: string;
  descripcionLabor: string;
  observaciones: string;
  estadoTiempo: string;
  horasTrabajadas: string;
  controlCalidad: string;
  revisadoPor: string;
  resumenPartida: string;
  contratistaNombre: string;
  contratistaCi: string;
  contratistaFirmaDataUrl: string | null;
  inspectorNombre: string;
  inspectorCiv: string;
  inspectorFirmaDataUrl: string | null;
  residenteNombre: string;
  residenteCiv: string;
  residenteFirmaDataUrl: string | null;
  mostrarMarcasDeAgua: boolean;
  opacidadMarcaAgua: number; // 0.1 to 0.45 (default 0.25)
  updatedAt: string;
}

export const LIBRO_OBRAS_STORAGE_KEY = 'sgm_libro_obras_records_v1';

export const LIBRO_OBRAS_COLUMN_RATIOS = {
  col1: 0.285, // Movimiento de Personal (28.5%)
  col2: 0.375, // Descripción de la Labor Diaria (37.5%)
  col3: 0.34, // Observaciones (34.0%)
} as const;

export const LIBRO_OBRAS_TOTAL_BODY_ROWS = 16;

export function createBlankLibroObrasRecord(folioNumero = '32'): LibroObrasRecord {
  return {
    id: `libro_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    folioNumero,
    fechaObra: '',
    fechaFirma: '',
    tanqueRef: 'General',
    movimientoPersonal: '',
    personalInspeccion: '',
    maquinariaEquipo: '',
    descripcionLabor: '',
    observaciones: '',
    estadoTiempo: '',
    horasTrabajadas: '',
    controlCalidad: '',
    revisadoPor: '',
    resumenPartida: '',
    contratistaNombre: '',
    contratistaCi: '',
    contratistaFirmaDataUrl: null,
    inspectorNombre: '',
    inspectorCiv: '',
    inspectorFirmaDataUrl: null,
    residenteNombre: '',
    residenteCiv: '',
    residenteFirmaDataUrl: null,
    mostrarMarcasDeAgua: true,
    opacidadMarcaAgua: 0.25,
    updatedAt: new Date().toISOString(),
  };
}

export function loadLibroObrasRecords(): LibroObrasRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LIBRO_OBRAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LibroObrasRecord =>
        Boolean(item) && typeof item === 'object' && typeof (item as LibroObrasRecord).id === 'string'
    );
  } catch {
    return [];
  }
}

export function saveLibroObrasRecords(records: LibroObrasRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIBRO_OBRAS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

/** Splits YYYY-MM-DD into { day, month, year } for the segmented box display. */
export function splitIsoDateParts(ymd: string): { day: string; month: string; year: string } | null {
  const clean = (ymd || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return {
    day: match[3],
    month: match[2],
    year: match[1],
  };
}

export function formatLibroDateBox(ymd: string): string {
  const parts = splitIsoDateParts(ymd);
  if (!parts) return '';
  return `${parts.day}  /  ${parts.month}  /  ${parts.year}`;
}

export function buildLibroObrasBaseFilename(record: LibroObrasRecord): string {
  const folio = (record.folioNumero || 'SN').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const datePart = (record.fechaObra || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, '');
  return `Libro_de_Obras_Folio_${folio}_${datePart}`;
}

export function buildLibroObrasPdfFilename(record: LibroObrasRecord): string {
  return `${buildLibroObrasBaseFilename(record)}.pdf`;
}

export function buildLibroObrasDocxFilename(record: LibroObrasRecord): string {
  return `${buildLibroObrasBaseFilename(record)}.docx`;
}

export type WatermarkRotationDeg = 0 | 90 | 180 | 270;

export interface LibroObrasCustomWatermarkSlot {
  dataUrl: string | null;
  rotationDeg: WatermarkRotationDeg;
  scale: number; // 0.5 to 1.6
  offsetX: number; // -180 to 180 (SVG coords 0..1000)
  offsetY: number; // -180 to 180 (SVG coords 0..680)
  grayscale: boolean;
  removeWhiteBg: boolean;
}

export interface LibroObrasWatermarksConfig {
  civ: LibroObrasCustomWatermarkSlot;
  fjja: LibroObrasCustomWatermarkSlot;
  showCenterStrip: boolean;
}

export const LIBRO_OBRAS_WATERMARKS_STORAGE_KEY = 'sgm_libro_obras_watermarks_v1';

export function createDefaultWatermarksConfig(): LibroObrasWatermarksConfig {
  return {
    civ: {
      dataUrl: null,
      rotationDeg: 90,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      grayscale: true,
      removeWhiteBg: true,
    },
    fjja: {
      dataUrl: null,
      rotationDeg: 90,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      grayscale: true,
      removeWhiteBg: true,
    },
    showCenterStrip: true,
  };
}

export function loadLibroObrasWatermarksConfig(): LibroObrasWatermarksConfig {
  const defaults = createDefaultWatermarksConfig();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(LIBRO_OBRAS_WATERMARKS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LibroObrasWatermarksConfig>;
    return {
      civ: {
        ...defaults.civ,
        ...(parsed.civ ?? {}),
      },
      fjja: {
        ...defaults.fjja,
        ...(parsed.fjja ?? {}),
      },
      showCenterStrip:
        typeof parsed.showCenterStrip === 'boolean'
          ? parsed.showCenterStrip
          : defaults.showCenterStrip,
    };
  } catch {
    return defaults;
  }
}

export function saveLibroObrasWatermarksConfig(config: LibroObrasWatermarksConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIBRO_OBRAS_WATERMARKS_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Converts an uploaded watermark image (PNG/JPG/WebP/SVG) into a compact high-res
 * transparent PNG data URL, optionally converting to monochrome grayscale and
 * stripping near-white background pixels so it overlays cleanly on ruled lines.
 */
export async function normalizeWatermarkImageFileToPng(
  file: File,
  opts?: { grayscale?: boolean; removeWhiteBg?: boolean; maxDim?: number }
): Promise<string> {
  const grayscale = opts?.grayscale ?? true;
  const removeWhiteBg = opts?.removeWhiteBg ?? true;
  const maxDim = opts?.maxDim ?? 760;

  const rawDataUrl = await readSignatureFileAsDataUrl(file);
  if (typeof document === 'undefined') return rawDataUrl;

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || 500;
        const natH = img.naturalHeight || 500;
        const scale = Math.min(1, maxDim / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        if (grayscale || removeWhiteBg) {
          const imageData = ctx.getImageData(0, 0, w, h);
          const data = imageData.data;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const a = data[i + 3];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;

            if (grayscale) {
              data[i] = lum;
              data[i + 1] = lum;
              data[i + 2] = lum;
            }

            if (removeWhiteBg && a > 0) {
              // Smooth ramp so white backgrounds turn cleanly transparent with soft edges
              if (lum >= 242) {
                data[i + 3] = 0;
              } else if (lum >= 205) {
                const factor = (242 - lum) / (242 - 205);
                data[i + 3] = Math.round(a * factor);
              }
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }

        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('No se pudo procesar la imagen de marca de agua.'));
      }
    };
    img.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    img.src = rawDataUrl;
  });
}

/**
 * Generates the exact dual institutional watermarks seen behind the official
 * Venezuelan Libro de Obras (XVI. Control Diario de Obra):
 *   1. Left seal (rotated 90° CW): Colegio de Ingenieros de Venezuela (CIV)
 *   2. Center-right vertical text strip + subtle architectural band:
 *      Fundación Juan José Aguerrevere
 *   3. Right circular seal (rotated 90° CW): geometric FJJA monogram circle
 *
 * ViewBox matches the main table area aspect ratio (~1000 x 680).
 * Flags allow suppressing either default vector slot when a custom uploaded
 * image replaces it.
 */
export function buildLibroObrasWatermarkSvgString(
  opacity = 0.25,
  flags?: {
    includeDefaultCiv?: boolean;
    includeDefaultFjja?: boolean;
    includeCenterStrip?: boolean;
  }
): string {
  const safeOpacity = Math.max(0.08, Math.min(0.6, Number.isFinite(opacity) ? opacity : 0.25));
  const includeDefaultCiv = flags?.includeDefaultCiv ?? true;
  const includeDefaultFjja = flags?.includeDefaultFjja ?? true;
  const includeCenterStrip = flags?.includeCenterStrip ?? true;
  const strokeGray = '#6b7280';
  const fillGray = '#6b7280';
  const softBlockGray = '#9ca3af';

  const centerStripSvg = includeCenterStrip
    ? `
    <!-- 1. Subtle architectural rectangular watermark band behind center column (Col 2) -->
    <g fill="${softBlockGray}" opacity="0.42">
      <rect x="330" y="95" width="38" height="475" rx="2"/>
      <rect x="392" y="135" width="26" height="395" rx="2"/>
      <rect x="442" y="135" width="112" height="24" rx="2"/>
      <rect x="442" y="485" width="112" height="28" rx="2"/>
      <rect x="488" y="185" width="66" height="275" rx="2" opacity="0.55"/>
    </g>

    <!-- 3. Center-Right vertical rotated text strip: FUNDACIÓN JUAN JOSÉ AGUERREVERE -->
    <g transform="translate(620, 340) rotate(90)">
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="25" font-weight="700" fill="${fillGray}" letter-spacing="2.8" text-anchor="middle" x="0" y="-22" opacity="0.82">
        FUNDACIÓN
      </text>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="23" font-weight="700" fill="${fillGray}" letter-spacing="1.6" text-anchor="middle" x="0" y="6" opacity="0.82">
        JUAN JOSÉ AGUERREVERE
      </text>
    </g>`
    : '';

  const civSvg = includeDefaultCiv
    ? `
    <!-- 2. Left Watermark: Colegio de Ingenieros de Venezuela (rotated 90° CW) -->
    <g transform="translate(232, 340) rotate(90)">
      <circle cx="0" cy="0" r="218" fill="none" stroke="${strokeGray}" stroke-width="26"/>
      <circle cx="0" cy="0" r="186" fill="none" stroke="${strokeGray}" stroke-width="5"/>
      <circle cx="0" cy="0" r="142" fill="none" stroke="${strokeGray}" stroke-width="3" opacity="0.7"/>
      <path d="M -178 -62 L 178 -62" stroke="${strokeGray}" stroke-width="5" opacity="0.55"/>
      <path d="M -178 62 L 178 62" stroke="${strokeGray}" stroke-width="5" opacity="0.55"/>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="38" font-weight="800" fill="${fillGray}" letter-spacing="7" text-anchor="middle" x="0" y="-92">
        COLEGIO
      </text>
      <text font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="700" fill="${fillGray}" letter-spacing="6" text-anchor="middle" x="0" y="-12">
        DE
      </text>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="60" font-weight="900" fill="${fillGray}" letter-spacing="3" text-anchor="middle" x="0" y="42">
        INGENIEROS
      </text>
      <text font-family="Arial, Helvetica, sans-serif" font-size="42" font-weight="700" fill="${fillGray}" letter-spacing="8" text-anchor="middle" x="0" y="96">
        DE
      </text>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="44" font-weight="800" fill="${fillGray}" letter-spacing="4" text-anchor="middle" x="0" y="148">
        VENEZUELA
      </text>
    </g>`
    : '';

  const fjjaSvg = includeDefaultFjja
    ? `
    <!-- 4. Right Watermark: Fundación Juan José Aguerrevere geometric circular monogram (behind Col 3) -->
    <g transform="translate(805, 360) rotate(90)">
      <path d="M 184 0 A 184 184 0 1 1 58 -174" fill="none" stroke="${strokeGray}" stroke-width="34" stroke-linecap="butt"/>
      <path d="M 28 -182 A 184 184 0 0 1 184 0" fill="none" stroke="${strokeGray}" stroke-width="14" stroke-linecap="butt" opacity="0.5"/>
      <g fill="${fillGray}">
        <rect x="-108" y="-92" width="216" height="26"/>
        <rect x="-108" y="-92" width="26" height="178"/>
        <rect x="82" y="-92" width="26" height="118"/>
        <rect x="-56" y="-36" width="112" height="26"/>
        <rect x="-56" y="-36" width="26" height="122"/>
        <rect x="0" y="20" width="108" height="26"/>
        <rect x="-108" y="60" width="164" height="26"/>
        <rect x="30" y="60" width="78" height="26"/>
      </g>
    </g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 680" width="1000" height="680">
  <g opacity="${safeOpacity.toFixed(3)}">
    ${centerStripSvg}
    ${civSvg}
    ${fjjaSvg}
  </g>
</svg>`;
}

export function buildLibroObrasWatermarkDataUrl(
  opacity = 0.25,
  flags?: {
    includeDefaultCiv?: boolean;
    includeDefaultFjja?: boolean;
    includeCenterStrip?: boolean;
  }
): string {
  const svg = buildLibroObrasWatermarkSvgString(opacity, flags);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar imagen de marca de agua.'));
    img.src = src;
  });
}

/**
 * Rasterizes the full dual watermark composite (combining any uploaded custom
 * CIV and Fundación J.J.A. images directly via HTML Canvas + fallback vector seals)
 * into a high-resolution transparent PNG byte array for exact 1:1 embedding
 * into jsPDF and Word (.docx) documents.
 */
export async function rasterizeLibroObrasWatermarkToPng(
  opacity = 0.25,
  targetWidth = 2000,
  targetHeight = 1360,
  customConfig?: LibroObrasWatermarksConfig
): Promise<{ dataUrl: string; bytes: Uint8Array }> {
  if (typeof document === 'undefined') {
    throw new Error('La exportación requiere un navegador activo para renderizar las marcas de agua.');
  }

  const config = customConfig ?? loadLibroObrasWatermarksConfig();
  const safeOpacity = Math.max(0.08, Math.min(0.6, Number.isFinite(opacity) ? opacity : 0.25));

  const hasCustomCiv = Boolean(config.civ.dataUrl);
  const hasCustomFjja = Boolean(config.fjja.dataUrl);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo de renderizado.');
  }
  ctx.clearRect(0, 0, targetWidth, targetHeight);

  // 1. Draw base vector SVG layer (only parts not replaced by custom uploaded images)
  const shouldDrawSvg = !hasCustomCiv || !hasCustomFjja || config.showCenterStrip;
  if (shouldDrawSvg) {
    const svgDataUrl = buildLibroObrasWatermarkDataUrl(safeOpacity, {
      includeDefaultCiv: !hasCustomCiv,
      includeDefaultFjja: !hasCustomFjja,
      includeCenterStrip: config.showCenterStrip,
    });
    try {
      const svgImg = await loadImageElement(svgDataUrl);
      ctx.drawImage(svgImg, 0, 0, targetWidth, targetHeight);
    } catch {
      // Continue drawing custom images if SVG fails
    }
  }

  // Coordinate mapper from SVG 1000x680 space into target canvas resolution
  const sx = targetWidth / 1000;
  const sy = targetHeight / 680;

  const drawCustomSlot = async (
    slot: LibroObrasCustomWatermarkSlot,
    baseCx: number,
    baseCy: number,
    baseBox: number
  ) => {
    if (!slot.dataUrl) return;
    try {
      const img = await loadImageElement(slot.dataUrl);
      const natW = img.naturalWidth || 400;
      const natH = img.naturalHeight || 400;
      const targetSize = baseBox * (slot.scale || 1);
      const fit = targetSize / Math.max(natW, natH);
      const drawW = natW * fit * sx;
      const drawH = natH * fit * sy;

      ctx.save();
      ctx.globalAlpha = safeOpacity;
      ctx.translate((baseCx + (slot.offsetX || 0)) * sx, (baseCy + (slot.offsetY || 0)) * sy);
      ctx.rotate(((slot.rotationDeg || 0) * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    } catch {
      // Skip invalid image gracefully
    }
  };

  if (hasCustomCiv) {
    await drawCustomSlot(config.civ, 232, 340, 440);
  }
  if (hasCustomFjja) {
    await drawCustomSlot(config.fjja, 805, 360, 390);
  }

  const pngDataUrl = canvas.toDataURL('image/png');
  const base64 = pngDataUrl.split(',')[1] || '';
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { dataUrl: pngDataUrl, bytes };
}

/** Splits a textarea string into an array of lines preserving explicit breaks. */
export function splitTextIntoLines(value: string): string[] {
  if (!value) return [];
  return value.replace(/\r\n/g, '\n').split('\n');
}

/** Reads an uploaded signature image file into a compact PNG Data URL. */
export function readSignatureFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer la imagen de firma.'));
      }
    };
    reader.onerror = () => reject(new Error('Error leyendo archivo de firma.'));
    reader.readAsDataURL(file);
  });
}

/** Helper to convert any image data URL into PNG bytes for docx / jspdf. */
export async function imageDataUrlToPngBytes(
  dataUrl: string,
  maxWidth = 480,
  maxHeight = 160
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  if (!dataUrl || typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const naturalW = img.naturalWidth || 300;
        const naturalH = img.naturalHeight || 100;
        const scale = Math.min(1, maxWidth / naturalW, maxHeight / naturalH);
        const w = Math.max(1, Math.round(naturalW * scale));
        const h = Math.max(1, Math.round(naturalH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const pngDataUrl = canvas.toDataURL('image/png');
        const base64 = pngDataUrl.split(',')[1] || '';
        const binary = window.atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        resolve({ bytes, width: w, height: h });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}
