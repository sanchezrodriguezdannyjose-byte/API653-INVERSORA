import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import {
  DigitalSignatureRecord,
  MinutaSignatureSlot,
  formatSignatureTimestamp,
} from '../data/cierreT2307Data';
import {
  CorrectiveMaintenanceReportRecord,
  formatM3,
  formatPctVe,
  formatYmdToSlashDate,
  getResolvedChronologicalRows,
} from './correctiveReportsHistory';
import {
  ControlledSignatureSlot,
  cleanControlledMultiline,
  cleanControlledText,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { OFFICIAL_LOGO_ASPECT_RATIO, OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';

export type TraceabilityAssetFilter =
  | 'Todos'
  | 'T23-01'
  | 'T23-07'
  | 'T23-04'
  | 'Flota / Equipos'
  | 'SIHO / Gestión';

export interface TraceabilityRow {
  reportId: string;
  code: string;
  revision: string;
  dateYmd: string;
  dateSlash: string;
  assetsLabel: string;
  matchedAssets: string[];
  summary: string;
  keyMilestones: string[];
  progressBadge: string;
  activitiesCount: number;
  photosCount: number;
  videosCount: number;
  normTags: string[];
  tone: 'ok' | 'progress' | 'alert' | 'neutral';
}

export interface FiberCurvePoint {
  dateYmd: string;
  dateSlash: string;
  code: string;
  pct: number;
  label: string;
  note?: string;
}

export interface AssetSummaryRow {
  assetKey: string;
  displayName: string;
  reportsCount: number;
  firstDateSlash: string;
  lastDateSlash: string;
  latestStatus: string;
  keyAchievements: string;
  pendingActions: string;
  photosCount: number;
  videosCount: number;
}

export interface PendingControlItem {
  id: string;
  asset: string;
  item: string;
  normRef: string;
  priority: 'Alta' | 'Media' | 'Seguimiento';
  originDateSlash: string;
  status: string;
}

export interface NormativeRefRow {
  code: string;
  title: string;
  traceabilityRequirement: string;
  evidencedInLogs: string;
}

export interface ConsolidatedTraceabilityData {
  generatedAtLabel: string;
  dateFromYmd: string;
  dateToYmd: string;
  dateRangeLabel: string;
  assetFilter: TraceabilityAssetFilter;
  totalReports: number;
  totalActiveDays: number;
  totalActivities: number;
  totalPhotos: number;
  totalVideos: number;
  sludgeExtractedM3: number;
  sludgeDisposedM3: number;
  sludgeRemainingM3: number;
  sludgeDisposedPct: number;
  latestT2301ProgressLabel: string;
  t2307ClosureStatus: string;
  rows: TraceabilityRow[];
  fiberCurve: FiberCurvePoint[];
  assetSummaries: AssetSummaryRow[];
  pendingItems: PendingControlItem[];
  normativeRows: NormativeRefRow[];
}

export const TRACEABILITY_CONTRACT_META = {
  company: INSTITUTIONAL_META.empresa,
  rif: INSTITUTIONAL_META.rif,
  projectCode: '4600141942',
  specCode: 'GTEC-IM-ET-2023-009 (Rev. 4)',
  plant: 'Planta de Distribución y Llenado Guatire, Estado Miranda',
  scopeLabel: 'Mantenimiento Preventivo (Limpieza e Inspección) de Tanques Atmosféricos',
  defaultDocCode: 'CON-TRAZ-GTEC-001',
};

export const TRACEABILITY_SIGNATURES_STORAGE_KEY = 'sgm_consolidado_trazabilidad_meta_v1';

export interface TraceabilityMetaState {
  docCode: string;
  revision: string;
  executiveNote: string;
  signatures: MinutaSignatureSlot[];
}

export function createDefaultTraceabilityMeta(): TraceabilityMetaState {
  return {
    docCode: TRACEABILITY_CONTRACT_META.defaultDocCode,
    revision: '01',
    executiveNote:
      'Consolidado ejecutivo generado a partir de los reportes diarios oficiales de campo registrados en el período. Permite verificar la trazabilidad cronológica de actividades, avances físicos acumulados, movimiento de lodos, evidencias multimedia y cumplimiento normativo API Std 653 / API 2015–2016 bajo el alcance estricto del contrato vigente.',
    signatures: [
      {
        id: 'traz-sig-1',
        label: 'Elaborado por:',
        name: 'Ing. Danny Sánchez',
        role: 'Ingeniero Residente',
        organization: TRACEABILITY_CONTRACT_META.company,
      },
      {
        id: 'traz-sig-2',
        label: 'Revisado por:',
        name: 'Ing. Yrania Blanco / Juan Álvarez',
        role: 'Planificación / SIHO-A',
        organization: TRACEABILITY_CONTRACT_META.company,
      },
      {
        id: 'traz-sig-3',
        label: 'Aprobado por:',
        name: 'Ing. Samuel Gill',
        role: 'Gerente de Operaciones',
        organization: TRACEABILITY_CONTRACT_META.company,
      },
      {
        id: 'traz-sig-4',
        label: 'Por PDVSA / Inspección:',
        name: 'Ing. Gustavo Fajardo',
        role: 'Inspección Técnica',
        organization: 'PDVSA — Planta Guatire',
      },
    ],
  };
}

export function loadTraceabilityMeta(): TraceabilityMetaState {
  if (typeof window === 'undefined') return createDefaultTraceabilityMeta();
  try {
    const raw = window.localStorage.getItem(TRACEABILITY_SIGNATURES_STORAGE_KEY);
    if (!raw) return createDefaultTraceabilityMeta();
    const parsed = JSON.parse(raw) as Partial<TraceabilityMetaState>;
    const base = createDefaultTraceabilityMeta();
    return {
      docCode: typeof parsed.docCode === 'string' && parsed.docCode.trim() ? parsed.docCode : base.docCode,
      revision: typeof parsed.revision === 'string' && parsed.revision.trim() ? parsed.revision : base.revision,
      executiveNote:
        typeof parsed.executiveNote === 'string' && parsed.executiveNote.trim()
          ? parsed.executiveNote
          : base.executiveNote,
      signatures:
        Array.isArray(parsed.signatures) && parsed.signatures.length > 0
          ? parsed.signatures
          : base.signatures,
    };
  } catch {
    return createDefaultTraceabilityMeta();
  }
}

export function saveTraceabilityMeta(meta: TraceabilityMetaState): boolean {
  if (typeof window === 'undefined') return true;
  try {
    window.localStorage.setItem(TRACEABILITY_SIGNATURES_STORAGE_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

export const NORMATIVE_TRACEABILITY_ROWS: NormativeRefRow[] = [
  {
    code: 'API Std 653 (§4, §6, §12)',
    title: 'Inspección, Evaluación, Reparación y Registros de Tanques',
    traceabilityRequirement:
      'Conservar historial cronológico de apertura, limpieza, hallazgos mecánicos, torque/cierre de bocas de visita y condición de válvulas.',
    evidencedInLogs:
      'Cierre verificado T23-07 (17/12), observación de palanca Ø 6" (18/12) y secuencia progresiva en T23-01.',
  },
  {
    code: 'API Std 2015 / 2016',
    title: 'Ingreso Seguro y Limpieza de Tanques de Almacenamiento',
    traceabilityRequirement:
      'Trazabilidad de control atmosférico, ventilación forzada, extracción/acopio de lodos y disposición final autorizada.',
    evidencedInLogs:
      'Balance base 300 m³ extraídos / 295 m³ dispuestos en Palmoriche (98,33%) y retiro de 9 Big-Bags de fibra.',
  },
  {
    code: 'API RP 575',
    title: 'Prácticas de Inspección para Tanques Atmosféricos',
    traceabilityRequirement:
      'Registro fotográfico y dimensional de recubrimientos, estado externo/interno, accesorios y equipos auxiliares.',
    evidencedInLogs:
      'Diagramas circulares de control T23-01, galerías fechadas y video testigo de retiro de residuos.',
  },
  {
    code: 'ASME PCC-1 / API 650',
    title: 'Ensamblaje de Juntas Bridadas y Tolerancias',
    traceabilityRequirement:
      'Verificación documentada de uniones bridadas, espárragos, empacaduras y secuencia de cierre controlado.',
    evidencedInLogs:
      'Protocolos de cierre mecánico e inspección conjunta aplicados en el Tanque T23-07.',
  },
  {
    code: 'GTEC-IM-ET-2023-009 (Rev. 4)',
    title: 'Especificación Contractual de Mantenimiento Preventivo',
    traceabilityRequirement:
      'Delimitar toda actividad reportada al alcance contractual (Proyecto 4600141942), documentando desvíos para PDVSA.',
    evidencedInLogs:
      'Reportes diarios oficiales codificados, firmables y auditables por fecha, frente y avance físico.',
  },
];

function compactText(raw: string, maxLen = 210): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.65 ? cut.slice(0, lastSpace) : cut).trim()}...`;
}

function detectAssets(r: CorrectiveMaintenanceReportRecord): string[] {
  const blob = `${r.asset} ${r.activeFrontsLabel ?? ''} ${r.activityMain} ${r.operationalSynthesis ?? ''}`.toUpperCase();
  const out: string[] = [];
  if (/T[\s-]?23[\s-]?0?1\b/.test(blob)) out.push('T23-01');
  if (/T[\s-]?23[\s-]?0?7\b/.test(blob)) out.push('T23-07');
  if (/T[\s-]?23[\s-]?0?4\b/.test(blob)) out.push('T23-04');
  if (/FLOTA|MACK|VACUUM|CISTERNA|DONGFENG|JAC|MILLER|CAT\b|GENERADOR|GALP[OÓ]N|CAMI[OÓ]N|TALLER/.test(blob)) {
    out.push('Flota / Equipos');
  }
  if (/SIHO|SIAHO|CHARLA|INDUCCI[OÓ]N|EPP|LOTO|PERMISO|AMBIENTE/.test(blob)) {
    out.push('SIHO / Gestión');
  }
  return out.length > 0 ? out : ['SIHO / Gestión'];
}

function detectNormTags(r: CorrectiveMaintenanceReportRecord): string[] {
  const blob = `${r.asset} ${r.activityMain} ${r.operationalSynthesis ?? ''} ${r.objective} ${r.environmentalContinuityNote ?? ''}`.toUpperCase();
  const tags: string[] = ['GTEC-009'];
  if (/API\s*653|VALV|VÁLV|BRIDA|MANHOLE|DRENAJE|CIERRE|ESPA|ESPÁ|INSPECCI|T23-07|FONDO/.test(blob)) {
    tags.push('API 653');
  }
  if (/LODO|BIG-BAG|BIG BAG|FIBRA|SANEAMIENTO|DESGASIF|LIMPIEZA|PALMORICHE|RESIDUO/.test(blob)) {
    tags.push('API 2015/2016');
  }
  if (/SIHO|SIAHO|CHARLA|EPP|CERO ACCIDENTES|0 INCIDENTES|INDUCCI/.test(blob)) {
    tags.push('SIHO');
  }
  if (/TORQUE|PCC-1|BRIDA|ESPÁRRAGO|ESPARRAGO/.test(blob)) {
    tags.push('ASME PCC-1');
  }
  return tags;
}

function extractT2301PctFromReport(r: CorrectiveMaintenanceReportRecord): number | null {
  const text = `${r.keyProgressValue ?? ''} ${r.operationalSynthesis ?? ''}`;
  // Avoid mistakenly picking T23-07 "100%" closure as T23-01 fiber removal
  if (r.dateYmd === '2026-12-17') {
    const m = text.match(/~?\s*(86[.,]\d|8[0-9][.,]\d|7[0-9][.,]\d)\s*%/);
    return m ? Number(m[1].replace(',', '.')) : null;
  }
  if (r.keyProgressValue) {
    const m = r.keyProgressValue.match(/(\d{2}(?:[.,]\d+)?)\s*%/);
    if (m) {
      const n = Number(m[1].replace(',', '.'));
      if (n >= 50 && n <= 100) return n;
    }
  }
  return null;
}

function resolveRowTone(r: CorrectiveMaintenanceReportRecord): 'ok' | 'progress' | 'alert' | 'neutral' {
  const blob = `${r.keyProgressValue ?? ''} ${r.activityMain}`.toLowerCase();
  if (blob.includes('cerrado') || blob.includes('100%') || r.sludgeMovements.some((s) => s.kind === 'disposed')) {
    return 'ok';
  }
  if (blob.includes('hallazgo') || blob.includes('pendiente') || blob.includes('alerta')) {
    return 'alert';
  }
  if (blob.includes('ejecut') || blob.includes('big-bag') || blob.includes('%')) {
    return 'progress';
  }
  return 'neutral';
}

function buildRowSummaryAndMilestones(r: CorrectiveMaintenanceReportRecord): {
  summary: string;
  keyMilestones: string[];
} {
  const chrono = getResolvedChronologicalRows(r);
  const keyMilestones: string[] = [];

  if (chrono.length > 0) {
    for (const row of chrono.slice(0, 4)) {
      const head = row.frontEquipment.replace(/\s*\n\s*/g, ' — ').trim();
      const status = row.statusAdvance.replace(/\s*\n\s*/g, ' ').trim();
      keyMilestones.push(`${head}${status ? ` (${status})` : ''}`);
    }
  } else {
    for (const act of r.activities.slice(0, 4)) {
      keyMilestones.push(`${act.activity}: ${act.statusLabel}`);
    }
  }

  let summary = '';
  if (r.sludgeMovements.length > 0 && r.dateYmd === '2026-11-30') {
    const ext = r.sludgeMovements.find((s) => s.kind === 'extracted')?.volumeM3 ?? 0;
    const disp = r.sludgeMovements.find((s) => s.kind === 'disposed')?.volumeM3 ?? 0;
    const rem = r.sludgeMovements.find((s) => s.kind === 'remaining')?.volumeM3 ?? 0;
    summary = `Línea base de saneamiento en ${r.asset}: ${formatM3(ext)} extraídos, ${formatM3(disp)} dispuestos en Palmoriche y ${formatM3(rem)} remanentes en fosa.`;
  } else {
    summary = compactText(r.operationalSynthesis || r.objective || r.activityMain, 235);
  }

  return { summary, keyMilestones };
}

export function buildConsolidatedTraceabilityData(
  reports: CorrectiveMaintenanceReportRecord[],
  assetFilter: TraceabilityAssetFilter = 'Todos',
  dateFromYmd?: string,
  dateToYmd?: string
): ConsolidatedTraceabilityData {
  const sortedAsc = [...reports].sort((a, b) => a.dateYmd.localeCompare(b.dateYmd));

  // Sludge baseline across full repository (always exact, never double-counted)
  let sludgeExtractedM3 = 0;
  let sludgeDisposedM3 = 0;
  for (const r of sortedAsc) {
    for (const s of r.sludgeMovements ?? []) {
      if (s.kind === 'extracted' && s.volumeM3 > sludgeExtractedM3) sludgeExtractedM3 = s.volumeM3;
      if (s.kind === 'disposed' && s.volumeM3 > sludgeDisposedM3) sludgeDisposedM3 = s.volumeM3;
    }
  }
  const sludgeRemainingM3 = Math.max(0, Math.round((sludgeExtractedM3 - sludgeDisposedM3) * 100) / 100);
  const sludgeDisposedPct =
    sludgeExtractedM3 > 0 ? Math.round((sludgeDisposedM3 / sludgeExtractedM3) * 10000) / 100 : 0;

  // Apply date & asset filters
  const filtered = sortedAsc.filter((r) => {
    if (dateFromYmd && r.dateYmd < dateFromYmd) return false;
    if (dateToYmd && r.dateYmd > dateToYmd) return false;
    if (assetFilter !== 'Todos') {
      const assets = detectAssets(r);
      if (!assets.includes(assetFilter)) return false;
    }
    return true;
  });

  const rows: TraceabilityRow[] = filtered.map((r) => {
    const chrono = getResolvedChronologicalRows(r);
    const { summary, keyMilestones } = buildRowSummaryAndMilestones(r);
    const matchedAssets = detectAssets(r);
    const progressBadge =
      r.keyProgressValue?.trim() ||
      (r.sludgeMovements.length > 0 ? '300 m³ / 98,33% dispuesto' : 'Registrado');
    return {
      reportId: r.id,
      code: r.code,
      revision: r.revision,
      dateYmd: r.dateYmd,
      dateSlash: formatYmdToSlashDate(r.dateYmd),
      assetsLabel: r.activeFrontsLabel || r.asset,
      matchedAssets,
      summary,
      keyMilestones,
      progressBadge,
      activitiesCount: chrono.length > 0 ? chrono.length : r.activities.length,
      photosCount: r.photoWitnesses?.length ?? 0,
      videosCount: r.videoWitnesses?.length ?? 0,
      normTags: detectNormTags(r),
      tone: resolveRowTone(r),
    };
  });

  // T23-01 fiber removal evolution curve from filtered/all T23-01 reports
  const fiberCurve: FiberCurvePoint[] = [];
  for (const r of sortedAsc) {
    if (!detectAssets(r).includes('T23-01')) continue;
    const pct = extractT2301PctFromReport(r);
    if (pct === null) continue;
    const note =
      r.dateYmd === '2026-12-17'
        ? 'Estimado textual previo (~86,9%)'
        : r.dateYmd === '2026-12-18'
          ? 'Diagrama ref. 17/12 (737,51 / 882,89 m²) — conciliar'
          : undefined;
    fiberCurve.push({
      dateYmd: r.dateYmd,
      dateSlash: formatYmdToSlashDate(r.dateYmd),
      code: r.code,
      pct,
      label: r.keyProgressValue || `${formatPctVe(pct)}`,
      note,
    });
  }

  // Asset-level rollups
  const assetBuckets: Array<{
    key: string;
    displayName: string;
    defaultAchievements: string;
    defaultPending: string;
  }> = [
    {
      key: 'T23-01',
      displayName: 'Tanque T23-01 (Frente Activo)',
      defaultAchievements:
        '300 m³ de lodos extraídos (295 m³ dispuestos en Palmoriche), remoción progresiva de fibra (~83,5% en plano ref. 17/12) y retiro de 9 Big-Bags.',
      defaultPending:
        'Conciliar metraje final de fibra (~83,5% vs. ~86,9%), completar saldo pendiente, evacuar 5 m³ remanentes de lodos y cerrar rutograma Guatire–Palmoriche.',
    },
    {
      key: 'T23-07',
      displayName: 'Tanque T23-07 (Cierre y Entrega)',
      defaultAchievements:
        'Cierre mecánico e inspección conjunta completados (17/12/2026) con registro fotográfico y documental API Std 653.',
      defaultPending:
        'Reposición de palanca de accionamiento en válvula de bola bridada Ø 6" de drenaje de fondo (hallazgo menor 18/12/2026).',
    },
    {
      key: 'T23-04',
      displayName: 'Tanque T23-04 (Próximo Inicio)',
      defaultAchievements:
        'Priorizado por Gerencia (10/12/2026) para arranque preventivo bajo expediente inicial API 653.',
      defaultPending:
        'Emitir Acta/Minuta de Apertura, LOTO, medición 4 gases y Checklist FOR-INI-03 antes de ingresar.',
    },
    {
      key: 'Flota / Equipos',
      displayName: 'Flota, Equipos y Resguardo',
      defaultAchievements:
        'Lavado integral de flota (Mack A89ED9P, Dongfeng A45AW2R, JAC A75ER1P), resguardo Miller CAT #09 en Galpón Guatire y purga de sistema de enfriamiento.',
      defaultPending:
        'Seguimiento fotográfico diario del refrigerante en frío y retorno del generador CAT 12,5 kVA desde taller técnico.',
    },
    {
      key: 'SIHO / Gestión',
      displayName: 'SIHO-A, Permisología y Control',
      defaultAchievements:
        'Charlas preventivas diarias, inducciones SIHO, uso de EPP y cierre de período con 0 accidentes reportados.',
      defaultPending:
        'Mantener evidencia diaria de permisos, trazabilidad fotográfica y control de límites contractuales.',
    },
  ];

  const assetSummaries: AssetSummaryRow[] = assetBuckets
    .map((bucket) => {
      const matched = filtered.filter((r) => detectAssets(r).includes(bucket.key));
      if (matched.length === 0) return null;
      const first = matched[0];
      const last = matched[matched.length - 1];
      const photosCount = matched.reduce((acc, r) => acc + (r.photoWitnesses?.length ?? 0), 0);
      const videosCount = matched.reduce((acc, r) => acc + (r.videoWitnesses?.length ?? 0), 0);
      const latestStatus =
        bucket.key === 'T23-07'
          ? 'Cerrado (100%) — 1 obs. menor'
          : bucket.key === 'T23-01'
            ? last.keyProgressValue || 'En ejecución'
            : bucket.key === 'T23-04'
              ? 'En alistamiento'
              : bucket.key === 'Flota / Equipos'
                ? 'Operativo / En resguardo'
                : '0 Incidentes';
      return {
        assetKey: bucket.key,
        displayName: bucket.displayName,
        reportsCount: matched.length,
        firstDateSlash: formatYmdToSlashDate(first.dateYmd),
        lastDateSlash: formatYmdToSlashDate(last.dateYmd),
        latestStatus,
        keyAchievements: bucket.defaultAchievements,
        pendingActions: bucket.defaultPending,
        photosCount,
        videosCount,
      };
    })
    .filter((x): x is AssetSummaryRow => x !== null);

  const pendingItems: PendingControlItem[] = [
    {
      id: 'pend-1',
      asset: 'T23-01',
      item: 'Conciliación métrica final de remoción de fibra de vidrio (~83,5% en diagrama ref. 17/12 vs. ~86,9% estimado textual previo).',
      normRef: 'API Std 653 §4.4',
      priority: 'Alta',
      originDateSlash: '18/12/2026',
      status: 'Por conciliar en sitio',
    },
    {
      id: 'pend-2',
      asset: 'T23-01',
      item: 'Elaboración urgente del rutograma Planta Guatire – Centro Palmoriche (kilometraje) para soporte de valuaciones.',
      normRef: 'GTEC-IM-ET-2023-009',
      priority: 'Alta',
      originDateSlash: '18/12/2026',
      status: 'En gestión (Ingeniería)',
    },
    {
      id: 'pend-3',
      asset: 'T23-01',
      item: 'Disposición final de los 5,00 m³ remanentes de lodos en fosa de contención (saldo de 300,00 m³ extraídos).',
      normRef: 'API 2015 / 2016',
      priority: 'Media',
      originDateSlash: '30/11/2026',
      status: 'Pendiente traslado',
    },
    {
      id: 'pend-4',
      asset: 'T23-07',
      item: 'Reposición de palanca de accionamiento en vástago cuadrado de válvula de bola bridada Ø 6" (drenaje de fondo).',
      normRef: 'API Std 653 §6.3',
      priority: 'Media',
      originDateSlash: '18/12/2026',
      status: 'Pendiente reposición',
    },
    {
      id: 'pend-5',
      asset: 'Flota / Equipos',
      item: 'Retorno del generador diésel Caterpillar Pro CAT 12,5 kVA tras mantenimiento en taller externo y foto diaria de refrigerante en frío.',
      normRef: 'Control Preventivo',
      priority: 'Seguimiento',
      originDateSlash: '18/12/2026',
      status: 'En seguimiento',
    },
  ];

  const totalActivities = rows.reduce((acc, r) => acc + r.activitiesCount, 0);
  const totalPhotos = rows.reduce((acc, r) => acc + r.photosCount, 0);
  const totalVideos = rows.reduce((acc, r) => acc + r.videosCount, 0);
  const uniqueDays = new Set(rows.map((r) => r.dateYmd)).size;
  const firstYmd = rows[0]?.dateYmd ?? '';
  const lastYmd = rows[rows.length - 1]?.dateYmd ?? '';
  const dateRangeLabel =
    firstYmd && lastYmd
      ? `${formatYmdToSlashDate(firstYmd)} al ${formatYmdToSlashDate(lastYmd)}`
      : 'Sin reportes en el rango seleccionado';

  const latestChartPoint = [...fiberCurve].reverse().find((p) => p.dateYmd === '2026-12-18') ?? fiberCurve[fiberCurve.length - 1];
  const latestT2301ProgressLabel = latestChartPoint
    ? `~${formatPctVe(latestChartPoint.pct)}`
    : 'En ejecución';

  const d = new Date();
  const generatedAtLabel = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

  return {
    generatedAtLabel,
    dateFromYmd: firstYmd,
    dateToYmd: lastYmd,
    dateRangeLabel,
    assetFilter,
    totalReports: rows.length,
    totalActiveDays: uniqueDays,
    totalActivities,
    totalPhotos,
    totalVideos,
    sludgeExtractedM3,
    sludgeDisposedM3,
    sludgeRemainingM3,
    sludgeDisposedPct,
    latestT2301ProgressLabel,
    t2307ClosureStatus: 'Cerrado 100% (17/12) · 1 obs. menor',
    rows,
    fiberCurve,
    assetSummaries,
    pendingItems,
    normativeRows: NORMATIVE_TRACEABILITY_ROWS,
  };
}

// ============================================================================
// PDF EXPORTER (LANDSCAPE LETTER — OFFICIAL CONTROLLED FORMAT)
// ============================================================================

const MARGIN_X = 12;
const PAGE_W = 279.4;
const PAGE_H = 215.9;
const USABLE_W = PAGE_W - MARGIN_X * 2;
const HEAD_BG: [number, number, number] = [23, 23, 23];
const BORDER_RGB: [number, number, number] = [203, 213, 225];
const SOFT_RGB: [number, number, number] = [248, 250, 252];
const SLATE_800: [number, number, number] = [30, 41, 59];
const SLATE_900: [number, number, number] = [15, 23, 42];

function getLastTableY(doc: jsPDF, fallback: number): number {
  const anyDoc = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return typeof anyDoc.lastAutoTable?.finalY === 'number' ? anyDoc.lastAutoTable.finalY : fallback;
}

function mapSignaturesForPdf(slots: MinutaSignatureSlot[]): ControlledSignatureSlot[] {
  return slots.map((s) => ({
    label: s.label,
    name: s.name,
    role: s.role,
    organization: s.organization,
    signatureDataUrl: s.signature?.dataUrl,
    signatureWidth: s.signature?.width,
    signatureHeight: s.signature?.height,
    signatureSignedAt: s.signature?.signedAt ? formatSignatureTimestamp(s.signature.signedAt) : undefined,
  }));
}

function ensureSpace(
  doc: jsPDF,
  y: number,
  needed: number,
  headerOpts: Parameters<typeof drawControlledDocHeader>[1],
  headerGeom: ReturnType<typeof drawControlledDocHeader>
): number {
  if (y + needed <= PAGE_H - 18) return y;
  doc.addPage();
  drawControlledDocHeader(doc, headerOpts, headerGeom);
  return headerGeom.contentTopY;
}

export function buildConsolidatedTraceabilityPdfDoc(
  data: ConsolidatedTraceabilityData,
  meta: TraceabilityMetaState
): jsPDF {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const headerOpts = {
    title: 'REPORTE CONSOLIDADO DE TRAZABILIDAD Y AVANCES POR FECHA',
    subtitle: `Período: ${data.dateRangeLabel} · Activo: ${data.assetFilter} · Proyecto ${TRACEABILITY_CONTRACT_META.projectCode} · ${TRACEABILITY_CONTRACT_META.specCode}`,
    documentCode: meta.docCode,
    revision: meta.revision,
    issueDateLabel: data.generatedAtLabel,
    companyName: TRACEABILITY_CONTRACT_META.company,
    companyRif: TRACEABILITY_CONTRACT_META.rif,
    marginX: MARGIN_X,
  };
  const geom = drawControlledDocHeader(doc, headerOpts);
  let y = geom.contentTopY;

  y = drawControlledCalloutBox(
    doc,
    y,
    MARGIN_X,
    USABLE_W,
    'SÍNTESIS EJECUTIVA Y ALCANCE CONTRACTUAL:',
    meta.executiveNote,
    'amber'
  );
  y += 4;

  // Compact KPI summary strip table
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    tableWidth: USABLE_W,
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.0, lineColor: BORDER_RGB, lineWidth: 0.25, halign: 'center' },
    headStyles: { fillColor: SOFT_RGB, textColor: SLATE_900, fontSize: 6.7, fontStyle: 'bold' },
    bodyStyles: { fontStyle: 'bold', textColor: SLATE_900, fontSize: 8.6 },
    head: [[
      'Reportes / Jornadas',
      'Actividades Trazadas',
      'Evidencias (Fotos / Video)',
      'Balance de Lodos T23-01',
      'Fibra T23-01 (Últ. Plano)',
      'Estado T23-07',
    ]],
    body: [[
      `${data.totalReports} rep. (${data.totalActiveDays} días)`,
      `${data.totalActivities} registros`,
      `${data.totalPhotos} fotos · ${data.totalVideos} vid.`,
      `${formatM3(data.sludgeDisposedM3)} / ${formatM3(data.sludgeExtractedM3)} (${formatPctVe(data.sludgeDisposedPct)})`,
      data.latestT2301ProgressLabel,
      cleanControlledText(data.t2307ClosureStatus),
    ]],
  });
  y = getLastTableY(doc, y) + 5;

  // Chronological Traceability Matrix
  y = drawControlledSectionHeading(
    doc,
    y,
    `1. MATRIZ CRONOLÓGICA CONSOLIDADA — ACTIVIDADES POR FECHA Y AVANCES (${data.rows.length} REPORTES)`,
    MARGIN_X,
    USABLE_W
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.1, fontStyle: 'bold' },
    styles: { fontSize: 6.6, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800, valign: 'top' },
    columnStyles: {
      0: { cellWidth: 20, fontStyle: 'bold', halign: 'center' },
      1: { cellWidth: 31, fontStyle: 'bold', halign: 'center' },
      2: { cellWidth: 42 },
      3: { cellWidth: 88 },
      4: { cellWidth: 29, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 19, halign: 'center' },
      6: { cellWidth: USABLE_W - 229, halign: 'center' },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Fecha', 'Código / Rev.', 'Frentes / Activos', 'Resumen Ejecutivo de Actividades Logradas', 'Hito / Avance', 'Evidencia', 'Normativa']],
    body: data.rows.map((row) => [
      row.dateSlash,
      `${row.code}\nRev. ${row.revision}`,
      cleanControlledText(row.assetsLabel),
      cleanControlledText(row.summary),
      cleanControlledText(row.progressBadge),
      `${row.activitiesCount} act.\n${row.photosCount} fot.${row.videosCount > 0 ? ` / ${row.videosCount} vid.` : ''}`,
      cleanControlledText(row.normTags.join(' · ')),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  // Asset Summary + T23-01 Fiber Curve
  if (data.assetSummaries.length > 0) {
    y = ensureSpace(doc, y, 48, headerOpts, geom);
    y = drawControlledSectionHeading(doc, y, '2. RESUMEN CONSOLIDADO POR ACTIVO / FRENTE', MARGIN_X, USABLE_W);
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
      tableWidth: USABLE_W,
      theme: 'grid',
      headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.0 },
      styles: { fontSize: 6.6, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
      columnStyles: {
        0: { cellWidth: 44, fontStyle: 'bold', textColor: SLATE_900 },
        1: { cellWidth: 32, halign: 'center' },
        2: { cellWidth: 32, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 74 },
        4: { cellWidth: USABLE_W - 182 },
      },
      didDrawPage: (d) => {
        if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
      },
      head: [['Activo / Frente', 'Cobertura', 'Estado Actual', 'Logros Principales Consolidados', 'Pendientes / Seguimiento']],
      body: data.assetSummaries.map((a) => [
        cleanControlledText(a.displayName),
        `${a.firstDateSlash}\n→ ${a.lastDateSlash} (${a.reportsCount})`,
        cleanControlledText(a.latestStatus),
        cleanControlledText(a.keyAchievements),
        cleanControlledText(a.pendingActions),
      ]),
    });
    y = getLastTableY(doc, y) + 5;
  }

  // Pending Controls
  y = ensureSpace(doc, y, 46, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '3. PENDIENTES ABIERTOS Y TRAZABILIDAD DE CONTROL', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.0 },
    styles: { fontSize: 6.6, cellPadding: 1.6, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 28, fontStyle: 'bold', halign: 'center' },
      1: { cellWidth: 112 },
      2: { cellWidth: 34 },
      3: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 24, halign: 'center' },
      5: { cellWidth: USABLE_W - 218, halign: 'center' },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Activo', 'Descripción del Pendiente / Control', 'Norma', 'Prioridad', 'Origen', 'Estado']],
    body: data.pendingItems.map((p) => [
      cleanControlledText(p.asset),
      cleanControlledText(p.item),
      cleanControlledText(p.normRef),
      cleanControlledText(p.priority),
      p.originDateSlash,
      cleanControlledText(p.status),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  // Normative Compliance Matrix
  y = ensureSpace(doc, y, 48, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '4. MARCO NORMATIVO DE REPORTES Y TRAZABILIDAD', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.0 },
    styles: { fontSize: 6.6, cellPadding: 1.6, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 52, fontStyle: 'bold' },
      2: { cellWidth: 82 },
      3: { cellWidth: USABLE_W - 180 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Norma / Especificación', 'Alcance', 'Requisito de Trazabilidad', 'Evidencia en Reportes Consolidados']],
    body: data.normativeRows.map((n) => [
      cleanControlledText(n.code),
      cleanControlledText(n.title),
      cleanControlledText(n.traceabilityRequirement),
      cleanControlledText(n.evidencedInLogs),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  // Signatures
  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '5. CONTROL DE APROBACIÓN Y FIRMAS', MARGIN_X, USABLE_W);
  drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, mapSignaturesForPdf(meta.signatures));

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: meta.docCode,
    revision: meta.revision,
    dateLabel: data.generatedAtLabel,
    companyName: TRACEABILITY_CONTRACT_META.company,
    companyRif: TRACEABILITY_CONTRACT_META.rif,
    extraNote: `Consolidado ${data.dateRangeLabel}`,
  });
  return doc;
}

export function exportConsolidatedTraceabilityPdf(
  data: ConsolidatedTraceabilityData,
  meta: TraceabilityMetaState
): void {
  const doc = buildConsolidatedTraceabilityPdfDoc(data, meta);
  doc.save(`REPORTE_CONSOLIDADO_TRAZABILIDAD_${data.dateToYmd || 'ACTUAL'}.pdf`);
}

// ============================================================================
// WORD (.DOCX) EXPORTER (LANDSCAPE LETTER — OFFICIAL CONTROLLED FORMAT)
// ============================================================================

const USABLE_W_TWIPS = 14400; // Landscape Letter 11in - 1in margins
const FONT_FAMILY = 'Calibri';
const HEAD_HEX = '171717';
const SOFT_HEX = 'F8FAFC';
const MUTED_HEX = 'F1F5F9';
const BORDER_HEX = 'CBD5E1';
const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX };
const cellBorders = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };

function base64DataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function fitPx(w: number, h: number, maxW: number, maxH: number): { width: number; height: number } {
  const ratio = Math.max(1, w) / Math.max(1, h);
  let outW = maxW;
  let outH = maxW / ratio;
  if (outH > maxH) {
    outH = maxH;
    outW = maxH * ratio;
  }
  return { width: Math.max(16, Math.round(outW)), height: Math.max(12, Math.round(outH)) };
}

function sigToImg(sig?: DigitalSignatureRecord): { bytes: Uint8Array; type: 'png' | 'jpg'; width: number; height: number } | null {
  if (!sig?.dataUrl || !sig.width || !sig.height) return null;
  try {
    return {
      bytes: base64DataUrlToBytes(sig.dataUrl),
      type: sig.dataUrl.startsWith('data:image/jpeg') ? 'jpg' : 'png',
      width: sig.width,
      height: sig.height,
    };
  } catch {
    return null;
  }
}

function txtCell(
  text: string,
  opts?: { bold?: boolean; fill?: string; color?: string; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; width?: number }
): TableCell {
  return new TableCell({
    width: opts?.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    borders: cellBorders,
    shading: opts?.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill } : undefined,
    margins: { top: 60, bottom: 60, left: 90, right: 90 },
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: cleanControlledMultiline(text),
            font: FONT_FAMILY,
            size: opts?.size ?? 15,
            bold: opts?.bold ?? false,
            color: opts?.color ?? '1E293B',
          }),
        ],
      }),
    ],
  });
}

function sectionTitle(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 160, after: 70 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' } },
    children: [new TextRun({ text, font: FONT_FAMILY, size: 18, bold: true, color: '0F172A' })],
  });
}

export async function buildConsolidatedTraceabilityDocxBlob(
  data: ConsolidatedTraceabilityData,
  meta: TraceabilityMetaState
): Promise<Blob> {
  const logoW = 2000;
  const ctrlW = 3100;
  const midW = USABLE_W_TWIPS - logoW - ctrlW;
  const logoH = Math.round(80 / OFFICIAL_LOGO_ASPECT_RATIO);
  let logoBytes: Uint8Array | null = null;
  try {
    logoBytes = base64DataUrlToBytes(OFFICIAL_LOGO_PNG_BASE64);
  } catch {
    logoBytes = null;
  }

  const ctrlRow = (k: string, v: string) =>
    new TableRow({
      children: [
        txtCell(k, { bold: true, fill: MUTED_HEX, size: 14, width: 1050 }),
        txtCell(v, { bold: k === 'Código:', size: 14, width: ctrlW - 1050 }),
      ],
    });

  const headerTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [logoW, midW, ctrlW],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: logoW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: cellBorders,
            margins: { top: 60, bottom: 60, left: 60, right: 60 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: logoBytes
                  ? [new ImageRun({ type: 'png', data: logoBytes, transformation: { width: 80, height: logoH } })]
                  : [new TextRun({ text: 'ILE', bold: true, size: 22 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: midW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: cellBorders,
            margins: { top: 80, bottom: 80, left: 140, right: 140 },
            children: [
              new Paragraph({
                spacing: { after: 30 },
                children: [new TextRun({ text: `${TRACEABILITY_CONTRACT_META.company.toUpperCase()} | ${TRACEABILITY_CONTRACT_META.rif}`, font: FONT_FAMILY, size: 15, bold: true, color: 'B91C1C' })],
              }),
              new Paragraph({
                spacing: { after: 30 },
                children: [new TextRun({ text: 'REPORTE CONSOLIDADO DE TRAZABILIDAD Y AVANCES POR FECHA', font: FONT_FAMILY, size: 21, bold: true, color: '0F172A' })],
              }),
              new Paragraph({
                children: [new TextRun({ text: `Período: ${data.dateRangeLabel} · Activo: ${data.assetFilter} · Proyecto ${TRACEABILITY_CONTRACT_META.projectCode} · ${TRACEABILITY_CONTRACT_META.specCode}`, font: FONT_FAMILY, size: 14, color: '475569' })],
              }),
            ],
          }),
          new TableCell({
            width: { size: ctrlW, type: WidthType.DXA },
            borders: cellBorders,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            children: [
              new Table({
                width: { size: ctrlW, type: WidthType.DXA },
                layout: TableLayoutType.FIXED,
                columnWidths: [1050, ctrlW - 1050],
                rows: [
                  ctrlRow('Código:', meta.docCode),
                  ctrlRow('Revisión:', meta.revision),
                  ctrlRow('Emisión:', data.generatedAtLabel),
                  ctrlRow('Página:', 'Automática'),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const sigCols = Math.max(1, meta.signatures.length);
  const sigW = Math.floor(USABLE_W_TWIPS / sigCols);
  const sigWidths = meta.signatures.map((_, i) => (i === sigCols - 1 ? USABLE_W_TWIPS - sigW * (sigCols - 1) : sigW));
  const sigTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: sigWidths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: meta.signatures.map((sig, i) => {
          const bin = sigToImg(sig.signature);
          const fit = bin ? fitPx(bin.width, bin.height, 130, 46) : null;
          const children: Paragraph[] = [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: bin && fit ? 40 : 380 },
              children: [new TextRun({ text: sig.label, font: FONT_FAMILY, size: 14, bold: true, color: '475569' })],
            }),
          ];
          if (bin && fit) {
            children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: bin.type, data: bin.bytes, transformation: fit })] }));
          }
          children.push(
            new Paragraph({ alignment: AlignmentType.CENTER, border: { top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' } }, children: [new TextRun({ text: sig.name, font: FONT_FAMILY, size: 14, bold: true })] }),
            new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: sig.role, font: FONT_FAMILY, size: 13, color: '475569' })] }),
            new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: sig.organization, font: FONT_FAMILY, size: 12, color: '64748B' })] })
          );
          if (sig.signature?.signedAt) {
            children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Firmado: ${formatSignatureTimestamp(sig.signature.signedAt)}`, font: FONT_FAMILY, size: 11, color: '047857' })] }));
          }
          return new TableCell({
            width: { size: sigWidths[i], type: WidthType.DXA },
            borders: cellBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: SOFT_HEX },
            margins: { top: 70, bottom: 70, left: 60, right: 60 },
            children,
          });
        }),
      }),
    ],
  });

  const colW = [1150, 1750, 2350, 4950, 1650, 1150, 1400];
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { orientation: PageOrientation.LANDSCAPE },
            margin: { top: 640, right: 640, bottom: 640, left: 640 },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX } },
                children: [
                  new TextRun({
                    text: `${TRACEABILITY_CONTRACT_META.company.toUpperCase()} · ${TRACEABILITY_CONTRACT_META.rif} · ${meta.docCode} · Rev. ${meta.revision} · ${data.generatedAtLabel}`,
                    font: FONT_FAMILY,
                    size: 13,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        children: [
          headerTable,
          new Paragraph({
            spacing: { before: 120, after: 80 },
            children: [
              new TextRun({ text: 'SÍNTESIS EJECUTIVA: ', font: FONT_FAMILY, size: 15, bold: true, color: '78350F' }),
              new TextRun({ text: meta.executiveNote, font: FONT_FAMILY, size: 15, color: '1E293B' }),
            ],
          }),
          sectionTitle(`1. MATRIZ CRONOLÓGICA CONSOLIDADA (${data.rows.length} REPORTES)`),
          new Table({
            width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: colW,
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  txtCell('Fecha', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER, width: colW[0] }),
                  txtCell('Código / Rev.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER, width: colW[1] }),
                  txtCell('Frentes / Activos', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', width: colW[2] }),
                  txtCell('Resumen Ejecutivo de Actividades Logradas', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', width: colW[3] }),
                  txtCell('Hito / Avance', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER, width: colW[4] }),
                  txtCell('Evidencia', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER, width: colW[5] }),
                  txtCell('Normativa', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER, width: colW[6] }),
                ],
              }),
              ...data.rows.map(
                (r) =>
                  new TableRow({
                    cantSplit: true,
                    children: [
                      txtCell(r.dateSlash, { bold: true, align: AlignmentType.CENTER, size: 13, width: colW[0] }),
                      txtCell(`${r.code}\nRev. ${r.revision}`, { bold: true, align: AlignmentType.CENTER, size: 12, width: colW[1] }),
                      txtCell(r.assetsLabel, { size: 13, width: colW[2] }),
                      txtCell(r.summary, { size: 13, width: colW[3] }),
                      txtCell(r.progressBadge, { bold: true, align: AlignmentType.CENTER, size: 12, width: colW[4] }),
                      txtCell(`${r.activitiesCount} act.\n${r.photosCount} fot.${r.videosCount > 0 ? ` / ${r.videosCount} vid.` : ''}`, { align: AlignmentType.CENTER, size: 12, width: colW[5] }),
                      txtCell(r.normTags.join(' · '), { align: AlignmentType.CENTER, size: 11, width: colW[6] }),
                    ],
                  })
              ),
            ],
          }),
          sectionTitle('2. RESUMEN CONSOLIDADO POR ACTIVO / FRENTE'),
          new Table({
            width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [2500, 1800, 1900, 4200, 4000],
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  txtCell('Activo / Frente', { bold: true, fill: HEAD_HEX, color: 'FFFFFF' }),
                  txtCell('Cobertura', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER }),
                  txtCell('Estado', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER }),
                  txtCell('Logros Principales', { bold: true, fill: HEAD_HEX, color: 'FFFFFF' }),
                  txtCell('Pendientes / Seguimiento', { bold: true, fill: HEAD_HEX, color: 'FFFFFF' }),
                ],
              }),
              ...data.assetSummaries.map(
                (a) =>
                  new TableRow({
                    children: [
                      txtCell(a.displayName, { bold: true, size: 13 }),
                      txtCell(`${a.firstDateSlash} → ${a.lastDateSlash} (${a.reportsCount})`, { align: AlignmentType.CENTER, size: 12 }),
                      txtCell(a.latestStatus, { bold: true, align: AlignmentType.CENTER, size: 12 }),
                      txtCell(a.keyAchievements, { size: 12 }),
                      txtCell(a.pendingActions, { size: 12 }),
                    ],
                  })
              ),
            ],
          }),
          sectionTitle('3. PENDIENTES ABIERTOS Y TRAZABILIDAD DE CONTROL'),
          new Table({
            width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [1700, 5800, 2100, 1400, 1500, 1900],
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  txtCell('Activo', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER }),
                  txtCell('Descripción', { bold: true, fill: HEAD_HEX, color: 'FFFFFF' }),
                  txtCell('Norma', { bold: true, fill: HEAD_HEX, color: 'FFFFFF' }),
                  txtCell('Prioridad', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER }),
                  txtCell('Origen', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER }),
                  txtCell('Estado', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER }),
                ],
              }),
              ...data.pendingItems.map(
                (p) =>
                  new TableRow({
                    children: [
                      txtCell(p.asset, { bold: true, align: AlignmentType.CENTER, size: 12 }),
                      txtCell(p.item, { size: 12 }),
                      txtCell(p.normRef, { size: 12 }),
                      txtCell(p.priority, { bold: true, align: AlignmentType.CENTER, size: 12 }),
                      txtCell(p.originDateSlash, { align: AlignmentType.CENTER, size: 12 }),
                      txtCell(p.status, { align: AlignmentType.CENTER, size: 12 }),
                    ],
                  })
              ),
            ],
          }),
          sectionTitle('4. MARCO NORMATIVO DE REPORTES Y TRAZABILIDAD'),
          new Table({
            width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [2700, 3100, 4400, 4200],
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  txtCell('Norma', { bold: true, fill: HEAD_HEX, color: 'FFFFFF' }),
                  txtCell('Alcance', { bold: true, fill: HEAD_HEX, color: 'FFFFFF' }),
                  txtCell('Requisito de Trazabilidad', { bold: true, fill: HEAD_HEX, color: 'FFFFFF' }),
                  txtCell('Evidencia en Reportes', { bold: true, fill: HEAD_HEX, color: 'FFFFFF' }),
                ],
              }),
              ...data.normativeRows.map(
                (n) =>
                  new TableRow({
                    children: [
                      txtCell(n.code, { bold: true, size: 12 }),
                      txtCell(n.title, { size: 12 }),
                      txtCell(n.traceabilityRequirement, { size: 12 }),
                      txtCell(n.evidencedInLogs, { size: 12 }),
                    ],
                  })
              ),
            ],
          }),
          sectionTitle('5. CONTROL DE APROBACIÓN Y FIRMAS'),
          sigTable,
        ],
      },
    ],
  });
  return Packer.toBlob(doc);
}

export async function exportConsolidatedTraceabilityDocx(
  data: ConsolidatedTraceabilityData,
  meta: TraceabilityMetaState
): Promise<void> {
  const blob = await buildConsolidatedTraceabilityDocxBlob(data, meta);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `REPORTE_CONSOLIDADO_TRAZABILIDAD_${data.dateToYmd || 'ACTUAL'}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
