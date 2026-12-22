import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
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
import { INSTITUTIONAL_META, TANK_INFO } from '../data/activitiesData';
import {
  DigitalSignatureRecord,
  MinutaSignatureSlot,
  formatSignatureTimestamp,
} from '../data/cierreT2307Data';
import {
  CHECKLIST_GROUP_LABELS,
  CONTRACT_BOUNDARY_MATRIX,
  CONTRACT_META,
  INICIO_API653_FOUNDATION,
  InicioChecklistStatus,
  InicioTankRecord,
} from '../data/inicioApi653Data';
import {
  ControlledSignatureSlot,
  cleanControlledMultiline,
  cleanControlledText,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { OFFICIAL_LOGO_ASPECT_RATIO, OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';

const MARGIN_X = 14;
const PAGE_W = 215.9;
const PAGE_H = 279.4;
const USABLE_W = PAGE_W - MARGIN_X * 2;
const HEAD_BG: [number, number, number] = [23, 23, 23];
const BORDER_RGB: [number, number, number] = [203, 213, 225];
const SOFT_RGB: [number, number, number] = [248, 250, 252];
const SLATE_800: [number, number, number] = [30, 41, 59];
const SLATE_900: [number, number, number] = [15, 23, 42];
const NAVY_HEX = '0F375F';
const HEAD_HEX = '171717';
const SOFT_HEX = 'F8FAFC';
const MUTED_HEX = 'F1F5F9';
const BORDER_HEX = 'CBD5E1';
const USABLE_W_TWIPS = 10460; // Letter width minus 0.6in margins
const FONT_FAMILY = 'Calibri';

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
  if (y + needed <= PAGE_H - 22) return y;
  doc.addPage();
  drawControlledDocHeader(doc, headerOpts, headerGeom);
  return headerGeom.contentTopY;
}

function checklistStatusText(s: InicioChecklistStatus): string {
  if (s === 'conforme') return 'CONFORME';
  if (s === 'en_proceso') return 'EN PROCESO';
  if (s === 'na') return 'N/A';
  return 'PENDIENTE';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// ============================================================================
// PDF BUILDERS (4 OFFICIAL CONTROLLED DOCUMENTS)
// ============================================================================

export function buildInicioOrderPdfDoc(rec: InicioTankRecord): jsPDF {
  const meta = TANK_INFO[rec.tankId];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const dateSlash = formatControlledDateSlash(rec.issueDateYmd);
  const headerOpts = {
    title: 'ACTA / ORDEN DE INICIO Y LÍMITES CONTRACTUALES',
    subtitle: `Tanque ${meta.displayCode} (${meta.fuelType} · Techo ${meta.roofType}) · Proyecto ${CONTRACT_META.projectCode} · ${CONTRACT_META.specCode}`,
    documentCode: rec.orderCode,
    revision: rec.revision,
    issueDateLabel: dateSlash,
    companyName: CONTRACT_META.company,
    companyRif: CONTRACT_META.rif,
  };
  const geom = drawControlledDocHeader(doc, headerOpts);
  let y = geom.contentTopY;

  y = drawControlledCalloutBox(
    doc,
    y,
    MARGIN_X,
    USABLE_W,
    'ALCANCE CONTRACTUAL ESTRICTO:',
    CONTRACT_META.contractBoundaryStatement,
    'amber'
  );
  y += 5;

  y = drawControlledSectionHeading(doc, y, '1. DATOS GENERALES DEL ACTIVO Y DEL CONTRATO', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    tableWidth: USABLE_W,
    theme: 'grid',
    styles: { fontSize: 7.7, cellPadding: 2.0, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold', fillColor: SOFT_RGB, textColor: SLATE_900 },
      1: { cellWidth: 55 },
      2: { cellWidth: 38, fontStyle: 'bold', fillColor: SOFT_RGB, textColor: SLATE_900 },
      3: { cellWidth: USABLE_W - 131 },
    },
    body: [
      ['Tanque / Activo:', `${meta.displayCode} (${meta.fuelType})`, 'Tipo de Techo:', meta.roofType],
      ['Dimensiones:', `Ø ${meta.diameterM.toFixed(3)} m × H ${meta.heightM.toFixed(3)} m`, 'Capacidad Nominal:', `${meta.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 0 })} bls (${meta.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 1 })} m³)`],
      ['Proyecto / Contrato:', CONTRACT_META.projectCode, 'Especificación:', CONTRACT_META.specCode],
      ['Ventana Base:', `${formatControlledDateSlash(meta.ventanaInicio)} al ${formatControlledDateSlash(meta.ventanaFin)}`, 'Permiso SIAHO:', rec.order.sihoPermitNumber],
      ['Área / Instalación:', rec.order.processArea, 'Hora de Inicio:', rec.order.startTime],
      ['Condición Entrega:', rec.order.deliveryCondition, 'LOTO Verificado:', rec.order.lotoVerified ? 'SÍ (Verificado)' : 'PENDIENTE EN APERTURA'],
      ['Ing. Residente:', rec.order.residentEngineer, 'Gerencia Oper.:', rec.order.operationsManager],
      ['Planif. / SIHO-A:', rec.order.planningSiho, 'Límite Confirmado:', rec.order.contractLimitConfirmed ? 'SÍ (Preventivo)' : 'En revisión'],
    ].map((row) => row.map((c) => cleanControlledText(c))),
  });
  y = getLastTableY(doc, y) + 6;

  y = drawControlledSectionHeading(doc, y, '2. OBJETO Y EXCLUSIONES EXPLÍCITAS DEL INICIO', MARGIN_X, USABLE_W);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  doc.setTextColor(...SLATE_800);
  const scopeLines = doc.splitTextToSize(cleanControlledText(rec.order.scopeSummary), USABLE_W) as string[];
  doc.text(scopeLines, MARGIN_X, y + 3.2);
  y += scopeLines.length * 4.0 + 4;
  y = drawControlledCalloutBox(doc, y, MARGIN_X, USABLE_W, 'EXCLUSIONES EXPLÍCITAS:', rec.order.exclusionsNote, 'slate');
  y += 6;

  y = ensureSpace(doc, y, 70, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '3. MATRIZ DE LÍMITES CONTRACTUALES (INCLUIDO VS. FUERA DE ALCANCE)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.4, fontStyle: 'bold' },
    styles: { fontSize: 7.1, cellPadding: 1.8, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 20, fontStyle: 'bold' },
      1: { cellWidth: 46, fontStyle: 'bold', textColor: SLATE_900 },
      2: { cellWidth: 28, halign: 'center' },
      3: { cellWidth: 28 },
      4: { cellWidth: USABLE_W - 122 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Capítulo', 'Actividad', 'Clasificación', 'Ref. Norma', 'Detalle Contractual']],
    body: CONTRACT_BOUNDARY_MATRIX.map((r) => [
      cleanControlledText(r.chapter),
      cleanControlledText(r.activity),
      r.classification === 'incluido' ? 'INCLUIDO' : 'FUERA ALCANCE',
      cleanControlledText(r.normRef),
      cleanControlledText(r.detail),
    ]),
  });
  y = getLastTableY(doc, y) + 6;

  y = ensureSpace(doc, y, 44, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '4. CONTROL DE APROBACIÓN Y FIRMAS', MARGIN_X, USABLE_W);
  drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, mapSignaturesForPdf(rec.signatures));

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: rec.orderCode,
    revision: rec.revision,
    dateLabel: dateSlash,
    companyName: CONTRACT_META.company,
    companyRif: CONTRACT_META.rif,
    extraNote: `Tanque ${meta.displayCode} · Inicio API 653`,
  });
  return doc;
}

export function buildInicioMinutaPdfDoc(rec: InicioTankRecord): jsPDF {
  const meta = TANK_INFO[rec.tankId];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const dateSlash = formatControlledDateSlash(rec.issueDateYmd);
  const headerOpts = {
    title: 'MINUTA DE APERTURA — ACTIVIDADES INICIALES API 653',
    subtitle: `Tanque ${meta.displayCode} · ${CONTRACT_META.projectCode} · ${CONTRACT_META.specCode}`,
    documentCode: rec.minutaCode,
    revision: rec.revision,
    issueDateLabel: dateSlash,
    companyName: CONTRACT_META.company,
    companyRif: CONTRACT_META.rif,
  };
  const geom = drawControlledDocHeader(doc, headerOpts);
  let y = geom.contentTopY;

  y = drawControlledSectionHeading(doc, y, '1. DATOS DE LA REUNIÓN DE APERTURA', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    tableWidth: USABLE_W,
    theme: 'grid',
    styles: { fontSize: 7.7, cellPadding: 2.0, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: 'bold', fillColor: SOFT_RGB, textColor: SLATE_900 },
      1: { cellWidth: USABLE_W - 32 },
    },
    body: [
      ['Asunto:', rec.minuta.subject],
      ['Lugar / Activo:', `${rec.minuta.location} (Horario: ${rec.minuta.startTime} – ${rec.minuta.endTime})`],
      ['Contrato / Ref.:', `${CONTRACT_META.projectCode} · ${CONTRACT_META.specCode} · ${CONTRACT_META.normativeRef}`],
      ['Síntesis:', rec.minuta.executiveSummary],
    ].map((r) => r.map((c) => cleanControlledText(c))),
  });
  y = getLastTableY(doc, y) + 6;

  y = ensureSpace(doc, y, 56, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '2. PARTICIPANTES Y REPRESENTACIÓN', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.6, fontStyle: 'bold' },
    styles: { fontSize: 7.3, cellPadding: 1.9, minCellHeight: 13, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800, valign: 'middle' },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 46 },
      2: { cellWidth: 50 },
      3: { cellWidth: USABLE_W - 138, halign: 'center' },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const padX = 4;
        const lineY = data.cell.y + data.cell.height - 2.6;
        const att = rec.minuta.attendees[data.row.index];
        if (att?.signature?.dataUrl && att.signature.width && att.signature.height) {
          try {
            const availW = data.cell.width - padX * 2;
            const availH = Math.max(6, lineY - data.cell.y - 1.8);
            const ratio = att.signature.width / Math.max(1, att.signature.height);
            let drawW = availW;
            let drawH = availW / ratio;
            if (drawH > availH) {
              drawH = availH;
              drawW = availH * ratio;
            }
            doc.addImage(
              att.signature.dataUrl,
              'PNG',
              data.cell.x + (data.cell.width - drawW) / 2,
              lineY - drawH - 0.6,
              drawW,
              drawH
            );
          } catch {
            // Keep blank signature baseline cleanly
          }
        }
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.25);
        doc.line(data.cell.x + padX, lineY, data.cell.x + data.cell.width - padX, lineY);
      }
    },
    head: [['Nombre', 'Cargo / Rol', 'Organización', { content: 'Firma', styles: { halign: 'center' } }]],
    body: rec.minuta.attendees.map((a) => [
      cleanControlledText(a.name),
      cleanControlledText(a.role),
      cleanControlledText(a.organization),
      '',
    ]),
  });
  y = getLastTableY(doc, y) + 6;

  y = ensureSpace(doc, y, 40, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '3. AGENDA TRATADA', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.5 },
    styles: { fontSize: 7.4, cellPadding: 1.8, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: { 0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' }, 1: { cellWidth: USABLE_W - 12 } },
    head: [['N°', 'Punto de Agenda']],
    body: rec.minuta.agenda.map((p, i) => [String(i + 1).padStart(2, '0'), cleanControlledText(p)]),
  });
  y = getLastTableY(doc, y) + 6;

  y = ensureSpace(doc, y, 45, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '4. ACUERDOS Y DELIMITACIÓN CONTRACTUAL', MARGIN_X, USABLE_W);
  for (const ag of rec.minuta.agreements) {
    y = ensureSpace(doc, y, 22, headerOpts, geom);
    y = drawControlledCalloutBox(doc, y, MARGIN_X, USABLE_W, `${ag.title}:`, ag.body, 'slate') + 3.5;
  }
  y += 2.5;

  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '5. MATRIZ DE COMPROMISOS INICIALES', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.4 },
    styles: { fontSize: 7.1, cellPadding: 1.8, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 74 },
      2: { cellWidth: 40 },
      3: { cellWidth: 26, halign: 'center' },
      4: { cellWidth: USABLE_W - 150, halign: 'center' },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['N°', 'Compromiso / Acción', 'Responsable', 'Alcance', 'Estado']],
    body: rec.minuta.commitments.map((c, i) => [
      String(i + 1).padStart(2, '0'),
      cleanControlledText(c.description),
      cleanControlledText(c.responsible),
      cleanControlledText(c.scopeType),
      cleanControlledText(c.status),
    ]),
  });
  y = getLastTableY(doc, y) + 6;

  y = ensureSpace(doc, y, 46, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '6. OBSERVACIONES Y FIRMA DE CONFORMIDAD', MARGIN_X, USABLE_W);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_800);
  const remLines = doc.splitTextToSize(cleanControlledText(rec.minuta.generalRemarks), USABLE_W) as string[];
  doc.text(remLines, MARGIN_X, y + 3);
  y += remLines.length * 3.8 + 4;
  const confSigs = rec.signatures.filter((s) => /PDVSA/i.test(s.label));
  drawControlledSignatureStrip(
    doc,
    y,
    MARGIN_X,
    USABLE_W,
    mapSignaturesForPdf(confSigs.length > 0 ? confSigs : rec.signatures.slice(-1))
  );

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: rec.minutaCode,
    revision: rec.revision,
    dateLabel: dateSlash,
    companyName: CONTRACT_META.company,
    companyRif: CONTRACT_META.rif,
    extraNote: `Tanque ${meta.displayCode} · Minuta de Apertura`,
  });
  return doc;
}

export function buildInicioChecklistPdfDoc(rec: InicioTankRecord): jsPDF {
  const meta = TANK_INFO[rec.tankId];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const dateSlash = formatControlledDateSlash(rec.issueDateYmd);
  const headerOpts = {
    title: 'CHECKLIST DE ALISTAMIENTO E INSPECCIÓN INICIAL API 653',
    subtitle: `Tanque ${meta.displayCode} (${meta.fuelType} · Techo ${meta.roofType}) · ${CONTRACT_META.specCode}`,
    documentCode: rec.checklistCode,
    revision: rec.revision,
    issueDateLabel: dateSlash,
    companyName: CONTRACT_META.company,
    companyRif: CONTRACT_META.rif,
  };
  const geom = drawControlledDocHeader(doc, headerOpts);
  let y = geom.contentTopY;

  y = drawControlledSectionHeading(doc, y, '1. LISTA DE VERIFICACIÓN INICIAL (18 ÍTEMS)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.2 },
    styles: { fontSize: 6.7, cellPadding: 1.6, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 15, fontStyle: 'bold', halign: 'center' },
      1: { cellWidth: 68 },
      2: { cellWidth: 30 },
      3: { cellWidth: 26, halign: 'center' },
      4: { cellWidth: 21, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: USABLE_W - 160 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Código', 'Requisito / Actividad Inicial', 'Referencia', 'Alcance', 'Estado', 'Observaciones']],
    body: rec.checklist.map((item) => [
      cleanControlledText(item.code),
      cleanControlledText(item.description),
      cleanControlledText(item.normRef),
      cleanControlledText(item.contractTag === 'Dentro de Contrato' ? 'En Contrato' : 'Adenda'),
      checklistStatusText(item.status),
      cleanControlledText(item.observation || '—'),
    ]),
  });
  y = getLastTableY(doc, y) + 6;

  // Uploaded field photos (2 per row)
  if (rec.checklistPhotos.length > 0) {
    y = ensureSpace(doc, y, 56, headerOpts, geom);
    y = drawControlledSectionHeading(doc, y, `2. REGISTRO FOTOGRÁFICO DE ALISTAMIENTO (${rec.checklistPhotos.length})`, MARGIN_X, USABLE_W);
    const colW = (USABLE_W - 4) / 2;
    const cardH = 54;
    for (let i = 0; i < rec.checklistPhotos.length; i += 2) {
      y = ensureSpace(doc, y, cardH + 4, headerOpts, geom);
      for (let j = 0; j < 2; j += 1) {
        const photo = rec.checklistPhotos[i + j];
        if (!photo) continue;
        const x = MARGIN_X + j * (colW + 4);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...BORDER_RGB);
        doc.rect(x, y, colW, cardH, 'FD');
        try {
          doc.addImage(photo.dataUrl, photo.dataUrl.includes('image/png') ? 'PNG' : 'JPEG', x + 2, y + 2, colW - 4, 38);
        } catch {
          // Skip invalid photo cleanly
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.6);
        doc.setTextColor(...SLATE_900);
        doc.text(cleanControlledText(`${CHECKLIST_GROUP_LABELS[photo.group]} · ${photo.title}`), x + 2.5, y + 44, {
          maxWidth: colW - 5,
        });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.0);
        doc.setTextColor(...SLATE_800);
        doc.text(cleanControlledText(photo.caption || photo.capturedAt), x + 2.5, y + 49, {
          maxWidth: colW - 5,
        });
      }
      y += cardH + 4;
    }
    y += 2;
  }

  y = ensureSpace(doc, y, 52, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '3. FUNDAMENTACIÓN TÉCNICA — API STD 653 Y CONTRATO', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.2 },
    styles: { fontSize: 6.8, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 32 },
      2: { cellWidth: 78 },
      3: { cellWidth: USABLE_W - 146 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Área / Sistema', 'Sección Normativa', 'Criterio Técnico Aplicable', 'Relación Contractual']],
    body: INICIO_API653_FOUNDATION.map((r) => [
      cleanControlledText(r.area),
      cleanControlledText(r.section),
      cleanControlledText(r.requirement),
      cleanControlledText(r.contractRelation),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  y = ensureSpace(doc, y, 48, headerOpts, geom);
  y = drawControlledCalloutBox(doc, y, MARGIN_X, USABLE_W, 'OBSERVACIONES:', rec.checklistRemarks, 'slate') + 5;
  y = drawControlledSectionHeading(doc, y, '4. CONTROL DE APROBACIÓN Y FIRMAS', MARGIN_X, USABLE_W);
  drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, mapSignaturesForPdf(rec.signatures));

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: rec.checklistCode,
    revision: rec.revision,
    dateLabel: dateSlash,
    companyName: CONTRACT_META.company,
    companyRif: CONTRACT_META.rif,
    extraNote: `Tanque ${meta.displayCode} · Checklist Inicial`,
  });
  return doc;
}

export function buildInicioPreliminaryReportPdfDoc(rec: InicioTankRecord): jsPDF {
  const meta = TANK_INFO[rec.tankId];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const dateSlash = formatControlledDateSlash(rec.issueDateYmd);
  const headerOpts = {
    title: 'INFORME TÉCNICO PRELIMINAR DE CONDICIÓN INICIAL',
    subtitle: `Tanque ${meta.displayCode} (${meta.fuelType} · Techo ${meta.roofType}) · API Std 653`,
    documentCode: rec.reportCode,
    revision: rec.revision,
    issueDateLabel: dateSlash,
    companyName: CONTRACT_META.company,
    companyRif: CONTRACT_META.rif,
  };
  const geom = drawControlledDocHeader(doc, headerOpts);
  let y = geom.contentTopY;

  y = drawControlledSectionHeading(doc, y, '1. RESUMEN EJECUTIVO Y FICHA DEL TANQUE', MARGIN_X, USABLE_W);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(...SLATE_800);
  const sumLines = doc.splitTextToSize(cleanControlledText(rec.preliminaryReport.executiveSummary), USABLE_W) as string[];
  doc.text(sumLines, MARGIN_X, y + 3.2);
  y += sumLines.length * 4.0 + 4;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    tableWidth: USABLE_W,
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 1.9, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold', fillColor: SOFT_RGB, textColor: SLATE_900 },
      1: { cellWidth: 58 },
      2: { cellWidth: 36, fontStyle: 'bold', fillColor: SOFT_RGB, textColor: SLATE_900 },
      3: { cellWidth: USABLE_W - 130 },
    },
    body: [
      ['Condición Producto:', rec.preliminaryReport.currentProductLevel, 'Estimado Lodos:', rec.preliminaryReport.sludgeEstimateM3],
      ['Oxígeno (O₂):', rec.preliminaryReport.atmosphereO2, 'Explosividad (LEL):', rec.preliminaryReport.atmosphereLel],
      ['H₂S:', rec.preliminaryReport.atmosphereH2s, 'CO:', rec.preliminaryReport.atmosphereCo],
      ['Tipo de Techo:', meta.roofType, 'Revisión Cubierta:', rec.preliminaryReport.roofConditionSummary],
    ].map((r) => r.map((c) => cleanControlledText(c))),
  });
  y = getLastTableY(doc, y) + 6;

  y = ensureSpace(doc, y, 50, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '2. REGISTRO PRELIMINAR DE HALLAZGOS Y CLASIFICACIÓN CONTRACTUAL', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.2 },
    styles: { fontSize: 6.9, cellPadding: 1.8, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 46 },
      2: { cellWidth: 24 },
      3: { cellWidth: 16, halign: 'center' },
      4: { cellWidth: 32, halign: 'center' },
      5: { cellWidth: USABLE_W - 152 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Componente', 'Hallazgo Inicial', 'Norma', 'Sev.', 'Clasificación', 'Acción Recomendada']],
    body: rec.preliminaryReport.findings.map((f) => [
      cleanControlledText(f.component),
      cleanControlledText(f.finding),
      cleanControlledText(f.normRef),
      cleanControlledText(f.severity),
      cleanControlledText(f.actionClassification),
      cleanControlledText(f.recommendedAction),
    ]),
  });
  y = getLastTableY(doc, y) + 6;

  y = ensureSpace(doc, y, 60, headerOpts, geom);
  y = drawControlledCalloutBox(
    doc,
    y,
    MARGIN_X,
    USABLE_W,
    'CONCLUSIÓN Y LÍMITE CONTRACTUAL:',
    rec.preliminaryReport.contractualConclusion,
    'amber'
  );
  y += 6;

  y = drawControlledSectionHeading(doc, y, '3. CONTROL DE APROBACIÓN Y FIRMAS', MARGIN_X, USABLE_W);
  drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, mapSignaturesForPdf(rec.signatures));

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: rec.reportCode,
    revision: rec.revision,
    dateLabel: dateSlash,
    companyName: CONTRACT_META.company,
    companyRif: CONTRACT_META.rif,
    extraNote: `Tanque ${meta.displayCode} · Informe Preliminar`,
  });
  return doc;
}

export function exportInicioPdf(
  docType: 'order' | 'minuta' | 'checklist' | 'report',
  rec: InicioTankRecord
): void {
  const compact = rec.tankId.replace(/-/g, '');
  if (docType === 'order') {
    buildInicioOrderPdfDoc(rec).save(`ACTA_INICIO_API653_${compact}_${rec.issueDateYmd}.pdf`);
  } else if (docType === 'minuta') {
    buildInicioMinutaPdfDoc(rec).save(`MINUTA_APERTURA_API653_${compact}_${rec.issueDateYmd}.pdf`);
  } else if (docType === 'checklist') {
    buildInicioChecklistPdfDoc(rec).save(`CHECKLIST_INICIAL_API653_${compact}_${rec.issueDateYmd}.pdf`);
  } else {
    buildInicioPreliminaryReportPdfDoc(rec).save(`INFORME_PRELIMINAR_API653_${compact}_${rec.issueDateYmd}.pdf`);
  }
}

// ============================================================================
// WORD (.DOCX) BUILDERS (MATCHING CONTROLLED HEADER + SIGNATURES)
// ============================================================================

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

const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX };
const cellBorders = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };

function txtCell(
  text: string,
  opts?: { bold?: boolean; fill?: string; color?: string; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; width?: number }
): TableCell {
  return new TableCell({
    width: opts?.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    borders: cellBorders,
    shading: opts?.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill } : undefined,
    margins: { top: 70, bottom: 70, left: 100, right: 100 },
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: cleanControlledMultiline(text),
            font: FONT_FAMILY,
            size: opts?.size ?? 16,
            bold: opts?.bold ?? false,
            color: opts?.color ?? '1E293B',
          }),
        ],
      }),
    ],
  });
}

function buildWordHeader(title: string, subtitle: string, code: string, revision: string, dateSlash: string): Table {
  const logoW = 1900;
  const ctrlW = 2850;
  const midW = USABLE_W_TWIPS - logoW - ctrlW;
  const logoH = Math.round(78 / OFFICIAL_LOGO_ASPECT_RATIO);
  let logoBytes: Uint8Array | null = null;
  try {
    logoBytes = base64DataUrlToBytes(OFFICIAL_LOGO_PNG_BASE64);
  } catch {
    logoBytes = null;
  }

  const ctrlRow = (k: string, v: string) =>
    new TableRow({
      children: [
        txtCell(k, { bold: true, fill: MUTED_HEX, size: 14, width: 960 }),
        txtCell(v, { bold: k === 'Código:', size: 14, width: ctrlW - 960 }),
      ],
    });

  return new Table({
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
                  ? [new ImageRun({ type: 'png', data: logoBytes, transformation: { width: 78, height: logoH } })]
                  : [new TextRun({ text: 'ILE', bold: true, size: 22, color: NAVY_HEX })],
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
                children: [
                  new TextRun({ text: `${CONTRACT_META.company.toUpperCase()} | ${CONTRACT_META.rif}`, font: FONT_FAMILY, size: 15, bold: true, color: 'B91C1C' }),
                ],
              }),
              new Paragraph({
                spacing: { after: 30 },
                children: [new TextRun({ text: title.toUpperCase(), font: FONT_FAMILY, size: 20, bold: true, color: '0F172A' })],
              }),
              new Paragraph({
                children: [new TextRun({ text: subtitle, font: FONT_FAMILY, size: 14, color: '475569' })],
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
                columnWidths: [960, ctrlW - 960],
                rows: [
                  ctrlRow('Código:', code),
                  ctrlRow('Revisión:', revision),
                  ctrlRow('Emisión:', dateSlash),
                  ctrlRow('Página:', 'Automática'),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function sectionTitle(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 180, after: 80 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' } },
    children: [new TextRun({ text, font: FONT_FAMILY, size: 19, bold: true, color: '0F172A' })],
  });
}

function buildWordSignatureStrip(slots: MinutaSignatureSlot[]): Table {
  const cols = Math.max(1, slots.length);
  const w = Math.floor(USABLE_W_TWIPS / cols);
  const widths = slots.map((_, i) => (i === cols - 1 ? USABLE_W_TWIPS - w * (cols - 1) : w));
  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: slots.map((sig, i) => {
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
            children.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 30 },
                children: [new ImageRun({ type: bin.type, data: bin.bytes, transformation: fit })],
              })
            );
          }
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              border: { top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' } },
              children: [new TextRun({ text: sig.name, font: FONT_FAMILY, size: 15, bold: true, color: '0F172A' })],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: sig.role, font: FONT_FAMILY, size: 13, color: '475569' })],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: sig.organization, font: FONT_FAMILY, size: 12, color: '64748B' })],
            })
          );
          if (sig.signature?.signedAt) {
            children.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: `Firmado: ${formatSignatureTimestamp(sig.signature.signedAt)}`, font: FONT_FAMILY, size: 11, color: '047857' })],
              })
            );
          }
          return new TableCell({
            width: { size: widths[i], type: WidthType.DXA },
            borders: cellBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: SOFT_HEX },
            margins: { top: 80, bottom: 80, left: 70, right: 70 },
            children,
          });
        }),
      }),
    ],
  });
}

function wrapDoc(code: string, rev: string, dateSlash: string, children: (Paragraph | Table)[]): Document {
  return new Document({
    sections: [
      {
        properties: {
          page: { margin: { top: 680, right: 680, bottom: 680, left: 680 } },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX } },
                children: [
                  new TextRun({
                    text: `${CONTRACT_META.company.toUpperCase()} · ${CONTRACT_META.rif} · ${code} · Rev. ${rev} · ${dateSlash}`,
                    font: FONT_FAMILY,
                    size: 13,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

export async function buildInicioDocxBlob(
  docType: 'order' | 'minuta' | 'checklist' | 'report',
  rec: InicioTankRecord
): Promise<Blob> {
  const meta = TANK_INFO[rec.tankId];
  const dateSlash = formatControlledDateSlash(rec.issueDateYmd);

  if (docType === 'order') {
    const doc = wrapDoc(rec.orderCode, rec.revision, dateSlash, [
      buildWordHeader(
        'ACTA / ORDEN DE INICIO Y LÍMITES CONTRACTUALES',
        `Tanque ${meta.displayCode} · ${CONTRACT_META.projectCode} · ${CONTRACT_META.specCode}`,
        rec.orderCode,
        rec.revision,
        dateSlash
      ),
      sectionTitle('1. DECLARACIÓN DE ALCANCE CONTRACTUAL ESTRICTO'),
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun({ text: CONTRACT_META.contractBoundaryStatement, font: FONT_FAMILY, size: 16, color: '78350F' })],
      }),
      sectionTitle('2. DATOS DEL TANQUE Y CONTRATO'),
      new Table({
        width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [2400, 2830, 2400, 2830],
        rows: [
          new TableRow({ children: [txtCell('Tanque:', { bold: true, fill: SOFT_HEX }), txtCell(`${meta.displayCode} (${meta.fuelType})`), txtCell('Techo:', { bold: true, fill: SOFT_HEX }), txtCell(meta.roofType)] }),
          new TableRow({ children: [txtCell('Dimensiones:', { bold: true, fill: SOFT_HEX }), txtCell(`Ø ${meta.diameterM.toFixed(3)} m × H ${meta.heightM.toFixed(3)} m`), txtCell('Capacidad:', { bold: true, fill: SOFT_HEX }), txtCell(`${meta.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 0 })} bls`)] }),
          new TableRow({ children: [txtCell('Proyecto:', { bold: true, fill: SOFT_HEX }), txtCell(CONTRACT_META.projectCode), txtCell('Especificación:', { bold: true, fill: SOFT_HEX }), txtCell(CONTRACT_META.specCode)] }),
          new TableRow({ children: [txtCell('Permiso SIAHO:', { bold: true, fill: SOFT_HEX }), txtCell(rec.order.sihoPermitNumber), txtCell('LOTO:', { bold: true, fill: SOFT_HEX }), txtCell(rec.order.lotoVerified ? 'SÍ (Verificado)' : 'Pendiente')] }),
        ],
      }),
      sectionTitle('3. MATRIZ DE LÍMITES CONTRACTUALES'),
      new Table({
        width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [1300, 2700, 1700, 4760],
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              txtCell('Capítulo', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 15 }),
              txtCell('Actividad', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 15 }),
              txtCell('Clasificación', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 15, align: AlignmentType.CENTER }),
              txtCell('Detalle Contractual', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 15 }),
            ],
          }),
          ...CONTRACT_BOUNDARY_MATRIX.map(
            (r) =>
              new TableRow({
                children: [
                  txtCell(r.chapter, { bold: true, size: 14 }),
                  txtCell(r.activity, { bold: true, size: 14 }),
                  txtCell(r.classification === 'incluido' ? 'INCLUIDO' : 'FUERA ALCANCE', { align: AlignmentType.CENTER, size: 13 }),
                  txtCell(r.detail, { size: 14 }),
                ],
              })
          ),
        ],
      }),
      sectionTitle('4. CONTROL DE APROBACIÓN Y FIRMAS'),
      buildWordSignatureStrip(rec.signatures),
    ]);
    return Packer.toBlob(doc);
  }

  if (docType === 'minuta') {
    const attW = [2300, 2400, 2860, USABLE_W_TWIPS - 7560];
    const doc = wrapDoc(rec.minutaCode, rec.revision, dateSlash, [
      buildWordHeader(
        'MINUTA DE APERTURA — ACTIVIDADES INICIALES API 653',
        `Tanque ${meta.displayCode} · ${CONTRACT_META.projectCode}`,
        rec.minutaCode,
        rec.revision,
        dateSlash
      ),
      sectionTitle('1. DATOS DE LA REUNIÓN'),
      new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: `${rec.minuta.subject} — ${rec.minuta.location} (${rec.minuta.startTime} – ${rec.minuta.endTime})`, font: FONT_FAMILY, size: 16, bold: true })] }),
      new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: rec.minuta.executiveSummary, font: FONT_FAMILY, size: 15 })] }),
      sectionTitle('2. PARTICIPANTES Y REPRESENTACIÓN'),
      new Table({
        width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: attW,
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              txtCell('Nombre', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', width: attW[0] }),
              txtCell('Cargo / Rol', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', width: attW[1] }),
              txtCell('Organización', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', width: attW[2] }),
              txtCell('Firma', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', align: AlignmentType.CENTER, width: attW[3] }),
            ],
          }),
          ...rec.minuta.attendees.map((att) => {
            const bin = sigToImg(att.signature);
            const fit = bin ? fitPx(bin.width, bin.height, 130, 36) : null;
            return new TableRow({
              cantSplit: true,
              height: { value: 740, rule: HeightRule.ATLEAST },
              children: [
                txtCell(att.name, { bold: true, width: attW[0] }),
                txtCell(att.role, { width: attW[1] }),
                txtCell(att.organization, { width: attW[2] }),
                new TableCell({
                  width: { size: attW[3], type: WidthType.DXA },
                  borders: cellBorders,
                  verticalAlign: VerticalAlign.BOTTOM,
                  margins: { top: 45, bottom: 80, left: 90, right: 90 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: bin && fit ? 20 : 280, after: 0 },
                      border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' } },
                      children:
                        bin && fit
                          ? [new ImageRun({ type: bin.type, data: bin.bytes, transformation: fit })]
                          : [new TextRun({ text: ' ', size: 12 })],
                    }),
                  ],
                }),
              ],
            });
          }),
        ],
      }),
      sectionTitle('3. ACUERDOS Y LÍMITES CONTRACTUALES'),
      ...rec.minuta.agreements.map(
        (ag) =>
          new Paragraph({
            spacing: { after: 70 },
            children: [
              new TextRun({ text: `${ag.title}: `, font: FONT_FAMILY, size: 15, bold: true }),
              new TextRun({ text: ag.body, font: FONT_FAMILY, size: 15 }),
            ],
          })
      ),
      sectionTitle('4. FIRMA DE CONFORMIDAD'),
      buildWordSignatureStrip(
        (() => {
          const pdvsaOnly = rec.signatures.filter((s) => /PDVSA/i.test(s.label));
          return pdvsaOnly.length > 0 ? pdvsaOnly : rec.signatures.slice(-1);
        })()
      ),
    ]);
    return Packer.toBlob(doc);
  }

  if (docType === 'checklist') {
    const doc = wrapDoc(rec.checklistCode, rec.revision, dateSlash, [
      buildWordHeader(
        'CHECKLIST DE ALISTAMIENTO E INSPECCIÓN INICIAL API 653',
        `Tanque ${meta.displayCode} · ${CONTRACT_META.specCode}`,
        rec.checklistCode,
        rec.revision,
        dateSlash
      ),
      sectionTitle('1. LISTA DE VERIFICACIÓN INICIAL (18 ÍTEMS)'),
      new Table({
        width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [950, 4100, 1750, 1400, 2260],
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              txtCell('Código', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, align: AlignmentType.CENTER }),
              txtCell('Requisito', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14 }),
              txtCell('Norma', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14 }),
              txtCell('Estado', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, align: AlignmentType.CENTER }),
              txtCell('Observación', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14 }),
            ],
          }),
          ...rec.checklist.map(
            (i) =>
              new TableRow({
                children: [
                  txtCell(i.code, { bold: true, align: AlignmentType.CENTER, size: 13 }),
                  txtCell(i.description, { size: 13 }),
                  txtCell(i.normRef, { size: 12 }),
                  txtCell(checklistStatusText(i.status), { bold: true, align: AlignmentType.CENTER, size: 12 }),
                  txtCell(i.observation || '—', { size: 12 }),
                ],
              })
          ),
        ],
      }),
      ...(rec.checklistPhotos.length > 0
        ? [
            sectionTitle(`2. REGISTRO FOTOGRÁFICO DE ALISTAMIENTO (${rec.checklistPhotos.length})`),
            ...rec.checklistPhotos.flatMap((photo) => {
              let imgBytes: Uint8Array | null = null;
              try {
                imgBytes = base64DataUrlToBytes(photo.dataUrl);
              } catch {
                imgBytes = null;
              }
              const imgType: 'png' | 'jpg' = photo.dataUrl.includes('image/png') ? 'png' : 'jpg';
              return [
                new Paragraph({
                  spacing: { before: 80, after: 40 },
                  children: [
                    new TextRun({
                      text: `${CHECKLIST_GROUP_LABELS[photo.group]} — ${photo.title}`,
                      font: FONT_FAMILY,
                      size: 15,
                      bold: true,
                      color: '0F172A',
                    }),
                  ],
                }),
                ...(imgBytes
                  ? [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 30 },
                        children: [
                          new ImageRun({
                            type: imgType,
                            data: imgBytes,
                            transformation: { width: 420, height: 260 },
                          }),
                        ],
                      }),
                    ]
                  : []),
                new Paragraph({
                  spacing: { after: 100 },
                  children: [
                    new TextRun({
                      text: photo.caption || photo.capturedAt,
                      font: FONT_FAMILY,
                      size: 13,
                      color: '475569',
                    }),
                  ],
                }),
              ];
            }),
          ]
        : []),
      sectionTitle(`${rec.checklistPhotos.length > 0 ? '3' : '2'}. FUNDAMENTACIÓN TÉCNICA API STD 653`),
      new Table({
        width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [2200, 2000, 4060, 2200],
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              txtCell('Área', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14 }),
              txtCell('Sección', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14 }),
              txtCell('Requisito Técnico', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14 }),
              txtCell('Contrato', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14 }),
            ],
          }),
          ...INICIO_API653_FOUNDATION.map(
            (r) =>
              new TableRow({
                children: [
                  txtCell(r.area, { bold: true, size: 13 }),
                  txtCell(r.section, { size: 13 }),
                  txtCell(r.requirement, { size: 13 }),
                  txtCell(r.contractRelation, { size: 13 }),
                ],
              })
          ),
        ],
      }),
      sectionTitle(`${rec.checklistPhotos.length > 0 ? '4' : '3'}. CONTROL DE APROBACIÓN Y FIRMAS`),
      buildWordSignatureStrip(rec.signatures),
    ]);
    return Packer.toBlob(doc);
  }

  // Preliminary report
  const doc = wrapDoc(rec.reportCode, rec.revision, dateSlash, [
    buildWordHeader(
      'INFORME TÉCNICO PRELIMINAR DE CONDICIÓN INICIAL',
      `Tanque ${meta.displayCode} · API Std 653`,
      rec.reportCode,
      rec.revision,
      dateSlash
    ),
    sectionTitle('1. RESUMEN EJECUTIVO'),
    new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: rec.preliminaryReport.executiveSummary, font: FONT_FAMILY, size: 15 })] }),
    sectionTitle('2. HALLAZGOS PRELIMINARES Y CLASIFICACIÓN CONTRACTUAL'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [1900, 2600, 1400, 900, 1800, 1860],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Componente', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13 }),
            txtCell('Hallazgo', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13 }),
            txtCell('Norma', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13 }),
            txtCell('Sev.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, align: AlignmentType.CENTER }),
            txtCell('Clasificación', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13 }),
            txtCell('Acción', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13 }),
          ],
        }),
        ...rec.preliminaryReport.findings.map(
          (f) =>
            new TableRow({
              children: [
                txtCell(f.component, { bold: true, size: 12 }),
                txtCell(f.finding, { size: 12 }),
                txtCell(f.normRef, { size: 12 }),
                txtCell(f.severity, { align: AlignmentType.CENTER, size: 12 }),
                txtCell(f.actionClassification, { size: 12 }),
                txtCell(f.recommendedAction, { size: 12 }),
              ],
            })
        ),
      ],
    }),
    sectionTitle('3. CONCLUSIÓN Y LÍMITE CONTRACTUAL'),
    new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: rec.preliminaryReport.contractualConclusion, font: FONT_FAMILY, size: 15 })] }),
    sectionTitle('4. CONTROL DE APROBACIÓN Y FIRMAS'),
    buildWordSignatureStrip(rec.signatures),
  ]);
  return Packer.toBlob(doc);
}

export async function exportInicioDocx(
  docType: 'order' | 'minuta' | 'checklist' | 'report',
  rec: InicioTankRecord
): Promise<void> {
  const blob = await buildInicioDocxBlob(docType, rec);
  const compact = rec.tankId.replace(/-/g, '');
  const prefix =
    docType === 'order'
      ? 'ACTA_INICIO_API653'
      : docType === 'minuta'
        ? 'MINUTA_APERTURA_API653'
        : docType === 'checklist'
          ? 'CHECKLIST_INICIAL_API653'
          : 'INFORME_PRELIMINAR_API653';
  triggerBlobDownload(blob, `${prefix}_${compact}_${rec.issueDateYmd}.docx`);
}
