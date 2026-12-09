import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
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
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ACTIVITY_ARCHETYPES,
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WORK_ORDERS,
  WorkOrder,
} from '../data/activitiesData';
import {
  FieldStateMap,
  getOrderProgress,
  getOrderStatus,
} from '../types/fieldState';
import {
  CorrectiveMaintenanceReportRecord,
  CorrectivePhotoWitness,
  formatM3,
  formatPctVe,
  formatYmdToSpanishWithWeekday,
  getResolvedChronologicalRows,
  getResolvedKpiHighlights,
} from './correctiveReportsHistory';
import { listAllEvidences, optimizeCapturedImage } from './evidenceStorage';
import { drawOfficialLogoInPdf, getOfficialLogoDataUrl } from './officialLogoAsset';
import { dataUrlToUint8Array, rasterizeImageUrlToPngBytes } from './testigosValuacionData';

export interface ConsolidatedCorrectivePhoto {
  id: string;
  source: 'ot_evidence' | 'report_attachment';
  title: string;
  description: string;
  location: string;
  tank: string;
  otCode?: string;
  capturedAt: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface ConsolidatedCorrectiveReportInput {
  scopeAsset: 'Todos' | TankId;
  reports: CorrectiveMaintenanceReportRecord[];
  workOrders?: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  photos: ConsolidatedCorrectivePhoto[];
  generatedByName?: string;
  notesSummary?: string;
}

function normalizeTankRef(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/TANQUE\s+/g, 'T-')
    .replace(/^T\s+/, 'T-')
    .replace(/[^A-Z0-9-]/g, '');
}

function doesReportMatchScope(
  report: CorrectiveMaintenanceReportRecord,
  scopeAsset: 'Todos' | TankId
): boolean {
  if (scopeAsset === 'Todos') return true;
  const targetNorm = normalizeTankRef(scopeAsset);
  const assetNorm = normalizeTankRef(report.asset);
  return (
    assetNorm.includes(targetNorm) ||
    report.asset.toLowerCase().includes(scopeAsset.toLowerCase()) ||
    report.asset.toLowerCase().includes(scopeAsset.replace('T-', '').toLowerCase())
  );
}

async function blobToJpegDataUrlWithSize(
  blob: Blob
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const decoded = await new Promise<{ dataUrl: string; width: number; height: number } | null>(
      (resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 1100;
            let width = img.naturalWidth || 960;
            let height = img.naturalHeight || 720;
            if (width > maxDim || height > maxDim) {
              if (width >= height) {
                height = Math.max(1, Math.round((height / width) * maxDim));
                width = maxDim;
              } else {
                width = Math.max(1, Math.round((width / height) * maxDim));
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(null);
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            resolve({
              dataUrl: canvas.toDataURL('image/jpeg', 0.84),
              width,
              height,
            });
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = objectUrl;
      }
    );
    if (decoded) return decoded;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
  return null;
}

export async function fileToCorrectivePhotoWitness(
  file: File,
  meta: {
    title: string;
    description: string;
    location: string;
    otCode?: string;
  }
): Promise<CorrectivePhotoWitness | null> {
  const optimized = await optimizeCapturedImage(file);
  const converted = await blobToJpegDataUrlWithSize(optimized.blob);
  if (!converted) return null;
  return {
    id: `wit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: meta.title.trim() || file.name.replace(/\.[^.]+$/, ''),
    description:
      meta.description.trim() ||
      'Testigo fotográfico de mantenimiento correctivo registrado en campo.',
    location: meta.location.trim() || 'Planta Guatire',
    capturedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    otCode: meta.otCode?.trim() || undefined,
    dataUrl: converted.dataUrl,
    width: converted.width,
    height: converted.height,
  };
}

export async function gatherCorrectivePhotoWitnesses(params: {
  scopeAsset: 'Todos' | TankId;
  reports: CorrectiveMaintenanceReportRecord[];
  workOrders?: WorkOrder[];
}): Promise<ConsolidatedCorrectivePhoto[]> {
  const { scopeAsset, reports, workOrders = WORK_ORDERS } = params;
  const collected: ConsolidatedCorrectivePhoto[] = [];
  const seenIds = new Set<string>();

  const scopedReports = reports.filter((r) => doesReportMatchScope(r, scopeAsset));
  scopedReports.forEach((rep) => {
    (rep.photoWitnesses ?? []).forEach((w) => {
      if (seenIds.has(w.id)) return;
      seenIds.add(w.id);
      collected.push({
        id: w.id,
        source: 'report_attachment',
        title: w.title,
        description: w.description,
        location: w.location || rep.fieldEvidence.front,
        tank: rep.asset,
        otCode: w.otCode,
        capturedAt: w.capturedAt,
        dataUrl: w.dataUrl,
        width: w.width ?? 960,
        height: w.height ?? 720,
      });
    });
  });

  const correctiveOtCodes = new Set(
    workOrders
      .filter((wo) => wo.modality === 'Correctivo')
      .map((wo) => wo.otCode)
  );

  const allEvidences = await listAllEvidences();
  for (const ev of allEvidences) {
    if (ev.kind !== 'image') continue;
    if (scopeAsset !== 'Todos' && ev.tank !== scopeAsset) continue;
    const isCorrectiveMatch =
      ev.modality === 'Correctivo' || correctiveOtCodes.has(ev.otCode);
    if (!isCorrectiveMatch && scopeAsset === 'Todos') continue;

    if (seenIds.has(ev.id)) continue;
    const converted = await blobToJpegDataUrlWithSize(ev.blob);
    if (!converted) continue;

    seenIds.add(ev.id);
    collected.push({
      id: ev.id,
      source: 'ot_evidence',
      title: ev.title || `Testigo ${ev.otCode}`,
      description:
        ev.notes ||
        `Evidencia fotográfica capturada en orden ${ev.otCode} (${ev.modality}).`,
      location: `Tanque ${ev.tank}`,
      tank: ev.tank,
      otCode: ev.otCode,
      capturedAt: ev.createdAt.slice(0, 16).replace('T', ' '),
      dataUrl: converted.dataUrl,
      width: converted.width,
      height: converted.height,
    });
  }

  return collected;
}

/* ============================================================================
 * STANDARDIZED CONSOLIDATED PDF GENERATOR (CORRECTIVO + TESTIGOS FOTOGRÁFICOS)
 * ============================================================================ */
export async function generateConsolidatedCorrectivePdfBlob(
  input: ConsolidatedCorrectiveReportInput
): Promise<Blob> {
  const {
    scopeAsset,
    reports,
    workOrders = WORK_ORDERS,
    archetypes = ACTIVITY_ARCHETYPES,
    fieldStateMap,
    photos,
    generatedByName = INSTITUTIONAL_META.planificador,
    notesSummary,
  } = input;

  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const issuedStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const scopedCorrectiveOrders = workOrders.filter(
    (wo) => wo.modality === 'Correctivo' && (scopeAsset === 'Todos' || wo.tank === scopeAsset)
  );
  const scopedReports = reports.filter((r) => doesReportMatchScope(r, scopeAsset));

  const logoW = drawOfficialLogoInPdf(doc, pageWidth - marginX - 20, 10, 20, 13.5);
  const hdrMaxW = contentWidth - (logoW > 0 ? logoW + 6 : 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161);
  doc.text(
    doc.splitTextToSize(
      `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.rif} · ${INSTITUTIONAL_META.sistema}`,
      hdrMaxW
    ) as string[],
    marginX,
    13
  );

  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(
    `INFORME CONSOLIDADO DE MANTENIMIENTO CORRECTIVO Y TESTIGOS FOTOGRÁFICOS — ${
      scopeAsset === 'Todos' ? 'CAMPAÑA T-23-01 A T-23-08' : scopeAsset
    }`,
    hdrMaxW
  ) as string[];
  doc.text(titleLines, marginX, 18.5);

  const subY = 18.5 + titleLines.length * 5.2 + 1;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    doc.splitTextToSize(
      `Documento: ${INSTITUTIONAL_META.documentoMaster} · Planificadora Principal: ${INSTITUTIONAL_META.planificador} · Ing. Residente: ${INSTITUTIONAL_META.residente} · Emisión: ${issuedStamp}`,
      contentWidth
    ) as string[],
    marginX,
    subY
  );

  const dividerY = subY + 7.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(marginX, dividerY, pageWidth - marginX, dividerY);

  let cursorY = dividerY + 6;

  // Section 1: Identificación Operativa
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('1. IDENTIFICACIÓN OPERATIVA Y RESPONSABLES', marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2, textColor: [15, 23, 42] },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 38, fillColor: [241, 245, 249] },
      1: { cellWidth: 55 },
      2: { fontStyle: 'bold', cellWidth: 40, fillColor: [241, 245, 249] },
      3: { cellWidth: 'auto' },
    },
    body: [
      ['Empresa Contratista', INSTITUTIONAL_META.empresa, 'Planta / Sede', INSTITUTIONAL_META.planta],
      ['Alcance Activo(s)', scopeAsset === 'Todos' ? 'Todos (T-23-01 a T-23-08)' : scopeAsset, 'Fecha de Emisión', issuedStamp],
      ['Ing. Residente', INSTITUTIONAL_META.residente, 'Planificadora Principal', INSTITUTIONAL_META.planificador],
      ['OT Correctivas', `${scopedCorrectiveOrders.length} Órdenes`, 'Testigos Fotográficos', `${photos.length} Registro(s) / Reportes: ${scopedReports.length}`],
      ['Emitido / Revisado por', generatedByName, 'Normativa Rectora', INSTITUTIONAL_META.normativaRectora],
    ],
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  if (notesSummary?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(51, 65, 85);
    const noteLines = doc.splitTextToSize(`Resumen Ejecutivo: ${notesSummary.trim()}`, contentWidth) as string[];
    doc.text(noteLines, marginX, cursorY);
    cursorY += noteLines.length * 4 + 3;
  }

  // Section 2: Órdenes de Mantenimiento Correctivo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `2. CONSOLIDADO DE ÓRDENES DE MANTENIMIENTO CORRECTIVO (${scopedCorrectiveOrders.length} OT)`,
    marginX,
    cursorY
  );

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.4, fontStyle: 'bold' },
    styles: { fontSize: 7.2, cellPadding: 1.8, textColor: [15, 23, 42], overflow: 'linebreak' },
    head: [['Código OT', 'Tanque', 'EDT', 'Actividad Correctiva', 'HH Plan', 'Avance', 'Firmas', 'Estado / Notas']],
    body:
      scopedCorrectiveOrders.length > 0
        ? scopedCorrectiveOrders.map((wo) => {
            const st = fieldStateMap[wo.otCode];
            const status = getOrderStatus(st);
            const arch = archetypeMap.get(wo.archetypeCode);
            const prog = getOrderProgress(
              arch ?? ({ checklist: [], code: wo.archetypeCode } as unknown as ActivityArchetype),
              st
            );
            const pct = prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : status === 'Completada' ? 100 : 0;
            return [
              wo.otCode,
              wo.tank,
              wo.edt,
              wo.name,
              `${wo.hh} HH`,
              `${pct}%`,
              `${prog.signatures}/4`,
              `${status}${st?.notes?.trim() ? ` — ${st.notes.trim()}` : ''}`,
            ];
          })
        : [['—', scopeAsset, '—', 'Sin órdenes correctivas en este alcance', '0 HH', '—', '—', '—']],
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  if (cursorY > pageHeight - 55) {
    doc.addPage();
    cursorY = 18;
  }

  // Section 3: Reportes Diarios y Balance de Lodos
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `3. REPORTES DIARIOS DE MANTENIMIENTO CORRECTIVO Y MOVIMIENTO DE LODOS (${scopedReports.length})`,
    marginX,
    cursorY
  );

  const sludgeRows = scopedReports.map((rep) => {
    const ext = rep.sludgeMovements.find((s) => s.kind === 'extracted')?.volumeM3 ?? 0;
    const disp = rep.sludgeMovements.find((s) => s.kind === 'disposed')?.volumeM3 ?? 0;
    const rem = rep.sludgeMovements.find((s) => s.kind === 'remaining')?.volumeM3 ?? 0;
    const acts = rep.activities.map((a) => `${a.item}. ${a.activity} (${a.statusLabel})`).join(' | ');
    return [
      `${rep.code} (Rev.${rep.revision})\n${rep.dateLabel}`,
      rep.asset,
      acts,
      `${formatM3(ext)} ext.\n${formatM3(disp)} evac.\n${formatM3(rem)} rem.`,
      rep.fieldEvidence.observedActivity,
    ];
  });

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: { fillColor: [3, 105, 161], textColor: 255, fontSize: 7.4, fontStyle: 'bold' },
    styles: { fontSize: 7.2, cellPadding: 1.9, textColor: [15, 23, 42], overflow: 'linebreak' },
    head: [['Código / Fecha', 'Activo', 'Actividades Ejecutadas', 'Balance de Lodos', 'Observación de Campo']],
    body:
      sludgeRows.length > 0
        ? sludgeRows
        : [['—', scopeAsset, 'Sin reportes diarios anexados para este filtro', '—', '—']],
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  if (cursorY > pageHeight - 85) {
    doc.addPage();
    cursorY = 18;
  }

  // Section 4: Anexo Estandarizado de Testigos Fotográficos
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `4. ANEXO DE TESTIGOS FOTOGRÁFICOS DE MANTENIMIENTO CORRECTIVO (${photos.length})`,
    marginX,
    cursorY
  );
  cursorY += 4;

  if (photos.length === 0) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 3, textColor: [71, 85, 105] },
      body: [
        [
          'No se encontraron fotografías en la galería local para este filtro. Puede capturar o adjuntar testigos fotográficos desde este módulo o Galería Multimedia para incorporarlos automáticamente al informe.',
        ],
      ],
    });
    cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  } else {
    const colGap = 6;
    const cardW = (contentWidth - colGap) / 2;
    const cardH = 72;

    for (let i = 0; i < photos.length; i += 2) {
      if (cursorY + cardH > pageHeight - 24) {
        doc.addPage();
        cursorY = 18;
      }
      for (let col = 0; col < 2; col += 1) {
        const p = photos[i + col];
        if (!p) continue;
        const x = marginX + col * (cardW + colGap);
        doc.setDrawColor(148, 163, 184);
        doc.setFillColor(248, 250, 252);
        doc.rect(x, cursorY, cardW, cardH, 'FD');

        try {
          const imgFormat = p.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
          doc.addImage(p.dataUrl, imgFormat, x + 2.5, cursorY + 2.5, cardW - 5, 46);
        } catch {
          // Skip unreadable image frames cleanly
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.6);
        doc.setTextColor(15, 23, 42);
        doc.text(
          doc.splitTextToSize(`${p.otCode ? `[${p.otCode}] ` : ''}${p.title}`, cardW - 5).slice(0, 1) as string[],
          x + 2.5,
          cursorY + 53
        );
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
        doc.setTextColor(3, 105, 161);
        doc.text(
          doc.splitTextToSize(`${p.tank} · ${p.location} · ${p.capturedAt}`, cardW - 5).slice(0, 1) as string[],
          x + 2.5,
          cursorY + 57
        );
        doc.setTextColor(51, 65, 85);
        doc.text(
          doc.splitTextToSize(p.description, cardW - 5).slice(0, 3) as string[],
          x + 2.5,
          cursorY + 61
        );
      }
      cursorY += cardH + 5;
    }
  }

  // Section 5: Formal Signature Block
  if (cursorY > pageHeight - 36) {
    doc.addPage();
    cursorY = 22;
  }
  const sigW = contentWidth / 4;
  [
    `${INSTITUTIONAL_META.residente}\nIng. Residente`,
    `${INSTITUTIONAL_META.planificador}\nPlanificadora Principal`,
    'Supervisor SIAHO\nSeguridad Industrial',
    `Coordinación QA/QC\n${INSTITUTIONAL_META.selloCodigo}`,
  ].forEach((sigLabel, idx) => {
    const sx = marginX + idx * sigW;
    doc.setDrawColor(148, 163, 184);
    doc.line(sx + 2, cursorY + 10, sx + sigW - 3, cursorY + 10);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text(sigLabel.split('\n'), sx + 2, cursorY + 14);
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${INSTITUTIONAL_META.empresa} · Reporte Consolidado Correctivo · Planificadora: ${INSTITUTIONAL_META.planificador}`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  return doc.output('blob');
}

/* ============================================================================
 * STANDARDIZED WORD (.DOCX) HELPERS & GENERATORS
 * ============================================================================ */
const DOCX_BORDER = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' } as const;
const DOCX_BORDERS = {
  top: DOCX_BORDER,
  bottom: DOCX_BORDER,
  left: DOCX_BORDER,
  right: DOCX_BORDER,
};

function makeCell(opts: {
  text: string;
  bold?: boolean;
  fillHex?: string;
  textHex?: string;
  fontSizeHalfPt?: number;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  widthDxa?: number;
  colSpan?: number;
}): TableCell {
  const lines = (opts.text || '').split('\n');
  return new TableCell({
    width: opts.widthDxa ? { size: opts.widthDxa, type: WidthType.DXA } : undefined,
    columnSpan: opts.colSpan,
    verticalAlign: VerticalAlign.CENTER,
    borders: DOCX_BORDERS,
    shading: opts.fillHex ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fillHex } : undefined,
    margins: { top: 60, bottom: 60, left: 95, right: 95 },
    children: lines.map(
      (line) =>
        new Paragraph({
          alignment: opts.align ?? AlignmentType.LEFT,
          spacing: { before: 0, after: 20, line: 230 },
          children: [
            new TextRun({
              text: line,
              font: 'Calibri',
              size: opts.fontSizeHalfPt ?? 18,
              bold: opts.bold ?? false,
              color: opts.textHex ?? '0F172A',
            }),
          ],
        })
    ),
  });
}

function makeSectionHeading(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 220, after: 90 },
    children: [
      new TextRun({
        text,
        font: 'Calibri',
        size: 22,
        bold: true,
        color: '0369A1',
      }),
    ],
  });
}

async function buildPhotoGridTableDocx(photos: ConsolidatedCorrectivePhoto[]): Promise<Table | Paragraph> {
  if (photos.length === 0) {
    return new Paragraph({
      spacing: { before: 80, after: 140 },
      children: [
        new TextRun({
          text: 'No se registraron testigos fotográficos adjuntos para el filtro seleccionado. Capture o cargue imágenes en Galería Multimedia o en este reporte para incluirlas en la matriz fotográfica.',
          font: 'Calibri',
          size: 18,
          italics: true,
          color: '475569',
        }),
      ],
    });
  }

  const rows: TableRow[] = [];
  for (let i = 0; i < photos.length; i += 2) {
    const pair = [photos[i], photos[i + 1]];
    const cells: TableCell[] = [];

    for (const item of pair) {
      if (!item) {
        cells.push(makeCell({ text: '', widthDxa: 4860 }));
        continue;
      }

      const cellChildren: Paragraph[] = [];
      try {
        const rawBytes = dataUrlToUint8Array(item.dataUrl);
        const maxW = 290;
        const maxH = 195;
        const ratio = Math.min(maxW / (item.width || 960), maxH / (item.height || 720));
        const imgW = Math.max(80, Math.round((item.width || 960) * ratio));
        const imgH = Math.max(60, Math.round((item.height || 720) * ratio));
        const imgType = item.dataUrl.startsWith('data:image/png') ? 'png' : 'jpg';

        cellChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 60 },
            children: [
              new ImageRun({
                type: imgType,
                data: rawBytes,
                transformation: { width: imgW, height: imgH },
              }),
            ],
          })
        );
      } catch {
        // Ignore broken image frame cleanly
      }

      cellChildren.push(
        new Paragraph({
          spacing: { before: 20, after: 20 },
          children: [
            new TextRun({
              text: `${item.otCode ? `[${item.otCode}] ` : ''}${item.title}`,
              font: 'Calibri',
              size: 18,
              bold: true,
              color: '0F172A',
            }),
          ],
        }),
        new Paragraph({
          spacing: { before: 0, after: 20 },
          children: [
            new TextRun({
              text: `${item.tank} · ${item.location} · ${item.capturedAt}`,
              font: 'Calibri',
              size: 16,
              bold: true,
              color: '0369A1',
            }),
          ],
        }),
        new Paragraph({
          spacing: { before: 0, after: 40 },
          children: [
            new TextRun({
              text: item.description,
              font: 'Calibri',
              size: 16,
              color: '334155',
            }),
          ],
        })
      );

      cells.push(
        new TableCell({
          width: { size: 4860, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          borders: DOCX_BORDERS,
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
          margins: { top: 80, bottom: 80, left: 100, right: 100 },
          children: cellChildren,
        })
      );
    }

    rows.push(new TableRow({ cantSplit: true, children: cells }));
  }

  return new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows,
  });
}

async function buildDocxHeaderBanner(title: string, subtitle: string): Promise<Table> {
  const logoUrl = getOfficialLogoDataUrl() ?? INSTITUTIONAL_META.officialLogoPath;
  const logoBytes = logoUrl ? await rasterizeImageUrlToPngBytes(logoUrl) : null;

  const logoChildren: Paragraph[] = logoBytes
    ? [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [
            new ImageRun({
              type: 'png',
              data: logoBytes.bytes,
              transformation: { width: 82, height: 54 },
            }),
          ],
        }),
      ]
    : [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [
            new TextRun({
              text: INSTITUTIONAL_META.selloCodigo,
              font: 'Calibri',
              size: 18,
              bold: true,
              color: '0F172A',
            }),
          ],
        }),
      ];

  return new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 7920, type: WidthType.DXA },
            borders: DOCX_BORDERS,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: '0F172A' },
            margins: { top: 100, bottom: 100, left: 140, right: 120 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.rif} · ${INSTITUTIONAL_META.sistema}`,
                    font: 'Calibri',
                    size: 17,
                    bold: true,
                    color: '7DD3FC',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: title,
                    font: 'Calibri',
                    size: 25,
                    bold: true,
                    color: 'FFFFFF',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: subtitle,
                    font: 'Calibri',
                    size: 16,
                    color: 'E2E8F0',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 1800, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: DOCX_BORDERS,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 60, bottom: 60, left: 60, right: 60 },
            children: logoChildren,
          }),
        ],
      }),
    ],
  });
}

function buildDocxSignaturesTable(): Table {
  return new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({
            text: `\n\n_______________________\n${INSTITUTIONAL_META.residente}\nIng. Residente`,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            widthDxa: 2430,
          }),
          makeCell({
            text: `\n\n_______________________\n${INSTITUTIONAL_META.planificador}\nPlanificadora Principal`,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            widthDxa: 2430,
          }),
          makeCell({
            text: `\n\n_______________________\nSupervisor SIAHO\nSeguridad Industrial`,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            widthDxa: 2430,
          }),
          makeCell({
            text: `\n\n_______________________\nCoordinación QA/QC\n${INSTITUTIONAL_META.selloCodigo}`,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            widthDxa: 2430,
          }),
        ],
      }),
    ],
  });
}

export async function generateCorrectiveSingleDocxBlob(
  report: CorrectiveMaintenanceReportRecord,
  extraPhotos: ConsolidatedCorrectivePhoto[] = []
): Promise<Blob> {
  const reportPhotos: ConsolidatedCorrectivePhoto[] = [
    ...(report.photoWitnesses ?? []).map((w) => ({
      id: w.id,
      source: 'report_attachment' as const,
      title: w.title,
      description: w.description,
      location: w.location || report.fieldEvidence.front,
      tank: report.asset,
      otCode: w.otCode,
      capturedAt: w.capturedAt,
      dataUrl: w.dataUrl,
      width: w.width ?? 960,
      height: w.height ?? 720,
    })),
    ...extraPhotos.filter(
      (ep) => !(report.photoWitnesses ?? []).some((w) => w.id === ep.id)
    ),
  ];

  const companyFull = (report.contractor || 'INVERSORA LA EXPERTA B.G., C.A.').toUpperCase();
  const activeFronts = report.activeFrontsLabel || report.asset;
  const weekdayLongDate = formatYmdToSpanishWithWeekday(report.dateYmd);
  const bannerTitle = report.reportTitle || 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO';

  const logoUrl = getOfficialLogoDataUrl() ?? INSTITUTIONAL_META.officialLogoPath;
  const logoBytes = logoUrl ? await rasterizeImageUrlToPngBytes(logoUrl) : null;

  const officialHeaderTable = new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 2420, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: DOCX_BORDERS,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: logoBytes
              ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new ImageRun({
                        type: 'png',
                        data: logoBytes.bytes,
                        transformation: { width: 120, height: 78 },
                      }),
                    ],
                  }),
                ]
              : [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: `${companyFull}\n${INSTITUTIONAL_META.rif}`,
                        font: 'Calibri',
                        size: 16,
                        bold: true,
                        color: '0F172A',
                      }),
                    ],
                  }),
                ],
          }),
          new TableCell({
            width: { size: 7300, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: DOCX_BORDERS,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 100, bottom: 100, left: 150, right: 120 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: `${companyFull} | ${INSTITUTIONAL_META.rif}`,
                    font: 'Calibri',
                    size: 19,
                    bold: true,
                    color: 'B91C1C',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 50 },
                children: [
                  new TextRun({
                    text: bannerTitle,
                    font: 'Calibri',
                    size: 26,
                    bold: true,
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `Frentes Activos: ${activeFronts}  |  Fecha: ${weekdayLongDate}`,
                    font: 'Calibri',
                    size: 18,
                    color: '475569',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const makeOfficialSectionHeading = (title: string): Paragraph =>
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 220, after: 90 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
      },
      children: [
        new TextRun({
          text: title,
          font: 'Calibri',
          size: 22,
          bold: true,
          color: '0F172A',
        }),
      ],
    });

  const installArea = report.installationArea || report.fieldEvidence.front || report.asset;
  const planningSiho = report.planningSihoLabel || report.plannerCoord || INSTITUTIONAL_META.planificador;
  const weather = report.weatherCondition || 'Operación diurna en sitio';
  const keyProgLabel = report.keyProgressLabel || 'Actividad Principal:';
  const keyProgValue = report.keyProgressValue || report.activityMain;

  const infoTable = new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          makeCell({ text: 'Empresa Ejecutora:', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: report.contractor, widthDxa: 2760 }),
          makeCell({ text: 'Fecha de Jornada:', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: report.executionDateLong, widthDxa: 2760 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell({ text: 'Instalación / Área:', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: installArea, widthDxa: 2760 }),
          makeCell({ text: 'Ing. Residente:', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: report.technicalResidency, widthDxa: 2760 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell({ text: 'Gerencia Operaciones:', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: report.managementCoord, widthDxa: 2760 }),
          makeCell({ text: 'Planificación / SIHO:', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: planningSiho, widthDxa: 2760 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell({ text: 'Condición Climática:', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: weather, widthDxa: 2760 }),
          makeCell({ text: keyProgLabel, bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: keyProgValue, bold: true, widthDxa: 2760 }),
        ],
      }),
    ],
  });

  const synthesisParagraph = new Paragraph({
    spacing: { before: 120, after: 120, line: 260 },
    children: [
      new TextRun({
        text: 'Síntesis Operativa: ',
        font: 'Calibri',
        size: 19,
        bold: true,
        color: '0F172A',
      }),
      new TextRun({
        text: report.operationalSynthesis || report.objective,
        font: 'Calibri',
        size: 19,
        color: '1E293B',
      }),
    ],
  });

  const kpiCards = getResolvedKpiHighlights(report);
  const kpiStripTable = new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [0, 1, 2].map((idx) => {
          const card = kpiCards[idx];
          const valColor =
            card?.tone === 'alert' ? 'B91C1C' : card?.tone === 'ok' ? '047857' : '0F172A';
          return new TableCell({
            width: { size: 3240, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: DOCX_BORDERS,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
            margins: { top: 90, bottom: 90, left: 90, right: 90 },
            children: card
              ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 30 },
                    children: [
                      new TextRun({
                        text: card.value,
                        font: 'Calibri',
                        size: 26,
                        bold: true,
                        color: valColor,
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 20 },
                    children: [
                      new TextRun({
                        text: card.title,
                        font: 'Calibri',
                        size: 17,
                        bold: true,
                        color: '1E293B',
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: card.subtitle,
                        font: 'Calibri',
                        size: 15,
                        color: '64748B',
                      }),
                    ],
                  }),
                ]
              : [new Paragraph({ children: [] })],
          });
        }),
      }),
    ],
  });

  const chronoRows = getResolvedChronologicalRows(report);
  const chronologicalTable = new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell({ text: 'Hora', bold: true, fillHex: '1E1E1E', textHex: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: 1350 }),
          makeCell({ text: 'Frente / Equipo', bold: true, fillHex: '1E1E1E', textHex: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: 1700 }),
          makeCell({ text: 'Descripción de la Actividad Ejecutada', bold: true, fillHex: '1E1E1E', textHex: 'FFFFFF', widthDxa: 4920 }),
          makeCell({ text: 'Status / Avance', bold: true, fillHex: '1E1E1E', textHex: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: 1750 }),
        ],
      }),
      ...chronoRows.map(
        (row) =>
          new TableRow({
            cantSplit: true,
            children: [
              makeCell({ text: row.timeRange, bold: true, align: AlignmentType.CENTER, widthDxa: 1350 }),
              makeCell({ text: row.frontEquipment, align: AlignmentType.CENTER, widthDxa: 1700 }),
              makeCell({ text: row.description, widthDxa: 4920 }),
              makeCell({
                text: row.statusAdvance,
                bold: true,
                align: AlignmentType.CENTER,
                textHex: row.statusTone === 'alert' ? 'B91C1C' : '0F172A',
                widthDxa: 1750,
              }),
            ],
          })
      ),
    ],
  });

  const envNoteText =
    report.environmentalContinuityNote ||
    `Condiciones SIHO-A y continuidad operativa: ${report.fieldEvidence.sihoConditions}`;

  const amberNoteTable = new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 9720, type: WidthType.DXA },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 8, color: 'D97706' },
              bottom: { style: BorderStyle.SINGLE, size: 8, color: 'D97706' },
              left: { style: BorderStyle.SINGLE, size: 8, color: 'D97706' },
              right: { style: BorderStyle.SINGLE, size: 8, color: 'D97706' },
            },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFBEB' },
            margins: { top: 90, bottom: 90, left: 120, right: 120 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0, line: 240 },
                children: [
                  new TextRun({
                    text: 'Nota de Control Ambiental y Continuidad Operativa: ',
                    font: 'Calibri',
                    size: 18,
                    bold: true,
                    color: '92400E',
                  }),
                  new TextRun({
                    text: envNoteText,
                    font: 'Calibri',
                    size: 18,
                    color: '451A03',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // 2-Column Photo Grid matching exact official format (Foto N — Frente (Hora) + Corporate Stamp in trailing empty cell)
  const photoRows: TableRow[] = [];
  if (reportPhotos.length === 0) {
    photoRows.push(
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 4860, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: DOCX_BORDERS,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
            margins: { top: 120, bottom: 120, left: 120, right: 120 },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: `Frente observado: ${report.fieldEvidence.front}`,
                    font: 'Calibri',
                    size: 18,
                    bold: true,
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 40, after: 0 },
                children: [
                  new TextRun({
                    text: report.fieldEvidence.observedActivity || 'Sin testigos fotográficos adjuntos en esta emisión.',
                    font: 'Calibri',
                    size: 17,
                    color: '334155',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 4860, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: DOCX_BORDERS,
            margins: { top: 140, bottom: 140, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${companyFull}\n${INSTITUTIONAL_META.rif}\n${report.executionDateLong}`,
                    font: 'Calibri',
                    size: 18,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  } else {
    for (let i = 0; i < reportPhotos.length; i += 2) {
      const pair = [reportPhotos[i], reportPhotos[i + 1]];
      const cells: TableCell[] = [];
      for (let c = 0; c < 2; c += 1) {
        const item = pair[c];
        if (!item) {
          cells.push(
            new TableCell({
              width: { size: 4860, type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: DOCX_BORDERS,
              margins: { top: 120, bottom: 120, left: 100, right: 100 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: `${companyFull}\n${INSTITUTIONAL_META.rif}\n${report.executionDateLong}`,
                      font: 'Calibri',
                      size: 18,
                      color: '64748B',
                    }),
                  ],
                }),
              ],
            })
          );
          continue;
        }

        const cellChildren: Paragraph[] = [];
        try {
          const rawBytes = dataUrlToUint8Array(item.dataUrl);
          const maxW = 290;
          const maxH = 200;
          const ratio = Math.min(maxW / (item.width || 960), maxH / (item.height || 720));
          const imgW = Math.max(80, Math.round((item.width || 960) * ratio));
          const imgH = Math.max(60, Math.round((item.height || 720) * ratio));
          const imgType = item.dataUrl.startsWith('data:image/png') ? 'png' : 'jpg';
          cellChildren.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 30, after: 60 },
              children: [
                new ImageRun({
                  type: imgType,
                  data: rawBytes,
                  transformation: { width: imgW, height: imgH },
                }),
              ],
            })
          );
        } catch {
          // Ignore broken image gracefully
        }

        const photoNum = i + c + 1;
        const labelLoc = item.location || item.title || report.asset;
        const timeStr = item.capturedAt ? ` (${item.capturedAt})` : '';
        cellChildren.push(
          new Paragraph({
            spacing: { before: 20, after: 25 },
            children: [
              new TextRun({
                text: `Foto ${photoNum} — ${labelLoc}${timeStr}`,
                font: 'Calibri',
                size: 18,
                bold: true,
                color: '0F172A',
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 0, after: 30 },
            children: [
              new TextRun({
                text: item.description || 'Registro de actividad en campo.',
                font: 'Calibri',
                size: 17,
                color: '334155',
              }),
            ],
          })
        );

        cells.push(
          new TableCell({
            width: { size: 4860, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: DOCX_BORDERS,
            margins: { top: 80, bottom: 80, left: 100, right: 100 },
            children: cellChildren,
          })
        );
      }
      photoRows.push(new TableRow({ cantSplit: true, children: cells }));
    }
  }

  const photosTableDocx = new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: photoRows,
  });

  const children: Array<Paragraph | Table> = [
    officialHeaderTable,
    makeOfficialSectionHeading('1. DATOS GENERALES Y RESUMEN EJECUTIVO'),
    infoTable,
    synthesisParagraph,
    kpiStripTable,
    makeOfficialSectionHeading('2. DESGLOSE CRONOLÓGICO DE ACTIVIDADES Y AVANCES'),
    chronologicalTable,
    new Paragraph({ spacing: { before: 100, after: 40 }, children: [] }),
    amberNoteTable,
    makeOfficialSectionHeading('3. REGISTRO FOTOGRÁFICO DE ACTIVIDADES'),
    photosTableDocx,
  ];

  const hasSludgeData = report.sludgeMovements.some((s) => s.volumeM3 > 0);
  if (hasSludgeData) {
    const sludgeTable = new Table({
      width: { size: 9720, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            makeCell({ text: 'Concepto de Movimiento de Lodos', bold: true, fillHex: '1E1E1E', textHex: 'FFFFFF', widthDxa: 4320 }),
            makeCell({ text: 'Volumen (m³)', bold: true, fillHex: '1E1E1E', textHex: 'FFFFFF', align: AlignmentType.RIGHT, widthDxa: 1500 }),
            makeCell({ text: 'Porcentaje', bold: true, fillHex: '1E1E1E', textHex: 'FFFFFF', align: AlignmentType.RIGHT, widthDxa: 1400 }),
            makeCell({ text: 'Destino / Ubicación', bold: true, fillHex: '1E1E1E', textHex: 'FFFFFF', widthDxa: 2500 }),
          ],
        }),
        ...report.sludgeMovements.map(
          (s) =>
            new TableRow({
              cantSplit: true,
              children: [
                makeCell({ text: s.concept, widthDxa: 4320 }),
                makeCell({ text: formatM3(s.volumeM3), bold: true, align: AlignmentType.RIGHT, widthDxa: 1500 }),
                makeCell({ text: formatPctVe(s.percentagePct), align: AlignmentType.RIGHT, widthDxa: 1400 }),
                makeCell({ text: s.destination, bold: true, widthDxa: 2500 }),
              ],
            })
        ),
      ],
    });
    children.push(
      makeOfficialSectionHeading('4. BALANCE VOLUMÉTRICO DE MOVIMIENTO DE LODOS'),
      sludgeTable
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function generateConsolidatedCorrectiveDocxBlob(
  input: ConsolidatedCorrectiveReportInput
): Promise<Blob> {
  const {
    scopeAsset,
    reports,
    workOrders = WORK_ORDERS,
    archetypes = ACTIVITY_ARCHETYPES,
    fieldStateMap,
    photos,
    generatedByName = INSTITUTIONAL_META.planificador,
    notesSummary,
  } = input;

  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const scopedCorrectiveOrders = workOrders.filter(
    (wo) => wo.modality === 'Correctivo' && (scopeAsset === 'Todos' || wo.tank === scopeAsset)
  );
  const scopedReports = reports.filter((r) => doesReportMatchScope(r, scopeAsset));
  const issuedStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const headerBanner = await buildDocxHeaderBanner(
    `INFORME CONSOLIDADO DE MANTENIMIENTO CORRECTIVO Y TESTIGOS FOTOGRÁFICOS — ${
      scopeAsset === 'Todos' ? 'CAMPAÑA T-23-01 A T-23-08' : scopeAsset
    }`,
    `Documento: ${INSTITUTIONAL_META.documentoMaster} · Planificadora Principal: ${INSTITUTIONAL_META.planificador} · Ing. Residente: ${INSTITUTIONAL_META.residente} · Emisión: ${issuedStamp}`
  );

  const metaTable = new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          makeCell({ text: 'Empresa Contratista', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: INSTITUTIONAL_META.empresa, widthDxa: 2760 }),
          makeCell({ text: 'Planta / Sede', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: INSTITUTIONAL_META.planta, widthDxa: 2760 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell({ text: 'Ing. Residente', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: INSTITUTIONAL_META.residente, widthDxa: 2760 }),
          makeCell({ text: 'Planificadora Principal', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: INSTITUTIONAL_META.planificador, bold: true, widthDxa: 2760 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell({ text: 'Alcance Consolidado', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: scopeAsset === 'Todos' ? 'Todos los Tanques (T-23-01 a T-23-08)' : scopeAsset, widthDxa: 2760 }),
          makeCell({ text: 'Emitido por / Fecha', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({ text: `${generatedByName} (${issuedStamp})`, widthDxa: 2760 }),
        ],
      }),
      new TableRow({
        children: [
          makeCell({ text: 'Totales Consolidados', bold: true, fillHex: 'F1F5F9', widthDxa: 2100 }),
          makeCell({
            text: `${scopedCorrectiveOrders.length} Órdenes Correctivas · ${scopedReports.length} Reportes Diarios · ${photos.length} Testigos Fotográficos`,
            colSpan: 3,
            widthDxa: 7620,
          }),
        ],
      }),
    ],
  });

  const otTable = new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell({ text: 'Código OT', bold: true, fillHex: '0F172A', textHex: 'FFFFFF', widthDxa: 1300 }),
          makeCell({ text: 'Tanque', bold: true, fillHex: '0F172A', textHex: 'FFFFFF', widthDxa: 950 }),
          makeCell({ text: 'EDT', bold: true, fillHex: '0F172A', textHex: 'FFFFFF', widthDxa: 750 }),
          makeCell({ text: 'Actividad Correctiva', bold: true, fillHex: '0F172A', textHex: 'FFFFFF', widthDxa: 2620 }),
          makeCell({ text: 'HH', bold: true, fillHex: '0F172A', textHex: 'FFFFFF', align: AlignmentType.RIGHT, widthDxa: 800 }),
          makeCell({ text: 'Firmas', bold: true, fillHex: '0F172A', textHex: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: 800 }),
          makeCell({ text: 'Estado y Bitácora', bold: true, fillHex: '0F172A', textHex: 'FFFFFF', widthDxa: 2500 }),
        ],
      }),
      ...(scopedCorrectiveOrders.length > 0
        ? scopedCorrectiveOrders.map((wo) => {
            const st = fieldStateMap[wo.otCode];
            const status = getOrderStatus(st);
            const arch = archetypeMap.get(wo.archetypeCode);
            const prog = getOrderProgress(
              arch ?? ({ checklist: [], code: wo.archetypeCode } as unknown as ActivityArchetype),
              st
            );
            return new TableRow({
              cantSplit: true,
              children: [
                makeCell({ text: wo.otCode, bold: true, widthDxa: 1300 }),
                makeCell({ text: wo.tank, widthDxa: 950 }),
                makeCell({ text: wo.edt, widthDxa: 750 }),
                makeCell({ text: wo.name, widthDxa: 2620 }),
                makeCell({ text: `${wo.hh}`, align: AlignmentType.RIGHT, widthDxa: 800 }),
                makeCell({ text: `${prog.signatures}/4`, align: AlignmentType.CENTER, widthDxa: 800 }),
                makeCell({
                  text: `${status}${st?.notes?.trim() ? `\n${st.notes.trim()}` : ''}`,
                  widthDxa: 2500,
                }),
              ],
            });
          })
        : [
            new TableRow({
              children: [
                makeCell({
                  text: 'No existen órdenes de trabajo correctivas registradas en el alcance seleccionado.',
                  colSpan: 7,
                  widthDxa: 9720,
                  align: AlignmentType.CENTER,
                }),
              ],
            }),
          ]),
    ],
  });

  const reportsTable = new Table({
    width: { size: 9720, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell({ text: 'Código / Fecha', bold: true, fillHex: '0369A1', textHex: 'FFFFFF', widthDxa: 1700 }),
          makeCell({ text: 'Activo', bold: true, fillHex: '0369A1', textHex: 'FFFFFF', widthDxa: 1200 }),
          makeCell({ text: 'Actividades Ejecutadas', bold: true, fillHex: '0369A1', textHex: 'FFFFFF', widthDxa: 2920 }),
          makeCell({ text: 'Balance Lodos', bold: true, fillHex: '0369A1', textHex: 'FFFFFF', widthDxa: 1800 }),
          makeCell({ text: 'Evidencia de Campo', bold: true, fillHex: '0369A1', textHex: 'FFFFFF', widthDxa: 2100 }),
        ],
      }),
      ...(scopedReports.length > 0
        ? scopedReports.map((rep) => {
            const ext = rep.sludgeMovements.find((s) => s.kind === 'extracted')?.volumeM3 ?? 0;
            const disp = rep.sludgeMovements.find((s) => s.kind === 'disposed')?.volumeM3 ?? 0;
            const rem = rep.sludgeMovements.find((s) => s.kind === 'remaining')?.volumeM3 ?? 0;
            return new TableRow({
              cantSplit: true,
              children: [
                makeCell({ text: `${rep.code} (Rev.${rep.revision})\n${rep.dateLabel}`, bold: true, widthDxa: 1700 }),
                makeCell({ text: rep.asset, widthDxa: 1200 }),
                makeCell({
                  text: rep.activities.map((a) => `${a.item}. ${a.activity}: ${a.statusLabel}`).join('\n'),
                  widthDxa: 2920,
                }),
                makeCell({
                  text: `Ext: ${formatM3(ext)}\nEvac: ${formatM3(disp)}\nRem: ${formatM3(rem)}`,
                  widthDxa: 1800,
                }),
                makeCell({ text: rep.fieldEvidence.observedActivity, widthDxa: 2100 }),
              ],
            });
          })
        : [
            new TableRow({
              children: [
                makeCell({
                  text: 'Sin reportes diarios de movimiento de lodos para este filtro.',
                  colSpan: 5,
                  widthDxa: 9720,
                  align: AlignmentType.CENTER,
                }),
              ],
            }),
          ]),
    ],
  });

  const photosBlock = await buildPhotoGridTableDocx(photos);

  const children: Array<Paragraph | Table> = [
    headerBanner,
    makeSectionHeading('1. IDENTIFICACIÓN OPERATIVA Y RESPONSABLES'),
    metaTable,
  ];

  if (notesSummary?.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 80 },
        children: [
          new TextRun({ text: 'Resumen Ejecutivo: ', bold: true, font: 'Calibri', size: 18 }),
          new TextRun({ text: notesSummary.trim(), font: 'Calibri', size: 18 }),
        ],
      })
    );
  }

  children.push(
    makeSectionHeading(`2. CONSOLIDADO DE ÓRDENES DE MANTENIMIENTO CORRECTIVO (${scopedCorrectiveOrders.length} OT)`),
    otTable,
    makeSectionHeading(`3. REPORTES DIARIOS DE SANEAMIENTO Y BALANCE DE LODOS (${scopedReports.length})`),
    reportsTable,
    makeSectionHeading(`4. ANEXO DE TESTIGOS FOTOGRÁFICOS DE CAMPO (${photos.length})`),
    photosBlock,
    makeSectionHeading('5. CUADRO DE FIRMAS Y VALIDACIÓN TÉCNICA'),
    buildDocxSignaturesTable()
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}
