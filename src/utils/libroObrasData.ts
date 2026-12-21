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

/**
 * Generates the exact dual institutional watermarks seen behind the official
 * Venezuelan Libro de Obras (XVI. Control Diario de Obra):
 *   1. Left seal (rotated 90° CW): Colegio de Ingenieros de Venezuela (CIV)
 *   2. Center-right vertical text strip + subtle architectural band:
 *      Fundación Juan José Aguerrevere
 *   3. Right circular seal (rotated 90° CW): geometric FJJA monogram circle
 *
 * ViewBox matches the main table area aspect ratio (~1000 x 680).
 */
export function buildLibroObrasWatermarkSvgString(opacity = 0.25): string {
  const safeOpacity = Math.max(0.08, Math.min(0.5, Number.isFinite(opacity) ? opacity : 0.25));
  const strokeGray = '#6b7280';
  const fillGray = '#6b7280';
  const softBlockGray = '#9ca3af';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 680" width="1000" height="680">
  <g opacity="${safeOpacity.toFixed(3)}">

    <!-- 1. Subtle architectural rectangular watermark band behind center column (Col 2) -->
    <g fill="${softBlockGray}" opacity="0.42">
      <rect x="330" y="95" width="38" height="475" rx="2"/>
      <rect x="392" y="135" width="26" height="395" rx="2"/>
      <rect x="442" y="135" width="112" height="24" rx="2"/>
      <rect x="442" y="485" width="112" height="28" rx="2"/>
      <rect x="488" y="185" width="66" height="275" rx="2" opacity="0.55"/>
    </g>

    <!-- 2. Left Watermark: Colegio de Ingenieros de Venezuela (rotated 90° CW) -->
    <g transform="translate(232, 340) rotate(90)">
      <!-- Outer & inner concentric rings -->
      <circle cx="0" cy="0" r="218" fill="none" stroke="${strokeGray}" stroke-width="26"/>
      <circle cx="0" cy="0" r="186" fill="none" stroke="${strokeGray}" stroke-width="5"/>
      <circle cx="0" cy="0" r="142" fill="none" stroke="${strokeGray}" stroke-width="3" opacity="0.7"/>

      <!-- Subtle side decorative brackets inside the circular seal -->
      <path d="M -178 -62 L 178 -62" stroke="${strokeGray}" stroke-width="5" opacity="0.55"/>
      <path d="M -178 62 L 178 62" stroke="${strokeGray}" stroke-width="5" opacity="0.55"/>

      <!-- Curved institutional wordmarks (reading upright when tilted 90° CW) -->
      <defs>
        <path id="civTopArc" d="M -175 0 A 175 175 0 0 1 175 0"/>
        <path id="civBottomArc" d="M -195 10 A 195 195 0 0 0 195 10"/>
      </defs>

      <!-- Upper inner arc: COLEGIO DE INGENIEROS -->
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="38" font-weight="800" fill="${fillGray}" letter-spacing="7" text-anchor="middle" x="0" y="-92">
        COLEGIO
      </text>
      <text font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="700" fill="${fillGray}" letter-spacing="6" text-anchor="middle" x="0" y="-12">
        DE
      </text>
      <!-- Center bold dominant band: INGENIEROS -->
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="60" font-weight="900" fill="${fillGray}" letter-spacing="3" text-anchor="middle" x="0" y="42">
        INGENIEROS
      </text>
      <!-- Lower inner lines: DE / VENEZUELA -->
      <text font-family="Arial, Helvetica, sans-serif" font-size="42" font-weight="700" fill="${fillGray}" letter-spacing="8" text-anchor="middle" x="0" y="96">
        DE
      </text>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="44" font-weight="800" fill="${fillGray}" letter-spacing="4" text-anchor="middle" x="0" y="148">
        VENEZUELA
      </text>
    </g>

    <!-- 3. Center-Right vertical rotated text strip: FUNDACIÓN JUAN JOSÉ AGUERREVERE -->
    <g transform="translate(620, 340) rotate(90)">
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="25" font-weight="700" fill="${fillGray}" letter-spacing="2.8" text-anchor="middle" x="0" y="-22" opacity="0.82">
        FUNDACIÓN
      </text>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="23" font-weight="700" fill="${fillGray}" letter-spacing="1.6" text-anchor="middle" x="0" y="6" opacity="0.82">
        JUAN JOSÉ AGUERREVERE
      </text>
    </g>

    <!-- 4. Right Watermark: Fundación Juan José Aguerrevere geometric circular monogram (behind Col 3) -->
    <g transform="translate(805, 360) rotate(90)">
      <!-- Thick broken outer ring matching the real printed sheet -->
      <path d="M 184 0 A 184 184 0 1 1 58 -174" fill="none" stroke="${strokeGray}" stroke-width="34" stroke-linecap="butt"/>
      <path d="M 28 -182 A 184 184 0 0 1 184 0" fill="none" stroke="${strokeGray}" stroke-width="14" stroke-linecap="butt" opacity="0.5"/>

      <!-- Stylized interlocking architectural monogram (F-J-J-A) -->
      <g fill="${fillGray}">
        <!-- Outer square bracket frame -->
        <rect x="-108" y="-92" width="216" height="26"/>
        <rect x="-108" y="-92" width="26" height="178"/>
        <rect x="82" y="-92" width="26" height="118"/>
        <!-- Inner interlocking cross/L bars -->
        <rect x="-56" y="-36" width="112" height="26"/>
        <rect x="-56" y="-36" width="26" height="122"/>
        <rect x="0" y="20" width="108" height="26"/>
        <rect x="-108" y="60" width="164" height="26"/>
        <!-- Top corner accent block -->
        <rect x="30" y="60" width="78" height="26"/>
      </g>
    </g>
  </g>
</svg>`;
}

export function buildLibroObrasWatermarkDataUrl(opacity = 0.25): string {
  const svg = buildLibroObrasWatermarkSvgString(opacity);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Rasterizes the watermark SVG into a high-resolution transparent PNG byte array
 * for exact 1:1 embedding into jsPDF and Word (.docx) documents.
 */
export async function rasterizeLibroObrasWatermarkToPng(
  opacity = 0.25,
  targetWidth = 2000,
  targetHeight = 1360
): Promise<{ dataUrl: string; bytes: Uint8Array }> {
  const svgDataUrl = buildLibroObrasWatermarkDataUrl(opacity);

  if (typeof document === 'undefined') {
    throw new Error('La exportación requiere un navegador activo para renderizar las marcas de agua.');
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo inicializar el lienzo de renderizado.'));
          return;
        }
        ctx.clearRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const pngDataUrl = canvas.toDataURL('image/png');
        const base64 = pngDataUrl.split(',')[1] || '';
        const binary = window.atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        resolve({ dataUrl: pngDataUrl, bytes });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Error rasterizando marcas de agua.'));
      }
    };
    img.onerror = () => reject(new Error('No se pudo cargar la marca de agua vectorial.'));
    img.src = svgDataUrl;
  });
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
