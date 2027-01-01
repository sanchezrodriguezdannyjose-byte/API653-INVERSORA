import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  Mail,
  Maximize2,
  RefreshCw,
  Search,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TANK_INFO,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import { FieldStateMap, EMPTY_ORDER_STATE } from '../../types/fieldState';
import { PersonnelMember } from '../../types/personnel';
import { QaQualityReportRecord, generateQaQualityReportPdfBlob } from '../../utils/qaReportPdf';
import { TankApi653EvaluationsMap } from '../../utils/api653SystemIntegration';
import { fetchPdfWithOfflineCache } from '../../utils/offlineCache';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';
import { openEmailDocumentModal } from '../../utils/emailDocumentRegistry';
import {
  ArchiveFileRecord,
  buildDefaultFolders,
  generateUniqueArchiveId,
  loadLocalArchiveBlob,
  loadLocalArchiveFiles,
  loadLocalArchiveFolders,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
} from '../../utils/archiveStorage';
import {
  generateConsolidatedHistoryPdfBlob,
  generateMonthlyKpiPdfBlob,
  generateStatusReportPdfBlob,
  generateTrackingAuditPdfBlob,
  generateWeeklyReportPdfBlob,
} from '../../utils/mobilePrint';
import { generateIso9001MasterPdfBlob } from '../../utils/iso9001PdfExport';
import { generateOrgChartPdfBlob } from '../../utils/orgChartPdf';
import {
  buildProcurementMatrixPdfBlob,
  evaluateSystemProcurementNeeds,
  loadNormativeProcurementItems,
} from '../../utils/procurementNormativeEngine';
import {
  evaluateConsumablesInventory,
  loadConsumablesConfig,
} from '../../utils/consumablesInventory';
import {
  loadCorrectiveReportsHistory,
  generateCorrectiveReportPdfBlob,
} from '../../utils/correctiveReportsHistory';
import {
  generateConsolidatedCorrectiveDocxBlob,
  generateConsolidatedCorrectivePdfBlob,
  generateCorrectiveSingleDocxBlob,
} from '../../utils/correctiveConsolidatedExport';
import {
  loadHydrostaticReports,
  generateHydrostaticReportDocxBlob,
  generateHydrostaticReportPdfBlob,
} from '../../utils/hydrostaticTestReports';
import {
  OPERATIONAL_FORMATS_META,
  OperationalFormatId,
  buildOperationalFormatDocxBlob,
  buildOperationalFormatPdfBlob,
  loadOperationalPackages,
} from '../../utils/operationalFormatsData';
import {
  SIAHO_DAILY_TOPIC_CATALOG,
  generateSihoDailyTalkPdfBlob,
  loadSiahoDailyTalks,
} from '../../utils/siahoDailyTalks';
import { loadCierreT2307State } from '../../data/cierreT2307Data';
import {
  buildChecklistCierreT2307PdfBlob,
  buildInformeDrenajeT2307PdfDoc,
  buildMinutaCierreT2307PdfBlob,
} from '../../utils/cierreT2307PdfExport';
import {
  buildChecklistCierreT2307DocxBlob,
  buildInformeDrenajeT2307DocxBlob,
  buildMinutaCierreT2307DocxBlob,
} from '../../utils/cierreT2307DocxExport';
import { loadMinutaT2301State } from '../../data/minutaT2301Data';
import {
  buildMinutaT2301DocxBlob,
  buildMinutaT2301PdfBlob,
} from '../../utils/minutaT2301Exports';
import { loadInicioApi653Store } from '../../data/inicioApi653Data';
import {
  buildInicioChecklistPdfDoc,
  buildInicioDocxBlob,
  buildInicioMinutaPdfDoc,
  buildInicioOrderPdfDoc,
  buildInicioPreliminaryReportPdfDoc,
} from '../../utils/inicioApi653Exports';
import {
  buildConsolidatedTraceabilityData,
  buildConsolidatedTraceabilityDocxBlob,
  buildConsolidatedTraceabilityPdfDoc,
  loadTraceabilityMeta,
} from '../../utils/consolidatedTraceabilityReport';
import {
  evaluateTpmAuditSystem,
  loadTpmAuditState,
} from '../../utils/tpmAuditStorage';
import {
  generateTpmAuditDossierDocxBlob,
  generateTpmAuditDossierPdfBlob,
} from '../../utils/tpmAuditDossierExport';
import {
  DEFAULT_CONTRATISTA_LOGO_DATA_URL,
  TESTIGO_LOGO_CONTRATISTA_KEY,
  TESTIGO_LOGO_PDVSA_KEY,
  buildTestigoDocxFilename,
  buildTestigoPdfFilename,
  createInitialTestigoFormState,
} from '../../utils/testigosValuacionData';
import {
  buildTestigoValuacionDocxBlob,
  buildTestigoValuacionPdfBlob,
} from '../../utils/testigosValuacionDocx';
import {
  buildLibroObrasDocxFilename,
  buildLibroObrasPdfFilename,
  createBlankLibroObrasRecord,
  loadLibroObrasRecords,
} from '../../utils/libroObrasData';
import {
  buildLibroObrasDocxBlob,
  buildLibroObrasPdfBlob,
} from '../../utils/libroObrasExports';
import {
  buildPlanProcuraReviewSnapshot,
  buildRevisionPlanProcuraPdfBlob,
} from '../../utils/revisionPlanProcuraEngine';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type DocFormat = 'pdf' | 'word' | 'other';
type DocOrigin = 'generado' | 'guardado' | 'oficial';
type DocCategory =
  | 'Reportes'
  | 'Minutas y Actas'
  | 'Formatos Operacionales'
  | 'PTS y Pruebas'
  | 'Testigos y Valuación'
  | 'Libro de Obras'
  | 'QA/QC y SIHO'
  | 'Procura'
  | 'Dossiers y Normativa'
  | 'Archivador';

interface UnifiedDocumentItem {
  id: string;
  title: string;
  subtitle: string;
  code: string;
  filename: string;
  format: DocFormat;
  origin: DocOrigin;
  category: DocCategory;
  tankTag: string;
  dateYmd: string;
  sizeBytes?: number;
  searchText: string;
  loadBlob: () => Promise<Blob>;
}

interface DocumentLibraryModuleViewProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  qaReports: QaQualityReportRecord[];
  roster: PersonnelMember[];
  tankApi653Evaluations: TankApi653EvaluationsMap;
  onPopupOpenChange?: (open: boolean) => void;
}

const ORIGIN_LABELS: Record<'all' | DocOrigin, string> = {
  all: 'Todos',
  generado: 'Generados',
  guardado: 'Guardados',
  oficial: 'Oficiales',
};

const FORMAT_LABELS: Record<'all' | DocFormat, string> = {
  all: 'Todos',
  pdf: 'PDF',
  word: 'Word',
  other: 'Otros',
};

const CATEGORIES: Array<'all' | DocCategory> = [
  'all',
  'Reportes',
  'Minutas y Actas',
  'Formatos Operacionales',
  'PTS y Pruebas',
  'Testigos y Valuación',
  'Libro de Obras',
  'QA/QC y SIHO',
  'Procura',
  'Dossiers y Normativa',
  'Archivador',
];

const TANK_OPTIONS = [
  'all',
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

const OPERATIONAL_FORMAT_IDS: OperationalFormatId[] = [
  'IR-S-04',
  'IR-S-17',
  'CERT-EC',
  'PI-02-09-01',
  'PI-02-03-01',
  'PI-02-02-01',
  'API653-ASENT',
  'PDVSA-O201',
  'SAP-PM',
  'PSSR',
];

function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatShortDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '').trim());
  if (!m) return ymd || '—';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function detectFormatFromArchive(file: ArchiveFileRecord): DocFormat {
  const ext = (file.extension || '').toLowerCase().replace(/^\./, '');
  const mime = (file.mimeType || '').toLowerCase();
  if (ext === 'pdf' || mime.includes('pdf')) return 'pdf';
  if (ext === 'doc' || ext === 'docx' || mime.includes('wordprocessingml') || mime.includes('msword')) {
    return 'word';
  }
  return 'other';
}

function loadStoredLogoSafe(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function DocumentLibraryModuleView({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate,
  qaReports,
  roster,
  tankApi653Evaluations,
  onPopupOpenChange,
}: DocumentLibraryModuleViewProps) {
  const [refreshTick, setRefreshTick] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [originFilter, setOriginFilter] = useState<'all' | DocOrigin>('all');
  const [formatFilter, setFormatFilter] = useState<'all' | DocFormat>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | DocCategory>('all');
  const [tankFilter, setTankFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date' | 'title' | 'code'>('date');
  const [includeOtherSaved, setIncludeOtherSaved] = useState(false);

  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Full-screen preview modal state
  const [previewItem, setPreviewItem] = useState<UnifiedDocumentItem | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomScale, setZoomScale] = useState<number | 'fit'>('fit');
  const [effectiveScale, setEffectiveScale] = useState(1);
  const [renderingPage, setRenderingPage] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stageWidth, setStageWidth] = useState(0);

  const notify = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev && prev.text === text ? null : prev));
    }, 4000);
  }, []);

  useEffect(() => {
    onPopupOpenChange?.(Boolean(previewItem));
  }, [previewItem, onPopupOpenChange]);

  useEffect(() => {
    const unsub = subscribeCloudStoreUpdated(() => {
      setRefreshTick((t) => t + 1);
    });
    return () => unsub();
  }, []);

  // Build unified catalog of ALL PDF & Word documents (official, system-generated, saved)
  const catalog = useMemo<UnifiedDocumentItem[]>(() => {
    void refreshTick;
    const todayYmd = new Date().toISOString().slice(0, 10);
    const items: UnifiedDocumentItem[] = [];

    const push = (
      base: Omit<UnifiedDocumentItem, 'searchText'>
    ) => {
      items.push({
        ...base,
        searchText: [
          base.title,
          base.subtitle,
          base.code,
          base.filename,
          base.tankTag,
          base.category,
          base.origin,
          base.format,
        ]
          .join(' ')
          .toLowerCase(),
      });
    };

    // ---------------------------------------------------------
    // 1. DOCUMENTOS OFICIALES BASE (PDF)
    // ---------------------------------------------------------
    const officialPdfs: Array<{
      id: string;
      code: string;
      title: string;
      subtitle: string;
      path: string;
      filename: string;
      tankTag: string;
      category: DocCategory;
    }> = [
      {
        id: 'off-ordenes',
        code: 'SGM-REF-OT-136',
        title: 'Archivo Normativo de Órdenes y Procedimientos (136 págs.)',
        subtitle: 'Procedimientos base para las OT del sistema integrado Guatire',
        path: INSTITUTIONAL_META.pdfOrdenesPath,
        filename: 'Ordenes_Programadas_Normativas_Planta_Guatire_API653.pdf',
        tankTag: 'General',
        category: 'Dossiers y Normativa',
      },
      {
        id: 'off-edt',
        code: 'SGM-REF-EDT-005',
        title: 'EDT, Cronograma Maestro y Especificaciones Técnicas (5 págs.)',
        subtitle: 'Estructura Fases I–VI, consolidado HH multi-tanque y protocolos',
        path: INSTITUTIONAL_META.pdfEdtPath,
        filename: 'EDT_Cronograma_Especificaciones_Tanques_API653.pdf',
        tankTag: 'General',
        category: 'Dossiers y Normativa',
      },
      {
        id: 'off-manual',
        code: 'MM-MANT-API-001',
        title: 'Manual Maestro MP / MPd (MM-MANT-API-001, 12 págs.)',
        subtitle: 'Taxonomía Sistemas 100/200/300, Matriz Anual y SOPs 3.1–3.6',
        path: INSTITUTIONAL_META.pdfManualMaestroPath,
        filename: 'Manual_Maestro_Mantenimiento_MP_MPd_MM_MANT_API_001.pdf',
        tankTag: 'General',
        category: 'Dossiers y Normativa',
      },
      {
        id: 'off-gtec',
        code: 'GTEC-IM-ET-2023-009',
        title: 'Cómputos Métricos y Especificaciones Técnicas GTEC Rev. 4',
        subtitle: '20 Capítulos (6.1–6.20), 109 partidas, alcance y forma de pago',
        path: INSTITUTIONAL_META.pdfComputosMetricosPath,
        filename: 'Computos_Metricos_Especificaciones_GTEC_IM_ET_2023_009_Rev4.pdf',
        tankTag: 'General',
        category: 'Dossiers y Normativa',
      },
      {
        id: 'off-medidas',
        code: 'SGM-TAB-DIM-001',
        title: 'Dimensiones y Capacidades Volumétricas — Planta Guatire',
        subtitle: 'Diámetro, radio, altura, techo, combustible y capacidad T-23-01 a T-23-08',
        path: INSTITUTIONAL_META.pdfMedidasTanquesPath,
        filename: 'Medidas_y_Capacidades_Tanques_Planta_Guatire.pdf',
        tankTag: 'General',
        category: 'Dossiers y Normativa',
      },
      {
        id: 'off-pts-t2307',
        code: 'ILE-PTS-PH-T2307',
        title: 'PTS Oficial Prueba Hidrostática Drenaje Techo Flotante — T 23-07',
        subtitle: 'Procedimiento de trabajo seguro oficial base (3 págs.)',
        path: INSTITUTIONAL_META.pdfPtsHidrostaticaT2307Path,
        filename: 'PTS_Prueba_Hidrostatica_Drenaje_Techo_Flotante_T2307.pdf',
        tankTag: 'T-23-07',
        category: 'PTS y Pruebas',
      },
    ];

    officialPdfs.forEach((doc) => {
      push({
        id: doc.id,
        title: doc.title,
        subtitle: doc.subtitle,
        code: doc.code,
        filename: doc.filename,
        format: 'pdf',
        origin: 'oficial',
        category: doc.category,
        tankTag: doc.tankTag,
        dateYmd: programStartDate || todayYmd,
        loadBlob: async () => {
          const res = await fetchPdfWithOfflineCache(doc.path);
          return new Blob([res.buffer], { type: 'application/pdf' });
        },
      });
    });

    // ---------------------------------------------------------
    // 2. REPORTES EJECUTIVOS Y NORMATIVOS GENERADOS EN VIVO
    // ---------------------------------------------------------
    push({
      id: 'gen-status-pdf',
      title: 'Reporte de Estado General de Actividades',
      subtitle: 'Resumen consolidado de avance, estatus y KPIs por tanque',
      code: 'SGM-REP-EST-001',
      filename: `Reporte_Estado_General_${todayYmd}.pdf`,
      format: 'pdf',
      origin: 'generado',
      category: 'Reportes',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () =>
        generateStatusReportPdfBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          tankFilter: 'Todos',
          phaseFilter: 'Todas',
          modalityFilter: 'Todas',
          searchQuery: '',
          includeNotes: true,
          granularity: '28',
        }),
    });

    push({
      id: 'gen-weekly-pdf',
      title: 'Informe Semanal de Actividades, HH y Cumplimiento',
      subtitle: 'Avance de la semana en curso, horas-hombre y desviaciones',
      code: 'SGM-INF-SEM-001',
      filename: `Informe_Semanal_${todayYmd}.pdf`,
      format: 'pdf',
      origin: 'generado',
      category: 'Reportes',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () =>
        generateWeeklyReportPdfBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          referenceDate: new Date(),
          programStartDate,
        }),
    });

    push({
      id: 'gen-history-pdf',
      title: 'Informe Consolidado Histórico de Órdenes de Trabajo',
      subtitle: `Matriz completa de las ${workOrders.length} OT del programa`,
      code: 'SGM-INF-HIST-001',
      filename: `Consolidado_Historico_OT_${todayYmd}.pdf`,
      format: 'pdf',
      origin: 'generado',
      category: 'Reportes',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () =>
        generateConsolidatedHistoryPdfBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          programStartDate,
        }),
    });

    push({
      id: 'gen-tracking-pdf',
      title: 'Auditoría Consolidada de Comentarios, Notas y Firmas',
      subtitle: 'Verificación de firmas y observaciones en todas las OT',
      code: 'SGM-AUD-SEG-001',
      filename: `Auditoria_Notas_Firmas_${todayYmd}.pdf`,
      format: 'pdf',
      origin: 'generado',
      category: 'Reportes',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () =>
        generateTrackingAuditPdfBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          programStartDate,
        }),
    });

    push({
      id: 'gen-monthly-kpi-pdf',
      title: 'Informe Mensual Consolidado de Indicadores (KPIs)',
      subtitle: 'Indicadores mensuales acumulados del programa API 653',
      code: 'SGM-INF-KPI-001',
      filename: `Informe_Mensual_KPIs_${todayYmd.slice(0, 7)}.pdf`,
      format: 'pdf',
      origin: 'generado',
      category: 'Reportes',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () =>
        generateMonthlyKpiPdfBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          programStartDate,
          monthKey: todayYmd.slice(0, 7),
        }),
    });

    push({
      id: 'gen-iso9001-pdf',
      title: 'Documento Maestro de Mantenimiento ISO 9001:2026',
      subtitle: 'Capítulos 4–10, subsistemas, metrología y matriz anual MM-001',
      code: 'MM-ISO-9001-2026',
      filename: `Documento_Maestro_ISO_9001_2026_${todayYmd}.pdf`,
      format: 'pdf',
      origin: 'generado',
      category: 'Dossiers y Normativa',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () =>
        generateIso9001MasterPdfBlob({
          archetypes,
          workOrders,
          fieldStateMap,
          programStartDate,
        }),
    });

    push({
      id: 'gen-org-pdf',
      title: 'Organigrama y Nómina de Personal',
      subtitle: `${roster.length} integrante(s) registrados con cargos y contactos`,
      code: 'SGM-RH-ORG-001',
      filename: `Organigrama_Nomina_${todayYmd}.pdf`,
      format: 'pdf',
      origin: 'generado',
      category: 'Dossiers y Normativa',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () => generateOrgChartPdfBlob(roster),
    });

    push({
      id: 'gen-procura-matrix-pdf',
      title: 'Matriz Maestra de Procura Normativa',
      subtitle: 'Estado ISO 8.4, presupuesto, déficit y alertas de procura',
      code: 'SGM-PRO-MAT-001',
      filename: `Matriz_Procura_Normativa_${todayYmd}.pdf`,
      format: 'pdf',
      origin: 'generado',
      category: 'Procura',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () => {
        const procItems = loadNormativeProcurementItems();
        const consumablesEval = evaluateConsumablesInventory({
          configMap: loadConsumablesConfig(),
          logEntries: [],
          workOrders,
          fieldStateMap,
          todayYmd,
        });
        const audit = evaluateSystemProcurementNeeds({
          items: procItems,
          workOrders,
          fieldStateMap,
          consumablesEval,
          tankApi653Evaluations,
        });
        return buildProcurementMatrixPdfBlob(procItems, audit);
      },
    });

    // ---------------------------------------------------------
    // 3. CIERRE T 23-07 (PDF y Word)
    // ---------------------------------------------------------
    try {
      const cierreState = loadCierreT2307State();
      const cierreDate =
        cierreState.minuta.issueDateYmd || cierreState.minuta.dateYmd || todayYmd;
      const minutaCode = cierreState.minuta.documentCode || 'MIN-SGM-653-T2307';
      const checklistCode = `CHK-${minutaCode}`;
      const informeCode = cierreState.drainReport.documentCode || 'INF-SGM-653-DF-T2307';

      push({
        id: 'gen-cierre-minuta-pdf',
        title: 'Minuta de Cierre Mecánico y Entrega — T 23-07 (PDF)',
        subtitle: 'Acta formal de cierre mecánico con formato oficial',
        code: minutaCode,
        filename: `Minuta_Cierre_T2307_${cierreDate}.pdf`,
        format: 'pdf',
        origin: 'generado',
        category: 'Minutas y Actas',
        tankTag: 'T-23-07',
        dateYmd: cierreDate,
        loadBlob: async () => buildMinutaCierreT2307PdfBlob(cierreState),
      });
      push({
        id: 'gen-cierre-minuta-docx',
        title: 'Minuta de Cierre Mecánico y Entrega — T 23-07 (Word)',
        subtitle: 'Documento editable Word (.docx) con encabezado oficial',
        code: minutaCode,
        filename: `Minuta_Cierre_T2307_${cierreDate}.docx`,
        format: 'word',
        origin: 'generado',
        category: 'Minutas y Actas',
        tankTag: 'T-23-07',
        dateYmd: cierreDate,
        loadBlob: async () => buildMinutaCierreT2307DocxBlob(cierreState),
      });
      push({
        id: 'gen-cierre-checklist-pdf',
        title: 'Checklist de Verificación 15 Puntos — T 23-07 (PDF)',
        subtitle: 'Lista de verificación de cierre mecánico y limpieza',
        code: checklistCode,
        filename: `Checklist_15Pts_T2307_${cierreDate}.pdf`,
        format: 'pdf',
        origin: 'generado',
        category: 'Minutas y Actas',
        tankTag: 'T-23-07',
        dateYmd: cierreDate,
        loadBlob: async () => buildChecklistCierreT2307PdfBlob(cierreState),
      });
      push({
        id: 'gen-cierre-checklist-docx',
        title: 'Checklist de Verificación 15 Puntos — T 23-07 (Word)',
        subtitle: 'Documento editable Word (.docx) del checklist de cierre',
        code: checklistCode,
        filename: `Checklist_15Pts_T2307_${cierreDate}.docx`,
        format: 'word',
        origin: 'generado',
        category: 'Minutas y Actas',
        tankTag: 'T-23-07',
        dateYmd: cierreDate,
        loadBlob: async () => buildChecklistCierreT2307DocxBlob(cierreState),
      });
      push({
        id: 'gen-cierre-drenaje-pdf',
        title: 'Informe Técnico Drenaje de Techo Ø 6" — T 23-07 (PDF)',
        subtitle: 'Informe técnico detallado de la línea de drenaje articulada',
        code: informeCode,
        filename: `Informe_Drenaje_T2307_${cierreDate}.pdf`,
        format: 'pdf',
        origin: 'generado',
        category: 'Reportes',
        tankTag: 'T-23-07',
        dateYmd: cierreDate,
        loadBlob: async () => buildInformeDrenajeT2307PdfDoc(cierreState).output('blob'),
      });
      push({
        id: 'gen-cierre-drenaje-docx',
        title: 'Informe Técnico Drenaje de Techo Ø 6" — T 23-07 (Word)',
        subtitle: 'Documento editable Word (.docx) del informe de drenaje',
        code: informeCode,
        filename: `Informe_Drenaje_T2307_${cierreDate}.docx`,
        format: 'word',
        origin: 'generado',
        category: 'Reportes',
        tankTag: 'T-23-07',
        dateYmd: cierreDate,
        loadBlob: async () => buildInformeDrenajeT2307DocxBlob(cierreState),
      });
    } catch {
      // ignore localStorage read issues
    }

    // ---------------------------------------------------------
    // 3B. MINUTA TÉCNICA DE ALCANCE — T 23-01 (PDF y Word)
    // ---------------------------------------------------------
    try {
      const m2301 = loadMinutaT2301State();
      const mDate = m2301.issueDateYmd || m2301.dateYmd || todayYmd;
      const mCode = m2301.documentCode || 'SGM-MIN-T2301-001';
      push({
        id: 'gen-minuta-t2301-pdf',
        title: 'Minuta Técnica de Alcance y Espuma (6.17.1) — T 23-01 (PDF)',
        subtitle: 'Brechas contractuales, 6.10.8, UT, 6.11–6.16, esquema Ø 4", múltiples 6.18 y solicitud Gerencia Técnica',
        code: mCode,
        filename: `MINUTA_TECNICA_T23-01_${mDate}.pdf`,
        format: 'pdf',
        origin: 'generado',
        category: 'Minutas y Actas',
        tankTag: 'T-23-01',
        dateYmd: mDate,
        loadBlob: async () => buildMinutaT2301PdfBlob(m2301),
      });
      push({
        id: 'gen-minuta-t2301-docx',
        title: 'Minuta Técnica de Alcance y Espuma (6.17.1) — T 23-01 (Word)',
        subtitle: 'Editable Word (.docx) con esquema de prueba de espuma y solicitud a PDVSA',
        code: mCode,
        filename: `MINUTA_TECNICA_T23-01_${mDate}.docx`,
        format: 'word',
        origin: 'generado',
        category: 'Minutas y Actas',
        tankTag: 'T-23-01',
        dateYmd: mDate,
        loadBlob: async () => buildMinutaT2301DocxBlob(m2301),
      });
    } catch {
      // ignore localStorage read issues
    }

    // ---------------------------------------------------------
    // 4. INICIO MANTENIMIENTO API 653 POR TANQUE (PDF y Word)
    // ---------------------------------------------------------
    try {
      const inicioStore = loadInicioApi653Store();
      (Object.keys(inicioStore.tanks) as TankId[]).forEach((tankId) => {
        const rec = inicioStore.tanks[tankId];
        if (!rec) return;
        const tankLabel = TANK_INFO[tankId]?.displayCode ?? tankId;
        const docs: Array<{
          key: 'order' | 'minuta' | 'checklist' | 'report';
          label: string;
          code: string;
          cat: DocCategory;
          buildPdf: () => Blob;
        }> = [
          {
            key: 'order',
            label: 'Acta / Orden de Inicio',
            code: rec.orderCode,
            cat: 'Minutas y Actas',
            buildPdf: () => buildInicioOrderPdfDoc(rec).output('blob'),
          },
          {
            key: 'minuta',
            label: 'Minuta de Inicio',
            code: rec.minutaCode,
            cat: 'Minutas y Actas',
            buildPdf: () => buildInicioMinutaPdfDoc(rec).output('blob'),
          },
          {
            key: 'checklist',
            label: 'Checklist de Arranque',
            code: rec.checklistCode,
            cat: 'Minutas y Actas',
            buildPdf: () => buildInicioChecklistPdfDoc(rec).output('blob'),
          },
          {
            key: 'report',
            label: 'Informe Preliminar',
            code: rec.reportCode,
            cat: 'Reportes',
            buildPdf: () => buildInicioPreliminaryReportPdfDoc(rec).output('blob'),
          },
        ];

        docs.forEach((d) => {
          push({
            id: `gen-inicio-${tankId}-${d.key}-pdf`,
            title: `${d.label} API 653 — ${tankLabel} (PDF)`,
            subtitle: `Inicio de mantenimiento controlado · ${rec.issueDateYmd}`,
            code: d.code,
            filename: `${d.code}_${tankId}.pdf`,
            format: 'pdf',
            origin: 'generado',
            category: d.cat,
            tankTag: tankId,
            dateYmd: rec.issueDateYmd || todayYmd,
            loadBlob: async () => d.buildPdf(),
          });
          push({
            id: `gen-inicio-${tankId}-${d.key}-docx`,
            title: `${d.label} API 653 — ${tankLabel} (Word)`,
            subtitle: `Editable Word (.docx) · Inicio controlado API 653`,
            code: d.code,
            filename: `${d.code}_${tankId}.docx`,
            format: 'word',
            origin: 'generado',
            category: d.cat,
            tankTag: tankId,
            dateYmd: rec.issueDateYmd || todayYmd,
            loadBlob: async () => buildInicioDocxBlob(d.key, rec),
          });
        });
      });
    } catch {
      // ignore
    }

    // ---------------------------------------------------------
    // 5. TRAZABILIDAD CONSOLIDADA Y AUDITORÍA TPM (PDF y Word)
    // ---------------------------------------------------------
    const correctiveReports = loadCorrectiveReportsHistory();
    try {
      const traceMeta = loadTraceabilityMeta();
      const traceData = buildConsolidatedTraceabilityData(correctiveReports, 'Todos');
      push({
        id: 'gen-trace-pdf',
        title: 'Reporte Consolidado de Trazabilidad y Avances (PDF)',
        subtitle: `${correctiveReports.length} reporte(s) diarios consolidados por fecha`,
        code: traceMeta.docCode,
        filename: `Trazabilidad_Consolidada_${todayYmd}.pdf`,
        format: 'pdf',
        origin: 'generado',
        category: 'Reportes',
        tankTag: 'General',
        dateYmd: todayYmd,
        loadBlob: async () => buildConsolidatedTraceabilityPdfDoc(traceData, traceMeta).output('blob'),
      });
      push({
        id: 'gen-trace-docx',
        title: 'Reporte Consolidado de Trazabilidad y Avances (Word)',
        subtitle: `Editable Word (.docx) · ${correctiveReports.length} reporte(s) diarios`,
        code: traceMeta.docCode,
        filename: `Trazabilidad_Consolidada_${todayYmd}.docx`,
        format: 'word',
        origin: 'generado',
        category: 'Reportes',
        tankTag: 'General',
        dateYmd: todayYmd,
        loadBlob: async () => buildConsolidatedTraceabilityDocxBlob(traceData, traceMeta),
      });
    } catch {
      // ignore
    }

    try {
      const buildTpmEval = () => {
        const state = loadTpmAuditState(roster);
        const consumablesEval = evaluateConsumablesInventory({
          configMap: loadConsumablesConfig(),
          logEntries: [],
          workOrders,
          fieldStateMap,
          todayYmd,
        });
        const evaluation = evaluateTpmAuditSystem({
          state,
          workOrders,
          archetypes,
          fieldStateMap,
          consumablesItems: consumablesEval.items,
          correctiveReports,
        });
        return { state, evaluation };
      };
      push({
        id: 'gen-tpm-pdf',
        title: 'Dossier Unificado de Auditoría TPM — 7 Pruebas (PDF)',
        subtitle: 'Resumen ejecutivo, carpetas 01–07 y acta de pre-auditoría',
        code: 'SGM-TPM-AUD-001',
        filename: `Dossier_Auditoria_TPM_${todayYmd}.pdf`,
        format: 'pdf',
        origin: 'generado',
        category: 'Dossiers y Normativa',
        tankTag: 'General',
        dateYmd: todayYmd,
        loadBlob: async () => {
          const { state, evaluation } = buildTpmEval();
          return generateTpmAuditDossierPdfBlob({
            state,
            evaluation,
            workOrders,
            archetypes,
            fieldStateMap,
          });
        },
      });
      push({
        id: 'gen-tpm-docx',
        title: 'Dossier Unificado de Auditoría TPM — 7 Pruebas (Word)',
        subtitle: 'Editable Word (.docx) con estructura oficial controlada',
        code: 'SGM-TPM-AUD-001',
        filename: `Dossier_Auditoria_TPM_${todayYmd}.docx`,
        format: 'word',
        origin: 'generado',
        category: 'Dossiers y Normativa',
        tankTag: 'General',
        dateYmd: todayYmd,
        loadBlob: async () => {
          const { state, evaluation } = buildTpmEval();
          return generateTpmAuditDossierDocxBlob({
            state,
            evaluation,
            workOrders,
            fieldStateMap,
          });
        },
      });
    } catch {
      // ignore
    }

    // ---------------------------------------------------------
    // 6. TESTIGO FOTOGRÁFICO DE VALUACIÓN (100% IDÉNTICO AL PDF)
    // ---------------------------------------------------------
    push({
      id: 'gen-testigo-valuacion-pdf',
      title: 'Testigo Fotográfico de Valuación PDVSA — Plantilla Exacta (PDF)',
      subtitle: 'Formato 100% idéntico al PDF oficial Testigos_Valuacion_17',
      code: 'PDVSA-VAL-6.2.4',
      filename: buildTestigoPdfFilename('6.2.4', 'TANQUE 23-07', '17'),
      format: 'pdf',
      origin: 'generado',
      category: 'Testigos y Valuación',
      tankTag: 'T-23-07',
      dateYmd: todayYmd,
      loadBlob: async () =>
        buildTestigoValuacionPdfBlob({
          form: createInitialTestigoFormState(),
          photos: { antes: null, durante: null, despues: null },
          logos: {
            contratistaDataUrl:
              loadStoredLogoSafe(TESTIGO_LOGO_CONTRATISTA_KEY) || DEFAULT_CONTRATISTA_LOGO_DATA_URL,
            pdvsaDataUrl: loadStoredLogoSafe(TESTIGO_LOGO_PDVSA_KEY),
          },
        }),
    });
    push({
      id: 'gen-testigo-valuacion-docx',
      title: 'Testigo Fotográfico de Valuación PDVSA — Plantilla Exacta (Word)',
      subtitle: 'Editable Word (.docx) idéntico al PDF oficial Testigos_Valuacion_17',
      code: 'PDVSA-VAL-6.2.4',
      filename: buildTestigoDocxFilename('6.2.4', 'TANQUE 23-07', '17'),
      format: 'word',
      origin: 'generado',
      category: 'Testigos y Valuación',
      tankTag: 'T-23-07',
      dateYmd: todayYmd,
      loadBlob: async () =>
        buildTestigoValuacionDocxBlob({
          form: createInitialTestigoFormState(),
          photos: { antes: null, durante: null, despues: null },
          logos: {
            contratistaDataUrl:
              loadStoredLogoSafe(TESTIGO_LOGO_CONTRATISTA_KEY) || DEFAULT_CONTRATISTA_LOGO_DATA_URL,
            pdvsaDataUrl: loadStoredLogoSafe(TESTIGO_LOGO_PDVSA_KEY),
          },
        }),
    });

    // ---------------------------------------------------------
    // 6B. LIBRO DE OBRAS — XVI. CONTROL DIARIO DE OBRA (PDF y Word)
    // ---------------------------------------------------------
    const blankLibro = createBlankLibroObrasRecord('32');
    push({
      id: 'gen-libro-obras-template-pdf',
      title: 'Libro de Obras — XVI. Control Diario de Obra (Plantilla en Blanco · PDF)',
      subtitle: 'Formato exacto Carta Horizontal con marcas de agua CIV y Fundación J.J.A.',
      code: 'CIV-LO-XVI',
      filename: buildLibroObrasPdfFilename(blankLibro),
      format: 'pdf',
      origin: 'generado',
      category: 'Libro de Obras',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () => buildLibroObrasPdfBlob(blankLibro),
    });
    push({
      id: 'gen-libro-obras-template-docx',
      title: 'Libro de Obras — XVI. Control Diario de Obra (Plantilla en Blanco · Word)',
      subtitle: 'Formato editable Word (.docx) con marcas de agua CIV y Fundación J.J.A.',
      code: 'CIV-LO-XVI',
      filename: buildLibroObrasDocxFilename(blankLibro),
      format: 'word',
      origin: 'generado',
      category: 'Libro de Obras',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () => buildLibroObrasDocxBlob(blankLibro),
    });

    for (const folioRec of loadLibroObrasRecords()) {
      const fLabel = folioRec.folioNumero || 'S/N';
      const fDate = folioRec.fechaObra || folioRec.updatedAt.slice(0, 10) || todayYmd;
      push({
        id: `saved-libro-pdf-${folioRec.id}`,
        title: `Libro de Obras — Folio ${fLabel} (PDF)`,
        subtitle: `XVI. Control Diario de Obra · ${folioRec.fechaObra || 'Sin fecha'}`,
        code: `CIV-LO-${fLabel}`,
        filename: buildLibroObrasPdfFilename(folioRec),
        format: 'pdf',
        origin: 'guardado',
        category: 'Libro de Obras',
        tankTag: folioRec.tanqueRef || 'General',
        dateYmd: fDate,
        loadBlob: async () => buildLibroObrasPdfBlob(folioRec),
      });
      push({
        id: `saved-libro-docx-${folioRec.id}`,
        title: `Libro de Obras — Folio ${fLabel} (Word)`,
        subtitle: `Editable Word (.docx) · ${folioRec.fechaObra || 'Sin fecha'}`,
        code: `CIV-LO-${fLabel}`,
        filename: buildLibroObrasDocxFilename(folioRec),
        format: 'word',
        origin: 'guardado',
        category: 'Libro de Obras',
        tankTag: folioRec.tanqueRef || 'General',
        dateYmd: fDate,
        loadBlob: async () => buildLibroObrasDocxBlob(folioRec),
      });
    }

    // ---------------------------------------------------------
    // 6C. REVISIÓN DE PLAN DE EJECUCIÓN Y PROCURA (PDF Oficial)
    // ---------------------------------------------------------
    push({
      id: 'gen-revision-plan-procura-pdf',
      title: 'Revisión Integrada de Plan de Ejecución y Procura (PDF)',
      subtitle: 'Auditoría en vivo: OTs, avance HH, etapas de procura y consumibles críticos',
      code: 'SGM-REV-PLAN-PROC-001',
      filename: `Revision_Plan_Ejecucion_y_Procura_${todayYmd}.pdf`,
      format: 'pdf',
      origin: 'generado',
      category: 'Reportes',
      tankTag: 'General',
      dateYmd: todayYmd,
      loadBlob: async () => {
        const snap = buildPlanProcuraReviewSnapshot({
          workOrders,
          archetypes,
          fieldStateMap,
          tankApi653Evaluations,
          todayYmd,
        });
        return buildRevisionPlanProcuraPdfBlob({ snapshot: snap });
      },
    });

    // ---------------------------------------------------------
    // 7. REPORTES DIARIOS CORRECTIVOS GUARDADOS (PDF y Word)
    // ---------------------------------------------------------
    if (correctiveReports.length > 0) {
      push({
        id: 'gen-corr-consol-pdf',
        title: 'Informe Consolidado Correctivo y Testigos (PDF)',
        subtitle: `Consolida ${correctiveReports.length} reporte(s) diarios de mantenimiento`,
        code: 'SGM-CORR-CONS',
        filename: `Consolidado_Correctivo_${todayYmd}.pdf`,
        format: 'pdf',
        origin: 'generado',
        category: 'Reportes',
        tankTag: 'General',
        dateYmd: todayYmd,
        loadBlob: async () =>
          generateConsolidatedCorrectivePdfBlob({
            scopeAsset: 'Todos',
            reports: correctiveReports,
            workOrders,
            archetypes,
            fieldStateMap,
            photos: [],
          }),
      });
      push({
        id: 'gen-corr-consol-docx',
        title: 'Informe Consolidado Correctivo y Testigos (Word)',
        subtitle: `Editable Word (.docx) · ${correctiveReports.length} reporte(s) diarios`,
        code: 'SGM-CORR-CONS',
        filename: `Consolidado_Correctivo_${todayYmd}.docx`,
        format: 'word',
        origin: 'generado',
        category: 'Reportes',
        tankTag: 'General',
        dateYmd: todayYmd,
        loadBlob: async () =>
          generateConsolidatedCorrectiveDocxBlob({
            scopeAsset: 'Todos',
            reports: correctiveReports,
            workOrders,
            archetypes,
            fieldStateMap,
            photos: [],
          }),
      });
    }

    correctiveReports.forEach((rep) => {
      const tank = /^T-23-\d{2}/.exec(rep.asset)?.[0] ?? 'General';
      push({
        id: `sav-corr-${rep.id}-pdf`,
        title: `${rep.reportTitle || 'Reporte Diario'} — ${rep.code} (PDF)`,
        subtitle: `${rep.asset} · ${formatShortDate(rep.dateYmd)}`,
        code: rep.code,
        filename: `${rep.code}_${rep.dateYmd}.pdf`,
        format: 'pdf',
        origin: 'guardado',
        category: 'Reportes',
        tankTag: tank,
        dateYmd: rep.dateYmd || todayYmd,
        loadBlob: async () => generateCorrectiveReportPdfBlob(rep),
      });
      push({
        id: `sav-corr-${rep.id}-docx`,
        title: `${rep.reportTitle || 'Reporte Diario'} — ${rep.code} (Word)`,
        subtitle: `Editable Word (.docx) · ${rep.asset}`,
        code: rep.code,
        filename: `${rep.code}_${rep.dateYmd}.docx`,
        format: 'word',
        origin: 'guardado',
        category: 'Reportes',
        tankTag: tank,
        dateYmd: rep.dateYmd || todayYmd,
        loadBlob: async () => generateCorrectiveSingleDocxBlob(rep),
      });
    });

    // ---------------------------------------------------------
    // 8. PRUEBAS HIDROSTÁTICAS PTS (PDF y Word)
    // ---------------------------------------------------------
    const ptsReports = loadHydrostaticReports();
    ptsReports.forEach((rec) => {
      push({
        id: `sav-pts-${rec.id}-pdf`,
        title: `Prueba Hidrostática PTS — ${rec.tankDisplayCode} (PDF)`,
        subtitle: `${rec.circuitTested} · ${rec.testResult}`,
        code: rec.reportCode || rec.ptsCode,
        filename: `${(rec.reportCode || rec.ptsCode).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
        format: 'pdf',
        origin: 'guardado',
        category: 'PTS y Pruebas',
        tankTag: rec.tankId,
        dateYmd: rec.executionDateYmd || todayYmd,
        loadBlob: async () => generateHydrostaticReportPdfBlob(rec),
      });
      push({
        id: `sav-pts-${rec.id}-docx`,
        title: `Prueba Hidrostática PTS — ${rec.tankDisplayCode} (Word)`,
        subtitle: `Editable Word (.docx) · ${rec.testResult}`,
        code: rec.reportCode || rec.ptsCode,
        filename: `${(rec.reportCode || rec.ptsCode).replace(/[^a-zA-Z0-9_-]/g, '_')}.docx`,
        format: 'word',
        origin: 'guardado',
        category: 'PTS y Pruebas',
        tankTag: rec.tankId,
        dateYmd: rec.executionDateYmd || todayYmd,
        loadBlob: async () => generateHydrostaticReportDocxBlob(rec),
      });
    });

    // ---------------------------------------------------------
    // 9. FORMATOS OPERACIONALES GUARDADOS (PDF y Word)
    // ---------------------------------------------------------
    const opPackages = loadOperationalPackages();
    opPackages.forEach((pkg) => {
      OPERATIONAL_FORMAT_IDS.forEach((fmtId) => {
        const meta = OPERATIONAL_FORMATS_META[fmtId];
        if (!meta) return;
        const code = `${meta.code}-${pkg.correlative}`;
        const dateYmd = (pkg.updatedAt || pkg.createdAt || todayYmd).slice(0, 10);
        push({
          id: `sav-fmt-${pkg.id}-${fmtId}-pdf`,
          title: `${meta.title} — ${pkg.tank} (PDF)`,
          subtitle: `${pkg.packageTitle} · OT: ${pkg.linkedOtCode || 'N/A'}`,
          code,
          filename: `${meta.code}_${pkg.tank}_${pkg.correlative}.pdf`,
          format: 'pdf',
          origin: 'guardado',
          category: 'Formatos Operacionales',
          tankTag: pkg.tank,
          dateYmd,
          loadBlob: async () => {
            const res = await buildOperationalFormatPdfBlob(pkg, fmtId);
            return res.blob;
          },
        });
        push({
          id: `sav-fmt-${pkg.id}-${fmtId}-docx`,
          title: `${meta.title} — ${pkg.tank} (Word)`,
          subtitle: `Editable Word (.docx) · ${pkg.packageTitle}`,
          code,
          filename: `${meta.code}_${pkg.tank}_${pkg.correlative}.docx`,
          format: 'word',
          origin: 'guardado',
          category: 'Formatos Operacionales',
          tankTag: pkg.tank,
          dateYmd,
          loadBlob: async () => {
            const res = await buildOperationalFormatDocxBlob(pkg, fmtId);
            return res.blob;
          },
        });
      });
    });

    // ---------------------------------------------------------
    // 10. REPORTES QA/QC GUARDADOS (PDF)
    // ---------------------------------------------------------
    qaReports.forEach((qa) => {
      const wo = workOrders.find((w) => w.otCode === qa.otCode);
      const arch = wo ? archetypes.find((a) => a.code === wo.archetypeCode) : undefined;
      if (!wo || !arch) return;
      const dateYmd = (qa.generatedAt || todayYmd).slice(0, 10);
      push({
        id: `sav-qa-${qa.otCode}`,
        title: `Reporte QA/QC — ${qa.otCode} (${wo.tank})`,
        subtitle: arch.name,
        code: qa.reportCode || qa.otCode,
        filename: `Reporte_QAQC_${qa.otCode}.pdf`,
        format: 'pdf',
        origin: 'guardado',
        category: 'QA/QC y SIHO',
        tankTag: wo.tank,
        dateYmd,
        loadBlob: async () =>
          generateQaQualityReportPdfBlob({
            workOrder: wo,
            archetype: arch,
            orderState: fieldStateMap[wo.otCode] ?? EMPTY_ORDER_STATE,
            reportRecord: qa,
            tankApi653Record: tankApi653Evaluations[wo.tank],
          }),
      });
    });

    // ---------------------------------------------------------
    // 11. CHARLAS DIARIAS SIHO-A GUARDADAS (PDF)
    // ---------------------------------------------------------
    const sihoTalks = loadSiahoDailyTalks();
    sihoTalks.forEach((log) => {
      const topic =
        SIAHO_DAILY_TOPIC_CATALOG.find((t) => t.id === log.topicId) ??
        SIAHO_DAILY_TOPIC_CATALOG[0];
      if (!topic) return;
      push({
        id: `sav-siho-${log.id}`,
        title: `Charla Diaria SIHO — ${log.title}`,
        subtitle: `${log.tank} · ${log.attendeeCount} asistente(s) · ${log.presenter}`,
        code: log.topicCode || 'SIHO-5MIN',
        filename: `Charla_SIHO_${log.talkDateYmd}_${log.topicCode}.pdf`,
        format: 'pdf',
        origin: 'guardado',
        category: 'QA/QC y SIHO',
        tankTag: log.tank || 'General',
        dateYmd: log.talkDateYmd || todayYmd,
        loadBlob: async () =>
          generateSihoDailyTalkPdfBlob({
            topic,
            dateYmd: log.talkDateYmd,
            log,
          }),
      });
    });

    // ---------------------------------------------------------
    // 12. ARCHIVOS GUARDADOS EN EL ARCHIVADOR LOCAL (IndexedDB)
    // ---------------------------------------------------------
    const archivedFiles = loadLocalArchiveFiles();
    archivedFiles.forEach((file) => {
      const fmt = detectFormatFromArchive(file);
      if (fmt === 'other' && !includeOtherSaved) return;
      push({
        id: `arc-${file.id}`,
        title: file.name,
        subtitle: file.notes || `Guardado en archivador local${file.otCode ? ` · OT ${file.otCode}` : ''}`,
        code: file.otCode || 'ARCHIVO',
        filename: file.name,
        format: fmt,
        origin: 'guardado',
        category: 'Archivador',
        tankTag: file.tankTag || 'General',
        dateYmd: (file.updatedAtIso || file.createdAtIso || todayYmd).slice(0, 10),
        sizeBytes: file.sizeBytes,
        loadBlob: async () => {
          const blob = await loadLocalArchiveBlob(file.id);
          if (!blob) {
            throw new Error('El archivo no se encuentra disponible localmente en este dispositivo.');
          }
          return blob;
        },
      });
    });

    return items;
  }, [
    refreshTick,
    workOrders,
    archetypes,
    fieldStateMap,
    programStartDate,
    qaReports,
    roster,
    tankApi653Evaluations,
    includeOtherSaved,
  ]);

  const counts = useMemo(() => {
    let pdf = 0;
    let word = 0;
    let generado = 0;
    let guardado = 0;
    let oficial = 0;
    catalog.forEach((c) => {
      if (c.format === 'pdf') pdf += 1;
      else if (c.format === 'word') word += 1;
      if (c.origin === 'generado') generado += 1;
      else if (c.origin === 'guardado') guardado += 1;
      else oficial += 1;
    });
    return { total: catalog.length, pdf, word, generado, guardado, oficial };
  }, [catalog]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = catalog.filter((item) => {
      if (originFilter !== 'all' && item.origin !== originFilter) return false;
      if (formatFilter !== 'all' && item.format !== formatFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (tankFilter !== 'all' && item.tankTag !== tankFilter) return false;
      if (q && !item.searchText.includes(q)) return false;
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'es');
      if (sortBy === 'code') return a.code.localeCompare(b.code, 'es');
      return b.dateYmd.localeCompare(a.dateYmd) || a.title.localeCompare(b.title, 'es');
    });
  }, [catalog, searchQuery, originFilter, formatFilter, categoryFilter, tankFilter, sortBy]);

  // Measure preview stage width for responsive fit-to-width PDF rendering
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !previewItem) return;
    const update = () => setStageWidth(Math.max(0, el.clientWidth - 16));
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [previewItem]);

  // Load PDF document proxy when previewing a PDF blob
  useEffect(() => {
    if (!previewItem || !previewBlob || previewItem.format !== 'pdf') {
      setPdfDoc(null);
      setNumPages(0);
      setCurrentPage(1);
      return;
    }

    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;

    (async () => {
      try {
        const buffer = await previewBlob.arrayBuffer();
        if (cancelled) return;
        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          if (loadingTask) void loadingTask.destroy();
          return;
        }
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        setCurrentPage(1);
        setZoomScale('fit');
      } catch (err) {
        if (!cancelled) {
          setPreviewError(
            err instanceof Error ? err.message : 'No se pudo renderizar la vista previa PDF.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [previewItem, previewBlob]);

  // Render active PDF page onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!pdfDoc || !canvas) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    (async () => {
      setRenderingPage(true);
      try {
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const availW = stageWidth > 60 ? stageWidth : Math.max(280, window.innerWidth - 32);
        const targetScale =
          zoomScale === 'fit'
            ? Math.min(2.2, Math.max(0.45, availW / baseViewport.width))
            : zoomScale;
        setEffectiveScale(targetScale);

        const viewport = page.getViewport({ scale: targetScale });
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvas, canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch {
        // cancelled render
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, currentPage, zoomScale, stageWidth]);

  const closePreview = useCallback(() => {
    if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    setPreviewBlobUrl(null);
    setPreviewBlob(null);
    setPreviewItem(null);
    setPreviewError(null);
    setPdfDoc(null);
  }, [previewBlobUrl]);

  const handleOpenPreview = async (item: UnifiedDocumentItem) => {
    if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    setPreviewBlobUrl(null);
    setPreviewBlob(null);
    setPreviewItem(item);
    setPreviewError(null);
    setPreviewLoading(true);
    try {
      const blob = await item.loadBlob();
      const url = URL.createObjectURL(blob);
      setPreviewBlob(blob);
      setPreviewBlobUrl(url);
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'No se pudo cargar el documento.'
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadItem = async (item: UnifiedDocumentItem, cachedBlob?: Blob | null) => {
    setBusyDocId(item.id);
    try {
      const blob = cachedBlob ?? (await item.loadBlob());
      triggerDownload(blob, item.filename);
      notify('ok', `Descargado: ${item.filename}`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Error al descargar documento.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleShareItem = async (item: UnifiedDocumentItem, cachedBlob?: Blob | null) => {
    setBusyDocId(item.id);
    try {
      const blob = cachedBlob ?? (await item.loadBlob());
      const mime =
        item.format === 'pdf'
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      const file = new File([blob], item.filename, { type: mime });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: item.title, files: [file] });
      } else {
        triggerDownload(blob, item.filename);
        notify('ok', `Descargado para compartir: ${item.filename}`);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      notify('err', 'No se pudo compartir en este dispositivo.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleEmailItem = async (item: UnifiedDocumentItem, cachedBlob?: Blob | null) => {
    setBusyDocId(item.id);
    try {
      const blob = cachedBlob ?? (await item.loadBlob());
      const mime =
        item.format === 'pdf'
          ? 'application/pdf'
          : item.format === 'word'
            ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            : blob.type || 'application/octet-stream';
      openEmailDocumentModal({
        moduleTitle: 'Centro Documental PDF y Word',
        subject: `${item.code} — ${item.title}`,
        message: `Adjunto se envía el documento "${item.title}" (${item.filename}), categoría ${item.category}, tanque ${item.tankTag}.`,
        preselectedDoc: {
          filename: item.filename,
          blob,
          mimeType: mime,
          moduleTitle: 'Centro Documental PDF y Word',
        },
      });
    } catch (err) {
      notify(
        'err',
        err instanceof Error ? err.message : 'No se pudo preparar el documento para envío.'
      );
    } finally {
      setBusyDocId(null);
    }
  };

  const handleArchiveItem = async (item: UnifiedDocumentItem, cachedBlob?: Blob | null) => {
    if (item.id.startsWith('arc-')) return;
    setBusyDocId(item.id);
    try {
      const blob = cachedBlob ?? (await item.loadBlob());
      const folders = loadLocalArchiveFolders();
      const targetFolder =
        folders[0] ?? buildDefaultFolders()[0];
      const fileId = generateUniqueArchiveId('doc');
      const nowIso = new Date().toISOString();
      const ext = item.format === 'word' ? 'docx' : 'pdf';
      const mimeType =
        item.format === 'word'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/pdf';

      await saveLocalArchiveBlob(fileId, blob);
      const record: ArchiveFileRecord = {
        id: fileId,
        ownerId: 'dispositivo',
        folderId: targetFolder.id,
        name: item.filename,
        extension: ext,
        mimeType,
        fileCategory: item.format === 'word' ? 'word' : 'document',
        sizeBytes: blob.size,
        chunkCount: 1,
        tankTag: item.tankTag === 'General' ? '' : item.tankTag,
        otCode: item.code,
        notes: item.title,
        sourceType: 'system_sync',
        uploadedByEmail: '',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        syncedToCloud: false,
      };
      const existing = loadLocalArchiveFiles();
      saveLocalArchiveFiles([record, ...existing]);
      setRefreshTick((t) => t + 1);
      notify('ok', `Archivado en Guardados: ${item.filename}`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'No se pudo archivar el documento.');
    } finally {
      setBusyDocId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Summary Header Strip */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-sky-200 bg-sky-50 text-sky-900">
            <FolderOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900">
              Centro Documental PDF y Word
            </h2>
            <p className="truncate text-xs text-slate-500">
              Todos los documentos generados por el sistema, oficiales y guardados en un solo buscador
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tabular-nums">
          <span className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-slate-800">
            {counts.total} Total
          </span>
          <span className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-rose-800">
            {counts.pdf} PDF
          </span>
          <span className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-blue-800">
            {counts.word} Word
          </span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-800">
            {counts.guardado} Guardados
          </span>
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs font-medium ${
            toast.type === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="font-bold underline">
            Cerrar
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por título, código, tanque, OT, categoría o nombre de archivo..."
              className="w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | DocCategory)}
            aria-label="Filtrar por categoría"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-sky-700 focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'Todas las categorías' : c}
              </option>
            ))}
          </select>

          <select
            value={tankFilter}
            onChange={(e) => setTankFilter(e.target.value)}
            aria-label="Filtrar por tanque"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-sky-700 focus:outline-none"
          >
            {TANK_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t === 'all' ? 'Todos los tanques' : t}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'title' | 'code')}
            aria-label="Ordenar documentos"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-sky-700 focus:outline-none"
          >
            <option value="date">Más reciente</option>
            <option value="title">Título A–Z</option>
            <option value="code">Código</option>
          </select>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <div className="flex shrink-0 items-center gap-1 border-r border-slate-200 pr-2">
            {(['all', 'generado', 'guardado', 'oficial'] as const).map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => setOriginFilter(o)}
                className={`whitespace-nowrap rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  originFilter === o
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {ORIGIN_LABELS[o]}
              </button>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1 border-r border-slate-200 pr-2">
            {(['all', 'pdf', 'word'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormatFilter(f)}
                className={`whitespace-nowrap rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  formatFilter === f
                    ? f === 'pdf'
                      ? 'border-rose-700 bg-rose-700 text-white'
                      : f === 'word'
                        ? 'border-blue-800 bg-blue-800 text-white'
                        : 'border-sky-800 bg-sky-800 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {FORMAT_LABELS[f]}
              </button>
            ))}
          </div>

          <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-1 text-[11px] font-medium text-slate-600">
            <input
              type="checkbox"
              checked={includeOtherSaved}
              onChange={(e) => setIncludeOtherSaved(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Mostrar otros archivos archivados</span>
          </label>

          <span className="ml-auto shrink-0 whitespace-nowrap text-[11px] font-semibold text-slate-500 tabular-nums">
            {filteredItems.length} resultado(s)
          </span>
        </div>
      </div>

      {/* Results List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
          <FileText className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">
            No se encontraron documentos con esos filtros
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Ajusta el texto de búsqueda o selecciona &quot;Todos&quot; en origen y formato.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="divide-y divide-slate-100">
            {filteredItems.map((item) => {
              const isBusy = busyDocId === item.id;
              const isArchived = item.id.startsWith('arc-');
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-2.5 p-3 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded border text-[10px] font-black uppercase ${
                        item.format === 'pdf'
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : item.format === 'word'
                            ? 'border-blue-200 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.format === 'pdf' ? (
                        'PDF'
                      ) : item.format === 'word' ? (
                        'DOCX'
                      ) : (
                        <FileSpreadsheet className="h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => void handleOpenPreview(item)}
                        className="block max-w-full truncate text-left text-xs font-bold text-slate-900 hover:text-sky-800 hover:underline sm:text-[13px]"
                      >
                        {item.title}
                      </button>
                      <p className="truncate text-[11px] text-slate-500">
                        {item.subtitle}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold text-slate-500 tabular-nums">
                        <span className="font-mono text-slate-700">{item.code}</span>
                        <span>·</span>
                        <span
                          className={
                            item.origin === 'oficial'
                              ? 'text-amber-700'
                              : item.origin === 'guardado'
                                ? 'text-emerald-700'
                                : 'text-sky-700'
                          }
                        >
                          {ORIGIN_LABELS[item.origin]}
                        </span>
                        <span>·</span>
                        <span>{item.category}</span>
                        <span>·</span>
                        <span>{item.tankTag}</span>
                        <span>·</span>
                        <span>{formatShortDate(item.dateYmd)}</span>
                        {item.sizeBytes ? (
                          <>
                            <span>·</span>
                            <span>{formatBytes(item.sizeBytes)}</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                    <button
                      type="button"
                      onClick={() => void handleOpenPreview(item)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Ver</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDownloadItem(item)}
                      className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>Descargar</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleEmailItem(item)}
                      title="Enviar por correo electrónico"
                      className="inline-flex items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
                    >
                      <Mail className="h-3.5 w-3.5 text-sky-700" />
                      <span>Email</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleShareItem(item)}
                      title="Compartir"
                      className="inline-flex items-center justify-center rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>

                    {!isArchived && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleArchiveItem(item)}
                        title="Guardar copia en Archivador Local"
                        className="inline-flex items-center justify-center rounded border border-emerald-300 bg-emerald-50 p-1.5 text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full-Screen Responsive Document Preview Modal (100dvh x 100vw) */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[120] flex h-[100dvh] w-screen flex-col overflow-hidden bg-slate-950"
          role="dialog"
          aria-modal="true"
          aria-label={`Vista previa de ${previewItem.title}`}
        >
          {/* Compact Top Toolbar */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3 py-2 text-white">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-black uppercase ${
                  previewItem.format === 'pdf'
                    ? 'bg-rose-600 text-white'
                    : 'bg-blue-600 text-white'
                }`}
              >
                {previewItem.format === 'pdf' ? 'PDF' : 'WORD'}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold sm:text-sm">{previewItem.title}</p>
                <p className="truncate text-[10px] text-slate-400">
                  {previewItem.code} · {previewItem.filename}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {previewBlobUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleDownloadItem(previewItem, previewBlob)}
                    className="inline-flex items-center gap-1 rounded bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Descargar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEmailItem(previewItem, previewBlob)}
                    className="inline-flex items-center gap-1 rounded border border-sky-500 bg-sky-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-600"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Email</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareItem(previewItem, previewBlob)}
                    className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Compartir</span>
                  </button>
                  {!previewItem.id.startsWith('arc-') && (
                    <button
                      type="button"
                      onClick={() => void handleArchiveItem(previewItem, previewBlob)}
                      className="inline-flex items-center gap-1 rounded border border-emerald-600 bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Archivar</span>
                    </button>
                  )}
                  <a
                    href={previewBlobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hidden items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 sm:inline-flex"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Abrir</span>
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={closePreview}
                aria-label="Cerrar vista previa"
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-600 bg-slate-800 text-white hover:bg-rose-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* PDF Controls Bar */}
          {previewItem.format === 'pdf' && numPages > 0 && (
            <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs text-slate-200">
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-700 bg-slate-800 p-1 hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 font-mono font-bold tabular-nums">
                  {currentPage} / {numPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= numPages}
                  onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                  className="rounded border border-slate-700 bg-slate-800 p-1 hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setZoomScale(Math.max(0.5, Number((effectiveScale - 0.2).toFixed(2))))
                  }
                  className="rounded border border-slate-700 bg-slate-800 p-1 hover:bg-slate-700"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="w-12 text-center font-mono text-[11px] tabular-nums">
                  {Math.round(effectiveScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setZoomScale(Math.min(2.5, Number((effectiveScale + 0.2).toFixed(2))))
                  }
                  className="rounded border border-slate-700 bg-slate-800 p-1 hover:bg-slate-700"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomScale('fit')}
                  className="ml-1 inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold hover:bg-slate-700"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Ajustar</span>
                </button>
              </div>
            </div>
          )}

          {/* Main Full-Screen Stage */}
          <div
            ref={stageRef}
            className="flex min-h-0 flex-1 items-start justify-center overflow-auto bg-slate-800 p-2 sm:p-4"
          >
            {previewLoading ? (
              <div className="flex flex-col items-center justify-center gap-2 self-center text-white">
                <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
                <p className="text-xs font-medium text-slate-300">
                  Preparando documento...
                </p>
              </div>
            ) : previewError ? (
              <div className="max-w-md self-center rounded-lg border border-rose-500/40 bg-rose-950/70 p-5 text-center text-white">
                <p className="text-sm font-bold">No se pudo abrir el documento</p>
                <p className="mt-1 text-xs text-rose-200">{previewError}</p>
              </div>
            ) : previewItem.format === 'pdf' ? (
              <div className="relative mx-auto">
                {renderingPage && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-900/20">
                    <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
                  </div>
                )}
                <canvas
                  ref={canvasRef}
                  className="mx-auto block bg-white shadow-xl"
                />
              </div>
            ) : (
              <div className="w-full max-w-lg self-center rounded-lg border border-slate-700 bg-slate-900 p-6 text-center text-white shadow-xl">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-blue-500/40 bg-blue-500/15 text-blue-300">
                  <FileText className="h-6 w-6" />
                </div>
                <h3 className="text-sm font-bold">{previewItem.title}</h3>
                <p className="mt-1 text-xs text-slate-400">{previewItem.subtitle}</p>
                <div className="mt-4 grid grid-cols-2 gap-2 rounded-md border border-slate-800 bg-slate-950 p-3 text-left text-[11px]">
                  <div>
                    <span className="block text-slate-500">Código</span>
                    <span className="font-mono font-bold text-slate-200">{previewItem.code}</span>
                  </div>
                  <div>
                    <span className="block text-slate-500">Formato</span>
                    <span className="font-bold text-blue-300">Microsoft Word (.docx)</span>
                  </div>
                  <div>
                    <span className="block text-slate-500">Categoría</span>
                    <span className="font-semibold text-slate-200">{previewItem.category}</span>
                  </div>
                  <div>
                    <span className="block text-slate-500">Tamaño</span>
                    <span className="font-mono font-semibold text-slate-200">
                      {formatBytes(previewBlob?.size ?? previewItem.sizeBytes) || 'Generado'}
                    </span>
                  </div>
                </div>
                <p className="mt-3 text-[11px] text-slate-400">
                  Los archivos editables Word (.docx) se descargan o comparten directamente para abrirlos con Microsoft Word, LibreOffice o Google Docs.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadItem(previewItem, previewBlob)}
                    className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500"
                  >
                    <Download className="h-4 w-4" />
                    <span>Descargar Word (.docx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEmailItem(previewItem, previewBlob)}
                    className="inline-flex items-center gap-1.5 rounded border border-sky-500 bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-600"
                  >
                    <Mail className="h-4 w-4" />
                    <span>Enviar por Email</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareItem(previewItem, previewBlob)}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
                  >
                    <Share2 className="h-4 w-4" />
                    <span>Compartir</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
