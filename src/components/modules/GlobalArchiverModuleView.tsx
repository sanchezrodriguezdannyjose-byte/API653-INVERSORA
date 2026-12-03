import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Compass,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HardDrive,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TANK_INFO,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import {
  FieldStateMap,
  evaluateOrderExpiry48h,
  evaluateOrderHhDeviation,
  getOrderProgress,
  getOrderStatus,
} from '../../types/fieldState';
import {
  EvidenceRecord,
  listAllEvidences,
  loadOtPhotoEvidencesForPdf,
  optimizeCapturedImage,
} from '../../utils/evidenceStorage';
import {
  QaQualityReportRecord,
  generateQaQualityReportPdfBlob,
} from '../../utils/qaReportPdf';
import {
  TankApi653EvaluationsMap,
  summarizeTankApi653Status,
} from '../../utils/api653SystemIntegration';
import { generateIso9001MasterPdfBlob } from '../../utils/iso9001PdfExport';
import {
  generateConsolidatedHistoryPdfBlob,
  generateTrackingAuditPdfBlob,
} from '../../utils/mobilePrint';
import { fetchPdfWithOfflineCache } from '../../utils/offlineCache';
import {
  addOfficialLogoToExcelWorksheet,
  drawOfficialLogoInPdf,
} from '../../utils/officialLogoAsset';
import { OFFICIAL_LOGO_DATA_URL } from '../../utils/officialLogoBase64';
import { SiahoIncidentRecord, UnsafeActRecord, EppInspectionRecord } from '../../types/siaho';
import { MEDIA_ITEMS } from './MediaGalleryModuleView';
import {
  ARCHIVE_FILE_ACCEPT,
  ArchiveCategory,
  ArchiveFileRecord,
  ArchiveFolderRecord,
  ArchiveMovementRecord,
  DetectedFileAppProfile,
  DeviceStorageStatus,
  FileCategory,
  MAX_ARCHIVE_FILE_BYTES,
  NativeAppOption,
  SUPPORTED_ARCHIVE_FORMATS,
  buildArchiveZipBlob,
  buildPortableArchiveBackupBlob,
  deleteLocalArchiveBlob,
  formatArchiveBytes,
  generateUniqueArchiveId,
  getNativeAppHint,
  getNativeAppOptionsForExtension,
  hydrateArchiveStateFromDeviceDb,
  importPortableArchiveBackupFile,
  inferFileCategory,
  inferFileExtension,
  inspectDevicePersistence,
  isDeviceDirectoryPickerSupported,
  isSupportedArchiveFile,
  loadArchiveMovements,
  loadLocalArchiveFiles,
  loadLocalArchiveFolders,
  markSystemFolderDeletedLocally,
  openArchiveFileWithNativeApp,
  recordArchiveMovement,
  requestPersistentDeviceStorage,
  resolveFileBlob,
  resolveStandardMimeType,
  restoreAllSystemFoldersLocally,
  saveArchiveToDeviceDirectoryPicker,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
  saveLocalArchiveFolders,
  savePreferredNativeAppForExt,
} from '../../utils/archiveStorage';

type FilterTab = 'registros' | 'normativa_api' | 'sistema_sgm' | 'todas';
type ViewMode = 'tarjetas' | 'lista';
type RailMode = 'explorador' | 'buscar' | 'carpetas' | 'dispositivo';

interface SystemVirtualItem {
  id: string;
  folderId: string;
  isRootShortcut?: boolean;
  name: string;
  extension: string;
  fileCategory: FileCategory;
  sizeLabel: string;
  sizeBytesApprox: number;
  tankTag: string;
  otCode?: string;
  description: string;
  sourceLabel: string;
  previewKind: 'pdf_asset' | 'pdf_builder' | 'image_url' | 'video_sim' | 'text_builder' | 'evidence_blob' | 'office_doc';
  assetUrl?: string;
  evidenceRecord?: EvidenceRecord;
  buildBlob: () => Promise<Blob>;
}

interface GlobalArchiverModuleViewProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  programEpoch: number;
  qaReports: QaQualityReportRecord[];
  tankApi653Evaluations: TankApi653EvaluationsMap;
  siahoIncidents: SiahoIncidentRecord[];
  siahoUnsafeActs: UnsafeActRecord[];
  siahoEppInspections: EppInspectionRecord[];
  onPopupOpenChange?: (isOpen: boolean) => void;
}

const FOLDER_COLOR_STYLES: Record<
  string,
  { icon: string; badge: string; uploadBtn: string; ring: string }
> = {
  blue: {
    icon: 'text-sky-400',
    badge: 'bg-sky-500/20 text-sky-300',
    uploadBtn: 'border-sky-500/30 bg-sky-500/15 text-sky-400 hover:bg-sky-500/25',
    ring: 'border-sky-500/35',
  },
  sky: {
    icon: 'text-sky-400',
    badge: 'bg-sky-500/20 text-sky-300',
    uploadBtn: 'border-sky-500/30 bg-sky-500/15 text-sky-400 hover:bg-sky-500/25',
    ring: 'border-sky-500/35',
  },
  amber: {
    icon: 'text-amber-400',
    badge: 'bg-amber-500/20 text-amber-300',
    uploadBtn: 'border-amber-500/30 bg-amber-500/15 text-amber-400 hover:bg-amber-500/25',
    ring: 'border-amber-500/35',
  },
  violet: {
    icon: 'text-violet-400',
    badge: 'bg-violet-500/20 text-violet-300',
    uploadBtn: 'border-violet-500/30 bg-violet-500/15 text-violet-400 hover:bg-violet-500/25',
    ring: 'border-violet-500/35',
  },
  rose: {
    icon: 'text-rose-400',
    badge: 'bg-rose-500/20 text-rose-300',
    uploadBtn: 'border-rose-500/30 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25',
    ring: 'border-rose-500/35',
  },
  emerald: {
    icon: 'text-emerald-400',
    badge: 'bg-emerald-500/20 text-emerald-300',
    uploadBtn: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25',
    ring: 'border-emerald-500/35',
  },
  teal: {
    icon: 'text-teal-400',
    badge: 'bg-teal-500/20 text-teal-300',
    uploadBtn: 'border-teal-500/30 bg-teal-500/15 text-teal-400 hover:bg-teal-500/25',
    ring: 'border-teal-500/35',
  },
  lime: {
    icon: 'text-lime-400',
    badge: 'bg-lime-500/20 text-lime-300',
    uploadBtn: 'border-lime-500/30 bg-lime-500/15 text-lime-400 hover:bg-lime-500/25',
    ring: 'border-lime-500/35',
  },
  cyan: {
    icon: 'text-cyan-400',
    badge: 'bg-cyan-500/20 text-cyan-300',
    uploadBtn: 'border-cyan-500/30 bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25',
    ring: 'border-cyan-500/35',
  },
  indigo: {
    icon: 'text-indigo-400',
    badge: 'bg-indigo-500/20 text-indigo-300',
    uploadBtn: 'border-indigo-500/30 bg-indigo-500/15 text-indigo-400 hover:bg-indigo-500/25',
    ring: 'border-indigo-500/35',
  },
  fuchsia: {
    icon: 'text-fuchsia-400',
    badge: 'bg-fuchsia-500/20 text-fuchsia-300',
    uploadBtn: 'border-fuchsia-500/30 bg-fuchsia-500/15 text-fuchsia-400 hover:bg-fuchsia-500/25',
    ring: 'border-fuchsia-500/35',
  },
  orange: {
    icon: 'text-orange-400',
    badge: 'bg-orange-500/20 text-orange-300',
    uploadBtn: 'border-orange-500/30 bg-orange-500/15 text-orange-400 hover:bg-orange-500/25',
    ring: 'border-orange-500/35',
  },
};

function getFolderColorStyle(color: string) {
  return FOLDER_COLOR_STYLES[color] ?? FOLDER_COLOR_STYLES.sky;
}

function getExtensionBadgeStyle(ext: string, cat: FileCategory): string {
  const e = ext.toUpperCase();
  if (e === 'PDF') return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
  if (['DOC', 'DOCX', 'DOCM', 'DOTX', 'DOTM', 'RTF', 'ODT'].includes(e) || cat === 'word')
    return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
  if (
    ['XLS', 'XLSX', 'XLSM', 'XLSB', 'XLTX', 'CSV', 'ODS'].includes(e) ||
    cat === 'spreadsheet'
  )
    return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
  if (
    [
      'PPT',
      'PPTX',
      'PPTM',
      'PPSX',
      'POTX',
      'ODP',
      'VSD',
      'VSDX',
      'VSDM',
      'PUB',
      'ONE',
      'ACCDB',
      'MDB',
    ].includes(e) ||
    cat === 'office'
  )
    return 'bg-orange-500/20 text-orange-300 border-orange-500/30';
  if (['MPP', 'MPX', 'MPT', 'XER'].includes(e) || cat === 'project')
    return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30';
  if (
    ['DWG', 'DXF', 'DWF', 'DWFX', 'DWT', 'DWS', 'CAD', 'STEP', 'STP', 'IGES', 'SVG'].includes(
      e
    ) ||
    cat === 'blueprint'
  )
    return 'bg-amber-600/20 text-amber-300 border-amber-500/30';
  if (['JSON', 'XML', 'YAML', 'YML'].includes(e) || cat === 'data')
    return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
  if (cat === 'image') return 'bg-sky-500/20 text-sky-300 border-sky-500/30';
  if (cat === 'video') return 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30';
  return 'bg-slate-700/70 text-slate-200 border-slate-600';
}

function renderCategoryIcon(cat: FileCategory) {
  if (cat === 'image') return <ImageIcon className="h-4 w-4 text-sky-400" />;
  if (cat === 'video') return <Video className="h-4 w-4 text-fuchsia-400" />;
  if (cat === 'blueprint') return <Compass className="h-4 w-4 text-amber-400" />;
  if (cat === 'word') return <FileText className="h-4 w-4 text-blue-400" />;
  if (cat === 'spreadsheet') return <FileSpreadsheet className="h-4 w-4 text-emerald-400" />;
  if (cat === 'office') return <Layers className="h-4 w-4 text-orange-400" />;
  if (cat === 'project') return <ClipboardList className="h-4 w-4 text-indigo-400" />;
  if (cat === 'data') return <FileCode2 className="h-4 w-4 text-amber-300" />;
  return <FileText className="h-4 w-4 text-rose-400" />;
}

function buildTankBlueprintSvg(tankEvaluations: TankApi653EvaluationsMap): string {
  const tanks: TankId[] = INSTITUTIONAL_META.tanques;
  const rows = tanks
    .map((id, idx) => {
      const summary = summarizeTankApi653Status(tankEvaluations[id]);
      const spec = TANK_INFO[id];
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const x = 32 + col * 222;
      const y = 102 + row * 198;
      return `
      <g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="206" height="182" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
        <ellipse cx="103" cy="48" rx="52" ry="12" fill="none" stroke="#38bdf8" stroke-width="1.8"/>
        <path d="M51 48 V112 C51 120 74 126 103 126 C132 126 155 120 155 112 V48" fill="none" stroke="#38bdf8" stroke-width="1.8"/>
        <line x1="51" y1="74" x2="155" y2="74" stroke="#475569" stroke-dasharray="4 3"/>
        <line x1="51" y1="96" x2="155" y2="96" stroke="#475569" stroke-dasharray="4 3"/>
        <text x="103" y="24" text-anchor="middle" fill="#f8fafc" font-family="monospace" font-size="13" font-weight="bold">${spec.displayCode} (${spec.fuelType})</text>
        <text x="103" y="143" text-anchor="middle" fill="#cbd5e1" font-family="monospace" font-size="9.5">Ø ${spec.diameterM}m · H ${spec.heightM}m · ${spec.roofType}</text>
        <text x="103" y="159" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-size="10">H_max: ${summary.hMaxLabel}</text>
        <text x="103" y="173" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="9.5">MRT Fondo: ${summary.mrtLabel}</text>
      </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="940" height="532" viewBox="0 0 940 532">
  <rect width="940" height="532" fill="#020617"/>
  <rect x="16" y="16" width="908" height="500" rx="8" fill="none" stroke="#1e293b" stroke-width="2"/>
  <rect x="802" y="22" width="108" height="70" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
  <image href="${OFFICIAL_LOGO_DATA_URL}" x="808" y="25" width="96" height="64" preserveAspectRatio="xMidYMid meet"/>
  <text x="36" y="48" fill="#38bdf8" font-family="monospace" font-size="14.5" font-weight="bold">PLANOS ESQUEMÁTICOS API 653 / API 650 — INVERSORA LA EXPERTA B.G., C.A.</text>
  <text x="36" y="68" fill="#94a3b8" font-family="monospace" font-size="11">PLANTA GUATIRE (8 TANQUES: T-23-01 a T-23-08) | DOC: ${INSTITUTIONAL_META.documentoMaster}</text>
  ${rows}
  <text x="36" y="504" fill="#64748b" font-family="monospace" font-size="10">Generado en vivo por SGM API 653 · ${new Date().toISOString()}</text>
</svg>`;
}

function escapeXmlHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildChecklistWordDocBlob(params: {
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  tankApi653Evaluations: TankApi653EvaluationsMap;
  qaReportsCount: number;
}): Blob {
  const { workOrders, fieldStateMap, tankApi653Evaluations, qaReportsCount } = params;
  const completedCount = workOrders.filter(
    (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'Completada'
  ).length;
  const inProgressCount = workOrders.filter(
    (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'En Ejecución'
  ).length;

  const tankRowsHtml = INSTITUTIONAL_META.tanques
    .map((t) => {
      const s = summarizeTankApi653Status(tankApi653Evaluations[t]);
      return `<tr>
        <td><b>${escapeXmlHtml(t)}</b></td>
        <td>${escapeXmlHtml(s.status)}</td>
        <td>${escapeXmlHtml(`${s.evaluatedCount}/5`)}</td>
        <td>${escapeXmlHtml(s.hMaxLabel)}</td>
        <td>${escapeXmlHtml(s.mrtLabel)}</td>
        <td>${escapeXmlHtml(s.intervalsLabel)}</td>
      </tr>`;
    })
    .join('');

  const otRowsHtml = workOrders
    .slice(0, 60)
    .map((w) => {
      const st = getOrderStatus(fieldStateMap[w.otCode]);
      return `<tr>
        <td>${escapeXmlHtml(w.otCode)}</td>
        <td>${escapeXmlHtml(w.tank)}</td>
        <td>${escapeXmlHtml(w.name)}</td>
        <td>${escapeXmlHtml(st)}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>Checklist API 653 - SGM</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; color: #0f172a; font-size: 11pt; }
  h1 { color: #0369a1; font-size: 16pt; margin: 0 0 4pt 0; }
  h2 { color: #0f172a; font-size: 12pt; margin-top: 14pt; border-bottom: 1px solid #cbd5e1; padding-bottom: 2pt; }
  p.meta { color: #475569; font-size: 9.5pt; margin: 2pt 0 0 0; }
  table.hdr { border: none; border-bottom: 2pt solid #0f172a; margin-bottom: 10pt; width: 100%; }
  table.hdr td { border: none; padding: 4pt 2pt; vertical-align: middle; }
  table { border-collapse: collapse; width: 100%; margin-top: 6pt; font-size: 9.5pt; }
  th, td { border: 1px solid #cbd5e1; padding: 5pt 6pt; text-align: left; }
  th { background-color: #e0f2fe; color: #0c4a6e; font-weight: bold; }
</style>
</head>
<body>
  <table class="hdr">
    <tr>
      <td style="width:76%;">
        <h1>Lista de Verificación Integral API 653</h1>
        <p class="meta"><b>Empresa:</b> ${escapeXmlHtml(INSTITUTIONAL_META.empresa)} (${escapeXmlHtml(INSTITUTIONAL_META.rif)}) &nbsp;|&nbsp; <b>Sistema:</b> ${escapeXmlHtml(INSTITUTIONAL_META.sistema)}</p>
        <p class="meta"><b>Documento:</b> ${escapeXmlHtml(INSTITUTIONAL_META.documentoMaster)} &nbsp;|&nbsp; <b>Generado:</b> ${escapeXmlHtml(new Date().toLocaleString('es-VE'))}</p>
      </td>
      <td style="width:24%;text-align:right;background-color:#ffffff;">
        <img src="${OFFICIAL_LOGO_DATA_URL}" alt="${escapeXmlHtml(INSTITUTIONAL_META.empresa)}" width="84" height="57" style="border:1pt solid #cbd5e1;padding:2pt;background:#ffffff;" />
      </td>
    </tr>
  </table>

  <h2>1. Resumen de Campaña y Órdenes de Trabajo</h2>
  <table>
    <tr><th>Indicador</th><th>Valor</th></tr>
    <tr><td>Total de Órdenes de Trabajo (OT)</td><td>${workOrders.length}</td></tr>
    <tr><td>OT Completadas</td><td>${completedCount}</td></tr>
    <tr><td>OT En Ejecución</td><td>${inProgressCount}</td></tr>
    <tr><td>Reportes QA/QC Generados</td><td>${qaReportsCount}</td></tr>
  </table>

  <h2>2. Estado Estructural API 653 por Tanque</h2>
  <table>
    <tr><th>Tanque</th><th>Dictamen</th><th>Pasos</th><th>H_max</th><th>MRT Fondo</th><th>Intervalos</th></tr>
    ${tankRowsHtml}
  </table>

  <h2>3. Control de Órdenes de Trabajo</h2>
  <table>
    <tr><th>Código OT</th><th>Tanque</th><th>Actividad</th><th>Estatus</th></tr>
    ${otRowsHtml}
  </table>
</body>
</html>`;

  return new Blob(['\ufeff' + html], { type: 'application/msword;charset=utf-8' });
}

function applyArchiverExcelBanner(
  workbook: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  colCount: number,
  title: string,
  subtitle: string
): void {
  const lastCol = ws.getColumn(colCount).letter;
  const endBanner = colCount > 1 ? ws.getColumn(colCount - 1).letter : lastCol;

  ws.mergeCells(`A1:${endBanner}1`);
  const r1 = ws.getCell('A1');
  r1.value = `${INSTITUTIONAL_META.empresa}  |  ${INSTITUTIONAL_META.rif}  |  SGM API 653`;
  r1.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  r1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 24;

  ws.mergeCells(`A2:${endBanner}2`);
  const r2 = ws.getCell('A2');
  r2.value = title;
  r2.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  r2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;

  ws.mergeCells(`A3:${endBanner}3`);
  const r3 = ws.getCell('A3');
  r3.value = subtitle;
  r3.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF334155' } };
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  r3.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(3).height = 18;

  if (colCount > 1) {
    ws.mergeCells(`${lastCol}1:${lastCol}3`);
    const logoCell = ws.getCell(`${lastCol}1`);
    logoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
    logoCell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'medium', color: { argb: 'FF0369A1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
    addOfficialLogoToExcelWorksheet(workbook, ws, {
      tlCol: colCount - 1 + 0.18,
      tlRow: 0.12,
      heightPx: 66,
    });
  }

  ws.getRow(4).height = 8;
}

async function buildApi653EvaluationExcelBlob(
  tankId: TankId,
  rec: TankApi653EvaluationsMap[TankId]
): Promise<Blob> {
  const summary = summarizeTankApi653Status(rec);
  const res = summary.evalResult;
  const u = res.unitLabels;
  const generatedLabel = new Date().toLocaleString('es-VE');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Ing. Danny José Sánchez Rodríguez — SGM API 653';
  workbook.company = INSTITUTIONAL_META.empresa;
  workbook.created = new Date();

  const wsSum = workbook.addWorksheet(`Resumen_${tankId}`, {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsSum.columns = [{ width: 40 }, { width: 28 }, { width: 30 }];
  applyArchiverExcelBanner(
    workbook,
    wsSum,
    3,
    `EVALUACIÓN DE INTEGRIDAD Y ESPESORES API 653 — ${tankId}`,
    `Documento: ${INSTITUTIONAL_META.documentoMaster}   ·   Generado: ${generatedLabel}`
  );

  const h1 = wsSum.getRow(5);
  h1.values = ['Parámetro API 653', 'Valor / Dictamen', 'Unidad / Referencia'];
  h1.height = 24;
  for (let c = 1; c <= 3; c += 1) {
    const cell = h1.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  }

  const summaryRows: Array<[string, string | number, string]> = [
    ['Tanque Evaluado', tankId, INSTITUTIONAL_META.empresa],
    ['Dictamen Integral', summary.status, `${summary.evaluatedCount}/5 pasos confirmados`],
    ['Altura Máxima Llenado (H_max)', summary.hMaxLabel, u.lenLarge],
    ['Espesor Mínimo Proyectado Fondo (MRT)', summary.mrtLabel, u.lenSmall],
    ['Intervalos de Inspección', summary.intervalsLabel, 'API 653 Sec. 6'],
    ['Estado Envolvente (Sec. 4.3)', res.shellStatus, res.vdpActive ? 'Método VDP' : 'Método 1-Pie'],
    ['Evaluación Picaduras', res.pittingStatus, 'API 653 Sec. 4.3.2'],
    ['Protección Catódica', res.cpStatus, `${rec.input.cpPotentialMv.toFixed(0)} mV`],
    ['Asentamientos (Anexo B)', res.settlementStatus, `R2 = ${rec.input.cosineR2.toFixed(2)}`],
    ['Diámetro Nominal', Number(rec.input.diameter.toFixed(2)), u.lenLarge],
    ['Altura Total', Number(rec.input.totalHeight.toFixed(2)), u.lenLarge],
    ['Gravedad Específica Fluido (G)', Number(rec.input.specificGravity.toFixed(3)), 'Adimensional'],
    ['Factor UT', Number(res.factorUt.toFixed(4)), 'API 653'],
    ['Actualizado Por', rec.updatedBy || 'Sistema SGM', rec.updatedAt || new Date().toISOString()],
  ];
  summaryRows.forEach((vals, idx) => {
    const r = wsSum.getRow(6 + idx);
    r.values = vals;
    r.height = 21;
    const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    for (let c = 1; c <= 3; c += 1) {
      const cell = r.getCell(c);
      cell.font = {
        name: 'Calibri',
        size: 9.5,
        bold: c <= 2,
        color: { argb: c === 2 ? 'FF0369A1' : 'FF0F172A' },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
  });

  const wsSteps = workbook.addWorksheet('Pasos_Evaluados', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsSteps.columns = [{ width: 12 }, { width: 44 }, { width: 28 }];
  applyArchiverExcelBanner(
    workbook,
    wsSteps,
    3,
    `PASOS DE EVALUACIÓN ESTRUCTURAL API 653 — ${tankId}`,
    `Documento: ${INSTITUTIONAL_META.documentoMaster}   ·   Generado: ${generatedLabel}`
  );

  const h2 = wsSteps.getRow(5);
  h2.values = ['Paso', 'Módulo de Evaluación', 'Confirmado'];
  h2.height = 24;
  for (let c = 1; c <= 3; c += 1) {
    const cell = h2.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  }

  const stepsRows: Array<[number, string, string]> = [
    [1, 'Paso 1: Datos, UT y Cargas Externas', rec.evaluatedSteps[1] ? 'SÍ' : 'PENDIENTE'],
    [2, 'Paso 2: Envolvente y Picaduras', rec.evaluatedSteps[2] ? 'SÍ' : 'PENDIENTE'],
    [3, 'Paso 3: Fondo, Anular y Techo', rec.evaluatedSteps[3] ? 'SÍ' : 'PENDIENTE'],
    [4, 'Paso 4: Asentamientos y Verticalidad', rec.evaluatedSteps[4] ? 'SÍ' : 'PENDIENTE'],
    [5, 'Paso 5: Intervalos, Secc. 9 y 13', rec.evaluatedSteps[5] ? 'SÍ' : 'PENDIENTE'],
  ];
  stepsRows.forEach((vals, idx) => {
    const r = wsSteps.getRow(6 + idx);
    r.values = vals;
    r.height = 22;
    for (let c = 1; c <= 3; c += 1) {
      const cell = r.getCell(c);
      cell.font = {
        name: 'Calibri',
        size: 9.5,
        bold: c !== 2,
        color: { argb: vals[2] === 'SÍ' && c === 3 ? 'FF166534' : 'FF0F172A' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {
          argb: c === 3 ? (vals[2] === 'SÍ' ? 'FFDCFCE7' : 'FFFEF3C7') : idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF',
        },
      };
      cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function buildConsolidatedHistoryXlsxBlob(params: {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
}): Promise<Blob> {
  const { workOrders, archetypes, fieldStateMap, programStartDate } = params;
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Ing. Danny José Sánchez Rodríguez — SGM API 653';
  workbook.company = INSTITUTIONAL_META.empresa;
  workbook.created = new Date();

  const generatedLabel = new Date().toLocaleString('es-VE');
  const ws = workbook.addWorksheet('Historial_OT', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  ws.columns = [
    { width: 15 },
    { width: 10 },
    { width: 10 },
    { width: 22 },
    { width: 34 },
    { width: 20 },
    { width: 13 },
    { width: 12 },
    { width: 13 },
    { width: 13 },
    { width: 11 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 14 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 12 },
    { width: 15 },
    { width: 12 },
    { width: 12 },
    { width: 14 },
    { width: 20 },
    { width: 30 },
  ];

  applyArchiverExcelBanner(
    workbook,
    ws,
    29,
    'HISTORIAL CONSOLIDADO DE ÓRDENES DE TRABAJO, AVANCE Y CONTROL HH (API 653)',
    `Inicio Programa: ${programStartDate}   ·   Documento: ${INSTITUTIONAL_META.documentoMaster}   ·   Generado: ${generatedLabel}`
  );

  const headerRow = ws.getRow(5);
  headerRow.values = [
    'Codigo_OT',
    'Tanque',
    'EDT',
    'Fase',
    'Actividad',
    'Norma',
    'Modalidad',
    'Prioridad',
    'Fecha_Inicio',
    'Fecha_Fin',
    'Dias_Plan',
    'HH_Plan',
    'HH_Ganadas',
    'HH_Reales',
    'Desviacion_HH',
    'Pasos_OK',
    'Pasos_Tot',
    'Avance_Pct',
    'Firma_Residente',
    'Firma_SIAHO',
    'Firma_QAQC',
    'Firma_Frente',
    'Total_Firmas',
    'Estado_OT',
    'Alerta_48h',
    'Alerta_HH',
    'Req_Revision',
    'Ultima_Act',
    'Bitacora_Campo',
  ];
  headerRow.height = 26;
  for (let c = 1; c <= 29; c += 1) {
    const cell = headerRow.getCell(c);
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  }
  ws.autoFilter = 'A5:AC5';

  workOrders.forEach((wo, idx) => {
    const arch = archetypeMap.get(wo.archetypeCode);
    const state = fieldStateMap[wo.otCode];
    const status = getOrderStatus(state);
    const prog = arch
      ? getOrderProgress(arch, state)
      : { checked: 0, total: 0, signatures: 0 };
    const dev = evaluateOrderHhDeviation(wo, arch, state);
    const exp = evaluateOrderExpiry48h(wo, state);
    const realHh = dev.recordedHh !== null ? dev.recordedHh : dev.earnedHh;
    const deltaHh = Math.round((realHh - wo.hh) * 10) / 10;
    const pct = prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : 0;

    const r = ws.getRow(6 + idx);
    r.values = [
      wo.otCode,
      wo.tank,
      wo.edt,
      wo.phaseLabel,
      wo.name,
      wo.norma,
      wo.modality,
      wo.priority,
      wo.startDate,
      wo.endDate,
      wo.days,
      wo.hh,
      dev.earnedHh,
      realHh,
      deltaHh,
      prog.checked,
      prog.total,
      pct / 100,
      state?.signatures?.residente ? 'Sí' : 'No',
      state?.signatures?.siaho ? 'Sí' : 'No',
      state?.signatures?.qaqc ? 'Sí' : 'No',
      state?.signatures?.frente ? 'Sí' : 'No',
      prog.signatures,
      status,
      exp.isExpiringUnder48h ? exp.urgencyLabel : exp.isOverdue ? exp.urgencyLabel : 'OK',
      dev.severity === 'none' ? 'En Plan' : dev.reasonLabel,
      state?.needsReview ? 'SÍ' : 'NO',
      state?.updatedAt ?? '—',
      state?.notes ?? '',
    ];
    r.height = 20;
    const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    for (let c = 1; c <= 29; c += 1) {
      const cell = r.getCell(c);
      cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
    r.getCell(18).numFmt = '0%';
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function buildSiahoSummaryPdfBlob(params: {
  siahoIncidents: SiahoIncidentRecord[];
  siahoUnsafeActs: UnsafeActRecord[];
  siahoEppInspections: EppInspectionRecord[];
}): Blob {
  const { siahoIncidents, siahoUnsafeActs, siahoEppInspections } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 22, 'F');
  drawOfficialLogoInPdf(doc, pageWidth - 30.5, 4.5, 18.5, 12.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('REGISTRO CONSOLIDADO SIAHO — INCIDENTES, ACTOS INSEGUROS Y EPP', 12, 11, {
    maxWidth: pageWidth - 50,
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${INSTITUTIONAL_META.empresa} · ${INSTITUTIONAL_META.rif} · ${new Date().toLocaleString('es-VE')}`,
    12,
    18.5,
    { maxWidth: pageWidth - 50 }
  );

  let cursorY = 30;
  autoTable(doc, {
    startY: cursorY,
    head: [['Indicador SIAHO', 'Total Registrado']],
    body: [
      ['Incidentes / Cuasi-Incidentes', String(siahoIncidents.length)],
      ['Actos y Condiciones Inseguras', String(siahoUnsafeActs.length)],
      ['Inspecciones de EPP', String(siahoEppInspections.length)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [3, 105, 161] },
    styles: { fontSize: 8.5 },
  });

  cursorY = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 55) + 6;
  autoTable(doc, {
    startY: cursorY,
    head: [['Código', 'Fecha', 'Tanque', 'Severidad', 'Título', 'Estatus']],
    body:
      siahoIncidents.length > 0
        ? siahoIncidents.map((i) => [i.code, i.dateYmd, i.tank, i.severity, i.title, i.status])
        : [['—', '—', '—', '—', 'Sin incidentes registrados', 'Al día']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42] },
    styles: { fontSize: 7.5 },
  });

  cursorY = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20) + 6;
  autoTable(doc, {
    startY: cursorY,
    head: [['Código', 'Fecha', 'Tanque', 'Tipo', 'Riesgo', 'Área', 'Estatus']],
    body:
      siahoUnsafeActs.length > 0
        ? siahoUnsafeActs.map((a) => [
            a.code,
            a.dateYmd,
            a.tank,
            a.type,
            a.riskLevel,
            a.area,
            a.status,
          ])
        : [['—', '—', '—', '—', '—', 'Sin actos inseguros pendientes', 'Al día']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42] },
    styles: { fontSize: 7.5 },
  });

  cursorY = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20) + 6;
  autoTable(doc, {
    startY: cursorY,
    head: [['Fecha', 'Tanque', 'Turno', 'Categoría EPP', 'Inspeccionados', 'Cumplen']],
    body:
      siahoEppInspections.length > 0
        ? siahoEppInspections.map((e) => [
            e.dateYmd,
            e.tank,
            e.shift,
            e.eppCategory,
            String(e.workersInspected),
            String(e.workersCompliant),
          ])
        : [['—', '—', '—', 'Sin inspecciones EPP registradas', '0', '0']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42] },
    styles: { fontSize: 7.5 },
  });

  return doc.output('blob');
}

export function GlobalArchiverModuleView({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate,
  programEpoch,
  qaReports,
  tankApi653Evaluations,
  siahoIncidents,
  siahoUnsafeActs,
  siahoEppInspections,
  onPopupOpenChange,
}: GlobalArchiverModuleViewProps) {
  // Durable Mobile-Device Persistence & Movement Audit Log
  const [deviceStatus, setDeviceStatus] = useState<DeviceStorageStatus>({
    confirmed: false,
    confirmedAtIso: null,
    persistentSupported: false,
    persistentGranted: false,
    usageBytes: null,
    quotaBytes: null,
    lastSavedIso: null,
  });
  const [movements, setMovements] = useState<ArchiveMovementRecord[]>(loadArchiveMovements);
  const [storageErrorMsg, setStorageErrorMsg] = useState<string | null>(null);
  const [deviceModalOpen, setDeviceModalOpen] = useState<boolean>(false);
  const [requestingPersist, setRequestingPersist] = useState<boolean>(false);
  const [isExportingZip, setIsExportingZip] = useState<boolean>(false);
  const [isExportingBackup, setIsExportingBackup] = useState<boolean>(false);
  const [isImportingBackup, setIsImportingBackup] = useState<boolean>(false);
  const [isSavingToFolderPicker, setIsSavingToFolderPicker] = useState<boolean>(false);

  // Unified Device-Persistent Folders & Files (dual-stored in IndexedDB v2 + localStorage)
  const [localFolders, setLocalFolders] = useState<ArchiveFolderRecord[]>(loadLocalArchiveFolders);
  const [localFiles, setLocalFiles] = useState<ArchiveFileRecord[]>(loadLocalArchiveFiles);
  const [localEvidences, setLocalEvidences] = useState<EvidenceRecord[]>([]);

  // Explorer & View Controls
  const [filterTab, setFilterTab] = useState<FilterTab>('registros');
  const [viewMode, setViewMode] = useState<ViewMode>('tarjetas');
  const [railMode, setRailMode] = useState<RailMode>('explorador');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [rootExpanded, setRootExpanded] = useState<boolean>(true);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    normativa_api: false,
    registros: true,
    sistema_sgm: true,
    personalizado: true,
  });

  // Modals & Interactive Operations
  const [folderModal, setFolderModal] = useState<{
    mode: 'create' | 'edit';
    folder?: ArchiveFolderRecord;
    defaultCategory?: ArchiveCategory;
  } | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderDescInput, setFolderDescInput] = useState('');
  const [folderCategoryInput, setFolderCategoryInput] = useState<ArchiveCategory>('registros');
  const [folderColorInput, setFolderColorInput] = useState('sky');
  const [folderSaving, setFolderSaving] = useState(false);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTargetFolderId, setUploadTargetFolderId] = useState<string>('01_diseno_construccion');
  const [uploadTankTag, setUploadTankTag] = useState<string>('General');
  const [uploadOtCode, setUploadOtCode] = useState<string>('');
  const [uploadNotes, setUploadNotes] = useState<string>('');
  const [uploadPendingFiles, setUploadPendingFiles] = useState<File[]>([]);
  const [uploadProgressPct, setUploadProgressPct] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [editFileModal, setEditFileModal] = useState<ArchiveFileRecord | null>(null);
  const [editFileName, setEditFileName] = useState('');
  const [editFileFolderId, setEditFileFolderId] = useState('');
  const [editFileTank, setEditFileTank] = useState('General');
  const [editFileOt, setEditFileOt] = useState('');
  const [editFileNotes, setEditFileNotes] = useState('');
  const [editFileSaving, setEditFileSaving] = useState(false);

  const [deleteConfirmModal, setDeleteConfirmModal] = useState<
    | { kind: 'folder'; folder: ArchiveFolderRecord; childCount: number }
    | { kind: 'file'; file: ArchiveFileRecord }
    | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [previewState, setPreviewState] = useState<{
    title: string;
    extension: string;
    mimeType: string;
    category: FileCategory;
    subtitle: string;
    url: string | null;
    textContent: string | null;
    blob: Blob | null;
    loading: boolean;
    error: string | null;
  } | null>(null);
  const [previewSelectedAppId, setPreviewSelectedAppId] = useState<string>('');
  const [previewRememberApp, setPreviewRememberApp] = useState<boolean>(true);

  const [nativeAppPicker, setNativeAppPicker] = useState<{
    fileName: string;
    mimeType: string;
    category: FileCategory;
    sizeLabel?: string;
    profile: DetectedFileAppProfile;
    selectedAppId: string;
    rememberChoice: boolean;
    loadBlob: () => Promise<Blob | null>;
    onOpenPreview?: () => void;
  } | null>(null);
  const [nativeLaunchLoading, setNativeLaunchLoading] = useState<boolean>(false);

  const [actionToast, setActionToast] = useState<string | null>(null);
  const [backingUpEvidenceId, setBackingUpEvidenceId] = useState<string | null>(null);
  const [syncingSystemPack, setSyncingSystemPack] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const filePickerRef = useRef<HTMLInputElement>(null);
  const cameraPhotoRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const isAnySubModalOpen =
    folderModal !== null ||
    uploadModalOpen ||
    editFileModal !== null ||
    deleteConfirmModal !== null ||
    previewState !== null ||
    nativeAppPicker !== null ||
    deviceModalOpen;

  useEffect(() => {
    onPopupOpenChange?.(isAnySubModalOpen);
  }, [isAnySubModalOpen, onPopupOpenChange]);

  useEffect(() => {
    return () => onPopupOpenChange?.(false);
  }, [onPopupOpenChange]);

  const refreshDeviceMetrics = useCallback(async () => {
    const status = await inspectDevicePersistence();
    setDeviceStatus(status);
  }, []);

  // Hydrate from IndexedDB v2 + localStorage on startup and reconcile on tab return
  useEffect(() => {
    let active = true;
    void hydrateArchiveStateFromDeviceDb().then((res) => {
      if (!active) return;
      setLocalFolders(res.folders);
      setLocalFiles(res.files);
      setMovements(res.movements);
      setDeviceStatus(res.deviceStatus);
    });

    const onVisibilityOrStorage = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void refreshDeviceMetrics();
      }
    };
    window.addEventListener('visibilitychange', onVisibilityOrStorage);
    window.addEventListener('storage', onVisibilityOrStorage);
    return () => {
      active = false;
      window.removeEventListener('visibilitychange', onVisibilityOrStorage);
      window.removeEventListener('storage', onVisibilityOrStorage);
    };
  }, [refreshDeviceMetrics]);

  // Load camera/field evidences from IndexedDB
  useEffect(() => {
    let active = true;
    void listAllEvidences().then((records) => {
      if (active) setLocalEvidences(records);
    });
    return () => {
      active = false;
    };
  }, [programEpoch]);

  // Active folders and files stored permanently on the mobile device
  const folders = localFolders;
  const storedFiles = localFiles;

  // Live System-Generated Documents & Audiovisuals mapped into key system folders
  const systemItems = useMemo<SystemVirtualItem[]>(() => {
    const items: SystemVirtualItem[] = [];

    // 1. Root Shortcuts (ficha_tanque.pdf, historial.xlsx, checklist_api653.doc, planos.dwg, informe_api653.pdf)
    items.push({
      id: 'sys-root-ficha-tanque',
      folderId: '01_diseno_construccion',
      isRootShortcut: true,
      name: 'ficha_tanque.pdf',
      extension: 'PDF',
      fileCategory: 'document',
      sizeLabel: 'PDF Vivo',
      sizeBytesApprox: 480,
      tankTag: 'T-23-01 a T-23-08',
      description: 'Ficha técnica e historial consolidado de los 8 tanques API 653 (Planta Guatire)',
      sourceLabel: 'Sistema SGM',
      previewKind: 'pdf_builder',
      buildBlob: async () =>
        generateConsolidatedHistoryPdfBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          programStartDate,
        }),
    });

    items.push({
      id: 'sys-root-historial-xlsx',
      folderId: '09_ordenes_trabajo_ot',
      isRootShortcut: true,
      name: 'historial.xlsx',
      extension: 'XLSX',
      fileCategory: 'spreadsheet',
      sizeLabel: 'Excel .xlsx',
      sizeBytesApprox: 420,
      tankTag: 'Todos',
      description: `Libro Excel (.xlsx) con logo oficial de las ${workOrders.length} Órdenes de Trabajo, HH y estatus`,
      sourceLabel: 'Sistema SGM',
      previewKind: 'office_doc',
      buildBlob: async () =>
        buildConsolidatedHistoryXlsxBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          programStartDate,
        }),
    });

    items.push({
      id: 'sys-root-checklist-doc',
      folderId: '08_certificacion',
      isRootShortcut: true,
      name: 'checklist_api653.doc',
      extension: 'DOC',
      fileCategory: 'word',
      sizeLabel: 'Word DOC',
      sizeBytesApprox: 380,
      tankTag: 'Todos',
      description: 'Lista de verificación API 653 en formato Word (OT y evaluaciones estructurales)',
      sourceLabel: 'Sistema SGM',
      previewKind: 'office_doc',
      buildBlob: async () =>
        buildChecklistWordDocBlob({
          workOrders,
          fieldStateMap,
          tankApi653Evaluations,
          qaReportsCount: qaReports.length,
        }),
    });

    items.push({
      id: 'sys-root-planos-dwg',
      folderId: '01_diseno_construccion',
      isRootShortcut: true,
      name: 'planos.dwg',
      extension: 'DWG',
      fileCategory: 'blueprint',
      sizeLabel: 'Plano SVG/CAD',
      sizeBytesApprox: 440,
      tankTag: 'T-23-01 a T-23-08',
      description: 'Esquema geométrico dimensional de virolas, techo y fondo API 653/650',
      sourceLabel: 'Sistema SGM',
      previewKind: 'image_url',
      buildBlob: async () => {
        const svg = buildTankBlueprintSvg(tankApi653Evaluations);
        return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      },
    });

    items.push({
      id: 'sys-root-informe-api653',
      folderId: '08_certificacion',
      isRootShortcut: true,
      name: 'informe_api653.pdf',
      extension: 'PDF',
      fileCategory: 'document',
      sizeLabel: 'PDF Maestro',
      sizeBytesApprox: 400,
      tankTag: 'Todos',
      description: 'Informe Maestro ISO 9001 / API 653 con cronograma, EDT y procedimientos',
      sourceLabel: 'Sistema SGM',
      previewKind: 'pdf_builder',
      buildBlob: async () =>
        generateIso9001MasterPdfBlob({
          archetypes,
          workOrders,
          fieldStateMap,
          programStartDate,
        }),
    });

    // 2. Normativa API Official PDFs (in normativa_api_653)
    items.push(
      {
        id: 'sys-pdf-ordenes-normativas',
        folderId: 'normativa_api_653',
        name: 'Ordenes_Programadas_Normativas_Planta_Guatire_API653.pdf',
        extension: 'PDF',
        fileCategory: 'document',
        sizeLabel: '136 págs.',
        sizeBytesApprox: 2450,
        tankTag: 'T-23-01 a T-23-08',
        description: '256 OT integradas con MM-MANT-API-001, formatos FMT-SGM y Niveles I–V',
        sourceLabel: 'Documento Oficial',
        previewKind: 'pdf_asset',
        assetUrl: INSTITUTIONAL_META.pdfOrdenesPath,
        buildBlob: async () => {
          const { buffer } = await fetchPdfWithOfflineCache(INSTITUTIONAL_META.pdfOrdenesPath);
          return new Blob([buffer], { type: 'application/pdf' });
        },
      },
      {
        id: 'sys-pdf-edt-cronograma',
        folderId: 'normativa_api_653',
        name: 'EDT_Cronograma_Especificaciones_Tanques_API653.pdf',
        extension: 'PDF',
        fileCategory: 'document',
        sizeLabel: '5 págs.',
        sizeBytesApprox: 890,
        tankTag: 'Todos',
        description: 'EDT Fases I–VI, Consolidado HH Multi-Tanque y Especificaciones API 653',
        sourceLabel: 'Documento Oficial',
        previewKind: 'pdf_asset',
        assetUrl: INSTITUTIONAL_META.pdfEdtPath,
        buildBlob: async () => {
          const { buffer } = await fetchPdfWithOfflineCache(INSTITUTIONAL_META.pdfEdtPath);
          return new Blob([buffer], { type: 'application/pdf' });
        },
      },
      {
        id: 'sys-pdf-manual-maestro',
        folderId: 'normativa_api_653',
        name: 'Manual_Maestro_Mantenimiento_MM_MANT_API_001.pdf',
        extension: 'PDF',
        fileCategory: 'document',
        sizeLabel: '12 págs.',
        sizeBytesApprox: 1120,
        tankTag: 'Todos',
        description: 'Taxonomía Sistemas 100/200/300, Matriz Anual M1–M12 y SOPs 3.1–3.6',
        sourceLabel: 'Documento Oficial',
        previewKind: 'pdf_asset',
        assetUrl: INSTITUTIONAL_META.pdfManualMaestroPath,
        buildBlob: async () => {
          const { buffer } = await fetchPdfWithOfflineCache(INSTITUTIONAL_META.pdfManualMaestroPath);
          return new Blob([buffer], { type: 'application/pdf' });
        },
      },
      {
        id: 'sys-pdf-computos-metricos',
        folderId: 'normativa_api_653',
        name: 'Computos_Metricos_GTEC_IM_ET_2023_009_Rev4.pdf',
        extension: 'PDF',
        fileCategory: 'document',
        sizeLabel: '250 págs.',
        sizeBytesApprox: 10562,
        tankTag: 'T-23-01',
        description:
          'Cómputos Métricos y Especificaciones Técnicas TK 23-01 PD Guatire: 20 capítulos (6.1–6.20), 109 partidas',
        sourceLabel: 'Documento Oficial',
        previewKind: 'pdf_asset',
        assetUrl: INSTITUTIONAL_META.pdfComputosMetricosPath,
        buildBlob: async () => {
          const { buffer } = await fetchPdfWithOfflineCache(INSTITUTIONAL_META.pdfComputosMetricosPath);
          return new Blob([buffer], { type: 'application/pdf' });
        },
      }
    );

    // 3. API 653 Tank Integrity Excel Workbooks in 04_espesores_ut
    INSTITUTIONAL_META.tanques.forEach((tankId) => {
      const rec = tankApi653Evaluations[tankId];
      const summary = summarizeTankApi653Status(rec);
      items.push({
        id: `sys-api653-eval-${tankId}`,
        folderId: '04_espesores_ut',
        name: `Evaluacion_Espesores_API653_${tankId}.xlsx`,
        extension: 'XLSX',
        fileCategory: 'spreadsheet',
        sizeLabel: `Excel .xlsx · ${summary.evaluatedCount}/5`,
        sizeBytesApprox: 240,
        tankTag: tankId,
        description: `Estado: ${summary.status} · H_max: ${summary.hMaxLabel} · MRT: ${summary.mrtLabel}`,
        sourceLabel: 'Calculadora API 653',
        previewKind: 'office_doc',
        buildBlob: async () => buildApi653EvaluationExcelBlob(tankId, rec),
      });
    });

    // 4. Generated QA/QC Reports in 10_reportes_qa_qc
    qaReports.forEach((rep) => {
      const wo = workOrders.find((w) => w.otCode === rep.otCode);
      const arch = wo ? archetypes.find((a) => a.code === wo.archetypeCode) : undefined;
      if (!wo || !arch) return;
      items.push({
        id: `sys-qa-${rep.id}`,
        folderId: '10_reportes_qa_qc',
        name: `${rep.reportCode}_${rep.otCode}.pdf`,
        extension: 'PDF',
        fileCategory: 'document',
        sizeLabel: `${rep.witnessCount} test.`,
        sizeBytesApprox: 320,
        tankTag: rep.tank,
        otCode: rep.otCode,
        description: `${rep.otName} · ${rep.stepsChecked}/${rep.stepsTotal} pasos · ${rep.executedHh} HH`,
        sourceLabel: 'QA/QC Auto-Generado',
        previewKind: 'pdf_builder',
        buildBlob: async () => {
          const photoEvidences = await loadOtPhotoEvidencesForPdf(wo.otCode);
          return generateQaQualityReportPdfBlob({
            workOrder: wo,
            archetype: arch,
            orderState: fieldStateMap[wo.otCode],
            reportRecord: rep,
            witnessCount: Math.max(rep.witnessCount, photoEvidences.length),
            photoEvidences,
            tankApi653Record: tankApi653Evaluations[wo.tank],
          });
        },
      });
    });

    // 5. Tracking Audit PDF in 13_procura_scada_kpi
    items.push({
      id: 'sys-audit-tracking-pdf',
      folderId: '13_procura_scada_kpi',
      name: `Auditoria_Seguimiento_SGM_${programStartDate}.pdf`,
      extension: 'PDF',
      fileCategory: 'document',
      sizeLabel: 'PDF Auditoría',
      sizeBytesApprox: 380,
      tankTag: 'Todos',
      description: 'Auditoría de trazabilidad, bitácoras y avance físico de campaña',
      sourceLabel: 'Sistema SGM',
      previewKind: 'pdf_builder',
      buildBlob: async () =>
        generateTrackingAuditPdfBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          programStartDate,
        }),
    });

    // 6. SIAHO Consolidated PDF Report in 12_siaho_permisos_epp
    items.push({
      id: 'sys-siaho-consolidado',
      folderId: '12_siaho_permisos_epp',
      name: 'Registro_SIAHO_Incidentes_EPP.pdf',
      extension: 'PDF',
      fileCategory: 'document',
      sizeLabel: `${siahoIncidents.length + siahoUnsafeActs.length + siahoEppInspections.length} reg.`,
      sizeBytesApprox: 310,
      tankTag: 'Todos',
      description: `Incidentes (${siahoIncidents.length}), Actos Inseguros (${siahoUnsafeActs.length}), EPP (${siahoEppInspections.length})`,
      sourceLabel: 'Módulo SIAHO',
      previewKind: 'pdf_builder',
      buildBlob: async () =>
        buildSiahoSummaryPdfBlob({
          siahoIncidents,
          siahoUnsafeActs,
          siahoEppInspections,
        }),
    });

    // 7. System Multimedia References (12 items from Galería Multimedia) in 11_evidencia_audiovisual
    MEDIA_ITEMS.forEach((m) => {
      items.push({
        id: `sys-media-${m.id}`,
        folderId: '11_evidencia_audiovisual',
        name: `${m.relatedOtCode}_${m.id}.${m.kind === 'video' ? 'txt' : 'jpg'}`,
        extension: m.kind === 'video' ? 'VIDEO-REF' : 'JPG',
        fileCategory: m.kind === 'video' ? 'video' : 'image',
        sizeLabel: m.kind === 'video' ? `${m.durationSec ?? 15}s` : 'Ref. Técnica',
        sizeBytesApprox: 280,
        tankTag: m.tanks.join(', '),
        otCode: m.relatedOtCode,
        description: `${m.title} — ${m.norma}`,
        sourceLabel: `Galería ${m.modality}`,
        previewKind: m.kind === 'video' ? 'image_url' : 'image_url',
        assetUrl: m.imageSrc,
        buildBlob: async () => {
          const resp = await fetch(m.imageSrc);
          return await resp.blob();
        },
      });
    });

    // 8. Local Camera / Field Evidences captured in OTs (from IndexedDB evidenceStorage) in 11_evidencia_audiovisual
    localEvidences.forEach((ev) => {
      const ext = inferFileExtension(ev.title, ev.mimeType);
      items.push({
        id: `sys-ev-${ev.id}`,
        folderId: '11_evidencia_audiovisual',
        name: `${ev.otCode}_${ev.title.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 48)}.${ext.toLowerCase()}`,
        extension: ext,
        fileCategory: ev.kind === 'video' ? 'video' : 'image',
        sizeLabel: formatArchiveBytes(ev.sizeBytes),
        sizeBytesApprox: ev.sizeBytes,
        tankTag: ev.tank,
        otCode: ev.otCode,
        description: ev.notes || `Testigo capturado en campo (${ev.modality})`,
        sourceLabel: 'Cámara OT (Local)',
        previewKind: 'evidence_blob',
        evidenceRecord: ev,
        buildBlob: async () => ev.blob,
      });
    });

    return items;
  }, [
    workOrders,
    archetypes,
    fieldStateMap,
    programStartDate,
    qaReports,
    tankApi653Evaluations,
    siahoIncidents,
    siahoUnsafeActs,
    siahoEppInspections,
    localEvidences,
  ]);

  // Folder counts & totals
  const filesByFolderId = useMemo(() => {
    const map: Record<string, ArchiveFileRecord[]> = {};
    storedFiles.forEach((f) => {
      if (!map[f.folderId]) map[f.folderId] = [];
      map[f.folderId].push(f);
    });
    return map;
  }, [storedFiles]);

  const systemItemsByFolderId = useMemo(() => {
    const map: Record<string, SystemVirtualItem[]> = {};
    systemItems.forEach((item) => {
      if (!map[item.folderId]) map[item.folderId] = [];
      map[item.folderId].push(item);
    });
    return map;
  }, [systemItems]);

  const rootShortcutItems = useMemo(
    () => systemItems.filter((item) => item.isRootShortcut),
    [systemItems]
  );

  // Filtered folders according to tab & search query
  const filteredFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return folders.filter((folder) => {
      if (filterTab === 'registros' && folder.category !== 'registros' && folder.category !== 'personalizado') {
        return false;
      }
      if (filterTab === 'normativa_api' && folder.category !== 'normativa_api') {
        return false;
      }
      if (filterTab === 'sistema_sgm' && folder.category !== 'sistema_sgm') {
        return false;
      }
      if (!q) return true;
      const matchFolder =
        folder.name.toLowerCase().includes(q) ||
        folder.description.toLowerCase().includes(q);
      const childFiles = filesByFolderId[folder.id] ?? [];
      const matchStored = childFiles.some(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.otCode.toLowerCase().includes(q) ||
          f.tankTag.toLowerCase().includes(q)
      );
      const childSys = systemItemsByFolderId[folder.id] ?? [];
      const matchSys = childSys.some(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.otCode ?? '').toLowerCase().includes(q) ||
          s.tankTag.toLowerCase().includes(q)
      );
      return matchFolder || matchStored || matchSys;
    });
  }, [folders, filterTab, searchQuery, filesByFolderId, systemItemsByFolderId]);

  // Global search matching files across ALL folders
  const searchMatchingFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return storedFiles.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.extension.toLowerCase().includes(q) ||
        f.tankTag.toLowerCase().includes(q) ||
        f.otCode.toLowerCase().includes(q) ||
        f.notes.toLowerCase().includes(q)
    );
  }, [storedFiles, searchQuery]);

  const searchMatchingSystemItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return systemItems.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.extension.toLowerCase().includes(q) ||
        s.tankTag.toLowerCase().includes(q) ||
        (s.otCode ?? '').toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
    );
  }, [systemItems, searchQuery]);

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) ?? null,
    [folders, selectedFolderId]
  );

  // Total stats shown above explorer
  const totalStoredSizeBytes = useMemo(
    () =>
      storedFiles.reduce((acc, f) => acc + f.sizeBytes, 0) +
      systemItems.reduce((acc, s) => acc + s.sizeBytesApprox, 0),
    [storedFiles, systemItems]
  );

  const totalFilesCount = storedFiles.length + systemItems.length;

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  const triggerBlobDownload = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Mobile Device Permanent Storage & Portable Export/Import Handlers
  const handleActivateDevicePersistence = async (openModalAfter = false) => {
    setRequestingPersist(true);
    setStorageErrorMsg(null);
    try {
      const nextStatus = await requestPersistentDeviceStorage(localFolders, localFiles);
      setDeviceStatus(nextStatus);
      setMovements(loadArchiveMovements());
      if (openModalAfter) {
        setDeviceModalOpen(true);
      }
      showToast(
        nextStatus.persistentGranted
          ? 'Guardado permanente activado en este dispositivo móvil (memoria protegida por el sistema).'
          : 'Guardado permanente activado en el dispositivo móvil (IndexedDB + respaldo local).'
      );
    } catch (err) {
      setStorageErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo activar el almacenamiento permanente en el dispositivo.'
      );
    } finally {
      setRequestingPersist(false);
    }
  };

  const handleExportZip = async () => {
    setIsExportingZip(true);
    setStorageErrorMsg(null);
    try {
      const { blob, includedCount } = await buildArchiveZipBlob(folders, storedFiles);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(blob, `SGM_API653_Archivador_${stamp}.zip`);
      const nextMovs = recordArchiveMovement(
        'device_persist',
        'Archivo .ZIP exportado al dispositivo',
        `${folders.length} carpetas y ${includedCount} archivos descargados en SGM_API653_Archivador_${stamp}.zip.`
      );
      setMovements(nextMovs);
      await refreshDeviceMetrics();
      showToast(
        `Paquete ZIP guardado en descargas del dispositivo (${includedCount} archivos y estructura de carpetas).`
      );
    } catch (err) {
      setStorageErrorMsg(
        err instanceof Error ? err.message : 'Error generando el archivo .ZIP para el dispositivo.'
      );
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleExportPortableBackup = async () => {
    setIsExportingBackup(true);
    setStorageErrorMsg(null);
    try {
      const blob = await buildPortableArchiveBackupBlob(folders, storedFiles);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(blob, `SGM_API653_Respaldo_${stamp}.sgm`);
      const nextMovs = recordArchiveMovement(
        'device_persist',
        'Copia portátil guardada en el dispositivo',
        `${folders.length} carpetas y ${storedFiles.length} archivos respaldados en archivo portátil (.sgm).`
      );
      setMovements(nextMovs);
      await refreshDeviceMetrics();
      showToast('Copia portátil (.sgm) guardada en el dispositivo.');
    } catch (err) {
      setStorageErrorMsg(
        err instanceof Error ? err.message : 'Error exportando copia portátil del archivador.'
      );
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleImportPortableBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsImportingBackup(true);
    setStorageErrorMsg(null);
    try {
      const res = await importPortableArchiveBackupFile(file);
      setLocalFolders(res.folders);
      setLocalFiles(res.files);
      setMovements(loadArchiveMovements());
      const nextStatus = await requestPersistentDeviceStorage(res.folders, res.files);
      setDeviceStatus(nextStatus);
      setMovements(loadArchiveMovements());
      showToast(
        `Copia restaurada en el dispositivo (${res.importedFoldersCount} carpetas nuevas y ${res.importedFilesCount} archivos).`
      );
    } catch (err) {
      setStorageErrorMsg(
        err instanceof Error ? err.message : 'No se pudo importar la copia de respaldo.'
      );
    } finally {
      setIsImportingBackup(false);
    }
  };

  const handleSaveToNativeFolder = async () => {
    setIsSavingToFolderPicker(true);
    setStorageErrorMsg(null);
    try {
      const res = await saveArchiveToDeviceDirectoryPicker(folders, storedFiles);
      setMovements(loadArchiveMovements());
      await refreshDeviceMetrics();
      showToast(
        `Guardado directo completado en carpeta "${res.directoryName}/SGM_API653_Archivador" (${res.filesWritten} archivos).`
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setStorageErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar en la carpeta seleccionada del dispositivo.'
      );
    } finally {
      setIsSavingToFolderPicker(false);
    }
  };

  // Folder Create / Rename / Delete handlers (Persistent Device Storage + Movement Tracking)
  const openCreateFolderModal = (defaultCat?: ArchiveCategory) => {
    setFolderNameInput('');
    setFolderDescInput('');
    setFolderCategoryInput(
      defaultCat ??
        (filterTab === 'normativa_api'
          ? 'normativa_api'
          : filterTab === 'sistema_sgm'
            ? 'sistema_sgm'
            : 'registros')
    );
    setFolderColorInput('sky');
    setFolderModal({ mode: 'create', defaultCategory: defaultCat });
  };

  const openEditFolderModal = (folder: ArchiveFolderRecord) => {
    setFolderNameInput(folder.name);
    setFolderDescInput(folder.description);
    setFolderCategoryInput(folder.category);
    setFolderColorInput(folder.color || 'sky');
    setFolderModal({ mode: 'edit', folder });
  };

  const handleSubmitFolderModal = async () => {
    const cleanName = folderNameInput.trim();
    if (!cleanName) return;
    setFolderSaving(true);
    try {
      const nowIso = new Date().toISOString();
      if (folderModal?.mode === 'create') {
        const newId = generateUniqueArchiveId('carpeta');
        const newFolder: ArchiveFolderRecord = {
          id: newId,
          ownerId: 'dispositivo',
          name: cleanName.slice(0, 120),
          description: folderDescInput.trim().slice(0, 300),
          category: folderCategoryInput,
          parentId: 'root',
          color: folderColorInput,
          iconKey: 'folder',
          sortOrder: 500 + localFolders.length,
          isSystemFolder: false,
          systemKey: '',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          syncedToCloud: true,
        };
        const nextLocal = [...localFolders, newFolder];
        setLocalFolders(nextLocal);
        saveLocalArchiveFolders(nextLocal);
        const nextMovs = recordArchiveMovement(
          'folder_create',
          `Carpeta creada: ${newFolder.name}`,
          `Sección ${newFolder.category} guardada permanentemente en el dispositivo.`
        );
        setMovements(nextMovs);
        await refreshDeviceMetrics();
        setSelectedFolderId(newId);
        setFolderModal(null);
        showToast(`Carpeta "${cleanName}" guardada permanentemente en el dispositivo.`);
      } else if (folderModal?.mode === 'edit' && folderModal.folder) {
        const target = folderModal.folder;
        const safeName = cleanName.slice(0, 120);
        const updatedLocal = localFolders.map((f) =>
          f.id === target.id
            ? {
                ...f,
                name: safeName,
                description: folderDescInput.trim().slice(0, 300),
                category: folderCategoryInput,
                color: folderColorInput,
                updatedAtIso: nowIso,
                syncedToCloud: true,
              }
            : f
        );
        setLocalFolders(updatedLocal);
        saveLocalArchiveFolders(updatedLocal);
        const nextMovs = recordArchiveMovement(
          'folder_rename',
          `Carpeta actualizada: ${safeName}`,
          target.name !== safeName
            ? `Renombrada de "${target.name}" a "${safeName}" y guardada en el dispositivo.`
            : `Detalles actualizados en el dispositivo.`
        );
        setMovements(nextMovs);
        await refreshDeviceMetrics();
        setFolderModal(null);
        showToast(`Cambios en "${safeName}" guardados permanentemente en el dispositivo.`);
      }
    } finally {
      setFolderSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmModal) return;
    setIsDeleting(true);
    try {
      if (deleteConfirmModal.kind === 'folder') {
        const target = deleteConfirmModal.folder;
        const childFiles = filesByFolderId[target.id] ?? [];

        for (const file of childFiles) {
          await deleteLocalArchiveBlob(file.id);
        }
        const nextFiles = localFiles.filter((f) => f.folderId !== target.id);
        setLocalFiles(nextFiles);
        saveLocalArchiveFiles(nextFiles);

        const nextFolders = localFolders.filter((f) => f.id !== target.id);
        setLocalFolders(nextFolders);
        saveLocalArchiveFolders(nextFolders);
        markSystemFolderDeletedLocally(target.id);

        const nextMovs = recordArchiveMovement(
          'folder_delete',
          `Carpeta eliminada: ${target.name}`,
          childFiles.length > 0
            ? `Se eliminaron la carpeta y ${childFiles.length} archivos del dispositivo.`
            : 'Carpeta removida del archivador del dispositivo.'
        );
        setMovements(nextMovs);
        await refreshDeviceMetrics();

        if (selectedFolderId === target.id) {
          setSelectedFolderId(null);
        }
        setDeleteConfirmModal(null);
        showToast(`Carpeta "${target.name}" eliminada del dispositivo.`);
      } else {
        const targetFile = deleteConfirmModal.file;
        await deleteLocalArchiveBlob(targetFile.id);
        const nextFiles = localFiles.filter((f) => f.id !== targetFile.id);
        setLocalFiles(nextFiles);
        saveLocalArchiveFiles(nextFiles);

        const nextMovs = recordArchiveMovement(
          'file_delete',
          `Archivo eliminado: ${targetFile.name}`,
          `Eliminado permanentemente del almacenamiento del dispositivo.`
        );
        setMovements(nextMovs);
        await refreshDeviceMetrics();

        setDeleteConfirmModal(null);
        showToast(`Archivo "${targetFile.name}" eliminado permanentemente del dispositivo.`);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  // Upload Files / Camera Capture
  const openUploadForFolder = (folderId?: string) => {
    const fallbackFolderId =
      folderId ??
      selectedFolderId ??
      folders[0]?.id ??
      '01_diseno_construccion';
    setUploadTargetFolderId(fallbackFolderId);
    setUploadPendingFiles([]);
    setUploadProgressPct(0);
    setUploadError(null);
    setUploadModalOpen(true);
  };

  const handleSelectedInputFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (list.length === 0) return;
    const unsupported = list.find((f) => !isSupportedArchiveFile(f.name, f.type));
    if (unsupported) {
      setUploadError(
        `"${unsupported.name}" no tiene un formato admitido. Formatos permitidos: PDF, imágenes, vídeos, Word, Excel, Microsoft Office, Microsoft Project y AutoCAD.`
      );
      return;
    }
    const oversized = list.find((f) => f.size > MAX_ARCHIVE_FILE_BYTES);
    if (oversized) {
      setUploadError(
        `"${oversized.name}" supera el límite de ${formatArchiveBytes(MAX_ARCHIVE_FILE_BYTES)} por archivo.`
      );
      return;
    }
    const empty = list.find((f) => f.size === 0);
    if (empty) {
      setUploadError(`"${empty.name}" está vacío (0 bytes).`);
      return;
    }
    setUploadError(null);
    setUploadPendingFiles((prev) => [...prev, ...list]);
  };

  const handleUploadSubmit = async () => {
    if (uploadPendingFiles.length === 0) return;
    setIsUploading(true);
    setUploadError(null);
    setUploadProgressPct(5);

    try {
      const total = uploadPendingFiles.length;
      const targetFolderName =
        folders.find((f) => f.id === uploadTargetFolderId)?.name ?? uploadTargetFolderId;
      const addedRecords: ArchiveFileRecord[] = [];

      for (let i = 0; i < total; i += 1) {
        const rawFile = uploadPendingFiles[i];
        let finalBlob: Blob = rawFile;
        let finalMime = resolveStandardMimeType(rawFile.name, rawFile.type);

        // Optimize very large photos (>4MB) while preserving full clarity for all documents/Office/Project/AutoCAD/videos
        if (rawFile.type.startsWith('image/') && rawFile.size > 4 * 1024 * 1024) {
          const optimized = await optimizeCapturedImage(rawFile);
          finalBlob = optimized.blob;
          finalMime = resolveStandardMimeType(rawFile.name, optimized.mimeType);
        }

        const sourceType =
          rawFile.name.startsWith('image_') || rawFile.name.startsWith('IMG_')
            ? 'camera_capture'
            : 'user_upload';

        const fileId = generateUniqueArchiveId('archivo');
        await saveLocalArchiveBlob(fileId, finalBlob);
        const nowIso = new Date().toISOString();
        const localRecord: ArchiveFileRecord = {
          id: fileId,
          ownerId: 'dispositivo',
          folderId: uploadTargetFolderId,
          name: rawFile.name.slice(0, 180),
          extension: inferFileExtension(rawFile.name, finalMime),
          mimeType: finalMime.slice(0, 120),
          fileCategory: inferFileCategory(rawFile.name, finalMime),
          sizeBytes: finalBlob.size,
          chunkCount: 1,
          tankTag: uploadTankTag,
          otCode: uploadOtCode.trim().slice(0, 40),
          notes: uploadNotes.trim().slice(0, 600),
          sourceType,
          uploadedByEmail: 'Dispositivo móvil',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          syncedToCloud: true,
        };
        addedRecords.push(localRecord);
        setUploadProgressPct(Math.round(((i + 1) / total) * 100));
      }

      const nextFiles = [...addedRecords.reverse(), ...localFiles];
      setLocalFiles(nextFiles);
      saveLocalArchiveFiles(nextFiles);

      const nextMovs = recordArchiveMovement(
        'file_upload',
        total === 1
          ? `Archivo guardado: ${addedRecords[0].name}`
          : `${total} archivos guardados en ${targetFolderName}`,
        `Carpeta "${targetFolderName}" · Tanque ${uploadTankTag}${uploadOtCode.trim() ? ` · ${uploadOtCode.trim()}` : ''}`
      );
      setMovements(nextMovs);

      // Automatically ensure mobile persistent storage stays active after saving files
      if (!deviceStatus.confirmed) {
        const nextStatus = await requestPersistentDeviceStorage(localFolders, nextFiles);
        setDeviceStatus(nextStatus);
        setMovements(loadArchiveMovements());
      } else {
        await refreshDeviceMetrics();
      }

      setUploadModalOpen(false);
      setSelectedFolderId(uploadTargetFolderId);
      showToast(
        `${total} ${total === 1 ? 'archivo guardado' : 'archivos guardados'} permanentemente en el dispositivo móvil.`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Ocurrió un error al guardar los archivos en el dispositivo.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  // Edit File Metadata / Rename / Move Folder
  const openEditFile = (file: ArchiveFileRecord) => {
    setEditFileName(file.name);
    setEditFileFolderId(file.folderId);
    setEditFileTank(file.tankTag || 'General');
    setEditFileOt(file.otCode || '');
    setEditFileNotes(file.notes || '');
    setEditFileModal(file);
  };

  const handleSaveEditFile = async () => {
    if (!editFileModal || !editFileName.trim()) return;
    setEditFileSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const savedName = editFileName.trim().slice(0, 180);
      const updatedLocal = localFiles.map((f) =>
        f.id === editFileModal.id
          ? {
              ...f,
              name: savedName,
              folderId: editFileFolderId,
              tankTag: editFileTank,
              otCode: editFileOt.trim().slice(0, 40),
              notes: editFileNotes.trim().slice(0, 600),
              updatedAtIso: nowIso,
              syncedToCloud: true,
            }
          : f
      );
      setLocalFiles(updatedLocal);
      saveLocalArchiveFiles(updatedLocal);

      const folderChanged = editFileFolderId !== editFileModal.folderId;
      const nameChanged = savedName !== editFileModal.name;
      const prevFolderName =
        folders.find((f) => f.id === editFileModal.folderId)?.name ?? editFileModal.folderId;
      const nextFolderName =
        folders.find((f) => f.id === editFileFolderId)?.name ?? editFileFolderId;

      const movementAction = folderChanged
        ? 'file_move'
        : nameChanged
          ? 'file_rename'
          : 'file_edit';
      const movementDetail = folderChanged
        ? `Movido de "${prevFolderName}" a "${nextFolderName}" y guardado en el dispositivo.`
        : nameChanged
          ? `Renombrado de "${editFileModal.name}" a "${savedName}".`
          : `Metadatos actualizados en carpeta "${nextFolderName}".`;

      const nextMovs = recordArchiveMovement(
        movementAction,
        folderChanged ? `Archivo movido: ${savedName}` : `Archivo actualizado: ${savedName}`,
        movementDetail
      );
      setMovements(nextMovs);
      await refreshDeviceMetrics();
      setEditFileModal(null);
      showToast(
        folderChanged
          ? `Archivo "${savedName}" movido a "${nextFolderName}" y guardado en el dispositivo.`
          : `Cambios en "${savedName}" guardados permanentemente en el dispositivo.`
      );
    } finally {
      setEditFileSaving(false);
    }
  };

  // Preview / Download Stored File
  const handlePreviewStoredFile = async (file: ArchiveFileRecord) => {
    setPreviewState({
      title: file.name,
      extension: file.extension,
      mimeType: file.mimeType,
      category: file.fileCategory,
      subtitle: `${formatArchiveBytes(file.sizeBytes)} · ${file.tankTag}${file.otCode ? ` · ${file.otCode}` : ''}`,
      url: null,
      textContent: null,
      blob: null,
      loading: true,
      error: null,
    });

    try {
      const blob = await resolveFileBlob(file);
      if (!blob) {
        setPreviewState((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                error:
                  'No se encontró el contenido binario de este archivo en la memoria local del dispositivo.',
              }
            : null
        );
        return;
      }

      const isTextLike =
        ['TXT', 'CSV', 'XML', 'MD', 'DXF', 'SVG'].includes(file.extension.toUpperCase());

      let textContent: string | null = null;
      if (isTextLike && blob.size < 2 * 1024 * 1024) {
        textContent = await blob.text();
      }
      const url = URL.createObjectURL(blob);
      setPreviewState((prev) =>
        prev
          ? {
              ...prev,
              url,
              textContent,
              blob,
              loading: false,
            }
          : null
      );
    } catch (err) {
      setPreviewState((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : 'Error leyendo el archivo desde el dispositivo.',
            }
          : null
      );
    }
  };

  const previewAppProfile = useMemo(() => {
    if (!previewState) return null;
    return getNativeAppOptionsForExtension(previewState.title, previewState.mimeType);
  }, [previewState?.title, previewState?.mimeType]);

  useEffect(() => {
    if (previewAppProfile) {
      setPreviewSelectedAppId(previewAppProfile.defaultAppId);
    } else {
      setPreviewSelectedAppId('');
    }
  }, [previewAppProfile]);

  const notifyNativeOpenResult = (
    fileName: string,
    category: FileCategory,
    method: 'share_sheet' | 'download_launch' | 'new_tab_viewer' | 'cancelled',
    selectedAppLabel?: string
  ) => {
    if (method === 'cancelled') return;
    const appLabel = selectedAppLabel || getNativeAppHint(fileName, category);
    if (method === 'new_tab_viewer') {
      showToast(`"${fileName}" abierto en ${appLabel}.`);
    } else if (method === 'share_sheet') {
      showToast(`"${fileName}" enviado al menú nativo para abrir con ${appLabel}.`);
    } else {
      showToast(
        `"${fileName}" preparado para ${appLabel} (descargado al dispositivo; tócalo para abrirlo en la app elegida).`
      );
    }
  };

  const handleDownloadStoredFile = async (file: ArchiveFileRecord) => {
    try {
      const blob = await resolveFileBlob(file);
      if (!blob) {
        showToast('No se pudo obtener el archivo desde el dispositivo para descargar.');
        return;
      }
      triggerBlobDownload(blob, file.name);
    } catch (err) {
      setStorageErrorMsg(err instanceof Error ? err.message : 'Error al descargar archivo.');
    }
  };

  const handleOpenStoredFileNative = (file: ArchiveFileRecord) => {
    const profile = getNativeAppOptionsForExtension(file.name, file.mimeType);
    setNativeAppPicker({
      fileName: file.name,
      mimeType: file.mimeType,
      category: file.fileCategory,
      sizeLabel: formatArchiveBytes(file.sizeBytes),
      profile,
      selectedAppId: profile.defaultAppId,
      rememberChoice: true,
      loadBlob: () => resolveFileBlob(file),
      onOpenPreview: () => void handlePreviewStoredFile(file),
    });
  };

  // Preview / Download System Virtual Item
  const handlePreviewSystemItem = async (item: SystemVirtualItem) => {
    setPreviewState({
      title: item.name,
      extension: item.extension,
      mimeType: item.fileCategory === 'document' ? 'application/pdf' : 'application/octet-stream',
      category: item.fileCategory,
      subtitle: `${item.sourceLabel} · ${item.tankTag}${item.otCode ? ` · ${item.otCode}` : ''}`,
      url: item.assetUrl ?? null,
      textContent: null,
      blob: null,
      loading: true,
      error: null,
    });

    try {
      const blob = await item.buildBlob();
      const url = URL.createObjectURL(blob);
      let textContent: string | null = null;
      if (item.previewKind === 'text_builder' && blob.size < 2 * 1024 * 1024) {
        textContent = await blob.text();
      }
      setPreviewState((prev) =>
        prev
          ? {
              ...prev,
              url,
              textContent,
              blob,
              mimeType: blob.type || prev.mimeType,
              loading: false,
            }
          : null
      );
    } catch (err) {
      setPreviewState((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : 'No se pudo generar la vista previa.',
            }
          : null
      );
    }
  };

  const handleDownloadSystemItem = async (item: SystemVirtualItem) => {
    try {
      const blob = await item.buildBlob();
      triggerBlobDownload(blob, item.name);
    } catch (err) {
      setStorageErrorMsg(err instanceof Error ? err.message : 'Error al exportar documento del sistema.');
    }
  };

  const handleOpenSystemItemNative = (item: SystemVirtualItem) => {
    const guessedMime = resolveStandardMimeType(item.name);
    const profile = getNativeAppOptionsForExtension(item.name, guessedMime);
    setNativeAppPicker({
      fileName: item.name,
      mimeType: guessedMime,
      category: item.fileCategory,
      sizeLabel: item.sizeLabel,
      profile,
      selectedAppId: profile.defaultAppId,
      rememberChoice: true,
      loadBlob: () => item.buildBlob(),
      onOpenPreview: () => void handlePreviewSystemItem(item),
    });
  };

  const handleConfirmNativeAppLaunch = async () => {
    if (!nativeAppPicker) return;
    const selectedApp: NativeAppOption | undefined =
      nativeAppPicker.profile.apps.find((a) => a.id === nativeAppPicker.selectedAppId) ??
      nativeAppPicker.profile.apps[0];

    setNativeLaunchLoading(true);
    try {
      const blob = await nativeAppPicker.loadBlob();
      if (!blob) {
        showToast('No se pudo leer el archivo desde la memoria del dispositivo.');
        return;
      }
      if (nativeAppPicker.rememberChoice && selectedApp) {
        savePreferredNativeAppForExt(nativeAppPicker.profile.extension, selectedApp.id);
      }
      const { method, selectedAppLabel } = await openArchiveFileWithNativeApp(
        blob,
        nativeAppPicker.fileName,
        nativeAppPicker.mimeType || blob.type,
        { selectedApp }
      );
      setNativeAppPicker(null);
      notifyNativeOpenResult(
        nativeAppPicker.fileName,
        nativeAppPicker.category,
        method,
        selectedAppLabel
      );
    } catch (err) {
      setStorageErrorMsg(
        err instanceof Error ? err.message : 'Error al abrir el archivo con la aplicación seleccionada.'
      );
    } finally {
      setNativeLaunchLoading(false);
    }
  };

  const handleOpenPreviewBlobNative = async () => {
    if (!previewState?.blob || !previewAppProfile) return;
    const selectedApp =
      previewAppProfile.apps.find((a) => a.id === previewSelectedAppId) ??
      previewAppProfile.apps[0];
    try {
      if (previewRememberApp && selectedApp) {
        savePreferredNativeAppForExt(previewAppProfile.extension, selectedApp.id);
      }
      const { method, selectedAppLabel } = await openArchiveFileWithNativeApp(
        previewState.blob,
        previewState.title,
        previewState.mimeType,
        { selectedApp }
      );
      notifyNativeOpenResult(
        previewState.title,
        previewState.category,
        method,
        selectedAppLabel
      );
    } catch (err) {
      setStorageErrorMsg(
        err instanceof Error ? err.message : 'No se pudo enviar el archivo a la aplicación seleccionada.'
      );
    }
  };

  // Save a system/camera item directly into permanent mobile device storage
  const handleSaveSystemItemToDevice = async (item: SystemVirtualItem) => {
    setBackingUpEvidenceId(item.id);
    try {
      const blob = await item.buildBlob();
      const targetFolderId = folders.some((f) => f.id === item.folderId)
        ? item.folderId
        : folders[0]?.id ?? '11_evidencia_audiovisual';

      const fileId = generateUniqueArchiveId('archivo');
      await saveLocalArchiveBlob(fileId, blob);
      const nowIso = new Date().toISOString();
      const localRec: ArchiveFileRecord = {
        id: fileId,
        ownerId: 'dispositivo',
        folderId: targetFolderId,
        name: item.name.slice(0, 180),
        extension: inferFileExtension(item.name, blob.type || 'application/octet-stream'),
        mimeType: (blob.type || 'application/octet-stream').slice(0, 120),
        fileCategory: item.fileCategory,
        sizeBytes: blob.size,
        chunkCount: 1,
        tankTag: item.tankTag.slice(0, 20),
        otCode: (item.otCode ?? '').slice(0, 40),
        notes: item.description.slice(0, 600),
        sourceType: 'system_sync',
        uploadedByEmail: 'Sistema SGM',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        syncedToCloud: true,
      };
      const nextFiles = [localRec, ...localFiles];
      setLocalFiles(nextFiles);
      saveLocalArchiveFiles(nextFiles);

      const nextMovs = recordArchiveMovement(
        'file_upload',
        `Registro SGM guardado: ${item.name}`,
        `Copia permanente guardada en el dispositivo (${formatArchiveBytes(blob.size)}).`
      );
      setMovements(nextMovs);
      await refreshDeviceMetrics();
      showToast(`"${item.name}" guardado permanentemente en el dispositivo.`);
    } catch (err) {
      setStorageErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar el registro en el dispositivo.'
      );
    } finally {
      setBackingUpEvidenceId(null);
    }
  };

  const handleSaveAllSystemRecordsToDevice = async () => {
    setSyncingSystemPack(true);
    try {
      const restored = restoreAllSystemFoldersLocally();
      setLocalFolders(restored);

      const existingNames = new Set(localFiles.map((f) => f.name));
      const newRecords: ArchiveFileRecord[] = [];

      const toSave = [
        ...rootShortcutItems,
        ...systemItems.filter((s) => s.previewKind === 'evidence_blob'),
      ];
      for (const item of toSave) {
        if (existingNames.has(item.name)) continue;
        const blob = await item.buildBlob();
        if (blob.size > MAX_ARCHIVE_FILE_BYTES) continue;
        const fileId = generateUniqueArchiveId('archivo');
        await saveLocalArchiveBlob(fileId, blob);
        const nowIso = new Date().toISOString();
        newRecords.push({
          id: fileId,
          ownerId: 'dispositivo',
          folderId: item.folderId,
          name: item.name.slice(0, 180),
          extension: inferFileExtension(item.name, blob.type || 'application/octet-stream'),
          mimeType: (blob.type || 'application/octet-stream').slice(0, 120),
          fileCategory: item.fileCategory,
          sizeBytes: blob.size,
          chunkCount: 1,
          tankTag: item.tankTag.slice(0, 20),
          otCode: (item.otCode ?? '').slice(0, 40),
          notes: item.description.slice(0, 600),
          sourceType: 'system_sync',
          uploadedByEmail: 'Sistema SGM',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          syncedToCloud: true,
        });
      }

      const nextFiles = newRecords.length > 0 ? [...newRecords, ...localFiles] : localFiles;
      if (newRecords.length > 0) {
        setLocalFiles(nextFiles);
        saveLocalArchiveFiles(nextFiles);
      }

      const nextStatus = await requestPersistentDeviceStorage(restored, nextFiles);
      setDeviceStatus(nextStatus);
      const nextMovs = recordArchiveMovement(
        'device_persist',
        'Registros del sistema SGM consolidados en dispositivo',
        newRecords.length > 0
          ? `${newRecords.length} documentos/evidencias SGM guardados permanentemente.`
          : 'Carpetas clave y registros verificados al día en el dispositivo.'
      );
      setMovements(nextMovs);
      showToast(
        newRecords.length > 0
          ? `${newRecords.length} registros SGM guardados permanentemente en este dispositivo.`
          : 'Carpetas clave y registros SGM ya están guardados y actualizados en este dispositivo.'
      );
    } catch (err) {
      setStorageErrorMsg(
        err instanceof Error ? err.message : 'Error consolidando registros SGM en el dispositivo.'
      );
    } finally {
      setSyncingSystemPack(false);
    }
  };

  const handleRestoreKeyFolders = async () => {
    const restored = restoreAllSystemFoldersLocally();
    setLocalFolders(restored);
    const nextMovs = recordArchiveMovement(
      'folders_restore',
      'Carpetas clave API 653 restauradas',
      `Se verificaron ${restored.length} carpetas en el dispositivo.`
    );
    setMovements(nextMovs);
    await refreshDeviceMetrics();
    showToast('Carpetas clave API 653 y del sistema SGM restauradas en el dispositivo.');
  };

  const closePreviewModal = () => {
    if (previewState?.url && previewState.url.startsWith('blob:')) {
      URL.revokeObjectURL(previewState.url);
    }
    setPreviewState(null);
  };

  // Folder groups in Tree
  const treeGroups = useMemo<
    { key: ArchiveCategory; label: string; items: ArchiveFolderRecord[] }[]
  >(() => {
    const groups: { key: ArchiveCategory; label: string; items: ArchiveFolderRecord[] }[] = [
      {
        key: 'normativa_api',
        label: 'normativa_api',
        items: folders.filter((f) => f.category === 'normativa_api'),
      },
      {
        key: 'registros',
        label: 'registros',
        items: folders.filter((f) => f.category === 'registros'),
      },
      {
        key: 'sistema_sgm',
        label: 'sistema_sgm',
        items: folders.filter((f) => f.category === 'sistema_sgm'),
      },
      {
        key: 'personalizado',
        label: 'carpetas_personalizadas',
        items: folders.filter((f) => f.category === 'personalizado'),
      },
    ];
    return groups.filter((g) => g.items.length > 0);
  }, [folders]);

  const activeFolderStoredFiles = activeFolder ? filesByFolderId[activeFolder.id] ?? [] : [];
  const activeFolderSystemItems = activeFolder
    ? systemItemsByFolderId[activeFolder.id] ?? []
    : [];

  return (
    <div className="min-w-0 space-y-4 rounded-2xl border border-slate-800 bg-[#070d19] p-3.5 text-slate-100 shadow-2xl sm:p-6">
      {/* Hidden Portable Backup Input */}
      <input
        ref={backupInputRef}
        type="file"
        accept=".sgm,.sgm-respaldo,.json"
        onChange={(e) => void handleImportPortableBackup(e)}
        className="hidden"
      />

      {/* Top Header */}
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-sky-500/35 bg-sky-950/50 text-sky-400 shadow-inner">
            <Database className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Registro <span className="text-sky-400">API 653</span>
            </h2>
            <p className="text-xs text-slate-400 sm:text-sm">
              Organización normativa y trazabilidad · Guardado permanente en dispositivo móvil
            </p>
          </div>
        </div>

        {/* Action Buttons: Guardar archivos | Nueva carpeta (Sin Conectar Google) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openUploadForFolder()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-sky-500/60 hover:bg-slate-800 sm:text-sm"
          >
            <Upload className="h-4 w-4 text-sky-400" />
            <span>Guardar archivos</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateFolderModal()}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition-colors hover:bg-sky-400 sm:text-sm"
          >
            <FolderPlus className="h-4 w-4" />
            <span>Nueva carpeta</span>
          </button>
        </div>
      </div>

      {/* Mobile Device Persistent Storage Prompt / Active Status Card */}
      {!deviceStatus.confirmed ? (
        <div className="rounded-2xl border border-sky-500/35 bg-gradient-to-br from-[#0b172c] to-[#081224] p-4 shadow-lg">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
            <div className="space-y-1">
              <p className="text-xs leading-relaxed text-slate-200 sm:text-sm">
                <strong className="text-white">Guardar en el dispositivo móvil:</strong> Activa la memoria permanente en este teléfono o tablet para almacenar archivos PDF, imágenes, vídeos, Word, Excel, Microsoft Office, Microsoft Project y AutoCAD, abrirlos con los programas nativos del dispositivo y conservar cada movimiento o actualización de forma segura.
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                <span>
                  {storedFiles.length} {storedFiles.length === 1 ? 'archivo guardado' : 'archivos guardados'} en dispositivo
                </span>
                {movements.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDeviceModalOpen(true)}
                    className="font-semibold text-sky-400 hover:underline"
                  >
                    Ver {movements.length} movimientos y respaldos
                  </button>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleActivateDevicePersistence(false)}
            disabled={requestingPersist}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-60"
          >
            {requestingPersist ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Smartphone className="h-4 w-4" />
            )}
            <span>
              {requestingPersist
                ? 'Activando memoria permanente...'
                : 'Guardar en dispositivo móvil'}
            </span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-emerald-100">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-white">
                  Guardado permanente activo en el dispositivo móvil
                </span>
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  {deviceStatus.persistentGranted ? 'Memoria protegida' : 'IndexedDB + Local'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-emerald-200/80">
                <span>
                  {movements.length} {movements.length === 1 ? 'movimiento' : 'movimientos'} registrados
                </span>
                {deviceStatus.usageBytes !== null && (
                  <span>· Uso: {formatArchiveBytes(deviceStatus.usageBytes)}</span>
                )}
                {deviceStatus.lastSavedIso && (
                  <span className="font-mono">
                    · Último guardado: {new Date(deviceStatus.lastSavedIso).toLocaleTimeString('es-VE')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDeviceModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              <History className="h-3.5 w-3.5" />
              <span>Movimientos y Respaldo</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportZip()}
              disabled={isExportingZip}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-60"
            >
              {isExportingZip ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileArchive className="h-3.5 w-3.5" />
              )}
              <span>Respaldo .ZIP</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAllSystemRecordsToDevice()}
              disabled={syncingSystemPack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-sky-300 disabled:opacity-60"
            >
              {syncingSystemPack ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Guardar registros SGM</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRestoreKeyFolders()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restaurar carpetas clave</span>
            </button>
          </div>
        </div>
      )}

      {storageErrorMsg && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{storageErrorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setStorageErrorMsg(null)}
            className="text-rose-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {actionToast && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3.5 py-2 text-xs font-semibold text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {actionToast}
          </span>
          <button type="button" onClick={() => setActionToast(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar carpetas o archivos por nombre, OT, tanque o extensión..."
          className="w-full rounded-xl border border-slate-700/80 bg-[#0b1324] py-2.5 pl-10 pr-10 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none sm:text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Limpiar búsqueda"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Category Filter Tabs + View Switcher + Live Counter */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1324] p-1">
          {(
            [
              { id: 'registros', label: 'Registros' },
              { id: 'normativa_api', label: 'Normativa API' },
              { id: 'sistema_sgm', label: 'Sistema SGM' },
              { id: 'todas', label: 'Todas las carpetas' },
            ] as { id: FilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilterTab(tab.id);
                setSelectedFolderId(null);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterTab === tab.id
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1324] p-1">
            <button
              type="button"
              onClick={() => setViewMode('tarjetas')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'tarjetas'
                  ? 'border border-sky-500/50 bg-sky-950/60 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Tarjetas</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('lista')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'lista'
                  ? 'border border-sky-500/50 bg-sky-950/60 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista Detallada</span>
            </button>
          </div>

          <div className="font-mono text-xs font-medium text-slate-400 tabular-nums">
            {folders.length} carpetas • {totalFilesCount} archivos • {formatArchiveBytes(totalStoredSizeBytes)}
          </div>
        </div>
      </div>

      {/* macOS-Style Dark EXPLORADOR Window (Matches Screenshot 1 & 2) */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#080f1e] shadow-xl">
        {/* Window Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-800/90 bg-[#0b1426] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </div>
          <div className="font-mono text-[11px] font-bold tracking-[0.2em] text-slate-400">
            EXPLORADOR
          </div>
          <button
            type="button"
            onClick={() => openCreateFolderModal()}
            className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-400 hover:bg-sky-500/20"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Nueva</span>
          </button>
        </div>

        {/* Window Split Body: Left Icon Rail + Explorer Tree */}
        <div className="flex min-w-0">
          {/* Left Icon Rail */}
          <div className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-slate-800/80 bg-[#070d1a] py-3">
            <button
              type="button"
              onClick={() => setRailMode('explorador')}
              title="Árbol del Explorador SGM_API653"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                railMode === 'explorador'
                  ? 'border-sky-500/60 bg-sky-950/60 text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-200'
              }`}
            >
              <FileText className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRailMode('buscar');
                searchInputRef.current?.focus();
              }}
              title="Buscar en todo el archivador"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                railMode === 'buscar'
                  ? 'border-sky-500/60 bg-sky-950/60 text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-200'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRailMode('carpetas');
                setFilterTab('todas');
                setSelectedFolderId(null);
              }}
              title="Ver todas las carpetas clave del sistema"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                railMode === 'carpetas'
                  ? 'border-sky-500/60 bg-sky-950/60 text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-200'
              }`}
            >
              <Folder className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRailMode('dispositivo');
                setDeviceModalOpen(true);
              }}
              title="Almacenamiento móvil, respaldos y movimientos"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                railMode === 'dispositivo'
                  ? 'border-sky-500/60 bg-sky-950/60 text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-200'
              }`}
            >
              <HardDrive className="h-4 w-4" />
            </button>
          </div>

          {/* Tree Content */}
          <div className="min-w-0 flex-1 p-3 sm:p-4">
            {/* Root Node: SGM_API653 */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setRootExpanded((prev) => !prev);
                  setSelectedFolderId(null);
                }}
                className="flex items-center gap-1.5 font-mono text-xs font-bold tracking-wider text-white hover:text-sky-300 sm:text-sm"
              >
                {rootExpanded ? (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                )}
                <span>SGM_API653</span>
              </button>

              <button
                type="button"
                onClick={() => openUploadForFolder()}
                title="Guardar archivo en SGM_API653"
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-400"
              >
                <Upload className="h-4 w-4" />
              </button>
            </div>

            {rootExpanded && (
              <div className="mt-2 space-y-1 pl-3 sm:pl-4">
                {treeGroups.map((group) => {
                  const isExpanded = expandedGroups[group.key] ?? true;
                  return (
                    <div key={group.key}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [group.key]: !isExpanded,
                          }))
                        }
                        className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 font-mono text-xs text-slate-300 hover:bg-slate-800/60"
                      >
                        <span className="flex items-center gap-2">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                          )}
                          <span>{group.label}</span>
                        </span>
                        <span className="text-slate-500">{group.items.length}</span>
                      </button>

                      {isExpanded && (
                        <div className="mt-0.5 space-y-0.5 pl-4">
                          {group.items.map((folder) => {
                            const style = getFolderColorStyle(folder.color);
                            const count =
                              (filesByFolderId[folder.id]?.length ?? 0) +
                              (systemItemsByFolderId[folder.id]?.length ?? 0);
                            const isSelected = selectedFolderId === folder.id;
                            return (
                              <button
                                key={folder.id}
                                type="button"
                                onClick={() => setSelectedFolderId(folder.id)}
                                className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 font-mono text-xs transition-colors ${
                                  isSelected
                                    ? 'bg-sky-950/70 text-white ring-1 ring-sky-500/40'
                                    : 'text-slate-300 hover:bg-slate-800/50 hover:text-white'
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  <ChevronRight className="h-3 w-3 shrink-0 text-slate-600" />
                                  <Folder className={`h-4 w-4 shrink-0 fill-current ${style.icon}`} />
                                  <span className="truncate">{folder.name}</span>
                                </span>
                                <span className="ml-2 shrink-0 text-slate-500 tabular-nums">
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Root Quick-Access System Files (Matches Screenshot 1) */}
                <div className="mt-3 space-y-1 border-t border-slate-800/80 pt-3">
                  {rootShortcutItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handlePreviewSystemItem(item)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left font-mono text-xs text-slate-200 transition-colors hover:bg-slate-800/60"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`inline-flex w-11 shrink-0 items-center justify-center rounded border px-1.5 py-0.5 text-[10px] font-bold ${getExtensionBadgeStyle(
                            item.extension,
                            item.fileCategory
                          )}`}
                        >
                          {item.extension}
                        </span>
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-500">
                        {item.sizeLabel}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Search Results across all files when user types a search query */}
      {searchQuery.trim() && (searchMatchingFiles.length > 0 || searchMatchingSystemItems.length > 0) && (
        <div className="space-y-2 rounded-2xl border border-sky-500/30 bg-[#0b1324] p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Resultados de búsqueda en archivos ({searchMatchingFiles.length + searchMatchingSystemItems.length})
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {searchMatchingFiles.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => void handlePreviewStoredFile(f)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  {renderCategoryIcon(f.fileCategory)}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{f.name}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {f.extension} · {formatArchiveBytes(f.sizeBytes)} · {f.tankTag}
                    </div>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenStoredFileNative(f)}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-emerald-300"
                    title={`Elegir app nativa (${getNativeAppHint(f.name, f.fileCategory)})`}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadStoredFile(f)}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                    title="Descargar"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {searchMatchingSystemItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => void handlePreviewSystemItem(item)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  {renderCategoryIcon(item.fileCategory)}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{item.name}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {item.sourceLabel} · {item.tankTag}
                    </div>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenSystemItemNative(item)}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-emerald-300"
                    title={`Elegir app nativa (${getNativeAppHint(item.name, item.fileCategory)})`}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadSystemItem(item)}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                    title="Descargar"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selected Folder View OR Folder Cards / Detailed List (Matches Screenshot 3) */}
      {activeFolder ? (
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-[#0a1120] p-4">
          {/* Folder Header Bar */}
          <div className="flex flex-col gap-3 border-b border-slate-800 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedFolderId(null)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/60 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Carpetas</span>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <FolderOpen
                    className={`h-5 w-5 shrink-0 ${getFolderColorStyle(activeFolder.color).icon}`}
                  />
                  <h3 className="truncate font-mono text-sm font-bold text-white sm:text-base">
                    {activeFolder.name}
                  </h3>
                </div>
                <p className="truncate text-xs text-slate-400">{activeFolder.description}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openUploadForFolder(activeFolder.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Subir aquí</span>
              </button>
              <button
                type="button"
                onClick={() => openEditFolderModal(activeFolder)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/50"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar nombre</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setDeleteConfirmModal({
                    kind: 'folder',
                    folder: activeFolder,
                    childCount: activeFolderStoredFiles.length,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-950/30 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-900/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Eliminar</span>
              </button>
            </div>
          </div>

          {/* Stored User/Cloud Files inside Folder */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Archivos guardados en esta carpeta ({activeFolderStoredFiles.length})
              </h4>
            </div>

            {activeFolderStoredFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-950/50 px-4 py-7 text-center">
                <Upload className="h-6 w-6 text-slate-500" />
                <p className="text-xs text-slate-400">
                  No hay archivos cargados aún en <strong>{activeFolder.name}</strong>. Sube archivos PDF, imágenes, vídeos, Word, Excel, Microsoft Office, Microsoft Project (.mpp) o AutoCAD (.dwg/.dxf) aquí.
                </p>
                <button
                  type="button"
                  onClick={() => openUploadForFolder(activeFolder.id)}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Agregar archivos o fotos</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {activeFolderStoredFiles.map((file) => (
                  <div
                    key={file.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-slate-800 bg-[#0e172a] p-3 transition-colors hover:border-slate-700 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => void handlePreviewStoredFile(file)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900">
                        {renderCategoryIcon(file.fileCategory)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-xs font-bold text-white sm:text-sm">
                            {file.name}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getExtensionBadgeStyle(
                              file.extension,
                              file.fileCategory
                            )}`}
                          >
                            {file.extension}
                          </span>
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            Guardado en dispositivo
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                          <span className="font-mono">{formatArchiveBytes(file.sizeBytes)}</span>
                          <span>·</span>
                          <span>{file.tankTag}</span>
                          {file.otCode && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-sky-400">{file.otCode}</span>
                            </>
                          )}
                          <span>·</span>
                          <span>{new Date(file.updatedAtIso).toLocaleDateString('es-VE')}</span>
                        </div>
                        {file.notes && (
                          <p className="mt-1 truncate text-[11px] text-slate-500">{file.notes}</p>
                        )}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePreviewStoredFile(file)}
                        title="Ver / Reproducir"
                        className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:border-sky-500/50 hover:text-sky-300"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenStoredFileNative(file)}
                        title={`Elegir aplicación nativa para .${file.extension} (${getNativeAppHint(file.name, file.fileCategory)})`}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Abrir con...</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadStoredFile(file)}
                        title="Descargar archivo"
                        className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:border-sky-500/50 hover:text-sky-300"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditFile(file)}
                        title="Renombrar / Editar / Mover"
                        className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:border-amber-500/50 hover:text-amber-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmModal({ kind: 'file', file })}
                        title="Eliminar permanentemente"
                        className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:border-rose-500/50 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live System-Generated Items Linked to this Folder */}
          {activeFolderSystemItems.length > 0 && (
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Documentos y audiovisuales generados por el sistema SGM ({activeFolderSystemItems.length})
              </h4>
              <div className="space-y-2">
                {activeFolderSystemItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-slate-800/90 bg-[#0b1528] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => void handlePreviewSystemItem(item)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-950/40">
                        {renderCategoryIcon(item.fileCategory)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-xs font-bold text-white sm:text-sm">
                            {item.name}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getExtensionBadgeStyle(
                              item.extension,
                              item.fileCategory
                            )}`}
                          >
                            {item.extension}
                          </span>
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                            {item.sourceLabel}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {item.sizeLabel} · {item.tankTag}
                          {item.otCode ? ` · ${item.otCode}` : ''}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {item.description}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePreviewSystemItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-sky-300"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Ver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenSystemItemNative(item)}
                        title={`Elegir aplicación nativa para .${item.extension} (${getNativeAppHint(item.name, item.fileCategory)})`}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Abrir con...</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadSystemItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-sky-300"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Descargar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveSystemItemToDevice(item)}
                        disabled={backingUpEvidenceId === item.id}
                        title="Guardar copia permanente en el dispositivo móvil"
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-60"
                      >
                        {backingUpEvidenceId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <HardDrive className="h-3.5 w-3.5" />
                        )}
                        <span className="hidden sm:inline">Guardar</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : viewMode === 'tarjetas' ? (
        /* Folder Cards List (Matches Screenshot 3!) */
        <div className="space-y-3">
          {filteredFolders.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0b1324] px-6 py-10 text-center text-xs text-slate-400">
              No se encontraron carpetas para el filtro actual. Puedes crear una nueva carpeta o restaurar las carpetas clave del sistema.
            </div>
          ) : (
            filteredFolders.map((folder) => {
              const style = getFolderColorStyle(folder.color);
              const storedCount = filesByFolderId[folder.id]?.length ?? 0;
              const sysCount = systemItemsByFolderId[folder.id]?.length ?? 0;
              const totalCount = storedCount + sysCount;
              return (
                <div
                  key={folder.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#0b1324] px-4 py-3.5 transition-colors hover:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId(folder.id)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                      <Folder className={`h-10 w-10 fill-current ${style.icon}`} />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-[#0b1324] bg-slate-900 ${style.icon}`}
                      >
                        {folder.category === 'normativa_api' ? (
                          <BookOpen className="h-2.5 w-2.5" />
                        ) : folder.category === 'sistema_sgm' ? (
                          <ShieldCheck className="h-2.5 w-2.5" />
                        ) : (
                          <Wrench className="h-2.5 w-2.5" />
                        )}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="truncate font-mono text-sm font-bold text-white">
                          {folder.name}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-slate-400 tabular-nums">
                          {totalCount} {totalCount === 1 ? 'archivo' : 'archivos'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {folder.description || 'Carpeta de almacenamiento SGM API 653'}
                      </p>
                    </div>
                  </button>

                  {/* 4 Action Buttons matching Screenshot 3: Upload, Open, Rename/Edit, Delete */}
                  <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => openUploadForFolder(folder.id)}
                      title={`Subir archivo a ${folder.name}`}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${style.uploadBtn}`}
                    >
                      <Upload className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedFolderId(folder.id)}
                      title={`Abrir carpeta ${folder.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                    >
                      <FolderOpen className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditFolderModal(folder)}
                      title={`Editar nombre de ${folder.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-sky-300"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteConfirmModal({
                          kind: 'folder',
                          folder,
                          childCount: storedCount,
                        })
                      }
                      title={`Eliminar carpeta ${folder.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-950/60 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Detailed Table Mode (Lista Detallada) */
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#0b1324]">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#0e172a] font-mono text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Carpeta / Archivo</th>
                <th className="px-3 py-3">Categoría</th>
                <th className="px-3 py-3">Guardados</th>
                <th className="px-3 py-3">Sistema SGM</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredFolders.map((folder) => {
                const style = getFolderColorStyle(folder.color);
                const storedCount = filesByFolderId[folder.id]?.length ?? 0;
                const sysCount = systemItemsByFolderId[folder.id]?.length ?? 0;
                return (
                  <tr key={folder.id} className="hover:bg-slate-900/60">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedFolderId(folder.id)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <Folder className={`h-5 w-5 shrink-0 fill-current ${style.icon}`} />
                        <div>
                          <div className="font-mono font-bold text-white hover:text-sky-300">
                            {folder.name}
                          </div>
                          <div className="max-w-xs truncate text-[11px] text-slate-400">
                            {folder.description}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-300">
                      {folder.category}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-200 tabular-nums">
                      {storedCount}
                    </td>
                    <td className="px-3 py-3 font-mono text-sky-300 tabular-nums">
                      {sysCount}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openUploadForFolder(folder.id)}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-sky-400 hover:border-sky-500/50"
                          title="Subir archivo"
                        >
                          <Upload className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedFolderId(folder.id)}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
                          title="Abrir carpeta"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditFolderModal(folder)}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-sky-300"
                          title="Editar nombre"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirmModal({
                              kind: 'folder',
                              folder,
                              childCount: storedCount,
                            })
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-rose-400"
                          title="Eliminar carpeta"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Folder Modal */}
      {folderModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => !folderSaving && setFolderModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0b1324] p-5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <FolderPlus className="h-5 w-5 text-sky-400" />
                <h3 className="text-sm font-bold text-white sm:text-base">
                  {folderModal.mode === 'create' ? 'Crear Nueva Carpeta' : 'Editar Nombre y Detalles'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !folderSaving && setFolderModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Nombre de la carpeta *
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  placeholder="Ej: 09_planos_as_built_T2303"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Descripción / Alcance técnico
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={folderDescInput}
                  onChange={(e) => setFolderDescInput(e.target.value)}
                  placeholder="Planos, registros fotográficos, memorias de cálculo o vídeos..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Sección</label>
                  <select
                    value={folderCategoryInput}
                    onChange={(e) => setFolderCategoryInput(e.target.value as ArchiveCategory)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="registros">Registros API 653</option>
                    <option value="normativa_api">Normativa API</option>
                    <option value="sistema_sgm">Sistema SGM</option>
                    <option value="personalizado">Personalizada</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Color de carpeta</label>
                  <select
                    value={folderColorInput}
                    onChange={(e) => setFolderColorInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="blue">Azul</option>
                    <option value="sky">Celeste</option>
                    <option value="amber">Ámbar</option>
                    <option value="violet">Violeta</option>
                    <option value="rose">Rojo / Coral</option>
                    <option value="emerald">Esmeralda</option>
                    <option value="teal">Turquesa</option>
                    <option value="lime">Lima</option>
                    <option value="indigo">Índigo</option>
                    <option value="fuchsia">Fucsia</option>
                    <option value="orange">Naranja</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-800 pt-3.5">
              <button
                type="button"
                onClick={() => setFolderModal(null)}
                disabled={folderSaving}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitFolderModal()}
                disabled={folderSaving || !folderNameInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {folderSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>{folderModal.mode === 'create' ? 'Crear carpeta' : 'Guardar cambios'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Files / Camera Modal */}
      {uploadModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => !isUploading && setUploadModalOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1324] text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Upload className="h-5 w-5 text-sky-400" />
                <div>
                  <h3 className="text-sm font-bold text-white sm:text-base">
                    Guardar Archivos en Archivador Global
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    PDF, imágenes, vídeos, Word, Excel, Microsoft Office, Microsoft Project y AutoCAD (máx. {formatArchiveBytes(MAX_ARCHIVE_FILE_BYTES)}/archivo)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isUploading && setUploadModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Carpeta de destino *
                </label>
                <select
                  value={uploadTargetFolderId}
                  onChange={(e) => setUploadTargetFolderId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} — {f.description.slice(0, 48)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Tanque asociado</label>
                  <select
                    value={uploadTankTag}
                    onChange={(e) => setUploadTankTag(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="General">General (Todos)</option>
                    {INSTITUTIONAL_META.tanques.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-300">
                    Código OT (Opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={uploadOtCode}
                    onChange={(e) => setUploadOtCode(e.target.value)}
                    placeholder="Ej: OT-23-01-P06"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Notas técnicas / Descripción
                </label>
                <input
                  type="text"
                  maxLength={600}
                  value={uploadNotes}
                  onChange={(e) => setUploadNotes(e.target.value)}
                  placeholder="Descripción breve del documento, plano o evidencia..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                />
              </div>

              {/* Hidden file inputs */}
              <input
                ref={filePickerRef}
                type="file"
                multiple
                accept={ARCHIVE_FILE_ACCEPT}
                onChange={handleSelectedInputFiles}
                className="hidden"
              />
              <input
                ref={cameraPhotoRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleSelectedInputFiles}
                className="hidden"
              />
              <input
                ref={cameraVideoRef}
                type="file"
                accept="video/*"
                capture="environment"
                onChange={handleSelectedInputFiles}
                className="hidden"
              />

              {/* Supported Formats & Native App Compatibility Matrix */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-300">
                  <span>Formatos admitidos (compatibles con programas nativos):</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {SUPPORTED_ARCHIVE_FORMATS.map((fmt) => (
                    <div
                      key={fmt.id}
                      className="rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1.5"
                      title={fmt.nativeAppLabel}
                    >
                      <div className="truncate text-[11px] font-bold text-sky-300">{fmt.label}</div>
                      <div className="truncate font-mono text-[9px] text-slate-400">
                        {fmt.extensionsLabel}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Multi-source Capture & File Selection Buttons */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => filePickerRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-sky-500/50 bg-sky-950/30 p-3 text-sky-300 transition-colors hover:bg-sky-950/60"
                >
                  <Upload className="h-5 w-5" />
                  <span className="font-bold">Elegir Archivos</span>
                  <span className="text-[10px] text-slate-400">
                    PDF, Office, Project, AutoCAD, Fotos...
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraPhotoRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3 text-emerald-300 transition-colors hover:bg-emerald-950/50"
                >
                  <Camera className="h-5 w-5" />
                  <span className="font-bold">Tomar Foto</span>
                  <span className="text-[10px] text-slate-400">Cámara del dispositivo</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraVideoRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-fuchsia-500/40 bg-fuchsia-950/25 p-3 text-fuchsia-300 transition-colors hover:bg-fuchsia-950/50"
                >
                  <Film className="h-5 w-5" />
                  <span className="font-bold">Grabar Vídeo</span>
                  <span className="text-[10px] text-slate-400">Inspección audiovisual</span>
                </button>
              </div>

              {uploadError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                  {uploadError}
                </div>
              )}

              {uploadPendingFiles.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                  <div className="font-semibold text-slate-300">
                    Archivos listos para guardar ({uploadPendingFiles.length}):
                  </div>
                  {uploadPendingFiles.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-white">{f.name}</div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {inferFileExtension(f.name, f.type)} · {formatArchiveBytes(f.size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isUploading}
                        onClick={() =>
                          setUploadPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-slate-400 hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {isUploading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between font-mono text-[11px] text-sky-300">
                    <span>Guardando en el dispositivo móvil...</span>
                    <span>{uploadProgressPct}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-sky-500 transition-all"
                      style={{ width: `${uploadProgressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                disabled={isUploading}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleUploadSubmit()}
                disabled={isUploading || uploadPendingFiles.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {isUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Guardar en Dispositivo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Rename / Move File Modal */}
      {editFileModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => !editFileSaving && setEditFileModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0b1324] p-5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Editar o Mover Archivo</h3>
              </div>
              <button
                type="button"
                onClick={() => !editFileSaving && setEditFileModal(null)}
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Nombre del archivo *
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={editFileName}
                  onChange={(e) => setEditFileName(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">Carpeta</label>
                <select
                  value={editFileFolderId}
                  onChange={(e) => setEditFileFolderId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Tanque</label>
                  <select
                    value={editFileTank}
                    onChange={(e) => setEditFileTank(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="General">General</option>
                    {INSTITUTIONAL_META.tanques.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Código OT</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={editFileOt}
                    onChange={(e) => setEditFileOt(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">Notas</label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={editFileNotes}
                  onChange={(e) => setEditFileNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => setEditFileModal(null)}
                disabled={editFileSaving}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEditFile()}
                disabled={editFileSaving || !editFileName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {editFileSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Guardar cambios</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (No window.confirm) */}
      {deleteConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => !isDeleting && setDeleteConfirmModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#0b1324] p-5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  {deleteConfirmModal.kind === 'folder'
                    ? `¿Eliminar carpeta "${deleteConfirmModal.folder.name}"?`
                    : `¿Eliminar archivo "${deleteConfirmModal.file.name}"?`}
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  {deleteConfirmModal.kind === 'folder'
                    ? deleteConfirmModal.childCount > 0
                      ? `Esta acción borrará permanentemente la carpeta y sus ${deleteConfirmModal.childCount} archivos guardados en este dispositivo.`
                      : 'La carpeta se eliminará permanentemente del dispositivo. Si es una carpeta clave del sistema podrás restaurarla cuando quieras.'
                    : 'El archivo y sus datos guardados se borrarán permanentemente de este dispositivo.'}
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmModal(null)}
                disabled={isDeleting}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {isDeleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>Eliminar permanentemente</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rich File Preview Modal */}
      {previewState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-xs sm:p-5"
          onClick={closePreviewModal}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1324] text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getExtensionBadgeStyle(
                      previewState.extension,
                      previewState.category
                    )}`}
                  >
                    {previewState.extension}
                  </span>
                  <h3 className="truncate text-sm font-bold text-white">{previewState.title}</h3>
                </div>
                <p className="truncate text-[11px] text-slate-400">{previewState.subtitle}</p>
              </div>

              <div className="flex flex-wrap shrink-0 items-center gap-2">
                {previewState.blob && previewAppProfile && (
                  <>
                    <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-slate-900/90 px-2 py-1">
                      <span className="hidden font-mono text-[10px] font-bold text-emerald-300 sm:inline">
                        .{previewAppProfile.extension}
                      </span>
                      <select
                        aria-label="Seleccionar aplicación nativa del dispositivo"
                        value={previewSelectedAppId}
                        onChange={(e) => setPreviewSelectedAppId(e.target.value)}
                        className="max-w-[180px] rounded bg-slate-900 text-xs font-semibold text-slate-100 focus:outline-none"
                      >
                        {previewAppProfile.apps.map((app) => (
                          <option key={app.id} value={app.id}>
                            {app.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleOpenPreviewBlobNative()}
                        className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Abrir</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!previewState.blob) return;
                        const url = URL.createObjectURL(previewState.blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = previewState.title;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Descargar</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={closePreviewModal}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[#070d19] p-4">
              {previewState.loading ? (
                <div className="flex h-64 flex-col items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
                  <span>Cargando vista previa...</span>
                </div>
              ) : previewState.error ? (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
                  {previewState.error}
                </div>
              ) : previewState.textContent !== null ? (
                <pre className="max-h-[68vh] overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
                  {previewState.textContent}
                </pre>
              ) : (previewState.category === 'image' ||
                  previewState.mimeType.startsWith('image/')) &&
                previewState.url ? (
                <div className="flex justify-center">
                  <img
                    src={previewState.url}
                    alt={previewState.title}
                    className="max-h-[70vh] rounded-xl border border-slate-800 object-contain"
                  />
                </div>
              ) : previewState.category === 'video' && previewState.url ? (
                <div className="flex justify-center">
                  <video
                    src={previewState.url}
                    controls
                    playsInline
                    className="max-h-[70vh] w-full rounded-xl border border-slate-800 bg-black"
                  />
                </div>
              ) : previewState.extension === 'PDF' && previewState.url ? (
                <div className="space-y-2">
                  <iframe
                    src={previewState.url}
                    title={previewState.title}
                    className="h-[66vh] w-full rounded-xl border border-slate-800 bg-white"
                  />
                  <div className="flex justify-end">
                    <a
                      href={previewState.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Abrir PDF en pestaña nativa</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-[16rem] flex-col items-center justify-center gap-4 px-4 py-6 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-700 bg-slate-900">
                    {renderCategoryIcon(previewState.category)}
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-white">{previewState.title}</div>
                    {previewAppProfile && (
                      <div className="text-xs font-semibold text-emerald-300">
                        Extensión detectada: .{previewAppProfile.extension} · {previewAppProfile.categoryLabel}
                      </div>
                    )}
                  </div>
                  <p className="max-w-md text-xs leading-relaxed text-slate-400">
                    Este archivo ({previewState.extension}) está guardado íntegro en tu dispositivo. Elige debajo con qué aplicación nativa deseas abrirlo:
                  </p>
                  {previewState.blob && previewAppProfile && (
                    <div className="w-full max-w-md space-y-3 rounded-xl border border-slate-800 bg-slate-900/75 p-4 text-left">
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-300">
                          Aplicación del dispositivo para archivos .{previewAppProfile.extension}
                        </label>
                        <select
                          aria-label="Elegir aplicación nativa del dispositivo"
                          value={previewSelectedAppId}
                          onChange={(e) => setPreviewSelectedAppId(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white focus:border-emerald-500 focus:outline-none"
                        >
                          {previewAppProfile.apps.map((app) => (
                            <option key={app.id} value={app.id}>
                              {app.label} ({app.platformHint})
                            </option>
                          ))}
                        </select>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
                        <input
                          type="checkbox"
                          checked={previewRememberApp}
                          onChange={(e) => setPreviewRememberApp(e.target.checked)}
                          className="rounded border-slate-600 bg-slate-950"
                        />
                        <span>Recordar esta aplicación para archivos .{previewAppProfile.extension}</span>
                      </label>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleOpenPreviewBlobNative()}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                        >
                          <ExternalLink className="h-4 w-4" />
                          <span>
                            Abrir con{' '}
                            {previewAppProfile.apps.find((a) => a.id === previewSelectedAppId)
                              ?.label ?? 'aplicación seleccionada'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!previewState.blob) return;
                            triggerBlobDownload(previewState.blob, previewState.title);
                          }}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-sky-300"
                        >
                          <Download className="h-4 w-4" />
                          <span>Descargar</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Native Device Application Chooser Modal (Extension-Aware) */}
      {nativeAppPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-xs sm:p-5"
          onClick={() => !nativeLaunchLoading && setNativeAppPicker(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1324] text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getExtensionBadgeStyle(
                      nativeAppPicker.profile.extension,
                      nativeAppPicker.category
                    )}`}
                  >
                    .{nativeAppPicker.profile.extension}
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-300">
                    {nativeAppPicker.profile.categoryLabel}
                  </span>
                </div>
                <h3 className="mt-1 truncate text-sm font-bold text-white">
                  {nativeAppPicker.fileName}
                </h3>
                {nativeAppPicker.sizeLabel && (
                  <p className="text-[11px] text-slate-400">
                    Tamaño: {nativeAppPicker.sizeLabel} · Elige la aplicación nativa del dispositivo
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={nativeLaunchLoading}
                onClick={() => setNativeAppPicker(null)}
                className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Direct Select Dropdown */}
              <div>
                <label
                  htmlFor="native-app-select"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400"
                >
                  Selector rápido de aplicación (.{nativeAppPicker.profile.extension})
                </label>
                <select
                  id="native-app-select"
                  value={nativeAppPicker.selectedAppId}
                  onChange={(e) =>
                    setNativeAppPicker((prev) =>
                      prev ? { ...prev, selectedAppId: e.target.value } : null
                    )
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-500 focus:outline-none"
                >
                  {nativeAppPicker.profile.apps.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.label} — {app.platformHint}
                    </option>
                  ))}
                </select>
              </div>

              {/* Detailed Compatible App Cards */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Aplicaciones compatibles detectadas ({nativeAppPicker.profile.apps.length})
                </div>
                <div className="space-y-2">
                  {nativeAppPicker.profile.apps.map((app) => {
                    const isSelected = nativeAppPicker.selectedAppId === app.id;
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() =>
                          setNativeAppPicker((prev) =>
                            prev ? { ...prev, selectedAppId: app.id } : null
                          )
                        }
                        className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                          isSelected
                            ? 'border-emerald-500/70 bg-emerald-500/10'
                            : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-white">{app.label}</span>
                            {app.recommended && (
                              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                                Recomendada
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {app.description}
                          </div>
                          <div className="mt-1 font-mono text-[10px] text-slate-500">
                            {app.platformHint}
                          </div>
                        </div>
                        <div
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            isSelected
                              ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                              : 'border-slate-600 bg-slate-950'
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={nativeAppPicker.rememberChoice}
                  onChange={(e) =>
                    setNativeAppPicker((prev) =>
                      prev ? { ...prev, rememberChoice: e.target.checked } : null
                    )
                  }
                  className="rounded border-slate-600 bg-slate-950"
                />
                <span>
                  Recordar mi elección por defecto para archivos{' '}
                  <strong className="font-mono text-emerald-300">
                    .{nativeAppPicker.profile.extension}
                  </strong>
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/70 px-5 py-3.5">
              {nativeAppPicker.onOpenPreview ? (
                <button
                  type="button"
                  disabled={nativeLaunchLoading}
                  onClick={() => {
                    const openPreview = nativeAppPicker.onOpenPreview;
                    setNativeAppPicker(null);
                    openPreview?.();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-sky-300"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Vista previa interna</span>
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={nativeLaunchLoading}
                  onClick={() => setNativeAppPicker(null)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={nativeLaunchLoading}
                  onClick={() => void handleConfirmNativeAppLaunch()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {nativeLaunchLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5" />
                  )}
                  <span>
                    Abrir con{' '}
                    {nativeAppPicker.profile.apps.find(
                      (a) => a.id === nativeAppPicker.selectedAppId
                    )?.label ?? 'App'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Device Persistent Storage, Backups & Movement Audit Modal */}
      {deviceModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-xs sm:p-5"
          onClick={() => setDeviceModalOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1324] text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white sm:text-base">
                    Guardado en Dispositivo Móvil y Movimientos
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Almacenamiento permanente (IndexedDB + memoria protegida) y respaldo portátil
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeviceModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {/* Storage Status Summary */}
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>
                      {deviceStatus.confirmed
                        ? 'Almacenamiento permanente confirmado en este dispositivo'
                        : 'Activa el guardado permanente en este dispositivo móvil'}
                    </span>
                  </div>
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                    {deviceStatus.persistentGranted
                      ? 'Memoria protegida por OS'
                      : 'Doble respaldo local'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
                    <div className="text-slate-400">Carpetas y archivos</div>
                    <div className="mt-0.5 font-mono font-bold text-white">
                      {folders.length} / {storedFiles.length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
                    <div className="text-slate-400">Espacio usado</div>
                    <div className="mt-0.5 font-mono font-bold text-sky-300">
                      {deviceStatus.usageBytes !== null
                        ? formatArchiveBytes(deviceStatus.usageBytes)
                        : formatArchiveBytes(
                            storedFiles.reduce((acc, f) => acc + f.sizeBytes, 0)
                          )}
                    </div>
                  </div>
                  <div className="col-span-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 sm:col-span-1">
                    <div className="text-slate-400">Última actualización</div>
                    <div className="mt-0.5 font-mono font-bold text-emerald-300">
                      {deviceStatus.lastSavedIso
                        ? new Date(deviceStatus.lastSavedIso).toLocaleTimeString('es-VE')
                        : 'Al día'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleActivateDevicePersistence(true)}
                  disabled={requestingPersist}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {requestingPersist ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Smartphone className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {deviceStatus.confirmed
                      ? 'Verificar y reforzar guardado permanente en dispositivo'
                      : 'Activar guardado permanente en dispositivo móvil'}
                  </span>
                </button>
              </div>

              {/* Portable Device Export / Import Controls */}
              <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-4 space-y-3">
                <div className="font-bold text-sky-300">
                  Guardar copia física en el teléfono / Descargas o restaurar
                </div>
                <p className="text-[11px] leading-relaxed text-slate-300">
                  Además del guardado automático permanente dentro del dispositivo, puedes descargar todas las carpetas y archivos en un paquete <span className="font-mono text-white">.ZIP</span> o una copia portátil para transferirla entre teléfonos.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportZip()}
                    disabled={isExportingZip}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
                  >
                    {isExportingZip ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileArchive className="h-3.5 w-3.5" />
                    )}
                    <span>Descargar todo en .ZIP</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportPortableBackup()}
                    disabled={isExportingBackup}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-sky-500/50 disabled:opacity-60"
                  >
                    {isExportingBackup ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>Copia portátil (.sgm)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    disabled={isImportingBackup}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/50 disabled:opacity-60"
                  >
                    {isImportingBackup ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>Restaurar copia</span>
                  </button>
                  {isDeviceDirectoryPickerSupported() && (
                    <button
                      type="button"
                      onClick={() => void handleSaveToNativeFolder()}
                      disabled={isSavingToFolderPicker}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-60"
                    >
                      {isSavingToFolderPicker ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderInput className="h-3.5 w-3.5" />
                      )}
                      <span>Guardar en carpeta del dispositivo</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Movement Audit Log */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <History className="h-4 w-4 text-sky-400" />
                    <span>Historial de movimientos y actualizaciones ({movements.length})</span>
                  </div>
                </div>

                {movements.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center text-[11px] text-slate-400">
                    Aún no se registran movimientos. Cada archivo guardado, renombrado, movido entre carpetas o carpeta editada aparecerá aquí de forma permanente.
                  </div>
                ) : (
                  <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                    {movements.slice(0, 60).map((mov) => (
                      <div
                        key={mov.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{mov.title}</span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">
                            {new Date(mov.timestampIso).toLocaleString('es-VE', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">{mov.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
