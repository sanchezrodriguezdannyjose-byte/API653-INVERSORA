import {
  ChangeEvent,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Archive,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  FileDown,
  FileText,
  FolderPlus,
  ImagePlus,
  ListOrdered,
  Loader2,
  Lock,
  LogIn,
  Maximize2,
  PenLine,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_METRICOS_CHAPTERS,
} from '../../data/computosMetricosData';
import { PARTIDA_EETT_MAP } from '../../data/t2301EettValuacionesData';
import {
  NEW_PARTIDA_YELLOW_BADGE,
  NEW_PARTIDA_YELLOW_ROW,
  getLiveAllComputosItems,
  getLiveNewPartidaEettDetail,
  useLivePartidasCatalog,
} from '../../utils/livePartidasCatalog';
import {
  LIBRO_OBRAS_DEFAULT_TOTAL_HEIGHT_MM,
  LIBRO_OBRAS_PAGE_MAX,
  LIBRO_OBRAS_PAGE_MIN,
  LIBRO_OBRAS_TOTAL_BODY_ROWS,
  LibroObrasCellLayoutConfig,
  LibroObrasCustomWatermarkSlot,
  LibroObrasPartidaEntry,
  LibroObrasPermanentWatermarkPrefs,
  LibroObrasRecord,
  LibroObrasWatermarksConfig,
  WatermarkRotationDeg,
  advanceLibroPageNumber,
  buildCorrelativeDateSequence,
  computeLibroObrasCellLayoutMetrics,
  createDefaultLibroObrasCellLayout,
  loadLibroObrasCellLayout,
  normalizeLibroObrasCellLayout,
  saveLibroObrasCellLayout,
  buildDetailedPartidaDescription,
  buildLibroObrasAutoFillFromPartidas,
  buildLibroObrasDocxFilename,
  buildLibroObrasPdfFilename,
  buildLibroObrasWatermarkDataUrl,
  buildPhaseCarryOverAutoFill,
  carryForwardActivePartidaEntries,
  createBlankLibroObrasRecord,
  createPage68PhotoSampleFields,
  extractPartidaCodesFromResumen,
  formatLibroDateBox,
  getNextLibroPageNumber,
  isLibroObrasPageContentEmpty,
  listBusinessDaysBetween,
  loadLibroObrasFolioAnchor,
  loadLibroObrasManuscritoDefault,
  loadLibroObrasRecords,
  loadLibroObrasWatermarksConfig,
  loadPermanentWatermarkDefaults,
  mergeResumenPartidaText,
  normalizeFullPartidaDescription,
  normalizeToNextBusinessDayYmd,
  normalizeWatermarkImageFileToPng,
  replaceResumenPartidaCodes,
  saveLibroObrasFolioAnchor,
  saveLibroObrasManuscritoDefault,
  saveLibroObrasRecords,
  saveLibroObrasWatermarksConfig,
  savePermanentWatermarkDefaults,
  splitIsoDateParts,
  splitTextIntoLines,
  wrapTextLinesByWidth,
} from '../../utils/libroObrasData';
import {
  LibroObrasRangeContentMode,
  buildLibroObrasDocxBlob,
  buildLibroObrasPdfBlob,
  buildLibroObrasRangeDocxBlob,
  buildLibroObrasRangePdfBlob,
} from '../../utils/libroObrasExports';
import {
  ArchiveFileRecord,
  generateUniqueArchiveId,
  loadLocalArchiveFiles,
  loadLocalArchiveFolders,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
} from '../../utils/archiveStorage';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';
import { useProcuraCloud } from '../../context/ProcuraCloudContext';
import { useSgmGlobalCloud } from '../../context/SgmGlobalCloudSyncContext';
import { deleteSgmLibroObrasPage } from '../../utils/firebaseLibroObrasAndValuacionesSync';
import { deleteServerLibroObrasPage } from '../../utils/serverSharedSync';
import { DigitalSignatureRecord } from '../../data/cierreT2307Data';
import { SignatureModalTarget, SignaturePadModal } from '../SignaturePadModal';
import {
  RemoteSignShareModal,
  RemoteSignShareTarget,
  RemoteSignaturesBar,
} from '../RemoteSignShareModal';
import {
  RemoteSignatureDocRecord,
  remoteDocToDigitalSignature,
  useRemoteDocumentSignatures,
} from '../../utils/remoteSignatureSync';
import { processSignatureImageFile } from '../../utils/signatureImageImport';
import { GuatireWeatherWidget } from '../GuatireWeatherWidget';

type SignatureSlot = 'contratista' | 'inspector' | 'residente';

const TANK_TAG_OPTIONS = [
  'General',
  'T-23-01',
  'T-23-02',
  'T-23-03',
  'T-23-04',
  'T-23-05',
  'T-23-06',
  'T-23-07',
  'T-23-08',
];

const WEATHER_OPTIONS = ['Soleado', 'Nublado', 'Lluvioso'] as const;

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function nextSequentialFolio(
  records: LibroObrasRecord[],
  currentFolio?: string
): { folio: string; startedNewBook: boolean } {
  const currentNum = parseInt((currentFolio || '').replace(/\D/g, ''), 10);
  if (Number.isFinite(currentNum) && currentNum > 0) {
    const step = getNextLibroPageNumber(currentNum);
    return { folio: String(step.page), startedNewBook: step.startedNewBook };
  }
  const anchor = loadLibroObrasFolioAnchor();
  if (anchor !== null && anchor > 0) {
    const step = getNextLibroPageNumber(anchor);
    return { folio: String(step.page), startedNewBook: step.startedNewBook };
  }
  const latestNum = records
    .map((r) => parseInt((r.folioNumero || '').replace(/\D/g, ''), 10))
    .find((n) => Number.isFinite(n) && n > 0);
  if (latestNum !== undefined) {
    const step = getNextLibroPageNumber(latestNum);
    return { folio: String(step.page), startedNewBook: step.startedNewBook };
  }
  return { folio: String(LIBRO_OBRAS_PAGE_MIN), startedNewBook: false };
}

/**
 * Finds an already-saved next page belonging to the SAME physical book.
 * Never returns pages from a previous book after wrapping from page 76 → 32.
 */
function findExistingNextPageInSameBook(
  records: LibroObrasRecord[],
  current: LibroObrasRecord,
  targetPageNum: number,
  startedNewBook: boolean
): LibroObrasRecord | undefined {
  if (startedNewBook) return undefined;
  const curDate = (current.fechaObra || '').trim();
  const candidates = records.filter((item) => {
    if (item.id === current.id) return false;
    const n = parseInt((item.folioNumero || '').replace(/\D/g, ''), 10);
    if (!Number.isFinite(n) || n !== targetPageNum) return false;
    const itemDate = (item.fechaObra || '').trim();
    // Avoid colliding with an older volume's page with the same number
    if (curDate && itemDate && itemDate < curDate) return false;
    return true;
  });
  if (candidates.length === 0) return undefined;
  return candidates.sort((a, b) => {
    const ad = (a.fechaObra || '').trim();
    const bd = (b.fechaObra || '').trim();
    if (ad && bd && ad !== bd) return ad.localeCompare(bd);
    return b.updatedAt.localeCompare(a.updatedAt);
  })[0];
}

/**
 * Finds the immediately preceding saved page, seamlessly crossing back
 * from page 32 of a new book to page 76 of the previous book when applicable.
 */
function findPrevSavedPageAcrossBooks(
  records: LibroObrasRecord[],
  current: LibroObrasRecord
): LibroObrasRecord | undefined {
  const currentNum = parseInt((current.folioNumero || '').replace(/\D/g, ''), 10);
  if (!Number.isFinite(currentNum) || currentNum < 1) return undefined;
  const curDate = (current.fechaObra || '').trim();

  const lowerInSameBook = records
    .filter((item) => item.id !== current.id)
    .map((item) => ({
      item,
      num: parseInt((item.folioNumero || '').replace(/\D/g, ''), 10),
      date: (item.fechaObra || '').trim(),
    }))
    .filter((entry) => {
      if (!Number.isFinite(entry.num) || entry.num >= currentNum) return false;
      if (curDate && entry.date && entry.date > curDate) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.date && b.date && a.date !== b.date) return b.date.localeCompare(a.date);
      return b.num - a.num;
    });

  if (lowerInSameBook.length > 0) return lowerInSameBook[0].item;

  // Cross back to the end of the previous book (page 76 or earlier chronological date)
  const prevBookCandidates = records
    .filter((item) => item.id !== current.id)
    .map((item) => ({
      item,
      num: parseInt((item.folioNumero || '').replace(/\D/g, ''), 10),
      date: (item.fechaObra || '').trim(),
    }))
    .filter((entry) => {
      if (curDate && entry.date) return entry.date < curDate;
      return currentNum === LIBRO_OBRAS_PAGE_MIN && entry.num === LIBRO_OBRAS_PAGE_MAX;
    })
    .sort((a, b) => {
      if (a.date && b.date && a.date !== b.date) return b.date.localeCompare(a.date);
      return b.item.updatedAt.localeCompare(a.item.updatedAt);
    });

  return prevBookCandidates[0]?.item;
}

interface SheetPreviewProps {
  record: LibroObrasRecord;
  watermarkUrl: string;
  watermarksConfig: LibroObrasWatermarksConfig;
  cellLayout?: LibroObrasCellLayoutConfig;
  compactScale?: boolean;
  onFolioChange?: (newFolio: string) => void;
}

/**
 * Exact HTML/CSS sheet preview matching the real Venezuelan CIV "XVI. CONTROL DIARIO DE OBRA"
 * (US Letter Landscape: 11 × 8.5 aspect ratio, Times New Roman serif, editable left-margin folio,
 * dual institutional CIV + Fundación Juan José Aguerrevere watermarks with independent X/Y stretch).
 */
function LibroObrasExactSheet({
  record,
  watermarkUrl,
  watermarksConfig,
  cellLayout,
  compactScale,
  onFolioChange,
}: SheetPreviewProps) {
  const [editingFolio, setEditingFolio] = useState(false);
  const [folioDraft, setFolioDraft] = useState(record.folioNumero);

  useEffect(() => {
    if (!editingFolio) setFolioDraft(record.folioNumero);
  }, [record.folioNumero, editingFolio]);

  const commitFolioDraft = () => {
    setEditingFolio(false);
    const cleaned = folioDraft.trim();
    if (onFolioChange && cleaned !== record.folioNumero) {
      onFolioChange(cleaned);
    }
  };

  const layoutMetrics = computeLibroObrasCellLayoutMetrics(cellLayout);
  const col1PctNum = layoutMetrics.layout.col1Pct;
  const col2PctNum = layoutMetrics.layout.col2Pct;
  const col3HalfPctNum = layoutMetrics.col3Pct / 2;

  // Exact US Letter Landscape page geometry (matches PDF renderLibroObrasPageIntoDoc 1:1)
  const PAGE_W_MM = 279.4;
  const PAGE_H_MM = 215.9;
  const TABLE_LEFT_MM = 16.5;
  const TABLE_RIGHT_MM = 10.5;
  const TABLE_W_MM = PAGE_W_MM - TABLE_LEFT_MM - TABLE_RIGHT_MM; // 252.4mm
  const TITLE_Y_MM = 12.2;
  const TABLE_TOP_MM = 16.8;

  const FECHA_BOX_W_MM = 46;
  const FECHA_BOX_H_MM = 7.4;
  const FECHA_SHADOW_DX_MM = 1.4;
  const FECHA_SHADOW_DY_MM = 1.35;
  const FECHA_BOX_X_MM = TABLE_LEFT_MM + TABLE_W_MM - FECHA_BOX_W_MM - 1.4;
  const FECHA_BOX_Y_MM = TITLE_Y_MM - 5.6;

  const rawTotalH = layoutMetrics.totalTableHeightMm || LIBRO_OBRAS_DEFAULT_TOTAL_HEIGHT_MM;
  const vScale = rawTotalH > 195 ? 195 / rawTotalH : 1;
  const headerH = layoutMetrics.layout.headerHeightMm * vScale;
  const bodyRowH = layoutMetrics.layout.bodyRowHeightMm * vScale;
  const resumenHeaderH = layoutMetrics.layout.resumenHeaderHeightMm * vScale;
  const resumenBodyH = layoutMetrics.layout.resumenBodyHeightMm * vScale;
  const sigTotalH = layoutMetrics.layout.signatureHeightMm * vScale;
  const effectiveTableH =
    headerH +
    LIBRO_OBRAS_TOTAL_BODY_ROWS * bodyRowH +
    resumenHeaderH +
    resumenBodyH +
    sigTotalH;

  // Locked CSS Grid tracks in exact percentage of effectiveTableH (cannot stretch or distort)
  const headerRowPct = `${((headerH / effectiveTableH) * 100).toFixed(4)}%`;
  const bodyRowPct = `${((bodyRowH / effectiveTableH) * 100).toFixed(4)}%`;
  const resumenHeaderRowPct = `${((resumenHeaderH / effectiveTableH) * 100).toFixed(4)}%`;
  const resumenHalfRowPct = `${(((resumenBodyH / 2) / effectiveTableH) * 100).toFixed(4)}%`;
  const sigHalfRowPct = `${(((sigTotalH / 2) / effectiveTableH) * 100).toFixed(4)}%`;

  const gridTemplateColumns = `${col1PctNum.toFixed(4)}% ${col2PctNum.toFixed(4)}% ${col3HalfPctNum.toFixed(4)}% ${col3HalfPctNum.toFixed(4)}%`;
  const gridTemplateRows = [
    headerRowPct,
    ...Array.from({ length: LIBRO_OBRAS_TOTAL_BODY_ROWS }, () => bodyRowPct),
    resumenHeaderRowPct,
    resumenHalfRowPct,
    resumenHalfRowPct,
    sigHalfRowPct,
    sigHalfRowPct,
  ].join(' ');

  // Exact PDF watermark rectangle: (tableX + 1, tableY + headerH * 0.35, tableW - 2, tableH - sigTotalH + 2)
  const wmLeftPct = `${((1 / TABLE_W_MM) * 100).toFixed(4)}%`;
  const wmRightPct = `${((1 / TABLE_W_MM) * 100).toFixed(4)}%`;
  const wmTopPct = `${(((headerH * 0.35) / effectiveTableH) * 100).toFixed(4)}%`;
  const wmHeightPct = `${((Math.max(10, effectiveTableH - sigTotalH + 2) / effectiveTableH) * 100).toFixed(4)}%`;
  const safeWmOpacity = Math.max(
    0.08,
    Math.min(0.6, Number.isFinite(record.opacidadMarcaAgua) ? record.opacidadMarcaAgua : 0.25)
  );
  const needsFallbackVectorSvg =
    !watermarksConfig.civ.dataUrl ||
    !watermarksConfig.fjja.dataUrl ||
    watermarksConfig.showCenterStrip;

  const folioTopPct = `${(((TABLE_TOP_MM + effectiveTableH * 0.56) / PAGE_H_MM) * 100).toFixed(3)}%`;
  const folioLeftPct = `${((8.8 / PAGE_W_MM) * 100).toFixed(3)}%`;

  // Re-wrap text dynamically when the user changes column widths
  const col1Wrap = Math.max(18, Math.round(34 * (layoutMetrics.col1Ratio / 0.285)));
  const col2Wrap = Math.max(24, Math.round(48 * (layoutMetrics.col2Ratio / 0.375)));
  const col3Wrap = Math.max(20, Math.round(44 * (layoutMetrics.col3Ratio / 0.34)));
  const col3HalfWrap = Math.max(10, Math.round(21 * (layoutMetrics.col3Ratio / 0.34)));
  const resumenSpanRatio = (layoutMetrics.col1Ratio + layoutMetrics.col2Ratio) / 0.66;

  const persLines = wrapTextLinesByWidth(record.movimientoPersonal, col1Wrap);
  const inspLines = wrapTextLinesByWidth(record.personalInspeccion, col1Wrap);
  const maqLines = wrapTextLinesByWidth(record.maquinariaEquipo, col1Wrap);
  const laborLines = wrapTextLinesByWidth(record.descripcionLabor, col2Wrap);
  const laborOverflow = laborLines.length > LIBRO_OBRAS_TOTAL_BODY_ROWS;
  const obsLines = wrapTextLinesByWidth(record.observaciones, col3Wrap);
  const ccLines = wrapTextLinesByWidth(record.controlCalidad, col3HalfWrap);
  const revLines = wrapTextLinesByWidth(record.revisadoPor, col3HalfWrap);
  const resumenRawCount = (record.resumenPartida || '').split(/\r?\n/).filter((l) => l.trim()).length;
  const summaryLines = wrapTextLinesByWidth(
    record.resumenPartida,
    Math.max(30, Math.round((resumenRawCount > 4 ? 94 : 86) * resumenSpanRatio))
  );
  const summarySplitIdx = summaryLines.length > 1 ? Math.ceil(summaryLines.length / 2) : summaryLines.length;
  const summaryTopLines = summaryLines.slice(0, summarySplitIdx);
  const summaryBottomLines = summaryLines.slice(summarySplitIdx);

  const topDateStr = formatLibroDateBox(record.fechaObra);
  const topDateParts = splitIsoDateParts(record.fechaObra);
  const isHandwritten = record.estiloManuscrito ?? loadLibroObrasManuscritoDefault();
  const handwrittenStyle = isHandwritten
    ? { fontFamily: '"Kalam", "Caveat", cursive', color: '#1e2430', opacity: 0.92 }
    : undefined;

  const contratistaMeta = [
    record.contratistaNombre.trim(),
    record.contratistaCi.trim() ? `C.I. ${record.contratistaCi.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' — ');

  const inspectorMeta = [
    record.inspectorNombre.trim(),
    record.inspectorCiv.trim() ? `C.I.V. ${record.inspectorCiv.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const residenteMeta = [
    record.residenteNombre.trim(),
    record.residenteCiv.trim() ? `C.I.V. ${record.residenteCiv.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const col2FontClass =
    laborLines.length > 48
      ? 'text-[5.8px] leading-[1.1]'
      : laborLines.length > 34
        ? 'text-[6.8px] leading-[1.15]'
        : laborLines.length > 26
          ? 'text-[7.7px] leading-[1.18]'
          : laborLines.length > 20
            ? 'text-[8.6px] leading-[1.22]'
            : 'text-[9.4px] leading-[1.24]';

  return (
    <article
      style={{
        fontFamily: '"Times New Roman", Times, Georgia, serif',
        aspectRatio: `${PAGE_W_MM} / ${PAGE_H_MM}`,
      }}
      className={`relative mx-auto w-full overflow-hidden bg-white text-[#111827] shadow-md print:m-0 print:max-w-none print:shadow-none ${
        compactScale ? 'min-w-[780px] max-w-[1040px]' : 'min-w-[820px] max-w-[1120px]'
      }`}
    >
      {/* Left Vertical Rotated Page Number — Clickable to edit & anchor correlative numbering */}
      {editingFolio && onFolioChange ? (
        <div
          className="no-print absolute z-30 -translate-y-1/2 rounded-md border border-[#0F3D56] bg-white p-1.5 shadow-lg"
          style={{ left: '0.8%', top: folioTopPct }}
        >
          <div className="mb-1 text-[9px] font-sans font-bold uppercase tracking-wide text-[#0F3D56]">
            Página N°
          </div>
          <div className="flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={folioDraft}
              onChange={(e) => setFolioDraft(e.target.value)}
              onBlur={commitFolioDraft}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitFolioDraft();
                if (e.key === 'Escape') {
                  setFolioDraft(record.folioNumero);
                  setEditingFolio(false);
                }
              }}
              className="w-16 rounded border border-slate-300 px-1.5 py-0.5 font-sans text-xs font-bold tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
            />
          </div>
        </div>
      ) : onFolioChange ? (
        <button
          type="button"
          onClick={() => {
            setFolioDraft(record.folioNumero);
            setEditingFolio(true);
          }}
          title="Clic para editar el número de página correlativa"
          className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded px-1 py-2 text-[15px] font-bold tracking-wider text-[#111827] transition-colors hover:bg-sky-100/90 hover:text-[#0F3D56] print:pointer-events-none print:hover:bg-transparent"
          style={{ writingMode: 'vertical-rl', left: folioLeftPct, top: folioTopPct }}
        >
          {(record.folioNumero || '').trim() || '—'}
        </button>
      ) : (
        (record.folioNumero || '').trim() && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 select-none text-[15px] font-bold tracking-wider text-[#111827]"
            style={{ writingMode: 'vertical-rl', left: folioLeftPct, top: folioTopPct }}
          >
            {record.folioNumero}
          </div>
        )
      )}

      {/* TOP HEADER: XVI. CONTROL DIARIO DE OBRA (exact PDF coordinates) */}
      <h2
        className="absolute -translate-y-full text-[16.5px] font-bold leading-none tracking-[0.02em] text-[#111827]"
        style={{
          left: `${((TABLE_LEFT_MM / PAGE_W_MM) * 100).toFixed(3)}%`,
          top: `${((TITLE_Y_MM / PAGE_H_MM) * 100).toFixed(3)}%`,
        }}
      >
        XVI. CONTROL DIARIO DE OBRA
      </h2>

      {/* Top Fecha label + solid offset shadow + crisp white box (exact PDF mm geometry) */}
      <span
        className="absolute -translate-x-full -translate-y-full text-[12.5px] font-bold leading-none text-[#111827]"
        style={{
          left: `${(((FECHA_BOX_X_MM - 3) / PAGE_W_MM) * 100).toFixed(3)}%`,
          top: `${(((TITLE_Y_MM - 0.3) / PAGE_H_MM) * 100).toFixed(3)}%`,
        }}
      >
        Fecha:
      </span>
      <div
        aria-hidden="true"
        className="absolute bg-[#1e293b]"
        style={{
          left: `${(((FECHA_BOX_X_MM + FECHA_SHADOW_DX_MM) / PAGE_W_MM) * 100).toFixed(3)}%`,
          top: `${(((FECHA_BOX_Y_MM + FECHA_SHADOW_DY_MM) / PAGE_H_MM) * 100).toFixed(3)}%`,
          width: `${((FECHA_BOX_W_MM / PAGE_W_MM) * 100).toFixed(3)}%`,
          height: `${((FECHA_BOX_H_MM / PAGE_H_MM) * 100).toFixed(3)}%`,
        }}
      />
      <div
        className="absolute flex items-center justify-center border-[1.75px] border-[#1f2937] bg-white text-[12.5px] leading-none tabular-nums tracking-wide text-[#111827]"
        style={{
          left: `${((FECHA_BOX_X_MM / PAGE_W_MM) * 100).toFixed(3)}%`,
          top: `${((FECHA_BOX_Y_MM / PAGE_H_MM) * 100).toFixed(3)}%`,
          width: `${((FECHA_BOX_W_MM / PAGE_W_MM) * 100).toFixed(3)}%`,
          height: `${((FECHA_BOX_H_MM / PAGE_H_MM) * 100).toFixed(3)}%`,
        }}
      >
        {topDateStr && topDateParts ? (
          <div className="relative h-full w-full">
            <span
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#6b7280]"
              style={{ left: '31%' }}
            >
              /
            </span>
            <span
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#6b7280]"
              style={{ left: '61%' }}
            >
              /
            </span>
            <span
              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ${isHandwritten ? 'text-[13px]' : 'text-[12.5px]'}`}
              style={{ left: '16%', ...handwrittenStyle }}
            >
              {topDateParts.day}
            </span>
            <span
              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ${isHandwritten ? 'text-[13px]' : 'text-[12.5px]'}`}
              style={{ left: '46%', ...handwrittenStyle }}
            >
              {topDateParts.month}
            </span>
            <span
              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ${isHandwritten ? 'text-[12.5px]' : 'text-[12.5px]'}`}
              style={{ left: '80%', ...handwrittenStyle }}
            >
              {topDateParts.year}
            </span>
          </div>
        ) : topDateStr ? (
          <span style={handwrittenStyle}>{topDateStr}</span>
        ) : (
          <div className="relative h-full w-full text-[#6b7280]">
            <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: '31%' }}>
              /
            </span>
            <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: '61%' }}>
              /
            </span>
          </div>
        )}
      </div>

      {/* MAIN TABLE CONTAINER (exact physical mm geometry matching PDF 1:1) */}
      <div
        className="absolute bg-white"
        style={{
          left: `${((TABLE_LEFT_MM / PAGE_W_MM) * 100).toFixed(3)}%`,
          right: `${((TABLE_RIGHT_MM / PAGE_W_MM) * 100).toFixed(3)}%`,
          top: `${((TABLE_TOP_MM / PAGE_H_MM) * 100).toFixed(3)}%`,
          height: `${((effectiveTableH / PAGE_H_MM) * 100).toFixed(3)}%`,
        }}
      >
        {/* Background Watermark Layer — unified 1000x680 SVG matching rasterizeLibroObrasWatermarkToPng + doc.addImage 1:1 */}
        {record.mostrarMarcasDeAgua && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-0 overflow-hidden select-none"
            style={{
              left: wmLeftPct,
              right: wmRightPct,
              top: wmTopPct,
              height: wmHeightPct,
            }}
          >
            <svg
              viewBox="0 0 1000 680"
              preserveAspectRatio="none"
              className="block h-full w-full mix-blend-multiply"
            >
              {needsFallbackVectorSvg && (
                <image
                  href={watermarkUrl}
                  x={0}
                  y={0}
                  width={1000}
                  height={680}
                  preserveAspectRatio="none"
                />
              )}
              {watermarksConfig.civ.dataUrl && (() => {
                const slot = watermarksConfig.civ;
                const boxSize = 450 * (slot.scale || 1);
                const cx = 262 + (slot.offsetX || 0);
                const cy = 340 + (slot.offsetY || 0);
                const sx = typeof slot.scaleX === 'number' && Number.isFinite(slot.scaleX) ? slot.scaleX : 1;
                const sy = typeof slot.scaleY === 'number' && Number.isFinite(slot.scaleY) ? slot.scaleY : 1;
                const rot = slot.rotationDeg || 0;
                return (
                  <g
                    opacity={safeWmOpacity}
                    transform={`translate(${cx}, ${cy}) scale(${sx}, ${sy}) rotate(${rot})`}
                  >
                    <image
                      href={slot.dataUrl ?? undefined}
                      x={-boxSize / 2}
                      y={-boxSize / 2}
                      width={boxSize}
                      height={boxSize}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  </g>
                );
              })()}
              {watermarksConfig.fjja.dataUrl && (() => {
                const slot = watermarksConfig.fjja;
                const boxSize = 450 * (slot.scale || 1);
                const cx = 804 + (slot.offsetX || 0);
                const cy = 340 + (slot.offsetY || 0);
                const sx = typeof slot.scaleX === 'number' && Number.isFinite(slot.scaleX) ? slot.scaleX : 1;
                const sy = typeof slot.scaleY === 'number' && Number.isFinite(slot.scaleY) ? slot.scaleY : 1;
                const rot = slot.rotationDeg || 0;
                return (
                  <g
                    opacity={safeWmOpacity}
                    transform={`translate(${cx}, ${cy}) scale(${sx}, ${sy}) rotate(${rot})`}
                  >
                    <image
                      href={slot.dataUrl ?? undefined}
                      x={-boxSize / 2}
                      y={-boxSize / 2}
                      width={boxSize}
                      height={boxSize}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  </g>
                );
              })()}
            </svg>
          </div>
        )}

        {/* Locked 4-col × 22-row CSS Grid (exact widths/heights, never expands past user mm values, transparent over watermarks) */}
        <div
          className="relative z-10 grid h-full w-full bg-transparent text-[11px] leading-tight"
          style={{
            gridTemplateColumns,
            gridTemplateRows,
          }}
        >
          {/* Row 1: Column Headers */}
          <div
            style={{ gridRow: 1, gridColumn: '1 / 2' }}
            className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border-b-[1.5px] border-r-[1.5px] border-[#111827] bg-transparent px-1 text-center text-[12px] font-bold leading-tight"
          >
            Movimiento de Personal
          </div>
          <div
            style={{ gridRow: 1, gridColumn: '2 / 3' }}
            className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border-b-[1.5px] border-r-[1.5px] border-[#111827] bg-transparent px-1 text-center text-[12px] font-bold leading-tight"
          >
            Descripción de la Labor Diaria
          </div>
          <div
            style={{ gridRow: 1, gridColumn: '3 / 5' }}
            className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border-b-[1.5px] border-[#111827] bg-transparent px-1 text-center text-[12px] font-bold leading-tight"
          >
            Observaciones
          </div>

          {/* Rows 2–17 (i = 0..15): Body Rows */}
          {Array.from({ length: LIBRO_OBRAS_TOTAL_BODY_ROWS }).map((_, i) => {
            const gRow = i + 2;

            // COL 1
            let col1Cell = null;
            if (i < 4) {
              col1Cell = (
                <div
                  key={`c1-${i}`}
                  style={{ gridRow: gRow, gridColumn: '1 / 2' }}
                  className={`flex min-h-0 min-w-0 items-center overflow-hidden border-r-[1.5px] border-[#111827] bg-transparent px-1.5 text-[10.4px] ${
                    i === 3 ? 'border-b-[1.2px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                  }`}
                >
                  <div
                    className={`w-full truncate whitespace-pre leading-tight ${isHandwritten ? 'text-[11px]' : ''}`}
                    style={handwrittenStyle}
                  >
                    {persLines[i] || '\u00A0'}
                  </div>
                </div>
              );
            } else if (i === 4) {
              col1Cell = (
                <div
                  key={`c1-${i}`}
                  style={{ gridRow: gRow, gridColumn: '1 / 2' }}
                  className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border-b-[1.2px] border-r-[1.5px] border-[#111827] bg-transparent px-1 text-center text-[11px] font-bold leading-none"
                >
                  <span className="truncate">Personal de Inspección</span>
                </div>
              );
            } else if (i >= 5 && i <= 8) {
              col1Cell = (
                <div
                  key={`c1-${i}`}
                  style={{ gridRow: gRow, gridColumn: '1 / 2' }}
                  className={`flex min-h-0 min-w-0 items-center overflow-hidden border-r-[1.5px] border-[#111827] bg-transparent px-1.5 text-[10.4px] ${
                    i === 8 ? 'border-b-[1.2px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                  }`}
                >
                  <div
                    className={`w-full truncate whitespace-pre leading-tight ${isHandwritten ? 'text-[11px]' : ''}`}
                    style={handwrittenStyle}
                  >
                    {inspLines[i - 5] || '\u00A0'}
                  </div>
                </div>
              );
            } else if (i === 9) {
              col1Cell = (
                <div
                  key={`c1-${i}`}
                  style={{ gridRow: `${gRow} / ${gRow + 2}`, gridColumn: '1 / 2' }}
                  className="flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden border-b-[1.2px] border-r-[1.5px] border-[#111827] bg-transparent px-1 text-center text-[11px] font-bold leading-snug"
                >
                  <div>Movimiento de</div>
                  <div>Maquinaria y Equipo</div>
                </div>
              );
            } else if (i >= 11) {
              col1Cell = (
                <div
                  key={`c1-${i}`}
                  style={{ gridRow: gRow, gridColumn: '1 / 2' }}
                  className={`flex min-h-0 min-w-0 items-center overflow-hidden border-r-[1.5px] border-[#111827] bg-transparent px-1.5 text-[10.3px] ${
                    i === 15 ? 'border-b-[1.6px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                  }`}
                >
                  <div
                    className={`w-full truncate whitespace-pre leading-tight ${isHandwritten ? 'text-[10.8px]' : ''}`}
                    style={handwrittenStyle}
                  >
                    {maqLines[i - 11] || '\u00A0'}
                  </div>
                </div>
              );
            }

            // COL 2
            const col2Cell = !laborOverflow ? (
              <div
                key={`c2-${i}`}
                style={{ gridRow: gRow, gridColumn: '2 / 3' }}
                className={`flex min-h-0 min-w-0 items-center overflow-hidden border-r-[1.5px] border-[#111827] bg-transparent px-1.5 text-[10.6px] ${
                  i === 15 ? 'border-b-[1.6px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                }`}
              >
                <div
                  className={`w-full truncate whitespace-pre leading-tight ${isHandwritten ? 'text-[11.2px]' : ''}`}
                  style={handwrittenStyle}
                >
                  {laborLines[i] || '\u00A0'}
                </div>
              </div>
            ) : i === 0 ? (
              <div
                key="c2-overflow"
                style={{ gridRow: '2 / 18', gridColumn: '2 / 3' }}
                className="min-h-0 min-w-0 overflow-hidden border-b-[1.6px] border-r-[1.5px] border-[#111827] bg-transparent px-1.5 py-1"
              >
                <div
                  className={`whitespace-pre-wrap break-words ${col2FontClass}`}
                  style={handwrittenStyle}
                >
                  {record.descripcionLabor}
                </div>
              </div>
            ) : null;

            // COL 3
            let col3Cells = null;
            if (i <= 8) {
              col3Cells = (
                <div
                  key={`c3-${i}`}
                  style={{ gridRow: gRow, gridColumn: '3 / 5' }}
                  className={`flex min-h-0 min-w-0 items-center overflow-hidden bg-transparent px-1.5 text-[10.6px] ${
                    i === 8 ? 'border-b-[1.2px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                  }`}
                >
                  <div
                    className={`w-full truncate whitespace-pre leading-tight ${isHandwritten ? 'text-[11.2px]' : ''}`}
                    style={handwrittenStyle}
                  >
                    {obsLines[i] || '\u00A0'}
                  </div>
                </div>
              );
            } else if (i === 9) {
              col3Cells = (
                <Fragment key={`c3g-${i}`}>
                  <div
                    style={{ gridRow: gRow, gridColumn: '3 / 4' }}
                    className="flex min-h-0 min-w-0 items-center overflow-hidden border-b border-r border-[#111827] bg-transparent pl-2 pr-1 text-left text-[10.5px] font-bold leading-none"
                  >
                    <span className="truncate">Estado del Tiempo:</span>
                  </div>
                  <div
                    style={{ gridRow: gRow, gridColumn: '4 / 5' }}
                    className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border-b border-[#111827] bg-transparent px-1.5 text-center text-[10.8px] leading-none"
                  >
                    <span
                      className={`truncate ${isHandwritten ? 'text-[11.5px]' : ''}`}
                      style={handwrittenStyle}
                    >
                      {record.estadoTiempo.trim() || '\u00A0'}
                    </span>
                  </div>
                </Fragment>
              );
            } else if (i === 10) {
              col3Cells = (
                <Fragment key={`c3g-${i}`}>
                  <div
                    style={{ gridRow: gRow, gridColumn: '3 / 4' }}
                    className="flex min-h-0 min-w-0 items-center overflow-hidden border-b border-r border-[#111827] bg-transparent pl-2 pr-1 text-left text-[10.5px] font-bold leading-none"
                  >
                    <span className="truncate">Horas Trabajadas:</span>
                  </div>
                  <div
                    style={{ gridRow: gRow, gridColumn: '4 / 5' }}
                    className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border-b border-[#111827] bg-transparent px-1.5 text-center text-[10.8px] tabular-nums leading-none"
                  >
                    <span
                      className={`truncate ${isHandwritten ? 'text-[11.5px]' : ''}`}
                      style={handwrittenStyle}
                    >
                      {record.horasTrabajadas.trim() || '\u00A0'}
                    </span>
                  </div>
                </Fragment>
              );
            } else if (i === 11) {
              col3Cells = (
                <Fragment key={`c3g-${i}`}>
                  <div
                    style={{ gridRow: gRow, gridColumn: '3 / 4' }}
                    className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border-b border-r border-[#111827] bg-transparent px-1 text-center text-[10.5px] font-bold leading-none"
                  >
                    <span className="truncate">Control de Calidad</span>
                  </div>
                  <div
                    style={{ gridRow: gRow, gridColumn: '4 / 5' }}
                    className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border-b border-[#111827] bg-transparent px-1 text-center text-[10.5px] font-bold leading-none"
                  >
                    <span className="truncate">Revisado Por:</span>
                  </div>
                </Fragment>
              );
            } else {
              const idx = i - 12;
              col3Cells = (
                <Fragment key={`c3g-${i}`}>
                  <div
                    style={{ gridRow: gRow, gridColumn: '3 / 4' }}
                    className={`flex min-h-0 min-w-0 items-center overflow-hidden border-r border-r-[#111827] bg-transparent px-1.5 text-[10.3px] ${
                      i === 15 ? 'border-b-[1.6px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                    }`}
                  >
                    <span
                      className={`w-full truncate whitespace-pre leading-none ${isHandwritten ? 'text-[10.8px]' : ''}`}
                      style={handwrittenStyle}
                    >
                      {ccLines[idx] || '\u00A0'}
                    </span>
                  </div>
                  <div
                    style={{ gridRow: gRow, gridColumn: '4 / 5' }}
                    className={`flex min-h-0 min-w-0 items-center overflow-hidden bg-transparent px-1.5 text-[10.3px] ${
                      i === 15 ? 'border-b-[1.6px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                    }`}
                  >
                    <span
                      className={`w-full truncate whitespace-pre leading-none ${isHandwritten ? 'text-[10.8px]' : ''}`}
                      style={handwrittenStyle}
                    >
                      {revLines[idx] || '\u00A0'}
                    </span>
                  </div>
                </Fragment>
              );
            }

            return (
              <Fragment key={`row-${i}`}>
                {col1Cell}
                {col2Cell}
                {col3Cells}
              </Fragment>
            );
          })}

          {/* Row 18: Resumen de Actividades por Partida header + right-hand extra split blank row */}
          <div
            style={{ gridRow: 18, gridColumn: '1 / 3' }}
            className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border-b border-r-[1.5px] border-[#111827] bg-transparent px-2 text-center text-[11px] font-bold leading-none"
          >
            <span className="truncate">Resumen de Actividades por Partida</span>
          </div>
          <div
            style={{ gridRow: 18, gridColumn: '3 / 4' }}
            className="min-h-0 min-w-0 border-b border-r border-b-[#6B7280] border-r-[#111827] bg-transparent"
          />
          <div
            style={{ gridRow: 18, gridColumn: '4 / 5' }}
            className="min-h-0 min-w-0 border-b border-b-[#6B7280] bg-transparent"
          />

          {/* Rows 19 & 20: Resumen body cell split horizontally into two exact equal halves; Col 3 stays merged */}
          <div
            style={{ gridRow: 19, gridColumn: '1 / 3' }}
            className={`flex min-h-0 min-w-0 items-center overflow-hidden border-b border-r-[1.5px] border-b-[#6B7280] border-r-[#111827] bg-transparent px-2 ${
              resumenRawCount > 4 ? 'text-[9px] leading-[1.1]' : 'text-[9.8px] leading-[1.15]'
            }`}
          >
            <div
              className={`w-full overflow-hidden whitespace-pre-wrap break-words ${isHandwritten ? 'text-[11px]' : ''}`}
              style={handwrittenStyle}
            >
              {summaryTopLines.join('\n') || '\u00A0'}
            </div>
          </div>
          <div
            style={{ gridRow: 20, gridColumn: '1 / 3' }}
            className={`flex min-h-0 min-w-0 items-center overflow-hidden border-b-[1.6px] border-r-[1.5px] border-[#111827] bg-transparent px-2 ${
              resumenRawCount > 4 ? 'text-[9px] leading-[1.1]' : 'text-[9.8px] leading-[1.15]'
            }`}
          >
            <div
              className={`w-full overflow-hidden whitespace-pre-wrap break-words ${isHandwritten ? 'text-[11px]' : ''}`}
              style={handwrittenStyle}
            >
              {summaryBottomLines.join('\n') || '\u00A0'}
            </div>
          </div>
          <div
            style={{ gridRow: '19 / 21', gridColumn: '3 / 4' }}
            className="min-h-0 min-w-0 border-b-[1.6px] border-r border-[#111827] bg-transparent"
          />
          <div
            style={{ gridRow: '19 / 21', gridColumn: '4 / 5' }}
            className="min-h-0 min-w-0 border-b-[1.6px] border-[#111827] bg-transparent"
          />

          {/* Rows 21 & 22: Signatures (Contratista spans both rows on left; Inspector & Residente stacked on right) */}
          <div
            style={{ gridRow: '21 / 23', gridColumn: '1 / 3' }}
            className="flex min-h-0 min-w-0 flex-col justify-between overflow-hidden border-r-[1.5px] border-[#111827] bg-transparent px-2.5 py-1.5"
          >
            <div className="shrink-0 text-[10px] font-bold leading-none">
              Firma del Contratista C.I. Nº
            </div>
            <div className="flex min-h-0 flex-1 items-center pl-6">
              {record.contratistaFirmaDataUrl && (
                <img
                  src={record.contratistaFirmaDataUrl}
                  alt="Firma del Contratista"
                  className="max-h-[90%] w-auto max-w-[200px] object-contain mix-blend-multiply"
                />
              )}
            </div>
            {contratistaMeta && (
              <div
                className={`shrink-0 truncate leading-none ${isHandwritten ? 'text-[10.8px]' : 'text-[10.2px] text-[#111827]'}`}
                style={handwrittenStyle}
              >
                {contratistaMeta}
              </div>
            )}
          </div>
          <div
            style={{ gridRow: 21, gridColumn: '3 / 5' }}
            className="flex min-h-0 min-w-0 flex-col justify-between overflow-hidden border-b border-[#111827] bg-transparent px-2 py-1"
          >
            <div className="shrink-0 text-center text-[9.5px] font-bold leading-none">
              Firma del Profesional Inspector C.I.V. N°
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center">
              {record.inspectorFirmaDataUrl && (
                <img
                  src={record.inspectorFirmaDataUrl}
                  alt="Firma del Profesional Inspector"
                  className="max-h-[90%] w-auto max-w-[160px] object-contain mix-blend-multiply"
                />
              )}
            </div>
            {inspectorMeta && (
              <div
                className={`shrink-0 truncate text-center leading-none ${isHandwritten ? 'text-[10px]' : 'text-[9.4px]'}`}
                style={handwrittenStyle}
              >
                {inspectorMeta}
              </div>
            )}
          </div>
          <div
            style={{ gridRow: 22, gridColumn: '3 / 5' }}
            className="flex min-h-0 min-w-0 flex-col justify-between overflow-hidden bg-transparent px-2 py-1"
          >
            <div className="shrink-0 text-center text-[9.5px] font-bold leading-none">
              Firma del Profesional Residente C.I.V. N°
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center">
              {record.residenteFirmaDataUrl && (
                <img
                  src={record.residenteFirmaDataUrl}
                  alt="Firma del Profesional Residente"
                  className="max-h-[90%] w-auto max-w-[160px] object-contain mix-blend-multiply"
                />
              )}
            </div>
            {residenteMeta && (
              <div
                className={`shrink-0 truncate text-center leading-none ${isHandwritten ? 'text-[10px]' : 'text-[9.4px]'}`}
                style={handwrittenStyle}
              >
                {residenteMeta}
              </div>
            )}
          </div>
        </div>

        {/* Crisp outer border overlay matching PDF doc.rect(..., 'S') without eating interior grid track space */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 border-[2px] border-[#111827]"
        />
      </div>
    </article>
  );
}

/**
 * Responsive scaled wrapper that displays the exact physical LibroObrasExactSheet
 * cleanly inside narrow panels (e.g. mobile phones) with zero horizontal scroll.
 */
function ScaledLibroObrasPreview({
  record,
  watermarkUrl,
  watermarksConfig,
  cellLayout,
}: {
  record: LibroObrasRecord;
  watermarkUrl: string;
  watermarksConfig: LibroObrasWatermarksConfig;
  cellLayout: LibroObrasCellLayoutConfig;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(320);
  const BASE_W = 860;
  const BASE_H = Math.round((BASE_W * 215.9) / 279.4);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const next = el.clientWidth;
      if (next > 40) setContainerWidth(next);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min(1, containerWidth / BASE_W);
  const scaledH = Math.round(BASE_H * scale);

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden rounded border border-slate-300 bg-slate-200/70"
      style={{ height: `${scaledH}px` }}
    >
      <div
        className="pointer-events-none origin-top-left"
        style={{
          width: `${BASE_W}px`,
          height: `${BASE_H}px`,
          transform: `scale(${scale})`,
        }}
      >
        <LibroObrasExactSheet
          record={record}
          watermarkUrl={watermarkUrl}
          watermarksConfig={watermarksConfig}
          cellLayout={cellLayout}
          compactScale
        />
      </div>
    </div>
  );
}

// Shared SignaturePadModal & RemoteSignShareModal are imported above so Libro de Obras
// follows the exact same digital signature + QR mobile workflow as the rest of the system.

function buildDocumentedPartidaDescription(
  item: (typeof ALL_COMPUTOS_METRICOS_ITEMS)[number]
): string {
  const eett = PARTIDA_EETT_MAP[item.codigo] ?? getLiveNewPartidaEettDetail(item.codigo);
  return buildDetailedPartidaDescription({
    descripcion: item.descripcion,
    alcanceTecnico: item.alcanceTecnico,
    alcanceCompleto: eett?.alcanceCompleto,
    normasAplicables: eett?.normasAplicables,
    paginaAlcanceRef: eett?.paginaAlcanceRef,
  });
}

function migrateLegacyResumenRecord(rec: LibroObrasRecord): {
  record: LibroObrasRecord;
  changed: boolean;
} {
  const hasLegacyPartLine = /^part(?:ida|\.)\s*[0-9]+(?:\.[0-9a-zA-Z]+)*\s*:/im.test(
    rec.resumenPartida || ''
  );
  if (!hasLegacyPartLine) return { record: rec, changed: false };

  const extractedCodes = Array.from(
    new Set([
      ...extractPartidaCodesFromResumen(rec.resumenPartida || ''),
      ...(rec.selectedPartidas ?? []),
      ...(rec.partidaEntries ?? []).map((e) => e.codigo),
    ])
  );
  const cleanResumen = mergeResumenPartidaText(rec.resumenPartida || '', extractedCodes);

  const detailedEntries: LibroObrasPartidaEntry[] = extractedCodes.map((code) => {
    const existingEntry = (rec.partidaEntries ?? []).find(
      (e) => e.codigo.toLowerCase() === code.toLowerCase()
    );
    const match = getLiveAllComputosItems().find(
      (it) =>
        it.codigo.toLowerCase() === code.toLowerCase() ||
        (it.codigoTablaPdf && it.codigoTablaPdf.toLowerCase() === code.toLowerCase())
    );
    if (match) {
      return {
        codigo: match.codigo,
        descripcion: buildDocumentedPartidaDescription(match),
        unidad: match.unidad,
      };
    }
    return (
      existingEntry ?? {
        codigo: code,
        descripcion: 'Actividad ejecutada según programación',
      }
    );
  });

  const filled = buildLibroObrasAutoFillFromPartidas(detailedEntries);
  return {
    changed: true,
    record: {
      ...rec,
      resumenPartida: cleanResumen,
      descripcionLabor: detailedEntries.length > 0 ? filled.descripcionLabor : rec.descripcionLabor,
      selectedPartidas: detailedEntries.map((e) => e.codigo),
      partidaEntries: detailedEntries,
    },
  };
}

function loadAndNormalizeSavedRecords(): { records: LibroObrasRecord[]; changed: boolean } {
  const raw = loadLibroObrasRecords();
  let anyChanged = false;
  const migrated = raw.map((rec) => {
    const res = migrateLegacyResumenRecord(rec);
    if (res.changed) anyChanged = true;
    return res.record;
  });
  return { records: migrated, changed: anyChanged };
}

function isPristineBlankDraft(
  rec: LibroObrasRecord,
  savedList: LibroObrasRecord[]
): boolean {
  if (savedList.some((item) => item.id === rec.id)) return false;
  return (
    isLibroObrasPageContentEmpty(rec) &&
    !rec.fechaObra.trim() &&
    !rec.fechaFirma.trim() &&
    !rec.personalInspeccion.trim() &&
    !rec.controlCalidad.trim() &&
    !rec.revisadoPor.trim() &&
    !rec.contratistaNombre.trim() &&
    !rec.contratistaCi.trim() &&
    !rec.contratistaFirmaDataUrl &&
    !rec.inspectorNombre.trim() &&
    !rec.inspectorCiv.trim() &&
    !rec.inspectorFirmaDataUrl &&
    !rec.residenteNombre.trim() &&
    !rec.residenteCiv.trim() &&
    !rec.residenteFirmaDataUrl
  );
}

export function LibroObrasModuleView() {
  const { authReady, isAuthorizedOnline, canWriteOnline, authBusy, signInWithGoogle } =
    useProcuraCloud();
  const { syncStatus, pendingCount, cloudError, serverConnected, syncStoreKeysNow, forceSyncNow } =
    useSgmGlobalCloud();
  const initialLoadRef = useRef<{ records: LibroObrasRecord[]; changed: boolean } | null>(null);
  if (initialLoadRef.current === null) {
    initialLoadRef.current = loadAndNormalizeSavedRecords();
  }
  const [savedRecords, setSavedRecords] = useState<LibroObrasRecord[]>(
    () => initialLoadRef.current?.records ?? []
  );
  const [record, setRecord] = useState<LibroObrasRecord>(() => {
    const existing = initialLoadRef.current?.records ?? [];
    if (existing.length > 0) return existing[0];
    const anchor = loadLibroObrasFolioAnchor();
    return createBlankLibroObrasRecord(
      anchor ? String(anchor) : String(LIBRO_OBRAS_PAGE_MIN)
    );
  });
  const recordRef = useRef<LibroObrasRecord>(record);
  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  useEffect(() => {
    if (initialLoadRef.current?.changed) {
      saveLibroObrasRecords(initialLoadRef.current.records);
      initialLoadRef.current = { ...initialLoadRef.current, changed: false };
    }
  }, []);

  const [watermarksConfig, setWatermarksConfig] = useState<LibroObrasWatermarksConfig>(() =>
    loadLibroObrasWatermarksConfig()
  );
  const [permanentWmPrefs, setPermanentWmPrefs] = useState<LibroObrasPermanentWatermarkPrefs | null>(() =>
    loadPermanentWatermarkDefaults()
  );
  const [selectedChapterFilter, setSelectedChapterFilter] = useState<string>('Todos');
  const [partidaInput, setPartidaInput] = useState('');
  const [customPartidaDesc, setCustomPartidaDesc] = useState('');
  const [advanceUntilDate, setAdvanceUntilDate] = useState('');
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);
  const skipNextAutoSaveRef = useRef(true);
  const [wmUploadingSlot, setWmUploadingSlot] = useState<'civ' | 'fjja' | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingRangeDocx, setIsExportingRangeDocx] = useState(false);
  const [isExportingRangePdf, setIsExportingRangePdf] = useState(false);
  const [docxRangeStart, setDocxRangeStart] = useState<string>('32');
  const [docxRangeEnd, setDocxRangeEnd] = useState<string>('44');
  const [rangeStartDate, setRangeStartDate] = useState<string>('2026-12-01');
  const [rangeSkipWeekends, setRangeSkipWeekends] = useState<boolean>(true);
  const [rangeContentMode, setRangeContentMode] =
    useState<LibroObrasRangeContentMode>('template');
  const [cellLayout, setCellLayout] = useState<LibroObrasCellLayoutConfig>(() =>
    loadLibroObrasCellLayout()
  );
  const [layoutPanelOpen, setLayoutPanelOpen] = useState(false);
  const cellLayoutMetrics = useMemo(
    () => computeLibroObrasCellLayoutMetrics(cellLayout),
    [cellLayout]
  );

  const updateCellLayout = useCallback((patch: Partial<LibroObrasCellLayoutConfig>) => {
    setCellLayout((prev) => {
      const next = normalizeLibroObrasCellLayout({ ...prev, ...patch });
      saveLibroObrasCellLayout(next);
      return next;
    });
  }, []);

  const handleFitCellLayoutToOnePage = useCallback(() => {
    setCellLayout((prev) => {
      const m = computeLibroObrasCellLayoutMetrics(prev);
      if (m.totalTableHeightMm <= LIBRO_OBRAS_DEFAULT_TOTAL_HEIGHT_MM) return prev;
      const factor = LIBRO_OBRAS_DEFAULT_TOTAL_HEIGHT_MM / m.totalTableHeightMm;
      const next = normalizeLibroObrasCellLayout({
        ...prev,
        headerHeightMm: prev.headerHeightMm * factor,
        bodyRowHeightMm: prev.bodyRowHeightMm * factor,
        resumenHeaderHeightMm: prev.resumenHeaderHeightMm * factor,
        resumenBodyHeightMm: prev.resumenBodyHeightMm * factor,
        signatureHeightMm: prev.signatureHeightMm * factor,
      });
      saveLibroObrasCellLayout(next);
      return next;
    });
  }, []);

  const handleResetCellLayout = useCallback(() => {
    const defaults = createDefaultLibroObrasCellLayout();
    setCellLayout(defaults);
    saveLibroObrasCellLayout(defaults);
  }, []);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [fullScreenOpen, setFullScreenOpen] = useState(false);
  const [sigTarget, setSigTarget] = useState<SignatureModalTarget | null>(null);
  const [shareTarget, setShareTarget] = useState<RemoteSignShareTarget | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Reflect real-time cloud updates pushed from other devices into local state
  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('libro_obras_pages')) {
        const refreshed = loadLibroObrasRecords().map((r) => migrateLegacyResumenRecord(r).record);
        const prevSaved = savedRecordsRef.current;
        savedRecordsRef.current = refreshed;
        setSavedRecords(refreshed);
        setRecord((current) => {
          const match = refreshed.find((item) => item.id === current.id);
          if (match) {
            if ((match.updatedAt || '') > (current.updatedAt || '')) {
              skipNextAutoSaveRef.current = true;
              return match;
            }
            return current;
          }
          // When opening on a fresh device (untouched blank draft), jump straight to latest cloud page
          if (isPristineBlankDraft(current, prevSaved) && refreshed.length > 0) {
            skipNextAutoSaveRef.current = true;
            return refreshed[0];
          }
          // If the currently viewed page was explicitly deleted from another device, fall back safely
          if (prevSaved.some((item) => item.id === current.id)) {
            skipNextAutoSaveRef.current = true;
            const anchor = loadLibroObrasFolioAnchor();
            return (
              refreshed[0] ??
              createBlankLibroObrasRecord(
                anchor ? String(anchor) : String(LIBRO_OBRAS_PAGE_MIN)
              )
            );
          }
          return current;
        });
      }
      if (keys.includes('libro_obras_config')) {
        setWatermarksConfig(loadLibroObrasWatermarksConfig());
        setPermanentWmPrefs(loadPermanentWatermarkDefaults());
      }
    });
  }, []);

  const watermarkUrl = useMemo(
    () =>
      buildLibroObrasWatermarkDataUrl(record.opacidadMarcaAgua, {
        includeDefaultCiv: !watermarksConfig.civ.dataUrl,
        includeDefaultFjja: !watermarksConfig.fjja.dataUrl,
        includeCenterStrip: watermarksConfig.showCenterStrip,
      }),
    [
      record.opacidadMarcaAgua,
      watermarksConfig.civ.dataUrl,
      watermarksConfig.fjja.dataUrl,
      watermarksConfig.showCenterStrip,
    ]
  );

  const watermarksConfigRef = useRef<LibroObrasWatermarksConfig>(watermarksConfig);
  useEffect(() => {
    watermarksConfigRef.current = watermarksConfig;
  }, [watermarksConfig]);

  const updateWatermarksConfig = useCallback(
    (updater: (prev: LibroObrasWatermarksConfig) => LibroObrasWatermarksConfig) => {
      const next = updater(watermarksConfigRef.current);
      watermarksConfigRef.current = next;
      setWatermarksConfig(next);
      saveLibroObrasWatermarksConfig(next);
    },
    []
  );

  const updateWatermarkSlot = useCallback(
    (
      slotKey: 'civ' | 'fjja',
      patch: Partial<LibroObrasCustomWatermarkSlot>
    ) => {
      updateWatermarksConfig((prev) => ({
        ...prev,
        [slotKey]: {
          ...prev[slotKey],
          ...patch,
        },
      }));
    },
    [updateWatermarksConfig]
  );

  const handleWatermarkImageUpload = async (
    slotKey: 'civ' | 'fjja',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setWmUploadingSlot(slotKey);
    try {
      const slotCfg = watermarksConfig[slotKey];
      const pngDataUrl = await normalizeWatermarkImageFileToPng(file, {
        grayscale: slotCfg.grayscale,
        removeWhiteBg: slotCfg.removeWhiteBg,
        maxDim: 760,
      });
      updateWatermarkSlot(slotKey, { dataUrl: pngDataUrl });
      updateField('mostrarMarcasDeAgua', true);
      setFeedback({
        type: 'success',
        text:
          slotKey === 'civ'
            ? 'Imagen de marca de agua CIV cargada y aplicada a la hoja.'
            : 'Imagen de marca de agua Fundación J.J.A. cargada y aplicada a la hoja.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo cargar la marca de agua.',
      });
    } finally {
      setWmUploadingSlot(null);
    }
  };

  const rotateWatermarkSlot = (slotKey: 'civ' | 'fjja') => {
    const order: WatermarkRotationDeg[] = [0, 90, 180, 270];
    const current = watermarksConfig[slotKey].rotationDeg || 0;
    const next = order[(order.indexOf(current) + 1) % order.length];
    updateWatermarkSlot(slotKey, { rotationDeg: next });
  };

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4200);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const updateField = useCallback(
    <K extends keyof LibroObrasRecord>(key: K, value: LibroObrasRecord[K]) => {
      setRecord((prev) => ({
        ...prev,
        [key]: value,
        updatedAt: new Date().toISOString(),
      }));
    },
    []
  );

  const savedRecordsRef = useRef<LibroObrasRecord[]>(savedRecords);
  useEffect(() => {
    savedRecordsRef.current = savedRecords;
  }, [savedRecords]);

  const persistRecordNow = useCallback((target: LibroObrasRecord): LibroObrasRecord => {
    const stamped: LibroObrasRecord = {
      ...target,
      updatedAt: new Date().toISOString(),
    };
    const nextList = [
      stamped,
      ...savedRecordsRef.current.filter((item) => item.id !== stamped.id),
    ];
    savedRecordsRef.current = nextList;
    setSavedRecords(nextList);
    saveLibroObrasFolioAnchor(stamped.folioNumero);
    saveLibroObrasRecords(nextList);
    setLastAutoSavedAt(
      new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })
    );
    return stamped;
  }, []);

  // Automatically save changes to localStorage so the user can move straight to the next page
  useEffect(() => {
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    const hasContent = Boolean(
      record.movimientoPersonal.trim() ||
        record.personalInspeccion.trim() ||
        record.maquinariaEquipo.trim() ||
        record.descripcionLabor.trim() ||
        record.observaciones.trim() ||
        record.resumenPartida.trim() ||
        record.fechaObra.trim() ||
        record.contratistaNombre.trim() ||
        record.contratistaCi.trim() ||
        record.contratistaFirmaDataUrl ||
        record.inspectorNombre.trim() ||
        record.inspectorCiv.trim() ||
        record.inspectorFirmaDataUrl ||
        record.residenteNombre.trim() ||
        record.residenteCiv.trim() ||
        record.residenteFirmaDataUrl ||
        (record.partidaEntries && record.partidaEntries.length > 0) ||
        (record.selectedPartidas && record.selectedPartidas.length > 0) ||
        savedRecordsRef.current.some((r) => r.id === record.id)
    );
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      persistRecordNow(record);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [record, persistRecordNow]);

  const handleFolioChange = useCallback(
    (nextVal: string) => {
      const numeric = parseInt(nextVal.replace(/\D/g, ''), 10);
      if (Number.isFinite(numeric) && numeric > LIBRO_OBRAS_PAGE_MAX) {
        const wrapped = String(LIBRO_OBRAS_PAGE_MIN);
        updateField('folioNumero', wrapped);
        saveLibroObrasFolioAnchor(wrapped);
        setFeedback({
          type: 'success',
          text: `Cada libro llega hasta la página ${LIBRO_OBRAS_PAGE_MAX}. Se reinició la numeración en la Página ${LIBRO_OBRAS_PAGE_MIN} (nuevo libro).`,
        });
        return;
      }
      updateField('folioNumero', nextVal);
      saveLibroObrasFolioAnchor(nextVal);
    },
    [updateField]
  );

  const handleRenumberCorrelativeFromCurrent = () => {
    const rawStart = parseInt((record.folioNumero || '').replace(/\D/g, ''), 10);
    if (!Number.isFinite(rawStart) || rawStart <= 0) {
      setFeedback({
        type: 'error',
        text: `Escribe un número de página válido (${LIBRO_OBRAS_PAGE_MIN}–${LIBRO_OBRAS_PAGE_MAX}) para iniciar la numeración correlativa.`,
      });
      return;
    }
    const startNum =
      rawStart > LIBRO_OBRAS_PAGE_MAX ? LIBRO_OBRAS_PAGE_MIN : rawStart;
    saveLibroObrasFolioAnchor(startNum);
    if (savedRecords.length === 0) {
      const nextPreview = getNextLibroPageNumber(startNum).page;
      updateField('folioNumero', String(startNum));
      setFeedback({
        type: 'success',
        text: `Numeración correlativa fijada desde la Página ${startNum}. La próxima será ${nextPreview} (al pasar de ${LIBRO_OBRAS_PAGE_MAX} vuelve a ${LIBRO_OBRAS_PAGE_MIN}).`,
      });
      return;
    }
    // Order oldest→newest so pages flow sequentially within the 32–76 book cycle
    const ordered = [...savedRecords].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    const renumbered = ordered.map((item, idx) => ({
      ...item,
      folioNumero: String(advanceLibroPageNumber(startNum, idx)),
      updatedAt: new Date().toISOString(),
    }));
    const currentExists = renumbered.some((item) => item.id === record.id);
    if (currentExists) {
      const match = renumbered.find((item) => item.id === record.id);
      if (match) setRecord(match);
    }
    const nextList = [...renumbered].reverse();
    savedRecordsRef.current = nextList;
    saveLibroObrasRecords(nextList);
    setSavedRecords(nextList);
    void syncStoreKeysNow(['libro_obras_pages', 'libro_obras_config']);
    const lastNum = advanceLibroPageNumber(startNum, renumbered.length - 1);
    setFeedback({
      type: 'success',
      text: `Páginas renumeradas correlativamente desde ${startNum} hasta ${lastNum} (ciclo de libro ${LIBRO_OBRAS_PAGE_MIN}–${LIBRO_OBRAS_PAGE_MAX}).`,
    });
  };

  const handleSavePermanentWatermarkDefaults = () => {
    const saved = savePermanentWatermarkDefaults(
      watermarksConfig,
      record.mostrarMarcasDeAgua,
      record.opacidadMarcaAgua
    );
    setPermanentWmPrefs(saved);
    void syncStoreKeysNow(['libro_obras_config']);
    setFeedback({
      type: 'success',
      text: 'Ajustes de marcas de agua guardados como predeterminado permanente para todas las páginas nuevas.',
    });
  };

  const handleRestorePermanentWatermarkDefaults = () => {
    const saved = loadPermanentWatermarkDefaults();
    if (!saved) {
      setFeedback({
        type: 'error',
        text: 'Aún no hay un predeterminado permanente guardado. Ajusta las imágenes y pulsa "Fijar predeterminado".',
      });
      return;
    }
    setWatermarksConfig(saved.config);
    saveLibroObrasWatermarksConfig(saved.config);
    setRecord((prev) => ({
      ...prev,
      mostrarMarcasDeAgua: saved.mostrarMarcasDeAgua,
      opacidadMarcaAgua: saved.opacidadMarcaAgua,
      updatedAt: new Date().toISOString(),
    }));
    setFeedback({
      type: 'success',
      text: 'Se restauraron los valores predeterminados permanentes de las marcas de agua.',
    });
  };

  // Partida lookup, chapter selector & editable brief descriptions (linked live to new EETT partidas)
  const livePartidasCatalog = useLivePartidasCatalog();
  const partidaMap = useMemo(() => {
    const map = new Map<string, (typeof ALL_COMPUTOS_METRICOS_ITEMS)[number]>();
    livePartidasCatalog.items.forEach((item) => {
      map.set(item.codigo.toLowerCase(), item);
      if (item.codigoTablaPdf) map.set(item.codigoTablaPdf.toLowerCase(), item);
    });
    return map;
  }, [livePartidasCatalog.items]);

  // Normalize saved partida entries (always expanding to FULL documented scope & norms)
  const activePartidaEntries: LibroObrasPartidaEntry[] = useMemo(() => {
    const expandEntry = (entry: LibroObrasPartidaEntry): LibroObrasPartidaEntry => {
      const match = partidaMap.get(entry.codigo.toLowerCase());
      if (match) {
        const documented = buildDocumentedPartidaDescription(match);
        const legacySimple = buildDetailedPartidaDescription(match);
        const trimmed = entry.descripcion.trim();
        const trimmedNorm = trimmed.replace(/\.+$/, '').toLowerCase();
        const shortTitle = normalizeFullPartidaDescription(match.descripcion)
          .replace(/\.+$/, '')
          .toLowerCase();
        const legacyNorm = legacySimple.replace(/\.+$/, '').toLowerCase();
        if (
          !trimmed ||
          trimmed.endsWith('…') ||
          trimmedNorm === shortTitle ||
          trimmedNorm === legacyNorm
        ) {
          return {
            ...entry,
            descripcion: documented,
            unidad: entry.unidad ?? match.unidad,
          };
        }
      }
      return entry;
    };

    if (record.partidaEntries && record.partidaEntries.length > 0) {
      return record.partidaEntries.map(expandEntry);
    }
    const fallbackCodes =
      (record.selectedPartidas ?? []).length > 0
        ? record.selectedPartidas ?? []
        : extractPartidaCodesFromResumen(record.resumenPartida || '');
    return fallbackCodes.map((code) => {
      const item = partidaMap.get(code.toLowerCase());
      return {
        codigo: item?.codigo ?? code,
        descripcion: item ? buildDocumentedPartidaDescription(item) : '',
        unidad: item?.unidad,
      };
    });
  }, [record.partidaEntries, record.selectedPartidas, record.resumenPartida, partidaMap]);

  const activePartidaCodeSet = useMemo(
    () => new Set(activePartidaEntries.map((e) => e.codigo.toLowerCase())),
    [activePartidaEntries]
  );

  const chapterFilteredPartidas = useMemo(() => {
    const q = partidaInput.trim().toLowerCase();
    const tokens = q ? q.split(/[,;\s]+/).filter(Boolean) : [];
    const lastToken = tokens.length > 0 ? tokens[tokens.length - 1] : '';

    return livePartidasCatalog.items.filter((item) => {
      if (selectedChapterFilter !== 'Todos' && item.capituloCodigo !== selectedChapterFilter) {
        return false;
      }
      if (!lastToken) return true;
      return `${item.codigo} ${item.codigoTablaPdf ?? ''} ${item.descripcion}`
        .toLowerCase()
        .includes(lastToken);
    });
  }, [selectedChapterFilter, partidaInput, livePartidasCatalog.items]);

  const normalizePartidaEntriesForBook = useCallback(
    (entries: LibroObrasPartidaEntry[], fechaObra?: string): LibroObrasPartidaEntry[] =>
      entries.map((entry) => {
        const match = partidaMap.get(entry.codigo.toLowerCase());
        const rawDesc = entry.descripcion.trim();
        const resolvedDesc =
          rawDesc ||
          (match
            ? buildDocumentedPartidaDescription(match)
            : 'Actividad ejecutada según programación');
        const reachesToday = Boolean(
          fechaObra && entry.fechaCulminacion && entry.fechaCulminacion === fechaObra
        );
        return {
          codigo: match?.codigo ?? entry.codigo,
          descripcion: resolvedDesc,
          unidad: entry.unidad ?? match?.unidad,
          ...(typeof entry.faseNumero === 'number' && entry.faseNumero > 0
            ? { faseNumero: Math.round(entry.faseNumero) }
            : {}),
          ...(entry.faseDetalle !== undefined ? { faseDetalle: entry.faseDetalle } : {}),
          ...(reachesToday
            ? { culminada: true }
            : typeof entry.culminada === 'boolean'
              ? { culminada: entry.culminada }
              : {}),
          ...(entry.fechaCulminacion ? { fechaCulminacion: entry.fechaCulminacion } : {}),
        };
      }),
    [partidaMap]
  );

  const syncPartidaEntries = useCallback(
    (nextEntries: LibroObrasPartidaEntry[], options?: { persistNow?: boolean }) => {
      const prev = recordRef.current;
      const normalizedEntries = normalizePartidaEntriesForBook(nextEntries, prev.fechaObra);
      const nextCodes = normalizedEntries.map((e) => e.codigo);
      const nextResumen = replaceResumenPartidaCodes(prev.resumenPartida, nextCodes);

      let nextLabor = prev.descripcionLabor;
      let nextObservaciones = prev.observaciones;
      let nextHoras = prev.horasTrabajadas;
      let nextPersonalInsp = prev.personalInspeccion;
      let nextMovPersonal = prev.movimientoPersonal;
      let nextMaquinaria = prev.maquinariaEquipo;

      if (normalizedEntries.length > 0) {
        const filled = buildLibroObrasAutoFillFromPartidas(normalizedEntries);
        nextLabor = filled.descripcionLabor;
        // Auto-fill standard metadata only when blank so custom user edits are preserved
        if (!prev.observaciones.trim()) nextObservaciones = filled.observaciones;
        if (!prev.horasTrabajadas.trim()) nextHoras = filled.horasTrabajadas;
        if (!prev.personalInspeccion.trim()) nextPersonalInsp = filled.personalInspeccion;
        if (!prev.movimientoPersonal.trim()) nextMovPersonal = filled.movimientoPersonal;
        if (!prev.maquinariaEquipo.trim()) nextMaquinaria = filled.maquinariaEquipo;
      } else {
        const trimmedLabor = prev.descripcionLabor.trim();
        const isAutoLabor =
          !trimmedLabor ||
          trimmedLabor.startsWith('Charla de seguridad: Inducción SIHO, Permisos de Trabajo') ||
          trimmedLabor.startsWith('- Partida ');
        if (isAutoLabor) {
          nextLabor = '';
        }
      }

      const nextRecord: LibroObrasRecord = {
        ...prev,
        partidaEntries: normalizedEntries,
        selectedPartidas: nextCodes,
        resumenPartida: nextResumen,
        descripcionLabor: nextLabor,
        observaciones: nextObservaciones,
        horasTrabajadas: nextHoras,
        personalInspeccion: nextPersonalInsp,
        movimientoPersonal: nextMovPersonal,
        maquinariaEquipo: nextMaquinaria,
        updatedAt: new Date().toISOString(),
      };

      const persistNow = options?.persistNow ?? true;
      if (persistNow) {
        const stamped = persistRecordNow(nextRecord);
        recordRef.current = stamped;
        skipNextAutoSaveRef.current = true;
        setRecord(stamped);
      } else {
        recordRef.current = nextRecord;
        setRecord(nextRecord);
      }
    },
    [normalizePartidaEntriesForBook, persistRecordNow]
  );

  const handleTogglePartidaItem = (item: (typeof ALL_COMPUTOS_METRICOS_ITEMS)[number]) => {
    const exists = activePartidaCodeSet.has(item.codigo.toLowerCase());
    if (exists) {
      syncPartidaEntries(
        activePartidaEntries.filter((e) => e.codigo.toLowerCase() !== item.codigo.toLowerCase())
      );
      setFeedback({
        type: 'success',
        text: `Partida ${item.codigo} retirada y libro actualizado automáticamente.`,
      });
      return;
    }
    syncPartidaEntries([
      ...activePartidaEntries,
      {
        codigo: item.codigo,
        descripcion: buildDocumentedPartidaDescription(item),
        unidad: item.unidad,
        faseNumero: 1,
        faseDetalle: '',
        culminada: false,
      },
    ]);
    setFeedback({
      type: 'success',
      text: `Partida ${item.codigo} anexada y actualizada automáticamente en el libro.`,
    });
  };

  const handleAddPartidaCodes = (rawText?: string) => {
    const source = (rawText ?? partidaInput).trim();
    if (!source) return;
    const customDesc = customPartidaDesc.trim();
    const tokens = source
      .split(/[,;]+|\s+(?=\d)/)
      .map((t) => t.trim())
      .filter(Boolean);
    const next = [...activePartidaEntries];
    const addedLabels: string[] = [];

    tokens.forEach((tok) => {
      const exact = partidaMap.get(tok.toLowerCase());
      const resolvedCode = exact ? exact.codigo : tok;
      if (next.some((e) => e.codigo.toLowerCase() === resolvedCode.toLowerCase())) return;
      next.push({
        codigo: resolvedCode,
        descripcion:
          tokens.length === 1 && customDesc
            ? customDesc
            : exact
              ? buildDocumentedPartidaDescription(exact)
              : customDesc || 'Actividad ejecutada según planificación',
        unidad: exact?.unidad,
        faseNumero: 1,
        faseDetalle: '',
        culminada: false,
      });
      addedLabels.push(resolvedCode);
    });

    if (addedLabels.length > 0) {
      syncPartidaEntries(next);
      setPartidaInput('');
      setCustomPartidaDesc('');
      setFeedback({
        type: 'success',
        text: `Partida(s) anexada(s): ${addedLabels.join(', ')}. El libro, su Resumen y la Labor Diaria se actualizaron automáticamente.`,
      });
    } else {
      setFeedback({
        type: 'error',
        text: 'Esa partida ya está en la lista. Edita su descripción abajo o selecciona otra.',
      });
    }
  };

  const handleUpdatePartidaEntryPatch = (
    codigo: string,
    patch: Partial<LibroObrasPartidaEntry>,
    options?: { persistNow?: boolean }
  ) => {
    syncPartidaEntries(
      activePartidaEntries.map((entry) =>
        entry.codigo.toLowerCase() === codigo.toLowerCase() ? { ...entry, ...patch } : entry
      ),
      options
    );
  };

  const handleUpdatePartidaEntryDesc = (codigo: string, descripcion: string) => {
    handleUpdatePartidaEntryPatch(codigo, { descripcion }, { persistNow: false });
  };

  const handleRemovePartidaEntry = (code: string) => {
    syncPartidaEntries(
      activePartidaEntries.filter((e) => e.codigo.toLowerCase() !== code.toLowerCase())
    );
    setFeedback({
      type: 'success',
      text: `Partida ${code} quitada y libro actualizado automáticamente.`,
    });
  };

  const handleUpdatePartidaCulminacionDate = (codigo: string, rawYmd: string) => {
    if (!rawYmd) {
      handleUpdatePartidaEntryPatch(codigo, { fechaCulminacion: undefined });
      return;
    }
    const { ymd, shiftedFromWeekend } = normalizeToNextBusinessDayYmd(rawYmd);
    const currentEntry = activePartidaEntries.find(
      (e) => e.codigo.toLowerCase() === codigo.toLowerCase()
    );
    const reachesToday = Boolean(record.fechaObra && ymd === record.fechaObra);
    handleUpdatePartidaEntryPatch(codigo, {
      fechaCulminacion: ymd,
      ...(reachesToday
        ? { culminada: true }
        : currentEntry?.culminada && record.fechaObra && ymd > record.fechaObra
          ? { culminada: false }
          : {}),
    });
    if (shiftedFromWeekend) {
      setFeedback({
        type: 'success',
        text: `Sábados y domingos omitidos: culminación de partida ${codigo} ajustada al lunes ${formatLibroDateBox(ymd).replace(/\s+/g, '')}.`,
      });
    }
  };

  const handleAdvanceUntilDateChange = (rawYmd: string) => {
    if (!rawYmd) {
      setAdvanceUntilDate('');
      return;
    }
    const { ymd, shiftedFromWeekend } = normalizeToNextBusinessDayYmd(rawYmd);
    setAdvanceUntilDate(ymd);
    if (shiftedFromWeekend) {
      setFeedback({
        type: 'success',
        text: `Sábados y domingos omitidos: fecha límite ajustada al lunes ${formatLibroDateBox(ymd).replace(/\s+/g, '')}.`,
      });
    }
  };

  const handleApplyAdvanceDateToActivePartidas = () => {
    if (!advanceUntilDate) {
      setFeedback({
        type: 'error',
        text: 'Selecciona primero una fecha límite (Lun–Vie) para aplicar a las partidas activas.',
      });
      return;
    }
    const { ymd } = normalizeToNextBusinessDayYmd(advanceUntilDate);
    let updatedCount = 0;
    const nextEntries = activePartidaEntries.map((entry) => {
      if (entry.culminada === true) return entry;
      updatedCount += 1;
      const reachesToday = Boolean(record.fechaObra && ymd === record.fechaObra);
      return {
        ...entry,
        fechaCulminacion: ymd,
        culminada: reachesToday,
      };
    });
    if (updatedCount === 0) {
      setFeedback({
        type: 'error',
        text: 'No hay partidas en curso para asignar fecha de culminación.',
      });
      return;
    }
    syncPartidaEntries(nextEntries);
    setAdvanceUntilDate(ymd);
    setFeedback({
      type: 'success',
      text: `Fecha de culminación ${formatLibroDateBox(ymd).replace(/\s+/g, '')} aplicada a ${updatedCount} partida(s) en curso.`,
    });
  };

  const handleAutoFillFromSelectedPartidas = () => {
    const entriesToUse: LibroObrasPartidaEntry[] = activePartidaEntries.map((entry) => {
      const match = partidaMap.get(entry.codigo.toLowerCase());
      const rawDesc = entry.descripcion.trim();
      const resolvedDesc =
        rawDesc ||
        (match
          ? buildDocumentedPartidaDescription(match)
          : 'Actividad ejecutada según programación');
      const reachesToday = Boolean(
        record.fechaObra && entry.fechaCulminacion && entry.fechaCulminacion === record.fechaObra
      );
      return {
        codigo: match?.codigo ?? entry.codigo,
        descripcion: resolvedDesc,
        unidad: entry.unidad ?? match?.unidad,
        ...(typeof entry.faseNumero === 'number' && entry.faseNumero > 0
          ? { faseNumero: Math.round(entry.faseNumero) }
          : {}),
        ...(entry.faseDetalle !== undefined ? { faseDetalle: entry.faseDetalle } : {}),
        ...(reachesToday
          ? { culminada: true }
          : typeof entry.culminada === 'boolean'
            ? { culminada: entry.culminada }
            : {}),
        ...(entry.fechaCulminacion ? { fechaCulminacion: entry.fechaCulminacion } : {}),
      };
    });

    const filled = buildLibroObrasAutoFillFromPartidas(entriesToUse);
    const cleanResumen = mergeResumenPartidaText(
      record.resumenPartida,
      entriesToUse.map((e) => e.codigo)
    );
    const nextRecord: LibroObrasRecord = {
      ...record,
      descripcionLabor: filled.descripcionLabor,
      observaciones: filled.observaciones,
      horasTrabajadas: filled.horasTrabajadas,
      personalInspeccion: filled.personalInspeccion,
      movimientoPersonal: filled.movimientoPersonal,
      maquinariaEquipo: filled.maquinariaEquipo,
      resumenPartida: cleanResumen,
      selectedPartidas: entriesToUse.map((e) => e.codigo),
      partidaEntries: entriesToUse,
      updatedAt: new Date().toISOString(),
    };

    const stamped = persistRecordNow(nextRecord);
    setRecord(stamped);
    setFeedback({
      type: 'success',
      text:
        entriesToUse.length > 0
          ? `Página ${stamped.folioNumero || 'S/N'} actualizada y guardada (solo números en Resumen y descripción detallada con fase en Labor Diaria).`
          : `Página ${stamped.folioNumero || 'S/N'} rellenada con datos estándar y guardada automáticamente.`,
    });
  };

  const handleSaveRecord = () => {
    const stamped = persistRecordNow(record);
    setRecord(stamped);
    void syncStoreKeysNow(['libro_obras_pages', 'libro_obras_config']);
    setFeedback({
      type: 'success',
      text:
        serverConnected || canWriteOnline
          ? `Página ${stamped.folioNumero || 'S/N'} guardada y sincronizando automáticamente con todos los dispositivos.`
          : `Página ${stamped.folioNumero || 'S/N'} guardada en este dispositivo. Se sincronizará automáticamente al reconectar.`,
    });
  };

  const buildCarriedOverPageFields = (
    savedCurrent: LibroObrasRecord,
    nextBusinessDate?: string
  ): {
    patch: Partial<LibroObrasRecord>;
    carriedCount: number;
    culminatingTodayCount: number;
    hadPreviousPartidas: boolean;
  } => {
    const sourceEntries =
      savedCurrent.partidaEntries && savedCurrent.partidaEntries.length > 0
        ? savedCurrent.partidaEntries
        : activePartidaEntries;
    const carriedEntries = carryForwardActivePartidaEntries(sourceEntries, nextBusinessDate);
    if (carriedEntries.length === 0) {
      return {
        patch: {},
        carriedCount: 0,
        culminatingTodayCount: 0,
        hadPreviousPartidas: sourceEntries.length > 0,
      };
    }
    const filled = buildPhaseCarryOverAutoFill(savedCurrent, carriedEntries);
    const culminatingTodayCount = carriedEntries.filter((e) => e.culminada === true).length;
    return {
      patch: {
        descripcionLabor: filled.descripcionLabor,
        observaciones: filled.observaciones,
        horasTrabajadas: filled.horasTrabajadas,
        personalInspeccion: filled.personalInspeccion,
        movimientoPersonal: filled.movimientoPersonal,
        maquinariaEquipo: filled.maquinariaEquipo,
        resumenPartida: filled.resumenPartida,
        selectedPartidas: carriedEntries.map((e) => e.codigo),
        partidaEntries: carriedEntries,
      },
      carriedCount: carriedEntries.length,
      culminatingTodayCount,
      hadPreviousPartidas: sourceEntries.length > 0,
    };
  };

  const handleGeneratePagesUntilDate = () => {
    if (!advanceUntilDate) {
      setFeedback({
        type: 'error',
        text: 'Selecciona primero una fecha límite (hasta) para generar las páginas correlativas.',
      });
      return;
    }
    const normalizedEnd = normalizeToNextBusinessDayYmd(advanceUntilDate).ymd;
    setAdvanceUntilDate(normalizedEnd);

    if (!record.fechaObra.trim()) {
      setFeedback({
        type: 'error',
        text: 'Ingresa primero de forma manual la fecha de la página actual antes de generar páginas hasta una fecha límite.',
      });
      return;
    }
    const baseDate = normalizeToNextBusinessDayYmd(record.fechaObra).ymd;
    const targetDays = listBusinessDaysBetween(baseDate, normalizedEnd, 60);
    if (targetDays.length === 0) {
      setFeedback({
        type: 'error',
        text: `La fecha límite debe ser posterior a ${formatLibroDateBox(baseDate).replace(/\s+/g, '')} (sin sábados ni domingos).`,
      });
      return;
    }

    const currentPrepared: LibroObrasRecord = {
      ...record,
      fechaObra: baseDate,
      partidaEntries:
        record.partidaEntries && record.partidaEntries.length > 0
          ? record.partidaEntries
          : activePartidaEntries,
      selectedPartidas:
        record.selectedPartidas && record.selectedPartidas.length > 0
          ? record.selectedPartidas
          : activePartidaEntries.map((e) => e.codigo),
      updatedAt: new Date().toISOString(),
    };

    const existingList = [
      currentPrepared,
      ...savedRecords.filter((item) => item.id !== currentPrepared.id),
    ];
    const startStep = nextSequentialFolio(existingList, currentPrepared.folioNumero);
    let nextPageNum = parseInt(startStep.folio, 10);
    let wrappedIntoNewBook = startStep.startedNewBook;
    let startedNewBookDuringBatch = startStep.startedNewBook;

    const mergedById = new Map<string, LibroObrasRecord>();
    existingList.forEach((item) => mergedById.set(item.id, item));

    const generatedPages: LibroObrasRecord[] = [];
    let prevRecord = currentPrepared;
    let skippedExisting = 0;

    for (const dateYmd of targetDays) {
      const pageStr = String(nextPageNum);
      const isFinalTargetDay = dateYmd === normalizedEnd;
      const existingAtNum = wrappedIntoNewBook
        ? undefined
        : findExistingNextPageInSameBook(
            Array.from(mergedById.values()),
            prevRecord,
            nextPageNum,
            false
          );

      if (existingAtNum && !isLibroObrasPageContentEmpty(existingAtNum)) {
        skippedExisting += 1;
        prevRecord = existingAtNum;
        const step = getNextLibroPageNumber(nextPageNum);
        nextPageNum = step.page;
        if (step.startedNewBook) {
          wrappedIntoNewBook = true;
          startedNewBookDuringBatch = true;
        }
        continue;
      }

      const sourceEntries =
        prevRecord.partidaEntries && prevRecord.partidaEntries.length > 0
          ? prevRecord.partidaEntries
          : [];
      const carriedRaw = carryForwardActivePartidaEntries(sourceEntries, dateYmd);
      const carriedEntries: LibroObrasPartidaEntry[] = isFinalTargetDay
        ? carriedRaw.map((entry) => ({
            ...entry,
            culminada: true,
            fechaCulminacion: entry.fechaCulminacion ?? normalizedEnd,
          }))
        : carriedRaw;

      const patch: Partial<LibroObrasRecord> =
        carriedEntries.length > 0
          ? (() => {
              const filled = buildPhaseCarryOverAutoFill(prevRecord, carriedEntries);
              return {
                descripcionLabor: filled.descripcionLabor,
                observaciones: filled.observaciones,
                horasTrabajadas: filled.horasTrabajadas,
                personalInspeccion: filled.personalInspeccion,
                movimientoPersonal: filled.movimientoPersonal,
                maquinariaEquipo: filled.maquinariaEquipo,
                resumenPartida: filled.resumenPartida,
                selectedPartidas: carriedEntries.map((e) => e.codigo),
                partidaEntries: carriedEntries,
              };
            })()
          : {};

      const nowIso = new Date().toISOString();
      const pageRecord: LibroObrasRecord = existingAtNum
        ? {
            ...existingAtNum,
            fechaObra: dateYmd,
            ...patch,
            updatedAt: nowIso,
          }
        : {
            ...createBlankLibroObrasRecord(pageStr, {
              mostrarMarcasDeAgua: prevRecord.mostrarMarcasDeAgua,
              opacidadMarcaAgua: prevRecord.opacidadMarcaAgua,
            }),
            fechaObra: dateYmd,
            ...patch,
            updatedAt: nowIso,
          };

      mergedById.set(pageRecord.id, pageRecord);
      generatedPages.push(pageRecord);
      prevRecord = pageRecord;
      const step = getNextLibroPageNumber(nextPageNum);
      nextPageNum = step.page;
      if (step.startedNewBook) {
        wrappedIntoNewBook = true;
        startedNewBookDuringBatch = true;
      }

      // Stop automatically if no active partidas remain after finishing them
      if (carriedEntries.length === 0) break;
    }

    if (generatedPages.length === 0) {
      setFeedback({
        type: 'error',
        text:
          skippedExisting > 0
            ? 'Ya existen páginas llenas en ese rango correlativo. Cambia la fecha límite o avanza manualmente.'
            : 'No se generaron páginas nuevas porque no hay partidas en curso.',
      });
      return;
    }

    const finalList = Array.from(mergedById.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    const lastGenerated = generatedPages[generatedPages.length - 1];
    savedRecordsRef.current = finalList;
    saveLibroObrasRecords(finalList);
    saveLibroObrasFolioAnchor(lastGenerated.folioNumero);
    setSavedRecords(finalList);
    setRecord(lastGenerated);
    void syncStoreKeysNow(['libro_obras_pages', 'libro_obras_config']);
    setLastAutoSavedAt(
      new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })
    );
    const newBookNote = startedNewBookDuringBatch
      ? ` Se pasó al siguiente libro reiniciando desde la Página ${LIBRO_OBRAS_PAGE_MIN}.`
      : '';
    setFeedback({
      type: 'success',
      text: `Se generaron ${generatedPages.length} página(s) (${generatedPages[0].folioNumero}–${lastGenerated.folioNumero}) hasta ${formatLibroDateBox(lastGenerated.fechaObra).replace(/\s+/g, '')}.${newBookNote} En la última quedaron marcadas como Culminada; pulsa "Siguiente página" para iniciar nuevas partidas.`,
    });
  };

  const handleGoToNextPage = () => {
    // Save current page automatically, then advance inside the 32–76 physical book cycle
    const savedCurrent = persistRecordNow(record);
    const nextListSnapshot = [
      savedCurrent,
      ...savedRecords.filter((item) => item.id !== savedCurrent.id),
    ];

    const step = nextSequentialFolio(nextListSnapshot, savedCurrent.folioNumero);
    const targetPageNum = parseInt(step.folio, 10);
    const targetPageStr = step.folio;
    const startedNewBook = step.startedNewBook;
    saveLibroObrasFolioAnchor(targetPageStr);

    const existingNext = findExistingNextPageInSameBook(
      nextListSnapshot,
      savedCurrent,
      targetPageNum,
      startedNewBook
    );
    if (existingNext) {
      const normalizedExistingDate = existingNext.fechaObra.trim()
        ? normalizeToNextBusinessDayYmd(existingNext.fechaObra)
        : { ymd: '', shiftedFromWeekend: false };
      const shouldNormalizeWeekend =
        Boolean(existingNext.fechaObra.trim()) && normalizedExistingDate.shiftedFromWeekend;
      const shouldSeedPhases = isLibroObrasPageContentEmpty(existingNext);
      const phaseCarry = shouldSeedPhases
        ? buildCarriedOverPageFields(savedCurrent, normalizedExistingDate.ymd || undefined)
        : {
            patch: {},
            carriedCount: 0,
            culminatingTodayCount: 0,
            hadPreviousPartidas: false,
          };
      const targetRecord: LibroObrasRecord = {
        ...existingNext,
        ...(shouldNormalizeWeekend ? { fechaObra: normalizedExistingDate.ymd } : {}),
        ...phaseCarry.patch,
      };
      setRecord(targetRecord);
      const phaseNote =
        phaseCarry.culminatingTodayCount > 0
          ? ` ${phaseCarry.culminatingTodayCount} partida(s) culminan en la fecha indicada.`
          : phaseCarry.carriedCount > 0
            ? ` Continuaron ${phaseCarry.carriedCount} partida(s) en siguiente fase.`
            : '';
      setFeedback({
        type: 'success',
        text: targetRecord.fechaObra.trim()
          ? `Página ${savedCurrent.folioNumero || 'S/N'} guardada. Abierta Página ${existingNext.folioNumero}.${phaseNote}`
          : `Página ${savedCurrent.folioNumero || 'S/N'} guardada. Abierta Página ${existingNext.folioNumero} (sin fecha — ingrésala manualmente).${phaseNote}`,
      });
      return;
    }

    const phaseCarry = buildCarriedOverPageFields(savedCurrent, undefined);
    const fresh: LibroObrasRecord = {
      ...createBlankLibroObrasRecord(targetPageStr, {
        mostrarMarcasDeAgua: savedCurrent.mostrarMarcasDeAgua,
        opacidadMarcaAgua: savedCurrent.opacidadMarcaAgua,
      }),
      fechaObra: '',
      ...phaseCarry.patch,
    };
    setRecord(fresh);
    const bookNote = startedNewBook
      ? ` Nuevo libro iniciado en Página ${LIBRO_OBRAS_PAGE_MIN}.`
      : '';
    const phaseNote =
      phaseCarry.carriedCount > 0
        ? ` Continuaron ${phaseCarry.carriedCount} partida(s) en siguiente fase.`
        : phaseCarry.hadPreviousPartidas
          ? ' Las partidas anteriores ya culminaron: puedes iniciar nuevas partidas.'
          : '';
    setFeedback({
      type: 'success',
      text: `Página ${savedCurrent.folioNumero || 'S/N'} guardada automáticamente.${bookNote} Siguiente Página ${targetPageStr} lista sin fecha (ingrésala manualmente).${phaseNote}`,
    });
  };

  const handleGoToPrevPage = () => {
    const savedCurrent = persistRecordNow(record);
    const listSnapshot = [
      savedCurrent,
      ...savedRecords.filter((item) => item.id !== savedCurrent.id),
    ];
    const prevRecord = findPrevSavedPageAcrossBooks(listSnapshot, savedCurrent);

    if (!prevRecord) {
      setFeedback({
        type: 'error',
        text: `No hay una página anterior guardada antes de la Página ${savedCurrent.folioNumero || 'S/N'}.`,
      });
      return;
    }
    setRecord(prevRecord);
    setFeedback({
      type: 'success',
      text: `Página ${savedCurrent.folioNumero || 'S/N'} guardada. Abierta Página ${prevRecord.folioNumero}.`,
    });
  };

  const handleNewFolio = () => {
    // Automatically save current page before advancing inside the 32–76 physical book cycle
    const prevPage = record.folioNumero;
    const savedCurrent = persistRecordNow(record);
    const nextListSnapshot = [
      savedCurrent,
      ...savedRecords.filter((item) => item.id !== savedCurrent.id),
    ];
    const step = nextSequentialFolio(nextListSnapshot, savedCurrent.folioNumero);
    const pageStr = step.folio;
    const startedNewBook = step.startedNewBook;
    saveLibroObrasFolioAnchor(pageStr);
    const phaseCarry = buildCarriedOverPageFields(savedCurrent, undefined);
    const fresh: LibroObrasRecord = {
      ...createBlankLibroObrasRecord(pageStr, {
        mostrarMarcasDeAgua: savedCurrent.mostrarMarcasDeAgua,
        opacidadMarcaAgua: savedCurrent.opacidadMarcaAgua,
      }),
      fechaObra: '',
      ...phaseCarry.patch,
    };
    setRecord(fresh);
    const bookNote = startedNewBook
      ? ` Nuevo libro iniciado en Página ${LIBRO_OBRAS_PAGE_MIN}.`
      : '';
    const phaseNote =
      phaseCarry.carriedCount > 0
        ? ` Continuaron ${phaseCarry.carriedCount} partida(s) en siguiente fase.`
        : phaseCarry.hadPreviousPartidas
          ? ' Las partidas anteriores ya culminaron: puedes iniciar nuevas partidas.'
          : '';
    setFeedback({
      type: 'success',
      text: `Página ${prevPage || 'S/N'} guardada automáticamente.${bookNote} Nueva Página ${pageStr} lista sin fecha (ingrésala manualmente).${phaseNote}`,
    });
  };

  const handleFechaObraChange = useCallback((rawYmd: string) => {
    if (!rawYmd) {
      updateField('fechaObra', '');
      return;
    }
    const { ymd, shiftedFromWeekend } = normalizeToNextBusinessDayYmd(rawYmd);
    updateField('fechaObra', ymd);
    if (shiftedFromWeekend) {
      setFeedback({
        type: 'success',
        text: `Sábados y domingos omitidos: se asignó el lunes ${formatLibroDateBox(ymd).replace(/\s+/g, '')}.`,
      });
    }
  }, [updateField]);

  const handleClearSheet = () => {
    setRecord((prev) => ({
      ...createBlankLibroObrasRecord(prev.folioNumero, {
        mostrarMarcasDeAgua: prev.mostrarMarcasDeAgua,
        opacidadMarcaAgua: prev.opacidadMarcaAgua,
      }),
      id: prev.id,
      fechaObra: prev.fechaObra,
    }));
    setFeedback({
      type: 'success',
      text: 'Hoja limpiada (formato en blanco conservando página, fecha y marcas de agua).',
    });
  };

  const handleDeleteSaved = (id: string) => {
    const nextList = savedRecords.filter((item) => item.id !== id);
    savedRecordsRef.current = nextList;
    saveLibroObrasRecords(nextList);
    setSavedRecords(nextList);
    void deleteServerLibroObrasPage(id);
    if (canWriteOnline) {
      void deleteSgmLibroObrasPage(id);
    }
    if (record.id === id) {
      const anchor = loadLibroObrasFolioAnchor();
      setRecord(
        nextList[0] ??
          createBlankLibroObrasRecord(
            anchor ? String(anchor) : String(LIBRO_OBRAS_PAGE_MIN)
          )
      );
    }
    setFeedback({
      type: 'success',
      text:
        serverConnected || canWriteOnline
          ? 'Página eliminada de este dispositivo y de todos los equipos conectados.'
          : 'Página eliminada del historial local.',
    });
  };

  const hasPrevSavedPage = Boolean(findPrevSavedPageAcrossBooks(savedRecords, record));

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const blob = await buildLibroObrasPdfBlob(record, watermarksConfig, cellLayout);
      const filename = buildLibroObrasPdfFilename(record);
      triggerBlobDownload(blob, filename);
      setFeedback({ type: 'success', text: `PDF descargado: ${filename}` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo generar el PDF.',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleRangeStartDateChange = (rawYmd: string) => {
    if (!rawYmd) {
      setRangeStartDate('');
      return;
    }
    if (rangeSkipWeekends) {
      const { ymd, shiftedFromWeekend } = normalizeToNextBusinessDayYmd(rawYmd);
      setRangeStartDate(ymd);
      if (shiftedFromWeekend) {
        setFeedback({
          type: 'success',
          text: `Sábados y domingos omitidos: fecha de inicio del lote ajustada al lunes ${formatLibroDateBox(ymd).replace(/\s+/g, '')}.`,
        });
      }
      return;
    }
    setRangeStartDate(rawYmd);
  };

  const rangeDatePreview = useMemo(() => {
    const rawStart = parseInt(docxRangeStart, 10);
    const rawEnd = parseInt(docxRangeEnd, 10);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd) || rawStart < 1 || rawEnd < 1) {
      return null;
    }
    if (!rangeStartDate || rangeContentMode === 'blank') return null;
    const start = Math.min(rawStart, rawEnd);
    const end = Math.max(rawStart, rawEnd);
    const total = Math.min(101, end - start + 1);
    const dates = buildCorrelativeDateSequence(rangeStartDate, total, rangeSkipWeekends);
    if (dates.length === 0) return null;
    return {
      startPage: start,
      endPage: start + dates.length - 1,
      firstDate: dates[0],
      lastDate: dates[dates.length - 1],
      count: dates.length,
    };
  }, [docxRangeStart, docxRangeEnd, rangeStartDate, rangeSkipWeekends, rangeContentMode]);

  const handleDownloadRangeDocx = async (overrideStart?: number, overrideEnd?: number) => {
    const rawStart = overrideStart ?? parseInt(docxRangeStart, 10);
    const rawEnd = overrideEnd ?? parseInt(docxRangeEnd, 10);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd) || rawStart < 1 || rawEnd < 1) {
      setFeedback({
        type: 'error',
        text: 'Indica un rango válido de páginas numéricas (por ejemplo, de la 32 a la 44).',
      });
      return;
    }
    const start = Math.min(rawStart, rawEnd);
    const end = Math.max(rawStart, rawEnd);
    setDocxRangeStart(String(start));
    setDocxRangeEnd(String(end));
    setIsExportingRangeDocx(true);
    try {
      const mergedRecords = [
        record,
        ...savedRecords.filter((item) => item.id !== record.id),
      ];
      const dateOptions =
        rangeContentMode !== 'blank' && rangeStartDate
          ? { startDate: rangeStartDate, skipWeekends: rangeSkipWeekends }
          : undefined;
      const dates = dateOptions
        ? buildCorrelativeDateSequence(dateOptions.startDate, end - start + 1, dateOptions.skipWeekends)
        : [];
      const blob = await buildLibroObrasRangeDocxBlob(
        mergedRecords,
        start,
        end,
        watermarksConfig,
        {
          mostrarMarcasDeAgua: record.mostrarMarcasDeAgua,
          opacidadMarcaAgua: record.opacidadMarcaAgua,
        },
        cellLayout,
        rangeContentMode,
        dateOptions
      );
      const modeTag = rangeContentMode === 'blank' ? 'En_Blanco' : 'Manuscrito';
      const filename = `Libro_de_Obras_Paginas_${start}_al_${end}_${modeTag}.docx`;
      triggerBlobDownload(blob, filename);
      const dateNote =
        dates.length > 0
          ? ` (fechas del ${formatLibroDateBox(dates[0]).replace(/\s+/g, '')} al ${formatLibroDateBox(dates[dates.length - 1]).replace(/\s+/g, '')})`
          : '';
      setFeedback({
        type: 'success',
        text:
          rangeContentMode === 'blank'
            ? `Word en blanco numerado del ${start} al ${end} descargado (${end - start + 1} páginas): ${filename}`
            : `Word manuscrito numerado del ${start} al ${end} descargado (${end - start + 1} páginas)${dateNote}: ${filename}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo generar el archivo Word numerado.',
      });
    } finally {
      setIsExportingRangeDocx(false);
    }
  };

  const handleDownloadRangePdf = async (overrideStart?: number, overrideEnd?: number) => {
    const rawStart = overrideStart ?? parseInt(docxRangeStart, 10);
    const rawEnd = overrideEnd ?? parseInt(docxRangeEnd, 10);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd) || rawStart < 1 || rawEnd < 1) {
      setFeedback({
        type: 'error',
        text: 'Indica un rango válido de páginas numéricas (por ejemplo, de la 32 a la 44).',
      });
      return;
    }
    const start = Math.min(rawStart, rawEnd);
    const end = Math.max(rawStart, rawEnd);
    setDocxRangeStart(String(start));
    setDocxRangeEnd(String(end));
    setIsExportingRangePdf(true);
    try {
      const mergedRecords = [
        record,
        ...savedRecords.filter((item) => item.id !== record.id),
      ];
      const dateOptions =
        rangeContentMode !== 'blank' && rangeStartDate
          ? { startDate: rangeStartDate, skipWeekends: rangeSkipWeekends }
          : undefined;
      const dates = dateOptions
        ? buildCorrelativeDateSequence(dateOptions.startDate, end - start + 1, dateOptions.skipWeekends)
        : [];
      const blob = await buildLibroObrasRangePdfBlob(
        mergedRecords,
        start,
        end,
        watermarksConfig,
        {
          mostrarMarcasDeAgua: record.mostrarMarcasDeAgua,
          opacidadMarcaAgua: record.opacidadMarcaAgua,
        },
        cellLayout,
        rangeContentMode,
        dateOptions
      );
      const modeTag = rangeContentMode === 'blank' ? 'En_Blanco' : 'Manuscrito';
      const filename = `Libro_de_Obras_Paginas_${start}_al_${end}_${modeTag}.pdf`;
      triggerBlobDownload(blob, filename);
      const dateNote =
        dates.length > 0
          ? ` (fechas del ${formatLibroDateBox(dates[0]).replace(/\s+/g, '')} al ${formatLibroDateBox(dates[dates.length - 1]).replace(/\s+/g, '')})`
          : '';
      setFeedback({
        type: 'success',
        text:
          rangeContentMode === 'blank'
            ? `PDF en blanco listo para imprimir del ${start} al ${end} descargado (${end - start + 1} páginas): ${filename}`
            : `PDF manuscrito listo para imprimir del ${start} al ${end} descargado (${end - start + 1} páginas)${dateNote}: ${filename}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo generar el PDF numerado para imprimir.',
      });
    } finally {
      setIsExportingRangePdf(false);
    }
  };

  const handleDownloadDocx = async () => {
    setIsExportingDocx(true);
    try {
      const blob = await buildLibroObrasDocxBlob(record, watermarksConfig, cellLayout);
      const filename = buildLibroObrasDocxFilename(record);
      triggerBlobDownload(blob, filename);
      setFeedback({ type: 'success', text: `Word descargado: ${filename}` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo generar el archivo Word.',
      });
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleArchivePdf = async () => {
    setIsArchiving(true);
    try {
      const blob = await buildLibroObrasPdfBlob(record, watermarksConfig, cellLayout);
      const filename = buildLibroObrasPdfFilename(record);
      const folders = loadLocalArchiveFolders();
      const targetFolderId = folders[0]?.id || 'folder_reportes';
      const fileId = generateUniqueArchiveId('libro');
      const nowIso = new Date().toISOString();
      const newRecord: ArchiveFileRecord = {
        id: fileId,
        ownerId: 'local_libro_obras',
        folderId: targetFolderId,
        name: filename,
        extension: 'pdf',
        mimeType: 'application/pdf',
        fileCategory: 'document',
        sizeBytes: blob.size,
        chunkCount: 1,
        tankTag: record.tanqueRef || 'General',
        otCode: `PAGINA-${record.folioNumero || 'SN'}`,
        notes: `Libro de Obras — XVI. Control Diario de Obra (Página ${record.folioNumero || 'S/N'})${record.fechaObra ? ` · Fecha ${record.fechaObra}` : ''}`,
        sourceType: 'system_sync',
        uploadedByEmail: '',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        syncedToCloud: false,
      };
      await saveLocalArchiveBlob(fileId, blob);
      const existingFiles = loadLocalArchiveFiles();
      saveLocalArchiveFiles([newRecord, ...existingFiles]);
      // Persist folio automatically too
      handleSaveRecord();
      setFeedback({
        type: 'success',
        text: `PDF archivado en Centro Documental: ${filename}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo archivar el documento.',
      });
    } finally {
      setIsArchiving(false);
    }
  };

  const libroDocKey = useMemo(
    () => `libro_obras_${(record.id || 'actual').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`,
    [record.id]
  );
  const libroDocTitle = useMemo(
    () => `Libro de Obras — Página ${record.folioNumero || 'S/N'}`,
    [record.folioNumero]
  );

  const persistRecordNowRef = useRef(persistRecordNow);
  useEffect(() => {
    persistRecordNowRef.current = persistRecordNow;
  }, [persistRecordNow]);

  const applyIncomingRemoteSigs = useCallback(
    (bySlot: Record<string, RemoteSignatureDocRecord>) => {
      if (Object.keys(bySlot).length === 0) return;
      const prev = recordRef.current;
      let next = prev;
      let changed = false;
      const mapSlot: Array<{ key: SignatureSlot; field: 'contratistaFirmaDataUrl' | 'inspectorFirmaDataUrl' | 'residenteFirmaDataUrl' }> = [
        { key: 'contratista', field: 'contratistaFirmaDataUrl' },
        { key: 'inspector', field: 'inspectorFirmaDataUrl' },
        { key: 'residente', field: 'residenteFirmaDataUrl' },
      ];
      for (const { key, field } of mapSlot) {
        const remote = bySlot[key];
        if (!remote?.dataUrl) continue;
        if (next[field] !== remote.dataUrl) {
          next = { ...next, [field]: remote.dataUrl, updatedAt: new Date().toISOString() };
          changed = true;
        }
      }
      if (!changed) return;
      const stamped = persistRecordNowRef.current(next);
      recordRef.current = stamped;
      setRecord(stamped);
    },
    []
  );

  const remoteSigs = useRemoteDocumentSignatures(libroDocKey, applyIncomingRemoteSigs);
  const {
    remoteBySlot: remoteSigBySlot,
    cloudActive: sigCloudActive,
    canWriteCloud: sigCanWriteCloud,
    isLoading: sigLoading,
    isSyncing: sigSyncing,
    lastError: sigError,
    saveSignatureToCloud,
    removeSignatureFromCloud,
    syncBatchToCloud,
  } = remoteSigs;

  const getSlotMeta = useCallback(
    (slot: SignatureSlot) => {
      if (slot === 'contratista') {
        return {
          key: 'contratista' as const,
          field: 'contratistaFirmaDataUrl' as const,
          label: 'Firma del Contratista C.I. Nº',
          name: record.contratistaNombre.trim(),
          role: record.contratistaCi.trim()
            ? `C.I. ${record.contratistaCi.trim()}`
            : 'Contratista',
          org: 'Contratista Ejecutora',
          dataUrl: record.contratistaFirmaDataUrl,
        };
      }
      if (slot === 'inspector') {
        return {
          key: 'inspector' as const,
          field: 'inspectorFirmaDataUrl' as const,
          label: 'Firma del Profesional Inspector C.I.V. N°',
          name: record.inspectorNombre.trim(),
          role: record.inspectorCiv.trim()
            ? `C.I.V. ${record.inspectorCiv.trim()}`
            : 'Profesional Inspector',
          org: 'PDVSA — Inspección de Obra',
          dataUrl: record.inspectorFirmaDataUrl,
        };
      }
      return {
        key: 'residente' as const,
        field: 'residenteFirmaDataUrl' as const,
        label: 'Firma del Profesional Residente C.I.V. N°',
        name: record.residenteNombre.trim(),
        role: record.residenteCiv.trim()
          ? `C.I.V. ${record.residenteCiv.trim()}`
          : 'Profesional Residente',
        org: 'Contratista — Ingeniería Residente',
        dataUrl: record.residenteFirmaDataUrl,
      };
    },
    [
      record.contratistaNombre,
      record.contratistaCi,
      record.contratistaFirmaDataUrl,
      record.inspectorNombre,
      record.inspectorCiv,
      record.inspectorFirmaDataUrl,
      record.residenteNombre,
      record.residenteCiv,
      record.residenteFirmaDataUrl,
    ]
  );

  const remoteSigCount = Object.keys(remoteSigBySlot).length;
  const localPendingSigCount = useMemo(() => {
    return (['contratista', 'inspector', 'residente'] as const).filter((slot) => {
      const meta = getSlotMeta(slot);
      return Boolean(meta.dataUrl && !remoteSigBySlot[slot]);
    }).length;
  }, [getSlotMeta, remoteSigBySlot]);

  const openSignModal = useCallback(
    (slot: SignatureSlot) => {
      const meta = getSlotMeta(slot);
      const remoteRec = remoteSigBySlot[slot];
      const existing: DigitalSignatureRecord | undefined = meta.dataUrl
        ? remoteRec
          ? remoteDocToDigitalSignature(remoteRec)
          : {
              dataUrl: meta.dataUrl,
              width: 480,
              height: 160,
              signedAt: record.updatedAt || new Date().toISOString(),
              inkColor: '#0F172A',
            }
        : undefined;
      setSigTarget({
        kind: 'approval',
        id: slot,
        label: meta.label,
        name: meta.name,
        role: meta.role,
        organization: meta.org,
        contextTitle: `${libroDocTitle} · ${meta.label}`,
        existing,
        matchingCount: 0,
      });
    },
    [getSlotMeta, remoteSigBySlot, record.updatedAt, libroDocTitle]
  );

  const openShareModal = useCallback(
    (slot: SignatureSlot = 'inspector') => {
      const meta = getSlotMeta(slot);
      setShareTarget({
        docKey: libroDocKey,
        docTitle: libroDocTitle,
        slotKey: slot,
        slotKind: 'approval',
        slotLabel: meta.label,
        signerName: meta.name,
        signerRole: meta.role,
        signerOrg: meta.org,
        tank: record.tanqueRef || 'General',
      });
    },
    [getSlotMeta, libroDocKey, libroDocTitle, record.tanqueRef]
  );

  const applySavedSignature = useCallback(
    (slot: SignatureSlot, sigRecord: DigitalSignatureRecord) => {
      const meta = getSlotMeta(slot);
      const nextRecord: LibroObrasRecord = {
        ...record,
        [meta.field]: sigRecord.dataUrl,
        updatedAt: new Date().toISOString(),
      };
      const stamped = persistRecordNow(nextRecord);
      setRecord(stamped);
      void saveSignatureToCloud({
        docTitle: libroDocTitle,
        slotKey: slot,
        slotKind: 'approval',
        slotLabel: meta.label,
        signerName: meta.name,
        signerRole: meta.role,
        signerOrg: meta.org,
        record: sigRecord,
      });
      setFeedback({
        type: 'success',
        text: `Firma registrada en «${meta.label}».`,
      });
    },
    [getSlotMeta, record, persistRecordNow, saveSignatureToCloud, libroDocTitle]
  );

  const handleClearSignatureSlot = useCallback(
    (slot: SignatureSlot) => {
      const meta = getSlotMeta(slot);
      const nextRecord: LibroObrasRecord = {
        ...record,
        [meta.field]: null,
        updatedAt: new Date().toISOString(),
      };
      const stamped = persistRecordNow(nextRecord);
      setRecord(stamped);
      void removeSignatureFromCloud(slot);
      if (sigTarget?.id === slot) setSigTarget(null);
      setFeedback({
        type: 'success',
        text: `Firma eliminada de «${meta.label}».`,
      });
    },
    [getSlotMeta, record, persistRecordNow, removeSignatureFromCloud, sigTarget]
  );

  const handleUploadLocalPendingSigs = useCallback(async () => {
    const batch = (['contratista', 'inspector', 'residente'] as const)
      .map((slot) => getSlotMeta(slot))
      .filter((meta) => Boolean(meta.dataUrl && !remoteSigBySlot[meta.key]))
      .map((meta) => ({
        docTitle: libroDocTitle,
        slotKey: meta.key,
        slotKind: 'approval' as const,
        slotLabel: meta.label,
        signerName: meta.name,
        signerRole: meta.role,
        signerOrg: meta.org,
        record: {
          dataUrl: meta.dataUrl!,
          width: 480,
          height: 160,
          signedAt: record.updatedAt || new Date().toISOString(),
          inkColor: '#0F172A',
        },
      }));
    if (batch.length === 0) return;
    const uploaded = await syncBatchToCloud(batch);
    setFeedback({
      type: uploaded > 0 ? 'success' : 'error',
      text:
        uploaded > 0
          ? `${uploaded} firma(s) sincronizada(s) en la nube.`
          : 'No se pudieron sincronizar las firmas locales.',
    });
  }, [getSlotMeta, remoteSigBySlot, libroDocTitle, record.updatedAt, syncBatchToCloud]);

  const handleSignatureUpload = async (
    slot: SignatureSlot,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await processSignatureImageFile(file, {
        removeWhiteBackground: true,
        whiteThreshold: 212,
        inkColorLabel: '#0F172A',
      });
      applySavedSignature(slot, processed.record);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo cargar la firma.',
      });
    }
  };

  const laborLineCount = splitTextIntoLines(record.descripcionLabor).length;
  const obsLineCount = splitTextIntoLines(record.observaciones).length;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-2 py-3 sm:px-4 print:p-0">
      {/* TOP ACTION BAR */}
      <header className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F3D56] text-white">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                Libro de Obras — XVI. Control Diario de Obra
              </h1>
              <p className="text-[11px] text-slate-500">
                Formato oficial Carta Horizontal con marcas de agua CIV y Fundación Juan José Aguerrevere
                {lastAutoSavedAt && (
                  <span className="ml-2 inline-flex items-center gap-1 font-semibold text-emerald-700">
                    · Guardado automático {lastAutoSavedAt}
                  </span>
                )}
                {(serverConnected || isAuthorizedOnline) && (
                  <span
                    className={`ml-2 inline-flex items-center gap-1 font-semibold ${
                      syncStatus === 'error'
                        ? 'text-rose-700'
                        : syncStatus === 'syncing' || pendingCount > 0
                          ? 'text-amber-700'
                          : 'text-[#0F3D56]'
                    }`}
                  >
                    <Cloud className="h-3 w-3" />
                    {syncStatus === 'error'
                      ? 'Error al sincronizar'
                      : syncStatus === 'syncing' || pendingCount > 0
                        ? 'Sincronizando…'
                        : isAuthorizedOnline && canWriteOnline && serverConnected
                          ? 'Sincronizado (servidor + nube)'
                          : serverConnected
                            ? 'Sincronizado en todos los dispositivos'
                            : !canWriteOnline
                              ? 'Solo lectura en la nube'
                              : 'Sincronizado en la nube'}
                  </span>
                )}
                {(serverConnected || (isAuthorizedOnline && canWriteOnline)) && (
                  <button
                    type="button"
                    onClick={() => {
                      void forceSyncNow();
                      setFeedback({
                        type: cloudError ? 'error' : 'success',
                        text: cloudError
                          ? `Error al sincronizar: ${cloudError}`
                          : 'Sincronización manual iniciada para todos los dispositivos.',
                      });
                    }}
                    className="ml-1.5 inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F3D56] hover:bg-sky-100"
                    title="Forzar sincronización inmediata con todos los dispositivos"
                  >
                    <RefreshCw
                      className={`h-2.5 w-2.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    <span>Sincronizar</span>
                  </button>
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GuatireWeatherWidget />

          <button
            type="button"
            onClick={handleGoToNextPage}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0F3D56] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3146]"
            title="Guarda la página actual y pasa a la siguiente página correlativa"
          >
            <span>Siguiente página</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleNewFolio}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Nueva Página</span>
          </button>

          <button
            type="button"
            onClick={handleSaveRecord}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Guardar</span>
          </button>

          <button
            type="button"
            disabled={isExportingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {isExportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            <span>PDF Exacto</span>
          </button>

          <button
            type="button"
            disabled={isExportingRangeDocx}
            onClick={() => void handleDownloadRangeDocx(32, 44)}
            title="Descargar Word (.docx) numerado de la 32 a la 44 (según modo seleccionado)"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F3D56] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3145] disabled:opacity-60"
          >
            {isExportingRangeDocx ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            <span>Word 32–44</span>
          </button>

          <button
            type="button"
            disabled={isExportingRangePdf}
            onClick={() => void handleDownloadRangePdf(32, 44)}
            title="Descargar PDF numerado de la 32 a la 44 listo para imprimir en estilo manuscrito"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
          >
            {isExportingRangePdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Printer className="h-3.5 w-3.5" />
            )}
            <span>PDF 32–44</span>
          </button>

          <button
            type="button"
            disabled={isExportingDocx}
            onClick={handleDownloadDocx}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-60"
          >
            {isExportingDocx ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            <span>Word (.docx)</span>
          </button>

          <button
            type="button"
            disabled={isArchiving}
            onClick={handleArchivePdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-60"
          >
            {isArchiving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            <span>Archivar</span>
          </button>

          <button
            type="button"
            onClick={() => setFullScreenOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Pantalla Completa</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir</span>
          </button>
        </div>
      </header>

      {/* CLOUD ACCESS BANNER (only if direct server sync is unavailable and signed out) */}
      {!serverConnected && authReady && !isAuthorizedOnline && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs text-[#0F3D56]">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 shrink-0" />
            <span>
              La sincronización directa no está disponible en este momento. Inicia sesión con tu cuenta autorizada de Google para respaldar y ver las páginas en la nube.
            </span>
          </div>
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void signInWithGoogle()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#0F3D56] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0c3146] disabled:opacity-60"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Iniciar sesión con Google</span>
          </button>
        </div>
      )}

      {/* FEEDBACK TOAST */}
      {feedback && (
        <div
          className={`no-print flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-3 rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* MAIN TWO-COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 print:block">
        {/* LEFT COLUMN: FORM EDITOR */}
        <div className="no-print flex flex-col gap-3.5 xl:col-span-5">
          {/* Saved Pages Strip */}
          {savedRecords.length > 0 && (
            <section className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  Páginas Guardadas ({savedRecords.length})
                </h2>
              </div>
              <div className="flex max-h-[120px] flex-col gap-1.5 overflow-y-auto pr-1">
                {savedRecords.map((item) => {
                  const active = item.id === record.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs ${
                        active
                          ? 'border-[#0F3D56] bg-sky-50/70 font-semibold text-[#0F3D56]'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setRecord(item)}
                        className="min-w-0 flex-1 truncate text-left"
                      >
                        Página {item.folioNumero || 'S/N'} ·{' '}
                        {item.fechaObra ? formatLibroDateBox(item.fechaObra).replace(/\s+/g, '') : 'Sin fecha'}{' '}
                        {item.tanqueRef && item.tanqueRef !== 'General' ? `· ${item.tanqueRef}` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSaved(item.id)}
                        className="ml-2 rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700"
                        title="Eliminar página"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 1. Encabezado y Marcas de Agua */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                1. Página, Fechas y Marcas de Agua
              </h2>
              <button
                type="button"
                onClick={handleClearSheet}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Dejar en blanco</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <div className="mb-1 flex items-center justify-between gap-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Página N° <span className="font-mono text-[9.5px] font-normal text-slate-500">({LIBRO_OBRAS_PAGE_MIN}–{LIBRO_OBRAS_PAGE_MAX})</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleRenumberCorrelativeFromCurrent}
                    className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9.5px] font-bold text-[#0F3D56] hover:bg-sky-50"
                    title="Fijar inicio y renumerar páginas correlativamente (al pasar de 76 vuelve a 32)"
                  >
                    <ListOrdered className="h-3 w-3" />
                    <span>Correlativo</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={record.folioNumero}
                  onChange={(e) => handleFolioChange(e.target.value)}
                  placeholder="32"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-bold tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Fecha
                  </label>
                  <div className="flex items-center gap-1.5">
                    {record.fechaObra.trim() ? (
                      <button
                        type="button"
                        onClick={() => handleFechaObraChange('')}
                        className="text-[9.5px] font-semibold text-rose-600 hover:underline"
                        title="Dejar sin fecha"
                      >
                        Quitar
                      </button>
                    ) : (
                      <span className="text-[9.5px] font-semibold text-amber-700">
                        Sin fecha
                      </span>
                    )}
                    <span className="text-[9.5px] font-semibold text-slate-500">
                      Manual · Lun–Vie
                    </span>
                  </div>
                </div>
                <input
                  type="date"
                  value={record.fechaObra}
                  onChange={(e) => handleFechaObraChange(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  title="Inicia sin fecha: ingrésala manualmente (se omiten sábados y domingos)"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Tanque (Archivo)
                </label>
                <select
                  value={record.tanqueRef}
                  onChange={(e) => updateField('tanqueRef', e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                >
                  {TANK_TAG_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Descarga por rango numerado en Word (.docx) y PDF listo para imprimir (por defecto 32 a 44 en manuscrito) */}
            <div className="mt-3 flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-slate-800">
                    Descargar lote numerado en Word (.docx) o PDF para imprimir
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {rangeContentMode === 'template'
                      ? 'Genera todas las páginas del rango en manuscrito igual a la hoja actual (o la Img. 29 si está vacía).'
                      : rangeContentMode === 'saved'
                        ? 'Usa cada página guardada en manuscrito; los folios sin guardar salen en blanco.'
                        : 'Páginas totalmente en blanco (sin fecha, texto ni firmas), numeradas con la estructura y marcas de agua actuales.'}
                  </div>
                </div>
                <select
                  value={rangeContentMode}
                  onChange={(e) => setRangeContentMode(e.target.value as LibroObrasRangeContentMode)}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 focus:border-[#0F3D56] focus:outline-none"
                >
                  <option value="template">Manuscrito (Img. 29 / actual)</option>
                  <option value="saved">Manuscrito (págs. guardadas)</option>
                  <option value="blank">En blanco (para llenar)</option>
                </select>
              </div>
              {rangeContentMode !== 'blank' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                      <span>Fecha de inicio</span>
                      <input
                        type="date"
                        value={rangeStartDate}
                        onChange={(e) => handleRangeStartDateChange(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                        title="Fecha inicial correlativa para la primera página del rango (por ejemplo, 01/12/2026)"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[10.5px] font-medium text-slate-600">
                      <input
                        type="checkbox"
                        checked={rangeSkipWeekends}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setRangeSkipWeekends(next);
                          if (next && rangeStartDate) {
                            const { ymd } = normalizeToNextBusinessDayYmd(rangeStartDate);
                            if (ymd !== rangeStartDate) setRangeStartDate(ymd);
                          }
                        }}
                        className="h-3.5 w-3.5 accent-[#0F3D56]"
                      />
                      <span>Omitir sáb. y dom.</span>
                    </label>
                  </div>
                  {rangeDatePreview && (
                    <span className="text-[10.5px] font-semibold text-[#0F3D56] tabular-nums">
                      Pág. {rangeDatePreview.startPage}:{' '}
                      {formatLibroDateBox(rangeDatePreview.firstDate).replace(/\s+/g, '')} → Pág.{' '}
                      {rangeDatePreview.endPage}:{' '}
                      {formatLibroDateBox(rangeDatePreview.lastDate).replace(/\s+/g, '')}
                    </span>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                  <span>Desde</span>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={docxRangeStart}
                    onChange={(e) => setDocxRangeStart(e.target.value)}
                    className="w-14 rounded border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold tabular-nums text-slate-900"
                  />
                </label>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                  <span>Hasta</span>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={docxRangeEnd}
                    onChange={(e) => setDocxRangeEnd(e.target.value)}
                    className="w-14 rounded border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold tabular-nums text-slate-900"
                  />
                </label>
                <button
                  type="button"
                  disabled={isExportingRangeDocx}
                  onClick={() => void handleDownloadRangeDocx()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F3D56] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0c3145] disabled:opacity-60"
                >
                  {isExportingRangeDocx ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <FileDown className="h-3 w-3" />
                  )}
                  <span>Word {docxRangeStart || '32'}–{docxRangeEnd || '44'}</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingRangePdf}
                  onClick={() => void handleDownloadRangePdf()}
                  title={
                    rangeContentMode === 'blank'
                      ? 'Descargar PDF numerado en blanco listo para imprimir'
                      : 'Descargar PDF manuscrito numerado con fechas correlativas'
                  }
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
                >
                  {isExportingRangePdf ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Printer className="h-3 w-3" />
                  )}
                  <span>PDF {docxRangeStart || '32'}–{docxRangeEnd || '44'}</span>
                </button>
              </div>
            </div>

            {/* Ancho y alto de celdas (sincronizado en vista previa, Word y PDF) */}
            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setLayoutPanelOpen((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-slate-100/80"
              >
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#0F3D56]" />
                  <div>
                    <div className="text-[11px] font-bold text-slate-800">
                      Ancho y alto de celdas
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Columnas: {cellLayoutMetrics.layout.col1Pct.toFixed(1)}% · {cellLayoutMetrics.layout.col2Pct.toFixed(1)}% · {cellLayoutMetrics.col3Pct.toFixed(1)}% | Alto total: {cellLayoutMetrics.totalTableHeightMm.toFixed(1)} mm
                    </div>
                  </div>
                </div>
                <span className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  {layoutPanelOpen ? 'Ocultar' : 'Ajustar'}
                </span>
              </button>

              {layoutPanelOpen && (
                <div className="border-t border-slate-200 bg-white p-3">
                  {/* Live real-time scaled sheet preview right next to the controls (works great on phones too) */}
                  <div className="mb-3">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-[#0F3D56]">
                      <span>Vista previa real en vivo</span>
                      <span className="font-mono normal-case text-slate-500">
                        Carta Horizontal · 279.4 × 215.9 mm
                      </span>
                    </div>
                    <ScaledLibroObrasPreview
                      record={record}
                      watermarkUrl={watermarkUrl}
                      watermarksConfig={watermarksConfig}
                      cellLayout={cellLayout}
                    />
                  </div>

                  {/* Visual proportional bar of the 3 columns */}
                  <div className="mb-3">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      <span>Proporción de columnas (100%)</span>
                      <span>Vista previa · Word · PDF</span>
                    </div>
                    <div className="flex h-5 w-full overflow-hidden rounded border border-slate-300 text-[9.5px] font-bold">
                      <div
                        className="flex items-center justify-center bg-[#0F3D56] text-white transition-all"
                        style={{ width: `${cellLayoutMetrics.layout.col1Pct}%` }}
                      >
                        {cellLayoutMetrics.layout.col1Pct.toFixed(0)}%
                      </div>
                      <div
                        className="flex items-center justify-center bg-sky-600 text-white transition-all"
                        style={{ width: `${cellLayoutMetrics.layout.col2Pct}%` }}
                      >
                        {cellLayoutMetrics.layout.col2Pct.toFixed(0)}%
                      </div>
                      <div
                        className="flex items-center justify-center bg-slate-200 text-slate-800 transition-all"
                        style={{ width: `${cellLayoutMetrics.col3Pct}%` }}
                      >
                        {cellLayoutMetrics.col3Pct.toFixed(0)}%
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Column Widths */}
                    <div className="space-y-2 rounded border border-slate-200 bg-slate-50/70 p-2.5">
                      <div className="text-[11px] font-bold text-[#0F3D56]">
                        Ancho de columnas (%)
                      </div>
                      {(
                        [
                          {
                            key: 'col1Pct' as const,
                            label: 'Movimiento de Personal',
                            min: 16,
                            max: 45,
                            step: 0.5,
                          },
                          {
                            key: 'col2Pct' as const,
                            label: 'Descripción Labor Diaria',
                            min: 20,
                            max: 58,
                            step: 0.5,
                          },
                        ] as const
                      ).map((field) => (
                        <div key={field.key}>
                          <div className="mb-0.5 flex items-center justify-between text-[10.5px]">
                            <span className="font-semibold text-slate-700">{field.label}</span>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={field.min}
                                max={field.max}
                                step={field.step}
                                value={cellLayoutMetrics.layout[field.key]}
                                onChange={(e) =>
                                  updateCellLayout({ [field.key]: Number(e.target.value) })
                                }
                                className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-[10.5px] font-bold tabular-nums text-slate-900"
                              />
                              <span className="text-[10px] text-slate-500">%</span>
                            </div>
                          </div>
                          <input
                            type="range"
                            min={field.min}
                            max={field.max}
                            step={field.step}
                            value={cellLayoutMetrics.layout[field.key]}
                            onChange={(e) =>
                              updateCellLayout({ [field.key]: Number(e.target.value) })
                            }
                            className="w-full accent-[#0F3D56]"
                          />
                        </div>
                      ))}
                      <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-[10.5px]">
                        <span className="font-semibold text-slate-700">
                          Observaciones (automático)
                        </span>
                        <span className="font-mono font-bold tabular-nums text-slate-900">
                          {cellLayoutMetrics.col3Pct.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    {/* Row Heights */}
                    <div className="space-y-2 rounded border border-slate-200 bg-slate-50/70 p-2.5">
                      <div className="text-[11px] font-bold text-[#0F3D56]">
                        Alto de filas y celdas (mm)
                      </div>
                      {(
                        [
                          {
                            key: 'headerHeightMm' as const,
                            label: 'Encabezado principal',
                            min: 6,
                            max: 20,
                            step: 0.2,
                          },
                          {
                            key: 'bodyRowHeightMm' as const,
                            label: 'Filas del cuerpo (×16)',
                            min: 4.5,
                            max: 10.5,
                            step: 0.1,
                          },
                          {
                            key: 'resumenHeaderHeightMm' as const,
                            label: 'Título Resumen Partida',
                            min: 4,
                            max: 12,
                            step: 0.2,
                          },
                          {
                            key: 'resumenBodyHeightMm' as const,
                            label: 'Cuerpo Resumen Partida',
                            min: 10,
                            max: 40,
                            step: 0.5,
                          },
                          {
                            key: 'signatureHeightMm' as const,
                            label: 'Bloque de Firmas',
                            min: 16,
                            max: 42,
                            step: 0.5,
                          },
                        ] as const
                      ).map((field) => (
                        <div key={field.key}>
                          <div className="mb-0.5 flex items-center justify-between text-[10.5px]">
                            <span className="font-semibold text-slate-700">{field.label}</span>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={field.min}
                                max={field.max}
                                step={field.step}
                                value={cellLayoutMetrics.layout[field.key]}
                                onChange={(e) =>
                                  updateCellLayout({ [field.key]: Number(e.target.value) })
                                }
                                className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-[10.5px] font-bold tabular-nums text-slate-900"
                              />
                              <span className="text-[10px] text-slate-500">mm</span>
                            </div>
                          </div>
                          <input
                            type="range"
                            min={field.min}
                            max={field.max}
                            step={field.step}
                            value={cellLayoutMetrics.layout[field.key]}
                            onChange={(e) =>
                              updateCellLayout({ [field.key]: Number(e.target.value) })
                            }
                            className="w-full accent-[#0F3D56]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                    <div
                      className={`text-[10.5px] font-semibold ${
                        cellLayoutMetrics.fitsOnePage ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      Alto total: {cellLayoutMetrics.totalTableHeightMm.toFixed(1)} mm ·{' '}
                      {cellLayoutMetrics.fitsOnePage
                        ? 'Cabe en 1 página carta horizontal'
                        : 'Se ajustará automáticamente para caber en 1 página al exportar'}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!cellLayoutMetrics.fitsOnePage && (
                        <button
                          type="button"
                          onClick={handleFitCellLayoutToOnePage}
                          className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10.5px] font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          <span>Ajustar a 1 página</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleResetCellLayout}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Restablecer</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={record.estiloManuscrito ?? loadLibroObrasManuscritoDefault()}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    saveLibroObrasManuscritoDefault(checked);
                    updateField('estiloManuscrito', checked);
                    setFeedback({
                      type: 'success',
                      text: checked
                        ? 'Modo manuscrito (lapicero) activado y guardado como predeterminado para vista previa, PDF y Word.'
                        : 'Modo manuscrito desactivado. Se usará fuente impresa Times New Roman.',
                    });
                  }}
                  className="rounded border-slate-300 text-[#0F3D56]"
                />
                <span>Letra manuscrita (lapicero)</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  const sample = createPage68PhotoSampleFields();
                  setRecord((prev) => ({
                    ...prev,
                    ...sample,
                    updatedAt: new Date().toISOString(),
                  }));
                  saveLibroObrasManuscritoDefault(true);
                  setFeedback({
                    type: 'success',
                    text: 'Ejemplo manuscrito cargado (Pág. 68 · 19/11/2026 · Partida 6.10.2).',
                  });
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F3D56] hover:bg-sky-50"
              >
                <PenLine className="h-3 w-3" />
                <span>Cargar ejemplo Pág. 68</span>
              </button>
            </div>

            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={record.mostrarMarcasDeAgua}
                    onChange={(e) => updateField('mostrarMarcasDeAgua', e.target.checked)}
                    className="rounded border-slate-300 text-[#0F3D56]"
                  />
                  <span>Incluir marcas de agua CIV y Fundación J.J.A.</span>
                </label>
                {record.mostrarMarcasDeAgua && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-600">Intensidad</span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.55}
                      step={0.01}
                      value={record.opacidadMarcaAgua}
                      onChange={(e) => updateField('opacidadMarcaAgua', Number(e.target.value))}
                      className="w-24 accent-[#0F3D56]"
                    />
                    <span className="w-8 text-right font-mono text-[11px] tabular-nums text-slate-700">
                      {Math.round(record.opacidadMarcaAgua * 100)}%
                    </span>
                  </div>
                )}
              </div>

              {record.mostrarMarcasDeAgua && (
                <div className="mt-2.5 flex flex-col gap-2.5 border-t border-slate-200 pt-2.5">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-[#0F3D56]">
                      <span>Vista previa real de marcas de agua</span>
                      <span className="font-mono normal-case text-slate-500">
                        Posición y proporción exacta PDF
                      </span>
                    </div>
                    <ScaledLibroObrasPreview
                      record={record}
                      watermarkUrl={watermarkUrl}
                      watermarksConfig={watermarksConfig}
                      cellLayout={cellLayout}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(
                      [
                        {
                          key: 'civ' as const,
                          label: 'Marca Izquierda: CIV',
                          hint: 'Colegio de Ingenieros de Venezuela',
                        },
                        {
                          key: 'fjja' as const,
                          label: 'Marca Derecha: Fundación J.J.A.',
                          hint: 'Fundación Juan José Aguerrevere',
                        },
                      ] as const
                    ).map(({ key, label, hint }) => {
                      const slot = watermarksConfig[key];
                      const uploading = wmUploadingSlot === key;
                      return (
                        <div
                          key={key}
                          className="rounded-md border border-slate-200 bg-white p-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-bold text-slate-800">
                                {label}
                              </div>
                              <div className="truncate text-[10px] text-slate-500">
                                {slot.dataUrl ? 'Imagen original cargada' : hint}
                              </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50">
                              {slot.dataUrl ? (
                                <img
                                  src={slot.dataUrl}
                                  alt={label}
                                  className="h-full w-full object-contain"
                                  style={{ transform: `rotate(${slot.rotationDeg}deg)` }}
                                />
                              ) : (
                                <ImagePlus className="h-4 w-4 text-slate-400" />
                              )}
                            </div>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#0F3D56]/30 bg-sky-50 px-2 py-1 text-[10px] font-semibold text-[#0F3D56] hover:bg-sky-100">
                              {uploading ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Upload className="h-3 w-3" />
                              )}
                              <span>{slot.dataUrl ? 'Cambiar imagen' : 'Insertar imagen'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleWatermarkImageUpload(key, e)}
                              />
                            </label>
                            {slot.dataUrl && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => rotateWatermarkSlot(key)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                                  title="Rotar 90°"
                                >
                                  <RotateCw className="h-3 w-3" />
                                  <span>{slot.rotationDeg}°</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateWatermarkSlot(key, {
                                      dataUrl: null,
                                      scale: 1,
                                      scaleX: 1,
                                      scaleY: 1,
                                      offsetX: 0,
                                      offsetY: 0,
                                      rotationDeg: 90,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                                  title="Restaurar marca de agua predeterminada"
                                >
                                  <X className="h-3 w-3" />
                                  <span>Quitar</span>
                                </button>
                              </>
                            )}
                          </div>

                          {slot.dataUrl && (
                            <div className="mt-2 grid grid-cols-1 gap-1.5 border-t border-slate-100 pt-1.5 text-[10px] text-slate-600">
                              <div className="flex items-center gap-2">
                                <span className="w-14 shrink-0">Tamaño</span>
                                <input
                                  type="range"
                                  min={0.4}
                                  max={1.8}
                                  step={0.02}
                                  value={slot.scale}
                                  onChange={(e) =>
                                    updateWatermarkSlot(key, { scale: Number(e.target.value) })
                                  }
                                  className="flex-1 accent-[#0F3D56]"
                                />
                                <span className="w-9 text-right font-mono tabular-nums">
                                  {Math.round(slot.scale * 100)}%
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-14 shrink-0 font-semibold text-slate-700">
                                  Ancho (X)
                                </span>
                                <input
                                  type="range"
                                  min={0.4}
                                  max={2.2}
                                  step={0.02}
                                  value={slot.scaleX ?? 1}
                                  onChange={(e) =>
                                    updateWatermarkSlot(key, { scaleX: Number(e.target.value) })
                                  }
                                  className="flex-1 accent-sky-700"
                                />
                                <span className="w-9 text-right font-mono tabular-nums">
                                  {Math.round((slot.scaleX ?? 1) * 100)}%
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-14 shrink-0 font-semibold text-slate-700">
                                  Alto (Y)
                                </span>
                                <input
                                  type="range"
                                  min={0.4}
                                  max={2.2}
                                  step={0.02}
                                  value={slot.scaleY ?? 1}
                                  onChange={(e) =>
                                    updateWatermarkSlot(key, { scaleY: Number(e.target.value) })
                                  }
                                  className="flex-1 accent-sky-700"
                                />
                                <span className="w-9 text-right font-mono tabular-nums">
                                  {Math.round((slot.scaleY ?? 1) * 100)}%
                                </span>
                              </div>
                              {((slot.scaleX ?? 1) !== 1 || (slot.scaleY ?? 1) !== 1) && (
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateWatermarkSlot(key, { scaleX: 1, scaleY: 1 })
                                    }
                                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-600 hover:bg-slate-100"
                                  >
                                    Restablecer 100% X/Y
                                  </button>
                                </div>
                              )}
                              <div className="flex items-center gap-2">
                                <span className="w-14 shrink-0">Pos. X</span>
                                <input
                                  type="range"
                                  min={-220}
                                  max={220}
                                  step={2}
                                  value={slot.offsetX}
                                  onChange={(e) =>
                                    updateWatermarkSlot(key, { offsetX: Number(e.target.value) })
                                  }
                                  className="flex-1 accent-[#0F3D56]"
                                />
                                <span className="w-9 text-right font-mono tabular-nums">
                                  {slot.offsetX}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-14 shrink-0">Pos. Y</span>
                                <input
                                  type="range"
                                  min={-220}
                                  max={220}
                                  step={2}
                                  value={slot.offsetY}
                                  onChange={(e) =>
                                    updateWatermarkSlot(key, { offsetY: Number(e.target.value) })
                                  }
                                  className="flex-1 accent-[#0F3D56]"
                                />
                                <span className="w-9 text-right font-mono tabular-nums">
                                  {slot.offsetY}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={watermarksConfig.showCenterStrip}
                        onChange={(e) =>
                          updateWatermarksConfig((prev) => ({
                            ...prev,
                            showCenterStrip: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-[#0F3D56]"
                      />
                      <span>Mostrar franja central "Fundación Juan José Aguerrevere"</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-1">
                        <input
                          type="checkbox"
                          checked={watermarksConfig.civ.grayscale}
                          onChange={(e) =>
                            updateWatermarksConfig((prev) => ({
                              ...prev,
                              civ: { ...prev.civ, grayscale: e.target.checked },
                              fjja: { ...prev.fjja, grayscale: e.target.checked },
                            }))
                          }
                          className="rounded border-slate-300 text-[#0F3D56]"
                        />
                        <span>Escala de grises al subir</span>
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1">
                        <input
                          type="checkbox"
                          checked={watermarksConfig.civ.removeWhiteBg}
                          onChange={(e) =>
                            updateWatermarksConfig((prev) => ({
                              ...prev,
                              civ: { ...prev.civ, removeWhiteBg: e.target.checked },
                              fjja: { ...prev.fjja, removeWhiteBg: e.target.checked },
                            }))
                          }
                          className="rounded border-slate-300 text-[#0F3D56]"
                        />
                        <span>Quitar fondo blanco al subir</span>
                      </label>
                    </div>
                  </div>

                  {/* Permanent Default Lock Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-600">
                      <Lock className={`h-3 w-3 shrink-0 ${permanentWmPrefs ? 'text-emerald-700' : 'text-slate-400'}`} />
                      <span>
                        {permanentWmPrefs
                          ? `Predeterminado permanente activo (${Math.round(permanentWmPrefs.opacidadMarcaAgua * 100)}% intens.)`
                          : 'Guarda estos ajustes para usarlos siempre en páginas nuevas.'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleSavePermanentWatermarkDefaults}
                        className="inline-flex items-center gap-1 rounded bg-[#0F3D56] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#0c3146]"
                      >
                        <Save className="h-3 w-3" />
                        <span>Fijar predeterminado</span>
                      </button>
                      {permanentWmPrefs && (
                        <button
                          type="button"
                          onClick={handleRestorePermanentWatermarkDefaults}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Restaurar</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 2. Columna Izquierda */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-800">
              2. Personal, Inspección y Maquinaria (Columna 1)
            </h2>
            <div className="flex flex-col gap-2.5">
              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Movimiento de Personal</span>
                  <span className="font-mono text-[10px] text-slate-400">4 líneas</span>
                </label>
                <textarea
                  rows={3}
                  value={record.movimientoPersonal}
                  onChange={(e) => updateField('movimientoPersonal', e.target.value)}
                  placeholder="Una línea por renglón (ej. Ing. Residente, Coord. SIHO...)"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Personal de Inspección</span>
                  <span className="font-mono text-[10px] text-slate-400">4 líneas</span>
                </label>
                <textarea
                  rows={2}
                  value={record.personalInspeccion}
                  onChange={(e) => updateField('personalInspeccion', e.target.value)}
                  placeholder="Inspector asignado..."
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Movimiento de Maquinaria y Equipo</span>
                  <span className="font-mono text-[10px] text-slate-400">5 líneas</span>
                </label>
                <textarea
                  rows={3}
                  value={record.maquinariaEquipo}
                  onChange={(e) => updateField('maquinariaEquipo', e.target.value)}
                  placeholder="Equipos y unidades en sitio..."
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 3. Columna Centro */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <label className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-800">
              <span>3. Descripción de la Labor Diaria (Columna 2)</span>
              <span
                className={`font-mono text-[10px] ${
                  laborLineCount > 16 ? 'text-rose-600' : 'text-slate-400'
                }`}
              >
                {laborLineCount}/16 líneas
              </span>
            </label>
            <textarea
              rows={7}
              value={record.descripcionLabor}
              onChange={(e) => updateField('descripcionLabor', e.target.value)}
              placeholder="Describa las actividades ejecutadas en la jornada (use Enter para pasar al siguiente renglón)..."
              className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs leading-relaxed text-slate-900 focus:border-[#0F3D56] focus:outline-none"
            />
          </section>

          {/* 4. Columna Derecha */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-800">
              4. Observaciones y Control (Columna 3)
            </h2>
            <div className="flex flex-col gap-2.5">
              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Observaciones</span>
                  <span
                    className={`font-mono text-[10px] ${
                      obsLineCount > 9 ? 'text-rose-600' : 'text-slate-400'
                    }`}
                  >
                    {obsLineCount}/9 líneas
                  </span>
                </label>
                <textarea
                  rows={3}
                  value={record.observaciones}
                  onChange={(e) => updateField('observaciones', e.target.value)}
                  placeholder="Mediciones, hallazgos o novedades del día..."
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Estado del Tiempo
                  </label>
                  <select
                    value={record.estadoTiempo}
                    onChange={(e) => updateField('estadoTiempo', e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  >
                    <option value="">Seleccionar...</option>
                    {WEATHER_OPTIONS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                    {record.estadoTiempo &&
                      !(WEATHER_OPTIONS as readonly string[]).includes(record.estadoTiempo) && (
                        <option value={record.estadoTiempo}>{record.estadoTiempo}</option>
                      )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Horas Trabajadas
                  </label>
                  <input
                    type="text"
                    value={record.horasTrabajadas}
                    onChange={(e) => updateField('horasTrabajadas', e.target.value)}
                    placeholder="Ej. 08 Hrs"
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Control de Calidad
                  </label>
                  <textarea
                    rows={2}
                    value={record.controlCalidad}
                    onChange={(e) => updateField('controlCalidad', e.target.value)}
                    placeholder="Notas de calidad..."
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Revisado Por
                  </label>
                  <textarea
                    rows={2}
                    value={record.revisadoPor}
                    onChange={(e) => updateField('revisadoPor', e.target.value)}
                    placeholder="Nombre / cargo..."
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 5. Resumen de Actividades por Partida + Auto-relleno inteligente */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-800">
                5. Resumen de Actividades por Partida
              </label>
              <button
                type="button"
                onClick={handleAutoFillFromSelectedPartidas}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F3D56] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#0c3146]"
                title="Rellena automáticamente Descripción, Observaciones, Horas, Inspección, Personal y Maquinaria con las partidas seleccionadas"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Rellenar campos automáticamente</span>
              </button>
            </div>

            {/* Partida Chapter Selector, Code + Brief Description Adder */}
            <div className="mb-2.5 flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
              {/* Chapter selector matching the official 6.1–6.20 contract structure */}
              <div>
                <label className="mb-1 block text-[10.5px] font-bold text-slate-700">
                  Seleccionar capítulo del contrato (6.1–6.20)
                </label>
                <select
                  value={selectedChapterFilter}
                  onChange={(e) => setSelectedChapterFilter(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                >
                  <option value="Todos">Todos los capítulos (6.1–6.20)</option>
                  {livePartidasCatalog.chapters.map((ch) => (
                    <option key={ch.codigo} value={ch.codigo}>
                      {ch.codigo} — {ch.titulo}
                    </option>
                  ))}
                </select>
              </div>

              {/* Manual code(s) + optional brief description */}
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-12">
                <input
                  type="text"
                  value={partidaInput}
                  onChange={(e) => setPartidaInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPartidaCodes();
                    }
                  }}
                  placeholder="N° partida(s) ej. 6.2.7, 6.10.4..."
                  className="min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none sm:col-span-5"
                />
                <input
                  type="text"
                  value={customPartidaDesc}
                  onChange={(e) => setCustomPartidaDesc(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPartidaCodes();
                    }
                  }}
                  placeholder="Breve descripción (opcional)"
                  className="min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none sm:col-span-5"
                />
                <button
                  type="button"
                  onClick={() => handleAddPartidaCodes()}
                  className="inline-flex shrink-0 items-center justify-center gap-1 rounded-md border border-[#0F3D56]/30 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-[#0F3D56] hover:bg-sky-100 sm:col-span-2"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agregar</span>
                </button>
              </div>

              {/* Filtered chapter / search partidas list (radio-style tap to add/remove) */}
              {(selectedChapterFilter !== 'Todos' || partidaInput.trim().length > 0) && (
                <div className="max-h-44 overflow-y-auto rounded-md border border-slate-200 bg-white divide-y divide-slate-100">
                  {chapterFilteredPartidas.length > 0 ? (
                    chapterFilteredPartidas.slice(0, 40).map((item) => {
                      const isAdded = activePartidaCodeSet.has(item.codigo.toLowerCase());
                      const isNew = livePartidasCatalog.isNewCode(item.codigo);
                      const eettDetail = PARTIDA_EETT_MAP[item.codigo] ?? getLiveNewPartidaEettDetail(item.codigo);
                      return (
                        <button
                          key={item.codigo}
                          type="button"
                          onClick={() => handleTogglePartidaItem(item)}
                          className={`flex w-full items-start justify-between gap-2 px-2.5 py-2 text-left text-[11px] transition-colors ${
                            isNew
                              ? NEW_PARTIDA_YELLOW_ROW
                              : isAdded
                                ? 'bg-sky-50/90'
                                : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex min-w-0 items-start gap-2">
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                                isAdded
                                  ? 'border-[#0F3D56] bg-[#0F3D56] text-white'
                                  : 'border-slate-400 bg-white'
                              }`}
                            >
                              {isAdded && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`font-mono font-bold ${isNew ? 'text-yellow-950' : 'text-[#0F3D56]'}`}>
                                  {item.codigo}
                                </span>
                                {isNew && (
                                  <span className={`rounded px-1 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}>
                                    NUEVA
                                  </span>
                                )}
                                <span className="text-slate-800">
                                  {normalizeFullPartidaDescription(item.descripcion)}
                                </span>
                              </div>
                              {eettDetail?.alcanceCompleto && (
                                <div className="mt-0.5 text-[10px] leading-snug text-slate-600">
                                  {eettDetail.alcanceCompleto}
                                  {eettDetail.normasAplicables.length > 0 && (
                                    <span className="ml-1 font-medium text-[#0F3D56]/80">
                                      ({eettDetail.normasAplicables.join(', ')})
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-600">
                            {item.unidad}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-3 py-2 text-[11px] text-slate-500">
                      No hay partidas que coincidan. Pulsa <strong>Agregar</strong> para insertarla manualmente con tu descripción.
                    </div>
                  )}
                </div>
              )}

              {/* Selected Partidas List with daily phase tracking & editable FULL descriptions (shown in Labor Diaria) */}
              {activePartidaEntries.length > 0 && (
                <div className="flex flex-col gap-1.5 border-t border-slate-200 pt-2">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                    Partidas insertadas ({activePartidaEntries.length}) — fase diaria y descripción completa para Labor Diaria:
                  </div>
                  {activePartidaEntries.map((entry) => {
                    const currentFase =
                      typeof entry.faseNumero === 'number' && entry.faseNumero > 0
                        ? Math.round(entry.faseNumero)
                        : 1;
                    const isCulminada = entry.culminada === true;
                    const isNewEntry = livePartidasCatalog.isNewCode(entry.codigo);
                    return (
                      <div
                        key={entry.codigo}
                        className={`flex flex-col gap-1.5 rounded-md border p-2 ${
                          isNewEntry
                            ? 'border-yellow-500 border-l-4 bg-yellow-100/90'
                            : isCulminada
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : 'border-sky-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10.5px] font-bold ${
                                isNewEntry
                                  ? 'bg-yellow-300 text-yellow-950'
                                  : 'bg-sky-50 text-[#0F3D56]'
                              }`}
                            >
                              Partida {entry.codigo}
                              {entry.unidad ? ` · ${entry.unidad}` : ''}
                            </span>
                            {isNewEntry && (
                              <span className={`rounded px-1 py-0.5 text-[9px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}>
                                NUEVA EETT
                              </span>
                            )}
                            <div className="inline-flex items-center overflow-hidden rounded border border-slate-200 bg-slate-50">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdatePartidaEntryPatch(entry.codigo, {
                                    faseNumero: Math.max(1, currentFase - 1),
                                  })
                                }
                                className="px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-200"
                                aria-label={`Reducir fase de partida ${entry.codigo}`}
                              >
                                −
                              </button>
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold text-slate-800">
                                Fase {currentFase}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdatePartidaEntryPatch(entry.codigo, {
                                    faseNumero: currentFase + 1,
                                  })
                                }
                                className="px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-200"
                                aria-label={`Avanzar fase de partida ${entry.codigo}`}
                              >
                                +
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdatePartidaEntryPatch(entry.codigo, {
                                  culminada: !isCulminada,
                                  faseNumero: currentFase,
                                })
                              }
                              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                                isCulminada
                                  ? 'border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                              }`}
                            >
                              {isCulminada ? (
                                <>
                                  <Check className="h-2.5 w-2.5" />
                                  Culminada
                                </>
                              ) : (
                                'En curso'
                              )}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemovePartidaEntry(entry.codigo)}
                            className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                            aria-label={`Quitar partida ${entry.codigo}`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={entry.descripcion}
                          onChange={(e) => handleUpdatePartidaEntryDesc(entry.codigo, e.target.value)}
                          placeholder="Descripción completa de en qué consiste la partida..."
                          className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] leading-snug text-slate-800 focus:border-[#0F3D56] focus:bg-white focus:outline-none"
                        />
                        <input
                          type="text"
                          value={entry.faseDetalle ?? ''}
                          onChange={(e) =>
                            handleUpdatePartidaEntryPatch(
                              entry.codigo,
                              {
                                faseDetalle: e.target.value,
                                faseNumero: currentFase,
                              },
                              { persistNow: false }
                            )
                          }
                          placeholder="Desarrollo / actividad de esta fase hoy (opcional)"
                          className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10.5px] text-slate-800 placeholder:text-slate-400 focus:border-[#0F3D56] focus:bg-white focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <label className="text-[10px] font-semibold text-slate-600">
                            Hasta (culminación):
                          </label>
                          <input
                            type="date"
                            value={entry.fechaCulminacion ?? ''}
                            min={record.fechaObra || undefined}
                            onChange={(e) =>
                              handleUpdatePartidaCulminacionDate(entry.codigo, e.target.value)
                            }
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-800 focus:border-[#0F3D56] focus:bg-white focus:outline-none"
                            title="Fecha hábil hasta la cual avanza esta partida antes de culminar"
                          />
                          {entry.fechaCulminacion && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdatePartidaCulminacionDate(entry.codigo, '')
                              }
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              aria-label={`Quitar fecha de culminación de partida ${entry.codigo}`}
                              title="Quitar fecha límite"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                          {entry.fechaCulminacion && record.fechaObra && (() => {
                            if (entry.fechaCulminacion === record.fechaObra) {
                              return (
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-800">
                                  Culmina hoy
                                </span>
                              );
                            }
                            if (entry.fechaCulminacion < record.fechaObra) {
                              return (
                                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-700">
                                  Fecha alcanzada
                                </span>
                              );
                            }
                            const remaining = listBusinessDaysBetween(
                              record.fechaObra,
                              entry.fechaCulminacion,
                              120
                            ).length;
                            return (
                              <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-800">
                                {remaining} pág. hábil{remaining === 1 ? '' : 'es'} restantes
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })}

                  {/* Batch advance up to culmination date */}
                  <div className="mt-1 flex flex-col gap-2 rounded-md border border-[#0F3D56]/25 bg-sky-50/60 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-[#0F3D56]">
                        <CalendarRange className="h-3.5 w-3.5" />
                        Avanzar páginas hasta fecha de culminación
                      </span>
                      <span className="text-[9.5px] font-semibold text-slate-500">
                        Lun–Vie · máx. 60 pág.
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="date"
                        value={advanceUntilDate}
                        min={record.fechaObra || undefined}
                        onChange={(e) => handleAdvanceUntilDateChange(e.target.value)}
                        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                        title="Fecha hábil hasta la cual avanzar las partidas activas"
                      />
                      <button
                        type="button"
                        onClick={handleApplyAdvanceDateToActivePartidas}
                        className="shrink-0 rounded-md border border-[#0F3D56]/30 bg-white px-2 py-1 text-[10.5px] font-semibold text-[#0F3D56] hover:bg-sky-100"
                      >
                        Aplicar a activas
                      </button>
                      <button
                        type="button"
                        onClick={handleGeneratePagesUntilDate}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#0F3D56] px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-[#0c3146]"
                      >
                        <CalendarRange className="h-3 w-3" />
                        <span>Generar hasta fecha</span>
                      </button>
                    </div>
                    <p className="text-[9.5px] leading-snug text-slate-600">
                      Crea y guarda correlativamente las páginas hábiles hasta esa fecha desarrollando cada fase. En la fecha indicada se marca <strong>Culminada</strong>, y al pasar a la <strong>siguiente página</strong> ya queda limpia para iniciar otras partidas.
                    </p>
                  </div>
                </div>
              )}

              <p className="text-[10px] leading-snug text-slate-500">
                Cada vez que anexas, seleccionas, editas o quitas una partida con los botones de registro, el libro se actualiza <strong>automáticamente</strong> (solo números en <strong>Resumen de Actividades por Partida</strong> y charla SIHO + descripción con fase en <strong>Descripción de la Labor Diaria</strong>). El botón <strong>Rellenar campos automáticamente</strong> restablece también los demás campos estándar.
              </p>
            </div>

            <textarea
              rows={3}
              value={record.resumenPartida}
              onChange={(e) => updateField('resumenPartida', e.target.value)}
              placeholder="Ej. Partidas 6.2.7, 6.10.4"
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs leading-relaxed text-slate-900 focus:border-[#0F3D56] focus:outline-none"
            />
          </section>

          {/* 6. Firmas */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-800">
              6. Firmas y Cédula / C.I.V.
            </h2>

            <div className="mb-3">
              <RemoteSignaturesBar
                cloudActive={sigCloudActive}
                canWriteCloud={sigCanWriteCloud}
                isLoading={sigLoading}
                isSyncing={sigSyncing}
                lastError={sigError}
                remoteCount={remoteSigCount}
                localPendingCount={localPendingSigCount}
                onShareDocument={() => openShareModal('inspector')}
                onUploadLocalPending={() => void handleUploadLocalPendingSigs()}
                compact
              />
            </div>

            <div className="flex flex-col gap-3">
              {(
                [
                  {
                    slot: 'contratista' as const,
                    title: 'Firma del Contratista C.I. Nº',
                    nameKey: 'contratistaNombre' as const,
                    idKey: 'contratistaCi' as const,
                    nameVal: record.contratistaNombre,
                    idVal: record.contratistaCi,
                    namePlaceholder: 'Nombre del contratista',
                    idPlaceholder: 'C.I. Nº',
                    dataUrl: record.contratistaFirmaDataUrl,
                  },
                  {
                    slot: 'inspector' as const,
                    title: 'Firma del Profesional Inspector C.I.V. N°',
                    nameKey: 'inspectorNombre' as const,
                    idKey: 'inspectorCiv' as const,
                    nameVal: record.inspectorNombre,
                    idVal: record.inspectorCiv,
                    namePlaceholder: 'Nombre del inspector',
                    idPlaceholder: 'C.I.V. N°',
                    dataUrl: record.inspectorFirmaDataUrl,
                  },
                  {
                    slot: 'residente' as const,
                    title: 'Firma del Profesional Residente C.I.V. N°',
                    nameKey: 'residenteNombre' as const,
                    idKey: 'residenteCiv' as const,
                    nameVal: record.residenteNombre,
                    idVal: record.residenteCiv,
                    namePlaceholder: 'Nombre del residente',
                    idPlaceholder: 'C.I.V. N°',
                    dataUrl: record.residenteFirmaDataUrl,
                  },
                ] as const
              ).map(({ slot, title, nameKey, idKey, nameVal, idVal, namePlaceholder, idPlaceholder, dataUrl }) => {
                const isCloudSynced = Boolean(remoteSigBySlot[slot]);
                return (
                  <div
                    key={slot}
                    className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5"
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-[11px] font-bold text-slate-800">
                          {title}
                        </span>
                        {isCloudSynced && (
                          <span
                            className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-800"
                            title="Firma sincronizada en la nube"
                          >
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            <span>Nube</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openSignModal(slot)}
                          className="inline-flex items-center gap-1 rounded border border-[#0F3D56]/30 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0F3D56] hover:bg-sky-50"
                          title="Firmar digitalmente (trazo, color, imagen o limpieza de fondo)"
                        >
                          <PenLine className="h-3 w-3" />
                          <span>{dataUrl ? 'Refirmar' : 'Firmar'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openShareModal(slot)}
                          className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          title="Enviar enlace / QR para firmar desde otro teléfono sin iniciar sesión"
                        >
                          <QrCode className="h-3 w-3" />
                          <span>QR</span>
                        </button>
                        <label
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                          title="Subir foto de firma (remueve fondo blanco automáticamente)"
                        >
                          <Upload className="h-3 w-3" />
                          <span>Subir</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => void handleSignatureUpload(slot, e)}
                          />
                        </label>
                        {dataUrl && (
                          <button
                            type="button"
                            onClick={() => handleClearSignatureSlot(slot)}
                            className="rounded p-0.5 text-rose-600 hover:bg-rose-100"
                            title="Quitar firma"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {dataUrl && (
                      <div className="mb-2 flex items-center justify-center rounded border border-slate-200 bg-white px-2 py-1">
                        <img
                          src={dataUrl}
                          alt={title}
                          className="max-h-10 w-auto object-contain"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={nameVal}
                        onChange={(e) => updateField(nameKey, e.target.value)}
                        placeholder={namePlaceholder}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                      <input
                        type="text"
                        value={idVal}
                        onChange={(e) => updateField(idKey, e.target.value)}
                        placeholder={idPlaceholder}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: LIVE EXACT PREVIEW */}
        <div className="xl:sticky xl:top-3 xl:col-span-7 xl:self-start print:static print:w-full">
          <div className="no-print mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="font-bold text-slate-800">
              Vista Previa Exacta (Página {record.folioNumero || 'S/N'} · Carta Horizontal)
            </span>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center overflow-hidden rounded-md border border-slate-300 bg-white">
                <button
                  type="button"
                  disabled={!hasPrevSavedPage}
                  onClick={handleGoToPrevPage}
                  className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Ir a la página anterior guardada"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Anterior</span>
                </button>
                <span className="border-x border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#0F3D56]">
                  Pág. {record.folioNumero || 'S/N'}
                </span>
                <button
                  type="button"
                  onClick={handleGoToNextPage}
                  className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-semibold text-[#0F3D56] hover:bg-sky-50"
                  title="Guardar y pasar a la siguiente página correlativa"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setFullScreenOpen(true)}
                className="inline-flex items-center gap-1 font-semibold text-[#0F3D56] hover:underline"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Ver en pantalla completa</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-300 bg-slate-200/80 p-3 sm:p-4 print:overflow-visible print:border-0 print:bg-white print:p-0">
            <LibroObrasExactSheet
              record={record}
              watermarkUrl={watermarkUrl}
              watermarksConfig={watermarksConfig}
              cellLayout={cellLayout}
              compactScale
              onFolioChange={handleFolioChange}
            />
          </div>
        </div>
      </div>

      {/* FULL-SCREEN VIEWER (100dvh x 100vw rounded-none border-0) */}
      {fullScreenOpen && (
        <div className="fixed inset-0 z-[110] flex h-[100dvh] w-[100vw] flex-col rounded-none border-0 bg-slate-900 text-white">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-950 px-4 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">
                XVI. CONTROL DIARIO DE OBRA — Página {record.folioNumero || 'S/N'}
              </div>
              <div className="text-[11px] text-slate-400">
                Vista completa Carta Horizontal · Marcas de agua{' '}
                {record.mostrarMarcasDeAgua ? 'activas' : 'ocultas'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-600 bg-slate-800">
                <button
                  type="button"
                  disabled={!hasPrevSavedPage}
                  onClick={handleGoToPrevPage}
                  className="inline-flex items-center gap-0.5 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Anterior</span>
                </button>
                <span className="border-x border-slate-600 px-2.5 py-1.5 text-xs font-bold tabular-nums text-sky-300">
                  Pág. {record.folioNumero || 'S/N'}
                </span>
                <button
                  type="button"
                  onClick={handleGoToNextPage}
                  className="inline-flex items-center gap-0.5 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Descargar PDF</span>
              </button>
              <button
                type="button"
                disabled={isExportingDocx}
                onClick={handleDownloadDocx}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Descargar Word</span>
              </button>
              <button
                type="button"
                onClick={() => setFullScreenOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-slate-800 p-4 sm:p-6">
            <LibroObrasExactSheet
              record={record}
              watermarkUrl={watermarkUrl}
              watermarksConfig={watermarksConfig}
              cellLayout={cellLayout}
              onFolioChange={handleFolioChange}
            />
          </div>
        </div>
      )}

      {/* SHARED DIGITAL SIGNATURE PAD MODAL (color, grosor, subir/limpiar fondo, sincronización) */}
      <SignaturePadModal
        target={sigTarget}
        onClose={() => setSigTarget(null)}
        onSave={(sigRecord) => {
          if (!sigTarget) return;
          applySavedSignature(sigTarget.id as SignatureSlot, sigRecord);
          setSigTarget(null);
        }}
        onClear={() => {
          if (!sigTarget) return;
          handleClearSignatureSlot(sigTarget.id as SignatureSlot);
        }}
      />

      {/* SHARED REMOTE QR / MOBILE SIGNATURE MODAL */}
      <RemoteSignShareModal
        target={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </div>
  );
}
