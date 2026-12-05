import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTIONAL_META, withBaseUrl } from '../data/activitiesData';
import { drawOfficialLogoInPdf } from './officialLogoAsset';

export const CORRECTIVE_REPORTS_STORAGE_KEY = 'sgm_api653_corrective_reports_history_v1';

export const OFFICIAL_CORRECTIVE_REPORT_PDF_PATH = withBaseUrl(
  'assets/aistudio/Reporte_Diario_de_Mantenimiento_y_Movimiento_de_Lodos_-_Tanque_23-01_5944223e.pdf'
);

export interface CorrectiveActivityItem {
  item: string;
  activity: string;
  description: string;
  statusLabel: string;
  progressPct: number | null; // null for continuous operational systems like Ventilación Forzada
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
  return `${d} de ${monthName} de ${y}`;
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

export function generateCorrectiveReportPdfBlob(
  report: CorrectiveMaintenanceReportRecord
): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  const logoW = drawOfficialLogoInPdf(doc, pageWidth - marginX - 19, 11, 19, 13);
  const headerMaxW = pageWidth - marginX * 2 - (logoW > 0 ? logoW + 5 : 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(report.contractor.toUpperCase(), marginX, 16);

  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(
    doc.splitTextToSize('Reporte Diario de Mantenimiento y Movimiento de Lodos', headerMaxW) as string[],
    marginX,
    23
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(
    doc.splitTextToSize(
      `Código: ${report.code}   Revisión: ${report.revision}   Fecha: ${report.dateLabel}   Activo: ${report.asset}`,
      headerMaxW
    ) as string[],
    marginX,
    30.5
  );

  const objLines = doc.splitTextToSize(`Objeto: ${report.objective}`, pageWidth - marginX * 2);
  doc.text(objLines, marginX, 36.5);

  const lineY = Math.max(30, 36.5 + objLines.length * 4.2 + 2);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);

  let cursorY = lineY + 7;

  // Section 1: Identificación Operativa
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. IDENTIFICACIÓN OPERATIVA', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [['Datos Generales del Frente Operativo', '', '', '']],
    body: [
      ['Empresa Contratista', report.contractor, 'Fecha de Ejecución', report.executionDateLong],
      ['Equipo / Activo', report.asset, 'Actividad Principal', report.activityMain],
      [
        'Residencia Técnica',
        report.technicalResidency,
        'Gerencia / Coordinación',
        report.managementCoord,
      ],
      [
        'Planificadora Principal',
        report.plannerCoord || INSTITUTIONAL_META.planificador,
        'Documento Control',
        INSTITUTIONAL_META.documentoMaster,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
    styles: { fontSize: 8.5, cellPadding: 2.2, textColor: [30, 41, 59] },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 36, fillColor: [248, 250, 252] },
      1: { cellWidth: 55 },
      2: { fontStyle: 'bold', cellWidth: 38, fillColor: [248, 250, 252] },
      3: { cellWidth: 'auto' },
    },
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;

  // Section 2: Actividades
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. ACTIVIDADES DE MANTENIMIENTO Y CONTROL SIHO-A', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [['Ítem', 'Actividad Ejecutada', 'Descripción Técnica y Control Operativo', 'Estatus / Avance']],
    body: report.activities.map((a) => [a.item, a.activity, a.description, a.statusLabel]),
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
    styles: { fontSize: 8.3, cellPadding: 2.3, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: 36, fontStyle: 'bold' },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 42, fontStyle: 'bold' },
    },
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;

  // Section 3: Movimiento de Lodos
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('3. REPORTE DE MOVIMIENTO DE LODOS', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [['Concepto de Movimiento de Lodos', 'Volumen (m³)', 'Porcentaje', 'Destino / Ubicación Actual']],
    body: report.sludgeMovements.map((s) => [
      s.concept,
      formatM3(s.volumeM3),
      formatPctVe(s.percentagePct),
      s.destination,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
    styles: { fontSize: 8.3, cellPadding: 2.3, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { cellWidth: 28, halign: 'right' },
      2: { cellWidth: 24, halign: 'right' },
      3: { cellWidth: 48 },
    },
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;

  if (cursorY > 235) {
    doc.addPage();
    cursorY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('4. EVIDENCIA FOTOGRÁFICA Y CONDICIONES DE CAMPO', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX },
    body: [
      ['Frente de Trabajo', report.fieldEvidence.front],
      ['Actividad Observada', report.fieldEvidence.observedActivity],
      ['Condiciones SIHO-A', report.fieldEvidence.sihoConditions],
      ['Fecha de Registro', report.fieldEvidence.recordDateLabel],
    ],
    theme: 'grid',
    styles: { fontSize: 8.3, cellPadding: 2.3, textColor: [30, 41, 59] },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 42, fillColor: [248, 250, 252] },
      1: { cellWidth: 'auto' },
    },
  });

  const witnesses = report.photoWitnesses ?? [];
  if (witnesses.length > 0) {
    let photoY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
    const pageHeight = doc.internal.pageSize.getHeight();
    const usableW = pageWidth - marginX * 2;
    const cardW = (usableW - 6) / 2;

    if (photoY > pageHeight - 85) {
      doc.addPage();
      photoY = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(3, 105, 161);
    doc.text(`TESTIGOS FOTOGRÁFICOS ADJUNTOS (${witnesses.length})`, marginX, photoY);
    photoY += 4;

    for (let i = 0; i < witnesses.length; i += 2) {
      if (photoY > pageHeight - 75) {
        doc.addPage();
        photoY = 18;
      }
      for (let c = 0; c < 2; c += 1) {
        const w = witnesses[i + c];
        if (!w) continue;
        const cx = marginX + c * (cardW + 6);
        doc.setDrawColor(203, 213, 225);
        doc.setFillColor(248, 250, 252);
        doc.rect(cx, photoY, cardW, 64, 'FD');

        try {
          const imgFormat = w.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
          doc.addImage(w.dataUrl, imgFormat, cx + 2, photoY + 2, cardW - 4, 42);
        } catch {
          // Ignore invalid image data URLs gracefully
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        doc.text(doc.splitTextToSize(w.title, cardW - 4).slice(0, 1) as string[], cx + 2, photoY + 48.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
        doc.setTextColor(71, 85, 105);
        doc.text(
          doc.splitTextToSize(`${w.location} · ${w.capturedAt}`, cardW - 4).slice(0, 1) as string[],
          cx + 2,
          photoY + 52.5
        );
        doc.text(
          doc.splitTextToSize(w.description || 'Registro de campo', cardW - 4).slice(0, 2) as string[],
          cx + 2,
          photoY + 56.5
        );
      }
      photoY += 68;
    }
  }

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${report.contractor} — ${report.code} (${report.asset}) · Planificadora: ${report.plannerCoord || INSTITUTIONAL_META.planificador}`,
      marginX,
      268
    );
    doc.text(`Página ${p} de ${pageCount}`, pageWidth - marginX, 268, { align: 'right' });
  }

  return doc.output('blob');
}
