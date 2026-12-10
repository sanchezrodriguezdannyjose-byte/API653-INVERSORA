import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTIONAL_META, withBaseUrl } from '../data/activitiesData';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import { OFFICIAL_LOGO_ASPECT_RATIO } from './officialLogoBase64';

export const CORRECTIVE_REPORTS_STORAGE_KEY = 'sgm_api653_corrective_reports_history_v1';

export const OFFICIAL_CORRECTIVE_REPORT_PDF_PATH = withBaseUrl(
  'assets/aistudio/Reporte_Diario_de_Mantenimiento_y_Movimiento_de_Lodos_-_Tanque_23-01_5944223e.pdf'
);

export const OFFICIAL_DAILY_ACTIVITIES_PDF_PATH = withBaseUrl(
  'assets/aistudio/REPORTE_DIARIO_DE_ACTIVIDADES__c2ce25a9.pdf'
);

export interface CorrectiveActivityItem {
  item: string;
  activity: string;
  description: string;
  statusLabel: string;
  progressPct: number | null; // null for continuous operational systems like Ventilación Forzada
}

export interface ChronologicalDailyActivityRow {
  id: string;
  timeRange: string;
  frontEquipment: string;
  description: string;
  statusAdvance: string;
  statusTone?: 'ok' | 'progress' | 'alert';
}

export interface DailyKpiHighlightCard {
  value: string;
  title: string;
  subtitle: string;
  tone?: 'alert' | 'ok' | 'neutral';
}

export interface SludgeMovementRow {
  concept: string;
  volumeM3: number;
  percentagePct: number;
  destination: string;
  kind: 'extracted' | 'disposed' | 'remaining' | 'other';
}

export interface CorrectiveFieldEvidence {
  front: string;
  observedActivity: string;
  sihoConditions: string;
  recordDateLabel: string;
  caption: string;
}

export interface CorrectivePhotoWitness {
  id: string;
  title: string;
  description: string;
  location: string;
  capturedAt: string;
  otCode?: string;
  dataUrl: string;
  width?: number;
  height?: number;
}

export interface CorrectiveMaintenanceReportRecord {
  id: string;
  code: string;
  revision: string;
  dateYmd: string;
  dateLabel: string;
  executionDateLong: string;
  asset: string;
  contractor: string;
  activityMain: string;
  technicalResidency: string;
  managementCoord: string;
  plannerCoord?: string;
  objective: string;
  // Official Daily Activity Report Format fields
  useOfficialDailyFormat?: boolean;
  reportTitle?: string;
  activeFrontsLabel?: string;
  installationArea?: string;
  planningSihoLabel?: string;
  weatherCondition?: string;
  keyProgressLabel?: string;
  keyProgressValue?: string;
  operationalSynthesis?: string;
  kpiHighlights?: DailyKpiHighlightCard[];
  chronologicalActivities?: ChronologicalDailyActivityRow[];
  environmentalContinuityNote?: string;
  referencePdfPath?: string;
  // Legacy / Sludge fields
  activities: CorrectiveActivityItem[];
  sludgeMovements: SludgeMovementRow[];
  fieldEvidence: CorrectiveFieldEvidence;
  linkedOtCodes?: string[];
  photoWitnesses?: CorrectivePhotoWitness[];
  pdfPath?: string;
  pdfFilename?: string;
  pdfDataUrl?: string;
  isOfficialSeed?: boolean;
  createdAt: string;
  updatedAt: string;
}

export const SEED_CORRECTIVE_REPORTS: CorrectiveMaintenanceReportRecord[] = [
  {
    id: 'rep-diario-2026-12-09',
    code: 'REP-DIARIO-20261209',
    revision: '01',
    dateYmd: '2026-12-09',
    dateLabel: '09/12/2026',
    executionDateLong: '09 de diciembre de 2026',
    asset: 'Tanque T23-01 y Tanque T23-07',
    contractor: 'Inversora La Experta B.G., C.A.',
    activityMain: 'Remoción Fibra T23-01 / Válvula Check Sumidero T23-07',
    technicalResidency: 'Ing. Danny Sánchez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: INSTITUTIONAL_META.planificador,
    objective:
      'Durante la jornada del miércoles 09 de diciembre de 2026 se ejecutaron labores simultáneas en dos frentes principales: drenaje, secado y montaje de válvula check bridada en el sumidero del Tanque T23-07, y remoción mecánica de fibra de vidrio en piso interno del Tanque T23-01 (73% de avance acumulado).',
    useOfficialDailyFormat: true,
    reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
    activeFrontsLabel: 'Tanque T23-01 y Tanque T23-07',
    installationArea: 'Patio de Tanques (T23-01 / T23-07)',
    planningSihoLabel: 'Ing. Yrania Blanco / Juan Álvarez',
    weatherCondition: 'Lluvia matutina; despejado tarde',
    keyProgressLabel: 'Avance Fibra T23-01:',
    keyProgressValue: '73% Ejecutado',
    operationalSynthesis:
      'Durante la jornada del miércoles 09 de diciembre de 2026 se ejecutaron labores simultáneas en dos frentes principales. En el Tanque T23-07 se realizó el drenaje y secado del agua acumulada por lluvias matutinas alrededor del sumidero para acondicionar la superficie previa a pintura, seguido del montaje, alineación y apriete cruzado de la válvula check bridada verificando su sentido de flujo. En el Tanque T23-01 continuó la remoción mecánica de fibra de vidrio en piso interno, alcanzando un 73% de avance acumulado y contabilizando 8 Big-Bags llenos en exterior para disposición ambiental.',
    kpiHighlights: [
      {
        value: '73%',
        title: 'Remoción Fibra de Vidrio (T23-01)',
        subtitle: '8 Big-Bags llenos + material apilado',
        tone: 'alert',
      },
      {
        value: '100% Montaje',
        title: 'Válvula Check Sumidero (T23-07)',
        subtitle: 'Alineación, sentido de flujo y torque',
        tone: 'neutral',
      },
      {
        value: '295 m³ / 300 m³',
        title: 'Control de Lodos (T23-01)',
        subtitle: '295 m³ enviados; 5 m³ por disponer',
        tone: 'neutral',
      },
    ],
    chronologicalActivities: [
      {
        id: 'chr-20261209-1',
        timeRange: '07:40 a. m.',
        frontEquipment: 'General / SIHO',
        description:
          'Apertura de permisos de trabajo y charla diaria de Seguridad y Salud Laboral enfocada en prevención de accidentes en obra y condiciones seguras de trabajo.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-2',
        timeRange: '09:56 a. m.\n10:05 a. m.',
        frontEquipment: 'Tanque T23-07\nÁrea Drenaje',
        description:
          'Limpieza y drenaje de agua acumulada proveniente de la lluvia matutina en las áreas operativas del tanque.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-3',
        timeRange: '10:14 a. m.',
        frontEquipment: 'Tanque T23-07\nSumidero',
        description:
          'Limpieza previa y acondicionamiento mecánico de la válvula del sumidero del Tanque T23-07.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-4',
        timeRange: '10:32 a. m.',
        frontEquipment: 'Tanque T23-07\nSumidero',
        description:
          'Extracción de agua residual y secado superficial en el área cercana al sumidero para preparar el sustrato previo a la aplicación de esquema de pintura (condicionado por ausencia de sol matutino).',
        statusAdvance: 'En proceso /\nSecado',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261209-5',
        timeRange: '11:18 a. m.\n11:19 a. m.',
        frontEquipment: 'Tanque T23-01\nFondo Interno',
        description:
          'Continuación de los trabajos de picado y remoción mecánica de revestimiento de fibra de vidrio en el fondo interno del Tanque T23-01 bajo ventilación forzada y uso de EPP.',
        statusAdvance: '73% Ejecutado',
        statusTone: 'alert',
      },
      {
        id: 'chr-20261209-6',
        timeRange: '11:31 a. m.\n11:32 a. m.',
        frontEquipment: 'Tanque T23-07\nVálvula Check',
        description:
          'Preparación, descenso y montaje de válvula check bridada en el sumidero, verificando alineación de caras de brida, empacadura y sentido correcto de la flecha de flujo.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-7',
        timeRange: '11:43 a. m.\n11:49 a. m.',
        frontEquipment: 'Tanque T23-07\nVálvula Check',
        description:
          'Ajuste mecánico y ejecución de secuencia de apriete cruzado (torque) en los espárragos y tuercas de la unión bridada de la válvula check.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-8',
        timeRange: '02:31 p. m.\n02:48 p. m.',
        frontEquipment: 'Patio de Unidades\nLogística',
        description:
          'Resguardo, verificación y posicionamiento final de las unidades vacuum en patio asignado, más inspección general de cierre de frentes en planta.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-9',
        timeRange: '03:55 p. m.\n04:07 p. m.',
        frontEquipment: 'Tanque T23-01\nAmbiente',
        description:
          'Contabilización de 8 Big-Bags llenos de fibra de vidrio en exterior más material apilado por trasegar en sacas. Coordinación con Ing. Keli (Ambiente) para clasificación (peligrosos/no peligrosos) y entrega de documentación vía Sr. Franklin.',
        statusAdvance: '8 Big-Bags\nAcopiados',
        statusTone: 'progress',
      },
    ],
    environmentalContinuityNote:
      'Se mantiene el acopio ordenado de los 8 Big-Bags de fibra de vidrio y el trasegado del material apilado restante, gestionando con Ambiente (Ing. Keli) su clasificación y traslado al centro de acopio temporal autorizado por PDVSA. Para la jornada siguiente se prevé iniciar actividades más temprano, sujeto a condiciones climáticas favorables y previa ejecución de la charla diaria de seguridad SIHO.',
    activities: [
      {
        item: '01',
        activity: 'Permisología y Charla SIHO (07:40 a. m.)',
        description:
          'Apertura de permisos de trabajo y charla diaria de Seguridad y Salud Laboral enfocada en prevención de accidentes.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Drenaje y Secado Sumidero T23-07',
        description:
          'Limpieza, drenaje de lluvia matutina y acondicionamiento de superficie alrededor del sumidero del Tanque T23-07.',
        statusLabel: 'En proceso / Secado',
        progressPct: 85,
      },
      {
        item: '03',
        activity: 'Remoción Fibra de Vidrio T23-01',
        description:
          'Picado y remoción mecánica de revestimiento de fibra de vidrio en fondo interno bajo ventilación forzada y EPP (8 Big-Bags llenos).',
        statusLabel: '73% Ejecutado',
        progressPct: 73,
      },
      {
        item: '04',
        activity: 'Montaje y Torque Válvula Check T23-07',
        description:
          'Descenso, alineación, verificación de flujo y secuencia de apriete cruzado de unión bridada de válvula check.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '05',
        activity: 'Control Ambiental y Logística Cierre',
        description:
          'Resguardo de unidades vacuum y coordinación ambiental de 8 Big-Bags de fibra de vidrio con Ing. Keli.',
        statusLabel: '8 Big-Bags Acopiados',
        progressPct: 90,
      },
    ],
    sludgeMovements: [],
    fieldEvidence: {
      front: 'Patio de Tanques (T23-01 / T23-07)',
      observedActivity:
        'Remoción mecánica de fibra de vidrio en piso del Tanque T23-01 (73%) y montaje con apriete cruzado de válvula check bridada en sumidero del Tanque T23-07.',
      sihoConditions:
        'Apertura de permisos de trabajo, charla diaria SIHO, ventilación forzada en espacio confinado y uso completo de EPP.',
      recordDateLabel: '09/12/2026',
      caption: 'Reporte Diario Oficial — Tanque T23-01 y Tanque T23-07 (09/12/2026)',
    },
    referencePdfPath: OFFICIAL_DAILY_ACTIVITIES_PDF_PATH,
    pdfFilename: 'REPORTE_DIARIO_DE_ACTIVIDADES_09_12_2026.pdf',
    isOfficialSeed: true,
    createdAt: '2026-12-09T17:30:00.000Z',
    updatedAt: '2026-12-09T17:30:00.000Z',
  },
  {
    id: 'rep-tk2301-030-rev02',
    code: 'REP-TK2301-030',
    revision: '02',
    dateYmd: '2026-11-30',
    dateLabel: '30/11/2026',
    executionDateLong: '30 de noviembre de 2026',
    asset: 'Tanque 23-01',
    contractor: 'Inversora La Experta B.G',
    activityMain: 'Mantenimiento Correctivo / Saneamiento',
    technicalResidency: 'Ing. Danny José Sánchez Rodríguez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: INSTITUTIONAL_META.planificador,
    objective:
      'Consolidar las actividades de seguridad industrial (SIHO-A), avance de saneamiento y balance volumétrico de movimiento de lodos del Tanque 23-01.',
    activities: [
      {
        item: '01',
        activity: 'Permisología de Trabajo',
        description:
          'Se realizó la apertura y el cierre formal de los permisos de trabajo correspondientes a la jornada operativa en el Tanque 23-01.',
        statusLabel: 'Completado (100%)',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Charla de Seguridad SIHO-A',
        description:
          'Se impartió charla diaria de seguridad al personal en sitio enfocada en la prevención de golpes de calor e hidratación en espacios confinados.',
        statusLabel: 'Completado (100%)',
        progressPct: 100,
      },
      {
        item: '03',
        activity: 'Ventilación Forzada',
        description:
          'Se mantiene la operación continua del sistema de ventilación forzada en el interior del Tanque 23-01 para garantizar condiciones atmosféricas seguras.',
        statusLabel: 'En Ejecución Continua',
        progressPct: null,
      },
      {
        item: '04',
        activity: 'Remoción de Fibra de Vidrio',
        description:
          'Se continúa con los trabajos de remoción y extracción mecánica/manual de recubrimiento de fibra de vidrio en el Tanque 23-01.',
        statusLabel: '70% Ejecutado (30% Pendiente)',
        progressPct: 70,
      },
    ],
    sludgeMovements: [
      {
        concept: 'Total de lodos extraídos del Tanque 23-01 y drenados a la fosa',
        volumeM3: 300.0,
        percentagePct: 100.0,
        destination: 'Fosa de Contención (Total Extraído)',
        kind: 'extracted',
      },
      {
        concept: 'Total de lodos enviados a disposición final',
        volumeM3: 295.0,
        percentagePct: 98.33,
        destination: 'Palmoriche (Evacuado)',
        kind: 'disposed',
      },
      {
        concept: 'Total de lodos remanentes por transportar a disposición final',
        volumeM3: 5.0,
        percentagePct: 1.67,
        destination: 'En Fosa (Pendiente de Traslado)',
        kind: 'remaining',
      },
    ],
    fieldEvidence: {
      front: 'Interior del Tanque 23-01.',
      observedActivity:
        'Personal ejecutando labores de remoción y recolección manual/mecánica de fibra de vidrio en el fondo del tanque (avance acumulado: 70%).',
      sihoConditions:
        'Operación ejecutada bajo permiso de trabajo vigente, ventilación forzada activa y uso de indumentaria con cintas reflectivas y EPP requerido.',
      recordDateLabel: '30/11/2026',
      caption: 'Registro de campo — Tanque 23-01 (30/11/2026)',
    },
    pdfPath: OFFICIAL_CORRECTIVE_REPORT_PDF_PATH,
    pdfFilename: 'Reporte_Diario_de_Mantenimiento_y_Movimiento_de_Lodos_-_Tanque_23-01.pdf',
    isOfficialSeed: true,
    createdAt: '2026-11-30T18:00:00.000Z',
    updatedAt: '2026-11-30T18:00:00.000Z',
  },
];

function ensureOfficialSeeds(
  records: CorrectiveMaintenanceReportRecord[]
): CorrectiveMaintenanceReportRecord[] {
  const byId = new Map<string, CorrectiveMaintenanceReportRecord>();
  records.forEach((rec) => {
    if (rec && typeof rec.id === 'string') {
      byId.set(rec.id, rec);
    }
  });
  SEED_CORRECTIVE_REPORTS.forEach((seed) => {
    if (!byId.has(seed.id)) {
      byId.set(seed.id, seed);
    } else {
      const existing = byId.get(seed.id)!;
      byId.set(seed.id, {
        ...seed,
        ...existing,
        pdfPath: existing.pdfPath || seed.pdfPath,
        referencePdfPath: existing.referencePdfPath || seed.referencePdfPath,
        pdfFilename: existing.pdfFilename || seed.pdfFilename,
        isOfficialSeed: true,
      });
    }
  });
  return Array.from(byId.values()).sort((a, b) =>
    b.dateYmd.localeCompare(a.dateYmd) || b.createdAt.localeCompare(a.createdAt)
  );
}

export function loadCorrectiveReportsHistory(): CorrectiveMaintenanceReportRecord[] {
  try {
    const raw = window.localStorage.getItem(CORRECTIVE_REPORTS_STORAGE_KEY);
    if (!raw) {
      const seeded = ensureOfficialSeeds([]);
      saveCorrectiveReportsHistory(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return ensureOfficialSeeds([]);
    }
    return ensureOfficialSeeds(parsed as CorrectiveMaintenanceReportRecord[]);
  } catch {
    return ensureOfficialSeeds([]);
  }
}

export function saveCorrectiveReportsHistory(
  records: CorrectiveMaintenanceReportRecord[]
): void {
  try {
    const normalized = ensureOfficialSeeds(records);
    window.localStorage.setItem(CORRECTIVE_REPORTS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore localStorage quota failures cleanly
  }
}

export function resetCorrectiveReportsToOfficialSeed(): CorrectiveMaintenanceReportRecord[] {
  const seeded = ensureOfficialSeeds([]);
  saveCorrectiveReportsHistory(seeded);
  return seeded;
}

export function formatYmdToSlashDate(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatYmdToSpanishLong(ymd: string): string {
  const months = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ];
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd;
  const [y, m, d] = parts;
  const monthName = months[m - 1] ?? String(m);
  const dd = String(d).padStart(2, '0');
  return `${dd} de ${monthName} de ${y}`;
}

export function formatYmdToSpanishWithWeekday(ymd: string): string {
  const weekdays = [
    'Domingo',
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado',
  ];
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const weekday = weekdays[dt.getDay()] ?? '';
  const longDate = formatYmdToSpanishLong(ymd);
  return weekday ? `${weekday}, ${longDate}` : longDate;
}

export function formatM3(val: number): string {
  return `${val.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} m³`;
}

export function formatPctVe(val: number): string {
  return `${val.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} %`;
}

export function getResolvedChronologicalRows(
  report: CorrectiveMaintenanceReportRecord
): ChronologicalDailyActivityRow[] {
  if (report.chronologicalActivities && report.chronologicalActivities.length > 0) {
    return report.chronologicalActivities;
  }
  return report.activities.map((a, idx) => ({
    id: `fallback-${idx}`,
    timeRange: `Ítem ${a.item}`,
    frontEquipment: report.asset,
    description: `${a.activity}: ${a.description}`,
    statusAdvance: a.statusLabel,
    statusTone:
      a.progressPct === 100
        ? 'ok'
        : a.progressPct !== null && a.progressPct < 80
          ? 'alert'
          : 'progress',
  }));
}

export function getResolvedKpiHighlights(
  report: CorrectiveMaintenanceReportRecord
): DailyKpiHighlightCard[] {
  if (report.kpiHighlights && report.kpiHighlights.length > 0) {
    return report.kpiHighlights.slice(0, 3);
  }
  const ext = report.sludgeMovements.find((s) => s.kind === 'extracted')?.volumeM3 ?? 0;
  const disp = report.sludgeMovements.find((s) => s.kind === 'disposed')?.volumeM3 ?? 0;
  const rem = report.sludgeMovements.find((s) => s.kind === 'remaining')?.volumeM3 ?? 0;
  const mainAct = report.activities[report.activities.length - 1];
  return [
    {
      value: mainAct?.progressPct !== null && mainAct?.progressPct !== undefined
        ? `${mainAct.progressPct}%`
        : `${report.activities.length} Act.`,
      title: mainAct?.activity || report.activityMain,
      subtitle: mainAct?.statusLabel || 'Seguimiento operativo en frente',
      tone: mainAct?.progressPct !== null && (mainAct?.progressPct ?? 100) < 100 ? 'alert' : 'ok',
    },
    {
      value: `${report.activities.length} Reg.`,
      title: `Actividades Ejecutadas (${report.asset})`,
      subtitle: report.technicalResidency,
      tone: 'neutral',
    },
    {
      value: ext > 0 ? `${disp} m³ / ${ext} m³` : 'SIHO-A OK',
      title: ext > 0 ? `Control de Lodos (${report.asset})` : 'Seguridad y Continuidad',
      subtitle: ext > 0 ? `${disp} m³ enviados; ${rem} m³ por disponer` : 'Permisología y control diario',
      tone: 'neutral',
    },
  ];
}

export function generateCorrectiveReportPdfBlob(
  report: CorrectiveMaintenanceReportRecord
): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const usableW = pageWidth - marginX * 2;

  const activeFronts = report.activeFrontsLabel || report.asset;
  const weekdayLongDate = formatYmdToSpanishWithWeekday(report.dateYmd);
  const companyFull = (report.contractor || 'INVERSORA LA EXPERTA B.G., C.A.').toUpperCase();
  const headerBannerTitle = report.reportTitle || 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO';

  // Official 2-cell bordered header box (Logo left | Corporate Title right)
  const headerY = 12;
  const logoColW = 46;
  const rightX = marginX + logoColW + 5;
  const rightMaxW = usableW - logoColW - 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  const titleLines = doc.splitTextToSize(headerBannerTitle, rightMaxW) as string[];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const metaLines = doc.splitTextToSize(
    `Frentes Activos: ${activeFronts}  |  Fecha: ${weekdayLongDate}`,
    rightMaxW
  ) as string[];

  const titleStartY = headerY + 12.2;
  const titleLineStep = 4.8;
  const metaStartY = titleStartY + Math.max(1, titleLines.length) * titleLineStep + 1.2;
  const headerH = Math.max(24, metaStartY - headerY + metaLines.length * 3.8 + 2.5);

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.rect(marginX, headerY, usableW, headerH);
  doc.line(marginX + logoColW, headerY, marginX + logoColW, headerY + headerH);

  const maxLogoW = logoColW - 8;
  const maxLogoH = headerH - 4;
  let renderLogoW = maxLogoW;
  let renderLogoH = renderLogoW / OFFICIAL_LOGO_ASPECT_RATIO;
  if (renderLogoH > maxLogoH) {
    renderLogoH = maxLogoH;
    renderLogoW = renderLogoH * OFFICIAL_LOGO_ASPECT_RATIO;
  }
  const logoX = marginX + (logoColW - renderLogoW) / 2;
  const logoY = headerY + (headerH - renderLogoH) / 2;
  drawOfficialLogoInPdf(doc, logoX, logoY, renderLogoW, renderLogoH, false);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(185, 28, 28);
  doc.text(`${companyFull} | ${INSTITUTIONAL_META.rif}`, rightX, headerY + 6.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(titleLines, rightX, titleStartY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(metaLines, rightX, metaStartY);

  let cursorY = headerY + headerH + 8;

  // Section 1: 1. DATOS GENERALES Y RESUMEN EJECUTIVO
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. DATOS GENERALES Y RESUMEN EJECUTIVO', marginX, cursorY);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);

  const installArea = report.installationArea || report.fieldEvidence.front || report.asset;
  const planningSiho = report.planningSihoLabel || report.plannerCoord || INSTITUTIONAL_META.planificador;
  const weather = report.weatherCondition || 'Operación diurna en sitio';
  const keyProgLabel = report.keyProgressLabel || 'Actividad Principal:';
  const keyProgValue = report.keyProgressValue || report.activityMain;

  autoTable(doc, {
    startY: cursorY + 4,
    margin: { left: marginX, right: marginX },
    body: [
      ['Empresa Ejecutora:', report.contractor, 'Fecha de Jornada:', report.executionDateLong],
      ['Instalación / Área:', installArea, 'Ing. Residente:', report.technicalResidency],
      ['Gerencia Operaciones:', report.managementCoord, 'Planificación / SIHO:', planningSiho],
      ['Condición Climática:', weather, keyProgLabel, keyProgValue],
    ],
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 36, fillColor: [241, 245, 249], textColor: [15, 23, 42] },
      1: { cellWidth: 55 },
      2: { fontStyle: 'bold', cellWidth: 37, fillColor: [241, 245, 249], textColor: [15, 23, 42] },
      3: { cellWidth: 'auto' },
    },
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

  // Síntesis Operativa
  const synthesisText = report.operationalSynthesis || report.objective;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  const synLines = doc.splitTextToSize(`Síntesis Operativa: ${synthesisText}`, usableW) as string[];
  synLines.forEach((line, idx) => {
    if (idx === 0 && line.startsWith('Síntesis Operativa:')) {
      const prefix = 'Síntesis Operativa: ';
      const rest = line.slice(prefix.length);
      doc.setFont('helvetica', 'bold');
      doc.text(prefix, marginX, cursorY);
      const prefixW = doc.getTextWidth(prefix);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(rest, marginX + prefixW, cursorY);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(line, marginX, cursorY);
    }
    cursorY += 4.1;
  });

  cursorY += 2.5;

  // 3-Column KPI Highlight Strip
  const kpiCards = getResolvedKpiHighlights(report);
  const kpiH = 20.5;
  const kpiW = usableW / 3;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);

  for (let i = 0; i < 3; i += 1) {
    const card = kpiCards[i];
    const cx = marginX + i * kpiW;
    doc.setFillColor(248, 250, 252);
    doc.rect(cx, cursorY, kpiW, kpiH, 'FD');
    if (!card) continue;

    const centerX = cx + kpiW / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    if (card.tone === 'alert') {
      doc.setTextColor(185, 28, 28);
    } else if (card.tone === 'ok') {
      doc.setTextColor(4, 120, 87);
    } else {
      doc.setTextColor(15, 23, 42);
    }
    doc.text(card.value, centerX, cursorY + 7.2, { align: 'center', maxWidth: kpiW - 4 });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(30, 41, 59);
    doc.text(card.title, centerX, cursorY + 12.6, { align: 'center', maxWidth: kpiW - 4 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(100, 116, 139);
    doc.text(card.subtitle, centerX, cursorY + 17.2, { align: 'center', maxWidth: kpiW - 4 });
  }

  cursorY += kpiH + 8;

  // Section 2: 2. DESGLOSE CRONOLÓGICO DE ACTIVIDADES Y AVANCES
  if (cursorY > pageHeight - 48) {
    doc.addPage();
    cursorY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. DESGLOSE CRONOLÓGICO DE ACTIVIDADES Y AVANCES', marginX, cursorY);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);

  const chronoRows = getResolvedChronologicalRows(report);

  autoTable(doc, {
    startY: cursorY + 4,
    margin: { left: marginX, right: marginX },
    head: [['Hora', 'Frente / Equipo', 'Descripción de la Actividad Ejecutada', 'Status / Avance']],
    body: chronoRows.map((row) => [
      row.timeRange,
      row.frontEquipment,
      row.description,
      row.statusAdvance,
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: [30, 30, 30],
      textColor: 255,
      fontSize: 8.3,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
    },
    styles: {
      fontSize: 8.1,
      cellPadding: 2.4,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 25, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 31, halign: 'center' },
      2: { cellWidth: 'auto', halign: 'left' },
      3: { cellWidth: 31, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index === 2) {
        data.cell.styles.halign = 'left';
      }
      if (data.section === 'body' && data.column.index === 3) {
        const rowItem = chronoRows[data.row.index];
        if (rowItem?.statusTone === 'alert') {
          data.cell.styles.textColor = [185, 28, 28];
        } else if (rowItem?.statusTone === 'progress') {
          data.cell.styles.textColor = [15, 23, 42];
        } else if (rowItem?.statusTone === 'ok') {
          data.cell.styles.textColor = [15, 23, 42];
        }
      }
    },
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

  // Nota de Control Ambiental y Continuidad Operativa (Yellow-Amber Box)
  const envNote =
    report.environmentalContinuityNote ||
    `Condiciones SIHO-A y continuidad operativa: ${report.fieldEvidence.sihoConditions}`;
  if (envNote.trim()) {
    const noteFullText = `Nota de Control Ambiental y Continuidad Operativa: ${envNote.trim()}`;
    const noteLines = doc.splitTextToSize(noteFullText, usableW - 7) as string[];
    const boxH = Math.max(14, noteLines.length * 4.1 + 5.5);
    if (cursorY + boxH > pageHeight - 20) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.4);
    doc.rect(marginX, cursorY, usableW, boxH, 'FD');

    let noteY = cursorY + 5;
    noteLines.forEach((line, idx) => {
      if (idx === 0 && line.startsWith('Nota de Control Ambiental y Continuidad Operativa:')) {
        const lead = 'Nota de Control Ambiental y Continuidad Operativa: ';
        const rest = line.slice(lead.length);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.3);
        doc.setTextColor(146, 64, 14);
        doc.text(lead, marginX + 3.5, noteY);
        const leadW = doc.getTextWidth(lead);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(69, 26, 3);
        doc.text(rest, marginX + 3.5 + leadW, noteY);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        doc.setTextColor(69, 26, 3);
        doc.text(line, marginX + 3.5, noteY);
      }
      noteY += 4.1;
    });
    cursorY += boxH + 7;
  }

  // Section 3: 3. REGISTRO FOTOGRÁFICO DE ACTIVIDADES
  if (cursorY > pageHeight - 85) {
    doc.addPage();
    cursorY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('3. REGISTRO FOTOGRÁFICO DE ACTIVIDADES', marginX, cursorY);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);
  cursorY += 5;

  const witnesses = report.photoWitnesses ?? [];
  const colW = usableW / 2;
  const rowCardH = 74;

  const drawCorporateStampCell = (x: number, y: number, w: number, h: number) => {
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, w, h, 'FD');
    const cx = x + w / 2;
    const cy = y + h / 2 - 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(companyFull, cx, cy, { align: 'center' });
    doc.text(INSTITUTIONAL_META.rif, cx, cy + 4.8, { align: 'center' });
    doc.text(report.executionDateLong, cx, cy + 9.6, { align: 'center' });
  };

  if (witnesses.length === 0) {
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, cursorY, colW, 38, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(30, 41, 59);
    doc.text('Frente Observado:', marginX + 4, cursorY + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      doc.splitTextToSize(
        `${report.fieldEvidence.front} — ${report.fieldEvidence.observedActivity}`,
        colW - 8
      ).slice(0, 4) as string[],
      marginX + 4,
      cursorY + 12.5
    );
    drawCorporateStampCell(marginX + colW, cursorY, colW, 38);
    cursorY += 44;
  } else {
    for (let i = 0; i < witnesses.length; i += 2) {
      if (cursorY + rowCardH > pageHeight - 18) {
        doc.addPage();
        cursorY = 18;
      }

      for (let c = 0; c < 2; c += 1) {
        const w = witnesses[i + c];
        const cx = marginX + c * colW;
        if (!w) {
          drawCorporateStampCell(cx, cursorY, colW, rowCardH);
          continue;
        }

        doc.setDrawColor(203, 213, 225);
        doc.setFillColor(255, 255, 255);
        doc.rect(cx, cursorY, colW, rowCardH, 'FD');

        try {
          const imgFormat = w.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
          const boxW = colW - 6;
          const boxH = 48;
          const srcW = w.width && w.width > 0 ? w.width : 4;
          const srcH = w.height && w.height > 0 ? w.height : 3;
          const ratio = Math.min(boxW / srcW, boxH / srcH);
          const drawW = srcW * ratio;
          const drawH = srcH * ratio;
          const imgX = cx + (colW - drawW) / 2;
          const imgY = cursorY + 3 + (boxH - drawH) / 2;
          doc.addImage(w.dataUrl, imgFormat, imgX, imgY, drawW, drawH, undefined, 'FAST');
        } catch {
          // Ignore invalid image data URLs gracefully
        }

        const photoNum = i + c + 1;
        const labelLocation = w.location || w.title || report.asset;
        const timePart = w.capturedAt ? ` (${w.capturedAt})` : '';
        const headingText = `Foto ${photoNum} — ${labelLocation}${timePart}`;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.1);
        doc.setTextColor(15, 23, 42);
        doc.text(doc.splitTextToSize(headingText, colW - 6).slice(0, 1) as string[], cx + 3, cursorY + 56.5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(71, 85, 105);
        doc.text(
          doc.splitTextToSize(w.description || 'Registro de actividad en campo.', colW - 6).slice(0, 3) as string[],
          cx + 3,
          cursorY + 61
        );
      }
      cursorY += rowCardH;
    }
    cursorY += 6;
  }

  // Optional Section 4: Movimiento de Lodos (only when the report contains non-zero sludge rows)
  const hasSludgeData = report.sludgeMovements.some((s) => s.volumeM3 > 0);
  if (hasSludgeData) {
    if (cursorY > pageHeight - 55) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('4. BALANCE VOLUMÉTRICO DE MOVIMIENTO DE LODOS', marginX, cursorY);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);

    autoTable(doc, {
      startY: cursorY + 4,
      margin: { left: marginX, right: marginX },
      head: [['Concepto de Movimiento de Lodos', 'Volumen (m³)', 'Porcentaje', 'Destino / Ubicación Actual']],
      body: report.sludgeMovements.map((s) => [
        s.concept,
        formatM3(s.volumeM3),
        formatPctVe(s.percentagePct),
        s.destination,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.2, fontStyle: 'bold' },
      styles: { fontSize: 8, cellPadding: 2.2, textColor: [30, 41, 59] },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 28, halign: 'right' },
        2: { cellWidth: 24, halign: 'right' },
        3: { cellWidth: 48 },
      },
    });
  }

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 14, pageWidth - marginX, pageHeight - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${companyFull} · ${INSTITUTIONAL_META.rif} · ${report.code} · ${report.executionDateLong}`,
      marginX,
      pageHeight - 9.5
    );
    doc.text(`Página ${p} de ${pageCount}`, pageWidth - marginX, pageHeight - 9.5, { align: 'right' });
  }

  return doc.output('blob');
}

