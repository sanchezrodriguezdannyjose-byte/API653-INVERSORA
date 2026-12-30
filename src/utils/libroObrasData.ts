import { emitLocalStoreChanged } from './cloudSyncBus';

export interface LibroObrasPartidaEntry {
  codigo: string;
  descripcion: string;
  unidad?: string;
  faseNumero?: number;
  faseDetalle?: string;
  culminada?: boolean;
  fechaCulminacion?: string; // YYYY-MM-DD (Mon–Fri) target completion date
}

export interface LibroObrasRecord {
  id: string;
  folioNumero: string;
  fechaObra: string; // YYYY-MM-DD (top right box)
  fechaFirma: string; // legacy optional field kept for backward compatibility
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
  opacidadMarcaAgua: number; // 0.1 to 0.55 (default 0.25)
  estiloManuscrito?: boolean; // handwritten ballpoint ink style for filled-in entries (default true)
  selectedPartidas?: string[];
  partidaEntries?: LibroObrasPartidaEntry[];
  updatedAt: string;
}

export const LIBRO_OBRAS_STORAGE_KEY = 'sgm_libro_obras_records_v1';
export const LIBRO_OBRAS_WATERMARKS_DEFAULT_KEY = 'sgm_libro_obras_watermarks_default_v1';
export const LIBRO_OBRAS_FOLIO_ANCHOR_KEY = 'sgm_libro_obras_folio_anchor_v1';
export const LIBRO_OBRAS_MANUSCRITO_STORAGE_KEY = 'sgm_libro_obras_manuscrito_v1';

export function loadLibroObrasManuscritoDefault(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(LIBRO_OBRAS_MANUSCRITO_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveLibroObrasManuscritoDefault(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIBRO_OBRAS_MANUSCRITO_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
}

export function createPage68PhotoSampleFields(): Partial<LibroObrasRecord> {
  return {
    folioNumero: '68',
    fechaObra: '2026-11-19',
    tanqueRef: 'T-23-01',
    movimientoPersonal:
      'Ing. Residente, coordinador\nSIHO, chofer de ambulancia,\nPlanificador, Obreros',
    personalInspeccion: 'Ing. Gustavo Fajardo (PDVSA)',
    maquinariaEquipo:
      'camion plataforma,\nambulancia, Planta\nelectrica, rotomartillos',
    descripcionLabor:
      '-Charla de seguridad: Inducción\nSIHO, Permiso de Trabajo\n\n-Remoción de fibra de vidrio\nexistente en el piso del\nTanque y en las paredes\ninternas a una altura de\n(7m) en toda la periferia\ninterior del Tanque. T23-01',
    observaciones:
      'Medición de parámetros\natmosférico con valores\nnormales.',
    estadoTiempo: 'Soleado',
    horasTrabajadas: '08 Hors.',
    resumenPartida: 'Partida: 6.10.2',
    estiloManuscrito: true,
  };
}

export const LIBRO_OBRAS_COLUMN_RATIOS = {
  col1: 0.335, // Movimiento de Personal (33.5%)
  col2: 0.41, // Descripción de la Labor Diaria (41.0%)
  col3: 0.255, // Observaciones (25.5%)
} as const;

export const LIBRO_OBRAS_TOTAL_BODY_ROWS = 16;

export const LIBRO_OBRAS_LAYOUT_STORAGE_KEY = 'sgm_libro_obras_cell_layout_v2';

export interface LibroObrasCellLayoutConfig {
  /** Column 1 (Movimiento de Personal) width in % (default 33.5, range 16..45) */
  col1Pct: number;
  /** Column 2 (Descripción de la Labor Diaria) width in % (default 41.0, range 20..58) */
  col2Pct: number;
  /** Main header row height in mm (default 15.6, range 6..20) */
  headerHeightMm: number;
  /** Each of the 16 ruled body rows height in mm (default 7.75, range 4.5..10.5) */
  bodyRowHeightMm: number;
  /** Resumen de Actividades por Partida header height in mm (default 8.0, range 4..12) */
  resumenHeaderHeightMm: number;
  /** Resumen de Actividades por Partida body height in mm (default 12.5, range 10..40) */
  resumenBodyHeightMm: number;
  /** Total height of the bottom signature block in mm (default 32.0, range 16..42) */
  signatureHeightMm: number;
}

export const LIBRO_OBRAS_DEFAULT_TOTAL_HEIGHT_MM = 192.1;
export const LIBRO_OBRAS_MAX_ONE_PAGE_HEIGHT_MM = 194.5;

export function createDefaultLibroObrasCellLayout(): LibroObrasCellLayoutConfig {
  return {
    col1Pct: 33.5,
    col2Pct: 41,
    headerHeightMm: 15.6,
    bodyRowHeightMm: 7.75,
    resumenHeaderHeightMm: 8,
    resumenBodyHeightMm: 12.5,
    signatureHeightMm: 32,
  };
}

function clampLayoutNumber(val: unknown, fallback: number, min: number, max: number, decimals = 2): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(max, Math.max(min, num));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

export function normalizeLibroObrasCellLayout(
  partial?: Partial<LibroObrasCellLayoutConfig> | null
): LibroObrasCellLayoutConfig {
  const base = createDefaultLibroObrasCellLayout();
  let col1Pct = clampLayoutNumber(partial?.col1Pct, base.col1Pct, 16, 45, 1);
  let col2Pct = clampLayoutNumber(partial?.col2Pct, base.col2Pct, 20, 58, 1);
  // Ensure Column 3 (Observaciones / Estado / Firmas) always has at least 18% width
  if (col1Pct + col2Pct > 82) {
    col2Pct = Math.max(20, Math.round((82 - col1Pct) * 10) / 10);
    if (col1Pct + col2Pct > 82) {
      col1Pct = Math.round((82 - col2Pct) * 10) / 10;
    }
  }
  return {
    col1Pct,
    col2Pct,
    headerHeightMm: clampLayoutNumber(partial?.headerHeightMm, base.headerHeightMm, 6, 20, 1),
    bodyRowHeightMm: clampLayoutNumber(partial?.bodyRowHeightMm, base.bodyRowHeightMm, 4.5, 10.5, 2),
    resumenHeaderHeightMm: clampLayoutNumber(partial?.resumenHeaderHeightMm, base.resumenHeaderHeightMm, 4, 12, 1),
    resumenBodyHeightMm: clampLayoutNumber(partial?.resumenBodyHeightMm, base.resumenBodyHeightMm, 10, 40, 1),
    signatureHeightMm: clampLayoutNumber(partial?.signatureHeightMm, base.signatureHeightMm, 16, 42, 1),
  };
}

export function computeLibroObrasCellLayoutMetrics(
  layout?: Partial<LibroObrasCellLayoutConfig> | null
) {
  const norm = normalizeLibroObrasCellLayout(layout);
  const col3Pct = Math.round((100 - norm.col1Pct - norm.col2Pct) * 10) / 10;
  const totalTableHeightMm =
    Math.round(
      (norm.headerHeightMm +
        LIBRO_OBRAS_TOTAL_BODY_ROWS * norm.bodyRowHeightMm +
        norm.resumenHeaderHeightMm +
        norm.resumenBodyHeightMm +
        norm.signatureHeightMm) *
        10
    ) / 10;
  return {
    layout: norm,
    col1Ratio: norm.col1Pct / 100,
    col2Ratio: norm.col2Pct / 100,
    col3Ratio: col3Pct / 100,
    col3Pct,
    totalTableHeightMm,
    fitsOnePage: totalTableHeightMm <= LIBRO_OBRAS_MAX_ONE_PAGE_HEIGHT_MM,
  };
}

export function loadLibroObrasCellLayout(): LibroObrasCellLayoutConfig {
  if (typeof window === 'undefined') return createDefaultLibroObrasCellLayout();
  try {
    const raw = window.localStorage.getItem(LIBRO_OBRAS_LAYOUT_STORAGE_KEY);
    if (!raw) return createDefaultLibroObrasCellLayout();
    const parsed = JSON.parse(raw) as Partial<LibroObrasCellLayoutConfig>;
    return normalizeLibroObrasCellLayout(parsed);
  } catch {
    return createDefaultLibroObrasCellLayout();
  }
}

export function saveLibroObrasCellLayout(layout: LibroObrasCellLayoutConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LIBRO_OBRAS_LAYOUT_STORAGE_KEY,
      JSON.stringify(normalizeLibroObrasCellLayout(layout))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export const LIBRO_OBRAS_PAGE_MIN = 32;
export const LIBRO_OBRAS_PAGE_MAX = 76;

/**
 * Returns the next correlative page number within the 32–76 physical book range.
 * Passing page 76 (or any number >= 76) wraps back to page 32 to start a new book.
 */
export function getNextLibroPageNumber(current: number): {
  page: number;
  startedNewBook: boolean;
} {
  if (!Number.isFinite(current) || current < 1) {
    return { page: LIBRO_OBRAS_PAGE_MIN, startedNewBook: false };
  }
  const intVal = Math.floor(current);
  if (intVal >= LIBRO_OBRAS_PAGE_MAX) {
    return { page: LIBRO_OBRAS_PAGE_MIN, startedNewBook: true };
  }
  return { page: intVal + 1, startedNewBook: false };
}

/**
 * Advances a starting page number by `offset` steps inside the 32–76 book cycle
 * (e.g. start = 75: 0→75, 1→76, 2→32, 3→33).
 */
export function advanceLibroPageNumber(start: number, offset: number): number {
  let page =
    Number.isFinite(start) && start >= 1 ? Math.floor(start) : LIBRO_OBRAS_PAGE_MIN;
  if (page > LIBRO_OBRAS_PAGE_MAX) {
    page = LIBRO_OBRAS_PAGE_MIN;
  }
  const steps = Math.max(0, Math.floor(offset));
  for (let i = 0; i < steps; i += 1) {
    page = page >= LIBRO_OBRAS_PAGE_MAX ? LIBRO_OBRAS_PAGE_MIN : page + 1;
  }
  return page;
}

export function createBlankLibroObrasRecord(
  folioNumero = '52',
  wmDefaults?: { mostrarMarcasDeAgua?: boolean; opacidadMarcaAgua?: number }
): LibroObrasRecord {
  const savedDefaults = loadPermanentWatermarkDefaults();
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
    mostrarMarcasDeAgua:
      wmDefaults?.mostrarMarcasDeAgua ?? savedDefaults?.mostrarMarcasDeAgua ?? true,
    opacidadMarcaAgua:
      wmDefaults?.opacidadMarcaAgua ?? savedDefaults?.opacidadMarcaAgua ?? 0.25,
    estiloManuscrito: loadLibroObrasManuscritoDefault(),
    selectedPartidas: [],
    partidaEntries: [],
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
    emitLocalStoreChanged('libro_obras_pages');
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

function formatUtcDateYmd(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Ensures a YYYY-MM-DD date falls on a weekday (Mon–Fri).
 * Saturdays shift +2 days to Monday; Sundays shift +1 day to Monday.
 */
export function normalizeToNextBusinessDayYmd(ymd: string): {
  ymd: string;
  shiftedFromWeekend: boolean;
} {
  const parts = splitIsoDateParts(ymd);
  if (!parts) return { ymd: (ymd || '').trim(), shiftedFromWeekend: false };
  const dt = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  const day = dt.getUTCDay();
  if (day === 6) {
    dt.setUTCDate(dt.getUTCDate() + 2);
    return { ymd: formatUtcDateYmd(dt), shiftedFromWeekend: true };
  }
  if (day === 0) {
    dt.setUTCDate(dt.getUTCDate() + 1);
    return { ymd: formatUtcDateYmd(dt), shiftedFromWeekend: true };
  }
  return { ymd: formatUtcDateYmd(dt), shiftedFromWeekend: false };
}

/**
 * Returns the next correlative business day (skipping Saturdays and Sundays)
 * after `baseYmd` (or after the latest saved record date, or today if none exist).
 */
export function getNextBusinessDayYmd(
  baseYmd?: string,
  fallbackRecords: LibroObrasRecord[] = []
): string {
  let seed = splitIsoDateParts(baseYmd || '') ? (baseYmd || '').trim() : '';
  if (!seed) {
    const validDates = fallbackRecords
      .map((r) => (r.fechaObra || '').trim())
      .filter((d) => splitIsoDateParts(d) !== null)
      .sort();
    if (validDates.length > 0) {
      seed = validDates[validDates.length - 1];
    }
  }
  if (!seed) {
    return normalizeToNextBusinessDayYmd(getTodayLocalYmd()).ymd;
  }
  const parts = splitIsoDateParts(seed)!;
  const dt = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  do {
    dt.setUTCDate(dt.getUTCDate() + 1);
  } while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6);
  return formatUtcDateYmd(dt);
}

/**
 * Returns all correlative business days (Mon–Fri, skipping Sat/Sun) strictly AFTER
 * `startYmd` up to and including `endYmd`, capped at `maxDays` pages.
 */
export function listBusinessDaysBetween(
  startYmd: string,
  endYmd: string,
  maxDays = 60
): string[] {
  const startNorm = normalizeToNextBusinessDayYmd(startYmd).ymd;
  const endNorm = normalizeToNextBusinessDayYmd(endYmd).ymd;
  const startParts = splitIsoDateParts(startNorm);
  const endParts = splitIsoDateParts(endNorm);
  if (!startParts || !endParts || endNorm <= startNorm) return [];

  const dt = new Date(
    Date.UTC(Number(startParts.year), Number(startParts.month) - 1, Number(startParts.day))
  );
  const result: string[] = [];
  const limit = Math.max(1, Math.min(120, Math.round(maxDays)));
  while (result.length < limit) {
    dt.setUTCDate(dt.getUTCDate() + 1);
    const dow = dt.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const candidate = formatUtcDateYmd(dt);
    if (candidate > endNorm) break;
    result.push(candidate);
  }
  return result;
}

/**
 * Generates `count` correlative YYYY-MM-DD dates starting at `startYmd`
 * (inclusive). When `skipWeekends` is true, Saturdays and Sundays are skipped
 * (so if `startYmd` falls on a weekend it shifts to the next Monday).
 */
export function buildCorrelativeDateSequence(
  startYmd: string,
  count: number,
  skipWeekends = true
): string[] {
  const total = Math.max(0, Math.min(200, Math.round(count)));
  if (total === 0) return [];
  const raw = (startYmd || '').trim();
  const seed = skipWeekends ? normalizeToNextBusinessDayYmd(raw).ymd : raw;
  const startParts = splitIsoDateParts(seed);
  if (!startParts) return [];

  const dt = new Date(
    Date.UTC(Number(startParts.year), Number(startParts.month) - 1, Number(startParts.day))
  );
  const dates: string[] = [];
  for (let i = 0; i < total; i += 1) {
    if (i > 0) {
      do {
        dt.setUTCDate(dt.getUTCDate() + 1);
      } while (skipWeekends && (dt.getUTCDay() === 0 || dt.getUTCDay() === 6));
    }
    dates.push(formatUtcDateYmd(dt));
  }
  return dates;
}

export function buildLibroObrasBaseFilename(record: LibroObrasRecord): string {
  const pagina = (record.folioNumero || 'SN').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const datePart = (record.fechaObra || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, '');
  return `Libro_de_Obras_Pagina_${pagina}_${datePart}`;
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
  scale: number; // 0.4 to 1.8 (uniform zoom)
  scaleX?: number; // 0.4 to 2.2 (independent horizontal stretch on page)
  scaleY?: number; // 0.4 to 2.2 (independent vertical stretch on page)
  offsetX: number; // -220 to 220 (SVG coords 0..1000)
  offsetY: number; // -220 to 220 (SVG coords 0..680)
  grayscale: boolean;
  removeWhiteBg: boolean;
}

export interface LibroObrasWatermarksConfig {
  civ: LibroObrasCustomWatermarkSlot;
  fjja: LibroObrasCustomWatermarkSlot;
  showCenterStrip: boolean;
}

export interface LibroObrasPermanentWatermarkPrefs {
  config: LibroObrasWatermarksConfig;
  mostrarMarcasDeAgua: boolean;
  opacidadMarcaAgua: number;
  savedAt: string;
}

export const LIBRO_OBRAS_WATERMARKS_STORAGE_KEY = 'sgm_libro_obras_watermarks_v1';

export function createDefaultWatermarksConfig(): LibroObrasWatermarksConfig {
  return {
    civ: {
      dataUrl: null,
      rotationDeg: 90,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      grayscale: true,
      removeWhiteBg: true,
    },
    fjja: {
      dataUrl: null,
      rotationDeg: 90,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      grayscale: true,
      removeWhiteBg: true,
    },
    showCenterStrip: true,
  };
}

function mergeWatermarkSlot(
  base: LibroObrasCustomWatermarkSlot,
  partial?: Partial<LibroObrasCustomWatermarkSlot>
): LibroObrasCustomWatermarkSlot {
  return {
    ...base,
    ...(partial ?? {}),
    scaleX:
      typeof partial?.scaleX === 'number' && Number.isFinite(partial.scaleX)
        ? partial.scaleX
        : base.scaleX ?? 1,
    scaleY:
      typeof partial?.scaleY === 'number' && Number.isFinite(partial.scaleY)
        ? partial.scaleY
        : base.scaleY ?? 1,
  };
}

export function loadPermanentWatermarkDefaults(): LibroObrasPermanentWatermarkPrefs | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LIBRO_OBRAS_WATERMARKS_DEFAULT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LibroObrasPermanentWatermarkPrefs>;
    if (!parsed || !parsed.config) return null;
    const base = createDefaultWatermarksConfig();
    return {
      config: {
        civ: mergeWatermarkSlot(base.civ, parsed.config.civ),
        fjja: mergeWatermarkSlot(base.fjja, parsed.config.fjja),
        showCenterStrip:
          typeof parsed.config.showCenterStrip === 'boolean'
            ? parsed.config.showCenterStrip
            : base.showCenterStrip,
      },
      mostrarMarcasDeAgua:
        typeof parsed.mostrarMarcasDeAgua === 'boolean' ? parsed.mostrarMarcasDeAgua : true,
      opacidadMarcaAgua:
        typeof parsed.opacidadMarcaAgua === 'number' && Number.isFinite(parsed.opacidadMarcaAgua)
          ? parsed.opacidadMarcaAgua
          : 0.25,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function savePermanentWatermarkDefaults(
  config: LibroObrasWatermarksConfig,
  mostrarMarcasDeAgua: boolean,
  opacidadMarcaAgua: number
): LibroObrasPermanentWatermarkPrefs {
  const payload: LibroObrasPermanentWatermarkPrefs = {
    config,
    mostrarMarcasDeAgua,
    opacidadMarcaAgua,
    savedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LIBRO_OBRAS_WATERMARKS_DEFAULT_KEY, JSON.stringify(payload));
      window.localStorage.setItem(LIBRO_OBRAS_WATERMARKS_STORAGE_KEY, JSON.stringify(config));
      emitLocalStoreChanged('libro_obras_config');
    } catch {
      // Ignore storage quota errors
    }
  }
  return payload;
}

export function loadLibroObrasWatermarksConfig(): LibroObrasWatermarksConfig {
  const baseDefaults = createDefaultWatermarksConfig();
  const permanent = loadPermanentWatermarkDefaults();
  const defaults = permanent?.config ?? baseDefaults;
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(LIBRO_OBRAS_WATERMARKS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LibroObrasWatermarksConfig>;
    return {
      civ: mergeWatermarkSlot(defaults.civ, parsed.civ),
      fjja: mergeWatermarkSlot(defaults.fjja, parsed.fjja),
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
    emitLocalStoreChanged('libro_obras_config');
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLibroObrasFolioAnchor(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LIBRO_OBRAS_FOLIO_ANCHOR_KEY);
    if (!raw) return null;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function saveLibroObrasFolioAnchor(folio: string | number): void {
  if (typeof window === 'undefined') return;
  const n = typeof folio === 'number' ? folio : parseInt(String(folio).replace(/\D/g, ''), 10);
  if (!Number.isFinite(n) || n <= 0) return;
  try {
    window.localStorage.setItem(LIBRO_OBRAS_FOLIO_ANCHOR_KEY, String(n));
    emitLocalStoreChanged('libro_obras_config');
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Formats a concise activity phrase from a verbose ComputoMetricItem description
 * suitable for the daily work log (Descripción de la Labor Diaria).
 */
export function summarizePartidaActivity(descripcion: string, maxChars = 92): string {
  const clean = (descripcion || '')
    .replace(/\s+/g, ' ')
    .replace(/["“”]/g, '"')
    .trim();
  if (!clean) return '';
  const firstClause = clean.split(/\. (?=[A-ZÁÉÍÓÚÑ])|;|\bincluye\b|\bsegún\b/i)[0]?.trim() || clean;
  if (firstClause.length <= maxChars) return firstClause.replace(/[,.;:]+$/, '');
  const trimmed = firstClause.slice(0, maxChars - 1);
  const lastSpace = trimmed.lastIndexOf(' ');
  return `${(lastSpace > 40 ? trimmed.slice(0, lastSpace) : trimmed).replace(/[,.;:]+$/, '')}…`;
}

/**
 * Wraps plain text into lines of at most `maxChars` characters so every word
 * fits cleanly inside ruled cells on screen without horizontal truncation.
 */
export function wrapTextLinesByWidth(text: string, maxChars: number): string[] {
  const raw = (text || '').replace(/\r\n/g, '\n');
  if (!raw.trim()) return [];
  const out: string[] = [];
  raw.split('\n').forEach((paragraph) => {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      out.push('');
      return;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    words.forEach((word) => {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        out.push(current);
        current = word;
      }
    });
    if (current) out.push(current);
  });
  return out;
}

export interface LibroObrasAutoFillResult {
  descripcionLabor: string;
  observaciones: string;
  horasTrabajadas: string;
  personalInspeccion: string;
  movimientoPersonal: string;
  maquinariaEquipo: string;
  resumenPartida: string;
}

/**
 * Normalizes whitespace in a partida description without abbreviating or truncating any text.
 */
export function normalizeFullPartidaDescription(descripcion: string): string {
  return (descripcion || '').replace(/\s+/g, ' ').replace(/["“”]/g, '"').trim();
}

/**
 * Builds the complete, detailed description of a contract partida according to
 * its documented scope (`alcanceCompleto` from EETT or `alcanceTecnico` fallback),
 * applicable technical norms, and specification page reference without abbreviating.
 */
export function buildDetailedPartidaDescription(item: {
  descripcion: string;
  alcanceTecnico?: string;
  alcanceCompleto?: string;
  normasAplicables?: string[];
  paginaAlcanceRef?: string;
}): string {
  const title = normalizeFullPartidaDescription(item.descripcion).replace(/\.+$/, '');
  const eettScope = normalizeFullPartidaDescription(item.alcanceCompleto || '');
  const fallbackScope = normalizeFullPartidaDescription(item.alcanceTecnico || '');
  const scope = eettScope || fallbackScope;

  let base = title;
  if (scope) {
    const scopeLower = scope.toLowerCase();
    const titleLower = title.toLowerCase();
    if (!title || scopeLower.startsWith(titleLower)) {
      base = scope;
    } else {
      base = `${title} — ${scope}`;
    }
  }

  const norms = Array.isArray(item.normasAplicables)
    ? Array.from(new Set(item.normasAplicables.map((n) => (n || '').trim()).filter(Boolean)))
    : [];
  const docRef = (item.paginaAlcanceRef || '').trim();
  const baseLower = base.toLowerCase();
  const missingNorms = norms.filter((n) => !baseLower.includes(n.toLowerCase()));

  const suffixes: string[] = [];
  if (missingNorms.length > 0) {
    suffixes.push(`Normas: ${missingNorms.join(', ')}`);
  }
  if (docRef) {
    suffixes.push(`Doc.: ${docRef}`);
  }
  if (suffixes.length === 0) return base;
  return `${base.replace(/\.+$/, '')}. (${suffixes.join(' · ')})`;
}

/**
 * Extracts all unique partida codes found in Resumen de Actividades por Partida,
 * supporting both clean lines ("Partidas 6.1.3, 6.1.1") and legacy lines
 * ("Part. 6.1.3: Instalaciones provisionales (act)").
 */
export function extractPartidaCodesFromResumen(text: string): string[] {
  const codes: string[] = [];
  const pushCode = (raw: string) => {
    const clean = (raw || '').trim().replace(/[.,;:]+$/, '');
    if (!clean || !/\d/.test(clean)) return;
    if (!codes.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      codes.push(clean);
    }
  };

  (text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      const legacyMatch = line.match(/^part(?:ida|\.)\s*([0-9]+(?:\.[0-9a-zA-Z]+)*)\s*:/i);
      if (legacyMatch) {
        pushCode(legacyMatch[1]);
        return;
      }
      const listMatch = line.match(/^partidas?\s*:?\s+(.+)$/i);
      if (listMatch) {
        listMatch[1]
          .split(/[,;]+/)
          .forEach((tok) => pushCode(tok));
      }
    });

  return codes;
}

/**
 * Formats the Resumen de Actividades por Partida line containing ONLY "Partida"/"Partidas"
 * and their numbers, with NO description.
 */
export function formatResumenPartidasNumbersLine(codes: string[]): string {
  const unique = Array.from(
    new Set(codes.map((c) => (c || '').trim().replace(/[.,;:]+$/, '')).filter(Boolean))
  );
  if (unique.length === 0) return '';
  if (unique.length === 1) return `Partida ${unique[0]}`;
  return `Partidas ${unique.join(', ')}`;
}

/**
 * Replaces the "Partida"/"Partidas" line inside Resumen de Actividades por Partida
 * strictly with `nextCodes`, while preserving any unrelated custom note lines.
 */
export function replaceResumenPartidaCodes(existing: string, nextCodes: string[]): string {
  const nonPartidaLines: string[] = [];
  (existing || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      if (/^part(?:ida|\.)\s*[0-9]+(?:\.[0-9a-zA-Z]+)*\s*:/i.test(line)) return;
      if (/^partidas?\s*:?\s+(.+)$/i.test(line)) return;
      nonPartidaLines.push(line);
    });

  const codeLine = formatResumenPartidasNumbersLine(nextCodes);
  return codeLine ? [...nonPartidaLines, codeLine].join('\n') : nonPartidaLines.join('\n');
}

/**
 * Normalizes Resumen de Actividades por Partida by stripping any descriptions from
 * legacy "Part. X: ..." / "Partida X: ..." lines and merging all partida numbers into
 * a single clean line ("Partida X" or "Partidas X, Y"), preserving unrelated custom lines.
 */
export function mergeResumenPartidaText(existing: string, newCodesOrLines: string[] = []): string {
  const nonPartidaLines: string[] = [];
  const combinedCodes: string[] = [];

  const pushCode = (raw: string) => {
    const clean = (raw || '').trim().replace(/[.,;:]+$/, '');
    if (!clean) return;
    if (!combinedCodes.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      combinedCodes.push(clean);
    }
  };

  (existing || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      const legacyMatch = line.match(/^part(?:ida|\.)\s*([0-9]+(?:\.[0-9a-zA-Z]+)*)\s*:/i);
      if (legacyMatch) {
        pushCode(legacyMatch[1]);
        return;
      }
      const listMatch = line.match(/^partidas?\s*:?\s+(.+)$/i);
      if (listMatch) {
        const beforeColon = listMatch[1].split(':')[0] || '';
        beforeColon.split(/[,;]+/).forEach((tok) => {
          if (/\d/.test(tok)) pushCode(tok);
        });
        return;
      }
      nonPartidaLines.push(line);
    });

  newCodesOrLines.forEach((entry) => {
    const clean = entry.trim();
    if (!clean) return;
    const legacyMatch = clean.match(/^part(?:ida|\.)\s*([0-9]+(?:\.[0-9a-zA-Z]+)*)\s*:/i);
    if (legacyMatch) {
      pushCode(legacyMatch[1]);
      return;
    }
    const stripped = clean.replace(/^partidas?\s*:?\s+/i, '').split(':')[0] || '';
    stripped
      .split(/[,;]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((code) => pushCode(code));
  });

  const codeLine = formatResumenPartidasNumbersLine(combinedCodes);
  return codeLine ? [...nonPartidaLines, codeLine].join('\n') : nonPartidaLines.join('\n');
}

/**
 * Generates the exact standardized daily control entries for the selected
 * contract or custom partidas:
 *   - Descripción de la Labor Diaria: SIHO talk + FULL unabbreviated detailed description of each partida
 *   - Resumen de Actividades por Partida: ONLY "Partida"/"Partidas" and their numbers (no description)
 */
export function buildLibroObrasAutoFillFromPartidas(
  partidas: Array<{
    codigo: string;
    descripcion: string;
    unidad?: string;
    cantidad?: number;
    faseNumero?: number;
    faseDetalle?: string;
    culminada?: boolean;
    fechaCulminacion?: string;
  }>
): LibroObrasAutoFillResult {
  const safetyTalk =
    'Charla de seguridad: Inducción SIHO, Permisos de Trabajo y manejo seguro de cargas.';

  const laborDetails =
    partidas.length > 0
      ? partidas.map((p) => {
          const faseNum =
            typeof p.faseNumero === 'number' && Number.isFinite(p.faseNumero) && p.faseNumero > 0
              ? Math.round(p.faseNumero)
              : undefined;
          const faseTag = p.culminada
            ? ` (Fase ${faseNum ?? 1} — Culminación)`
            : faseNum && faseNum > 1
              ? ` (Fase ${faseNum} — Continuación)`
              : faseNum === 1
                ? ' (Fase 1 — Inicio)'
                : '';
          const detalle = (p.faseDetalle || '').replace(/\s+/g, ' ').trim();
          const detailSuffix = detalle ? ` · Desarrollo de la fase: ${detalle}` : '';
          return `- Partida ${p.codigo}${faseTag}: ${normalizeFullPartidaDescription(p.descripcion)}${detailSuffix}`;
        })
      : ['- Ejecución de actividades programadas según planificación diaria.'];

  const resumenOnlyCodes = formatResumenPartidasNumbersLine(partidas.map((p) => p.codigo));

  return {
    descripcionLabor: [safetyTalk, ...laborDetails].join('\n'),
    observaciones: 'Medición de parámetros atmosféricos con valores normales',
    horasTrabajadas: '08 Horas',
    personalInspeccion: 'Ing. Gustavo Fajardo (PDVSA)',
    movimientoPersonal:
      'Ing. Residente, Coordinador SIHO, Planificador,\nChofer de Ambulancia, personal operativo',
    maquinariaEquipo:
      'Camión Plataforma, Planta eléctrica,\nAmbulancias, Compresor de aire, sopladores',
    resumenPartida: resumenOnlyCodes,
  };
}

/**
 * Carries forward every partida from the previous page that has NOT been marked
 * as `culminada` (and whose optional `fechaCulminacion` has not already passed).
 * When `nextBusinessDate` matches a partida's `fechaCulminacion`, it is carried
 * forward marked as `culminada: true` (`Fase N — Culminación`) and will stop
 * carrying forward on subsequent pages so new partidas can begin.
 */
export function carryForwardActivePartidaEntries(
  entries?: LibroObrasPartidaEntry[],
  nextBusinessDate?: string
): LibroObrasPartidaEntry[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const nextDateValid = Boolean(nextBusinessDate && splitIsoDateParts(nextBusinessDate));
  return entries
    .filter((entry) => {
      if (!entry || entry.codigo.trim().length === 0) return false;
      if (entry.culminada === true) return false;
      if (
        nextDateValid &&
        entry.fechaCulminacion &&
        splitIsoDateParts(entry.fechaCulminacion) &&
        nextBusinessDate! > entry.fechaCulminacion
      ) {
        return false;
      }
      return true;
    })
    .map((entry) => {
      const prevPhase =
        typeof entry.faseNumero === 'number' &&
        Number.isFinite(entry.faseNumero) &&
        entry.faseNumero > 0
          ? Math.round(entry.faseNumero)
          : 1;
      const targetEnd =
        entry.fechaCulminacion && splitIsoDateParts(entry.fechaCulminacion)
          ? entry.fechaCulminacion
          : undefined;
      const reachesCulminationToday = Boolean(
        nextDateValid && targetEnd && nextBusinessDate === targetEnd
      );
      return {
        codigo: entry.codigo,
        descripcion: entry.descripcion,
        unidad: entry.unidad,
        faseNumero: prevPhase + 1,
        faseDetalle: '',
        culminada: reachesCulminationToday,
        ...(targetEnd ? { fechaCulminacion: targetEnd } : {}),
      };
    });
}

/**
 * Builds the standardized next-page fields when continuing unfinished partidas
 * from the previous page, placing the regulatory SIHO/permits line first, then
 * each carried-over partida with its incremented phase label, and preserving
 * the previous page's daily support fields when present.
 */
export function buildPhaseCarryOverAutoFill(
  previousRecord: LibroObrasRecord,
  nextEntries: LibroObrasPartidaEntry[]
): LibroObrasAutoFillResult {
  const filled = buildLibroObrasAutoFillFromPartidas(nextEntries);
  return {
    descripcionLabor: filled.descripcionLabor,
    observaciones: previousRecord.observaciones.trim() || filled.observaciones,
    horasTrabajadas: previousRecord.horasTrabajadas.trim() || filled.horasTrabajadas,
    personalInspeccion: previousRecord.personalInspeccion.trim() || filled.personalInspeccion,
    movimientoPersonal: previousRecord.movimientoPersonal.trim() || filled.movimientoPersonal,
    maquinariaEquipo: previousRecord.maquinariaEquipo.trim() || filled.maquinariaEquipo,
    resumenPartida: filled.resumenPartida,
  };
}

/**
 * Returns true when a Libro de Obras page has no user-entered activity content yet.
 */
export function isLibroObrasPageContentEmpty(rec: LibroObrasRecord): boolean {
  const hasPartidas =
    (Array.isArray(rec.partidaEntries) && rec.partidaEntries.length > 0) ||
    (Array.isArray(rec.selectedPartidas) && rec.selectedPartidas.length > 0);
  if (hasPartidas) return false;
  return (
    !rec.descripcionLabor.trim() &&
    !rec.resumenPartida.trim() &&
    !rec.observaciones.trim() &&
    !rec.movimientoPersonal.trim() &&
    !rec.maquinariaEquipo.trim()
  );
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
    <g fill="${softBlockGray}" opacity="0.46">
      <rect x="332" y="128" width="52" height="424" rx="2"/>
      <rect x="398" y="128" width="38" height="424" rx="2"/>
      <rect x="448" y="128" width="124" height="22" rx="2"/>
      <rect x="448" y="530" width="124" height="22" rx="2"/>
      <rect x="488" y="168" width="84" height="344" rx="2" opacity="0.58"/>
    </g>

    <!-- 3. Center-Right vertical rotated text strip: FUNDACIÓN JUAN JOSÉ AGUERREVERE -->
    <g transform="translate(622, 340) rotate(90)">
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="24" font-weight="700" fill="${fillGray}" letter-spacing="2.8" text-anchor="middle" x="0" y="-20" opacity="0.88">
        FUNDACIÓN
      </text>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="22" font-weight="700" fill="${fillGray}" letter-spacing="1.4" text-anchor="middle" x="0" y="6" opacity="0.88">
        JUAN JOSÉ AGUERREVERE
      </text>
    </g>`
    : '';

  const civSvg = includeDefaultCiv
    ? `
    <!-- 2. Left Watermark: Colegio de Ingenieros de Venezuela (rotated 90° CW, equal vertical height) -->
    <g transform="translate(262, 340) rotate(90)">
      <circle cx="0" cy="0" r="212" fill="none" stroke="${strokeGray}" stroke-width="26"/>
      <circle cx="0" cy="0" r="181" fill="none" stroke="${strokeGray}" stroke-width="5"/>
      <circle cx="0" cy="0" r="138" fill="none" stroke="${strokeGray}" stroke-width="3" opacity="0.72"/>
      <path d="M -174 -60 L 174 -60" stroke="${strokeGray}" stroke-width="5" opacity="0.55"/>
      <path d="M -174 60 L 174 60" stroke="${strokeGray}" stroke-width="5" opacity="0.55"/>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="37" font-weight="800" fill="${fillGray}" letter-spacing="7" text-anchor="middle" x="0" y="-89">
        COLEGIO
      </text>
      <text font-family="Arial, Helvetica, sans-serif" font-size="39" font-weight="700" fill="${fillGray}" letter-spacing="6" text-anchor="middle" x="0" y="-11">
        DE
      </text>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="58" font-weight="900" fill="${fillGray}" letter-spacing="3" text-anchor="middle" x="0" y="41">
        INGENIEROS
      </text>
      <text font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="700" fill="${fillGray}" letter-spacing="8" text-anchor="middle" x="0" y="94">
        DE
      </text>
      <text font-family="Arial Narrow, Helvetica, Arial, sans-serif" font-size="42" font-weight="800" fill="${fillGray}" letter-spacing="4" text-anchor="middle" x="0" y="144">
        VENEZUELA
      </text>
    </g>`
    : '';

  const fjjaSvg = includeDefaultFjja
    ? `
    <!-- 4. Right Watermark: Fundación Juan José Aguerrevere geometric circular monogram (equal vertical height r=212) -->
    <g transform="translate(804, 340) rotate(90)">
      <path d="M 212 0 A 212 212 0 1 1 67 -201" fill="none" stroke="${strokeGray}" stroke-width="38" stroke-linecap="butt"/>
      <path d="M 32 -210 A 212 212 0 0 1 212 0" fill="none" stroke="${strokeGray}" stroke-width="15" stroke-linecap="butt" opacity="0.5"/>
      <g fill="${fillGray}">
        <rect x="-124" y="-106" width="248" height="30"/>
        <rect x="-124" y="-106" width="30" height="205"/>
        <rect x="94" y="-106" width="30" height="136"/>
        <rect x="-64" y="-42" width="128" height="30"/>
        <rect x="-64" y="-42" width="30" height="140"/>
        <rect x="0" y="24" width="124" height="30"/>
        <rect x="-124" y="68" width="188" height="30"/>
        <rect x="34" y="68" width="90" height="30"/>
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
      const stretchX = typeof slot.scaleX === 'number' && Number.isFinite(slot.scaleX) ? slot.scaleX : 1;
      const stretchY = typeof slot.scaleY === 'number' && Number.isFinite(slot.scaleY) ? slot.scaleY : 1;

      ctx.save();
      ctx.globalAlpha = safeOpacity;
      ctx.translate((baseCx + (slot.offsetX || 0)) * sx, (baseCy + (slot.offsetY || 0)) * sy);
      // Apply X/Y stretch in page coordinates before rotation so X always stretches width and Y stretches height
      ctx.scale(stretchX, stretchY);
      ctx.rotate(((slot.rotationDeg || 0) * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    } catch {
      // Skip invalid image gracefully
    }
  };

  if (hasCustomCiv) {
    await drawCustomSlot(config.civ, 262, 340, 450);
  }
  if (hasCustomFjja) {
    await drawCustomSlot(config.fjja, 804, 340, 450);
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
