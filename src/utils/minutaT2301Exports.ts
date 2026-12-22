import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ITableCellBorders,
  ImageRun,
  Packer,
  PageNumber,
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
  CommitmentStatus,
  DigitalSignatureRecord,
  formatSignatureTimestamp,
} from '../data/cierreT2307Data';
import {
  MinutaScopeStatus,
  MinutaT2301State,
  T2301_ASSET_INFO,
  T2301_KEY_DISCREPANCY_618_ROWS,
  T2301_PISO_ITEMS_610,
  T2301_TECHNICAL_REFERENCE_ITEMS,
} from '../data/minutaT2301Data';
import { rasterizeFoamTestSchematicToPngBytes } from '../components/FoamTestSchematicSvg';
import {
  ControlledSignatureSlot,
  cleanControlledText,
  computeControlledHeaderGeometry,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  formatControlledDateLongEs,
  formatControlledDateLongEsWithWeekday,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { OFFICIAL_LOGO_ASPECT_RATIO, OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';
import { dataUrlToUint8Array } from './testigosValuacionData';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY?: number };
};

const PAGE_W_MM = 215.9; // Letter Portrait
const PAGE_H_MM = 279.4;
const MARGIN_X_MM = 14;
const USABLE_W_MM = PAGE_W_MM - MARGIN_X_MM * 2;

const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_800: [number, number, number] = [30, 41, 59];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const BORDER: [number, number, number] = [203, 213, 225];
const BG_SOFT: [number, number, number] = [248, 250, 252];
const BG_MUTED: [number, number, number] = [241, 245, 249];
const HEAD_PRIMARY: [number, number, number] = [30, 30, 30];
const HEAD_SECONDARY: [number, number, number] = [15, 55, 95];

// Word constants (Letter portrait)
const PAGE_WIDTH_TWIPS = 12240;
const PAGE_HEIGHT_TWIPS = 15840;
const MARGIN_X_TWIPS = 790;
const USABLE_W_TWIPS = PAGE_WIDTH_TWIPS - MARGIN_X_TWIPS * 2;
const FONT_FAMILY = 'Calibri';

const COLOR_SLATE_900 = '0F172A';
const COLOR_SLATE_800 = '1E293B';
const COLOR_SLATE_700 = '334155';
const COLOR_SLATE_500 = '64748B';
const COLOR_BORDER = 'CBD5E1';
const COLOR_BG_SOFT = 'F8FAFC';
const COLOR_BG_MUTED = 'F1F5F9';
const COLOR_HEAD_PRIMARY = '1E1E1E';
const COLOR_HEAD_SECONDARY = '0F375F';
const COLOR_BRAND_RED = 'B91C1C';

const BORDER_THIN = { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER } as const;
const BORDER_NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } as const;
const GRID_BORDERS = {
  top: BORDER_THIN,
  bottom: BORDER_THIN,
  left: BORDER_THIN,
  right: BORDER_THIN,
};

function getLastY(doc: jsPDF, fallback: number): number {
  const withTable = doc as JsPdfWithAutoTable;
  return typeof withTable.lastAutoTable?.finalY === 'number'
    ? withTable.lastAutoTable.finalY
    : fallback;
}

function ensureSpace(
  doc: jsPDF,
  currentY: number,
  needed: number,
  onNewPage: () => number
): number {
  if (currentY + needed <= PAGE_H_MM - 16) return currentY;
  doc.addPage();
  return onNewPage();
}

function formatQtyVe(n: number): string {
  return new Intl.NumberFormat('es-VE', { maximumFractionDigits: 2 }).format(n);
}

function statusColorsScope(status: MinutaScopeStatus): {
  fill: [number, number, number];
  text: [number, number, number];
  hexFill: string;
  hexText: string;
} {
  if (status === 'Incluido') {
    return {
      fill: [236, 253, 245],
      text: [6, 95, 70],
      hexFill: 'ECFDF5',
      hexText: '065F46',
    };
  }
  if (status === 'Brecha Contractual') {
    return {
      fill: [254, 226, 226],
      text: [153, 27, 27],
      hexFill: 'FEE2E2',
      hexText: '991B1B',
    };
  }
  if (status === 'Acción PDVSA') {
    return {
      fill: [219, 234, 254],
      text: [30, 58, 138],
      hexFill: 'DBEAFE',
      hexText: '1E3A8A',
    };
  }
  return {
    fill: [254, 243, 199],
    text: [146, 64, 14],
    hexFill: 'FEF3C7',
    hexText: '92400E',
  };
}

function statusColorsCommitment(status: CommitmentStatus): {
  fill: [number, number, number];
  text: [number, number, number];
  hexFill: string;
  hexText: string;
} {
  if (status === 'Cumplido') {
    return {
      fill: [236, 253, 245],
      text: [6, 95, 70],
      hexFill: 'ECFDF5',
      hexText: '065F46',
    };
  }
  if (status === 'Pendiente') {
    return {
      fill: [254, 226, 226],
      text: [153, 27, 27],
      hexFill: 'FEE2E2',
      hexText: '991B1B',
    };
  }
  return {
    fill: [254, 243, 199],
    text: [146, 64, 14],
    hexFill: 'FEF3C7',
    hexText: '92400E',
  };
}

function drawExecutiveSynthesis(
  doc: jsPDF,
  startY: number,
  text: string,
  onNewPage: () => number
): number {
  const trimmed = text.trim();
  if (!trimmed) return startY;
  const synPrefix = 'Resumen Ejecutivo: ';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  const lines = doc.splitTextToSize(
    cleanControlledText(`${synPrefix}${trimmed}`),
    USABLE_W_MM
  ) as string[];
  let y = ensureSpace(doc, startY, lines.length * 3.7 + 3, onNewPage);
  lines.forEach((line, idx) => {
    if (idx === 0 && line.startsWith(synPrefix)) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...SLATE_900);
      doc.text(synPrefix, MARGIN_X_MM, y);
      const pw = doc.getTextWidth(synPrefix);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE_800);
      doc.text(line.slice(synPrefix.length), MARGIN_X_MM + pw, y);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE_800);
      doc.text(line, MARGIN_X_MM, y);
    }
    y += 3.7;
  });
  return y + 2.5;
}

function drawVectorFallbackFoamSchematic(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...SLATE_700);
  doc.setLineWidth(0.35);
  doc.rect(x, y, w, h, 'FD');

  doc.setFillColor(...HEAD_SECONDARY);
  doc.rect(x, y, w, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(255, 255, 255);
  doc.text(
    cleanControlledText(
      'DISEÑO ESQUEMATIZADO CONCEPTUAL - PRUEBA DE ESPUMA Ø 4" (PARTIDA 6.17.1 · T-23-01)'
    ),
    x + 3,
    y + 5.0
  );

  // Berma line
  const baseLineY = y + h - 14;
  doc.setDrawColor(...SLATE_700);
  doc.setLineWidth(0.45);
  doc.line(x + 8, baseLineY, x + w - 8, baseLineY);

  // Tank T-23-01 (right)
  const tankX = x + w * 0.64;
  const tankW = w * 0.29;
  const tankH = 31;
  const tankY = baseLineY - tankH;
  doc.setFillColor(...BG_SOFT);
  doc.setDrawColor(...SLATE_900);
  doc.setLineWidth(0.5);
  doc.rect(tankX, tankY, tankW, tankH, 'FD');
  doc.setFillColor(226, 232, 240);
  doc.triangle(tankX - 1.5, tankY, tankX + tankW / 2, tankY - 10, tankX + tankW + 1.5, tankY, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_900);
  doc.text('TANQUE T-23-01', tankX + tankW / 2, tankY + 15, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.0);
  doc.text(
    cleanControlledText('Ø 33,53 m × H 14,63 m · Diésel'),
    tankX + tankW / 2,
    tankY + 20,
    { align: 'center' }
  );

  // Fire main line Ø 4"
  const pipeY = baseLineY - 9;
  doc.setDrawColor(185, 28, 28);
  doc.setLineWidth(1.2);
  doc.line(x + 14, pipeY, tankX - 12, pipeY);
  // Vertical riser
  doc.setDrawColor(29, 78, 216);
  doc.line(tankX - 12, pipeY, tankX - 12, tankY + 6);
  doc.line(tankX - 12, tankY + 6, tankX, tankY + 6);
  // Foam chamber
  doc.setFillColor(219, 234, 254);
  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.35);
  doc.rect(tankX - 8, tankY + 2.5, 8, 7, 'FD');

  // Highlighted Partida 6.17.1 spool
  const spX = x + w * 0.28;
  const spW = w * 0.24;
  doc.setDrawColor(29, 78, 216);
  doc.setLineWidth(0.35);
  doc.setLineDashPattern([1.5, 1.2], 0);
  doc.rect(spX, pipeY - 22, spW, 29, 'S');
  doc.setLineDashPattern([], 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(30, 58, 138);
  doc.text('SPOOL 6.17.1 (Ø 4")', spX + spW / 2, pipeY - 24, { align: 'center' });
  // Test branch
  doc.setLineWidth(1.0);
  doc.line(spX + spW * 0.35, pipeY, spX + spW * 0.35, pipeY - 14);
  doc.line(spX + spW * 0.35, pipeY - 14, spX + spW * 0.85, pipeY - 14);
  // PI gauge
  doc.setDrawColor(...SLATE_900);
  doc.setLineWidth(0.35);
  doc.line(spX + spW * 0.72, pipeY, spX + spW * 0.72, pipeY - 6);
  doc.setFillColor(255, 255, 255);
  doc.circle(spX + spW * 0.72, pipeY - 9, 3, 'FD');
  doc.setFontSize(5.0);
  doc.setTextColor(...SLATE_900);
  doc.text('PI', spX + spW * 0.72, pipeY - 7.8, { align: 'center' });

  // Internal deflector highlight
  doc.setDrawColor(180, 83, 9);
  doc.setLineDashPattern([1.2, 1.0], 0);
  doc.rect(tankX + 1.5, tankY + 2.5, 14, 11, 'S');
  doc.setLineDashPattern([], 0);
  doc.setFontSize(5.1);
  doc.setTextColor(146, 64, 14);
  doc.text('Arreglo interno', tankX + 17, tankY + 6.5);
  doc.text('(Ger. Técnica)', tankX + 17, tankY + 10.0);

  // Labels
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(153, 27, 27);
  doc.text(cleanControlledText('Red CI Ø 4" -> V-1 ->'), x + 14, pipeY - 3);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.6);
  doc.setTextColor(...SLATE_700);
  doc.text(
    cleanControlledText(
      'Nota: Cierre V-3 hacia cámara de espuma, abra V-2 hacia descarga con brida de aforo y registre presión en PI (ISO 17025). Referencial.'
    ),
    x + 4,
    y + h - 5
  );
}

function buildControlledSignatureSlots(state: MinutaT2301State): ControlledSignatureSlot[] {
  return [
    {
      label: 'ELABORADO POR',
      name: state.residentEngineer,
      role: 'Ingeniero Residente',
      organization: INSTITUTIONAL_META.empresa,
      signatureDataUrl: state.signatures.elaborado?.dataUrl,
      signatureWidth: state.signatures.elaborado?.width,
      signatureHeight: state.signatures.elaborado?.height,
      signatureSignedAt: state.signatures.elaborado?.signedAt
        ? formatSignatureTimestamp(state.signatures.elaborado.signedAt)
        : undefined,
    },
    {
      label: 'REVISADO POR',
      name: state.operationsManager,
      role: 'Gerencia de Operaciones',
      organization: INSTITUTIONAL_META.empresa,
      signatureDataUrl: state.signatures.revisado?.dataUrl,
      signatureWidth: state.signatures.revisado?.width,
      signatureHeight: state.signatures.revisado?.height,
      signatureSignedAt: state.signatures.revisado?.signedAt
        ? formatSignatureTimestamp(state.signatures.revisado.signedAt)
        : undefined,
    },
    {
      label: 'POR PDVSA (CLIENTE)',
      name: state.pdvsaRepresentative,
      role: 'Inspector / Representante PDVSA',
      organization: 'PDVSA — Planta Guatire',
      signatureDataUrl: state.signatures.pdvsa?.dataUrl,
      signatureWidth: state.signatures.pdvsa?.width,
      signatureHeight: state.signatures.pdvsa?.height,
      signatureSignedAt: state.signatures.pdvsa?.signedAt
        ? formatSignatureTimestamp(state.signatures.pdvsa.signedAt)
        : undefined,
    },
  ];
}

// ============================================================================
// PDF GENERATOR (Letter Portrait · Controlled Standard Header/Footer)
// ============================================================================
export function buildMinutaT2301PdfDoc(
  state: MinutaT2301State,
  schematicPngDataUrl?: string | null
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const weekdayLongDate = formatControlledDateLongEsWithWeekday(state.dateYmd);
  const longDate = formatControlledDateLongEs(state.dateYmd);
  const headerOpts = {
    title: `MINUTA TÉCNICA DE ALCANCE - TANQUE ${state.tankCode}`,
    subtitle: `Cómputos GTEC Rev. 4 · Prueba de Espuma 6.17.1 · Múltiples 6.18 | ${weekdayLongDate}`,
    documentCode: state.documentCode,
    revision: state.revision,
    issueDateLabel: formatControlledDateSlash(state.issueDateYmd || state.dateYmd),
    marginX: MARGIN_X_MM,
  };
  const geom = computeControlledHeaderGeometry(doc, headerOpts);
  const drawnHeaderPages = new Set<number>();

  const ensureHeaderOnCurrentPage = (): number => {
    const pageNum = doc.getCurrentPageInfo().pageNumber;
    if (!drawnHeaderPages.has(pageNum)) {
      drawnHeaderPages.add(pageNum);
      drawControlledDocHeader(doc, headerOpts, geom);
    }
    return geom.contentTopY;
  };

  let y = ensureHeaderOnCurrentPage();

  // 1. DATOS GENERALES Y RESUMEN EJECUTIVO
  y = drawControlledSectionHeading(
    doc,
    y,
    '1. DATOS GENERALES Y RESUMEN EJECUTIVO',
    MARGIN_X_MM,
    USABLE_W_MM
  );

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 1.9,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 34, fillColor: BG_MUTED, textColor: SLATE_900 },
      1: { cellWidth: 59 },
      2: { fontStyle: 'bold', cellWidth: 35, fillColor: BG_MUTED, textColor: SLATE_900 },
      3: { cellWidth: 'auto' },
    },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    body: [
      [
        'Empresa Ejecutora:',
        cleanControlledText(INSTITUTIONAL_META.empresa),
        'Fecha de Minuta:',
        cleanControlledText(longDate),
      ],
      [
        'Instalación / Área:',
        cleanControlledText(state.location),
        'Representante PDVSA:',
        cleanControlledText(state.pdvsaRepresentative),
      ],
      [
        'Ing. Residente:',
        cleanControlledText(state.residentEngineer),
        'Gerencia Operaciones:',
        cleanControlledText(state.operationsManager),
      ],
      [
        'Activo / Tanque:',
        cleanControlledText(
          `${state.tankCode} (${T2301_ASSET_INFO.tipoTecho} · Ø ${T2301_ASSET_INFO.diametroM} m × H ${T2301_ASSET_INFO.alturaM} m)`
        ),
        'Estado del Registro:',
        {
          content: cleanControlledText(state.documentStatus),
          styles: { fontStyle: 'bold', textColor: [30, 58, 138] },
        },
      ],
      [
        'Contrato / Spec:',
        cleanControlledText(state.contractRef),
        'Planificación / SIHO:',
        cleanControlledText(state.planningSiho),
      ],
      [
        'Asunto:',
        { content: cleanControlledText(state.subject), colSpan: 3, styles: { fontStyle: 'bold' } },
      ],
    ],
  });
  y = getLastY(doc, y + 36) + 4;

  y = drawExecutiveSynthesis(doc, y, state.executiveSummary, ensureHeaderOnCurrentPage);

  // KPI highlight strip (4 contiguous cards)
  const breachCount = state.scopePoints.filter((p) => p.estado === 'Brecha Contractual').length;
  const reviewCount = state.scopePoints.filter((p) => p.estado === 'Aclaratoria / Revisión').length;
  const pdvsaCount = state.scopePoints.filter((p) => p.estado === 'Acción PDVSA').length;
  const kpiCards = [
    { title: 'Puntos Revisados', value: String(state.scopePoints.length), color: SLATE_900 },
    { title: 'Brechas Contractuales', value: String(breachCount), color: [153, 27, 27] as [number, number, number] },
    { title: 'Aclaratorias / 6.18', value: String(reviewCount), color: [146, 64, 14] as [number, number, number] },
    { title: 'Acción PDVSA', value: String(pdvsaCount), color: [30, 58, 138] as [number, number, number] },
  ];
  y = ensureSpace(doc, y, 16, ensureHeaderOnCurrentPage);
  const cardW = USABLE_W_MM / kpiCards.length;
  kpiCards.forEach((c, idx) => {
    const cx = MARGIN_X_MM + idx * cardW;
    doc.setFillColor(...BG_SOFT);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.rect(cx, y, cardW, 13.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...SLATE_500);
    doc.text(cleanControlledText(c.title), cx + cardW / 2, y + 4.7, { align: 'center' });
    doc.setFontSize(10.2);
    doc.setTextColor(...c.color);
    doc.text(c.value, cx + cardW / 2, y + 10.6, { align: 'center' });
  });
  y += 18.5;

  // 2. PARTICIPANTES
  y = ensureSpace(doc, y, 28, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '2. PARTICIPANTES Y REPRESENTACIÓN',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 7.4,
      fontStyle: 'bold',
      cellPadding: 1.9,
      valign: 'middle',
    },
    styles: {
      fontSize: 7.2,
      cellPadding: 1.8,
      minCellHeight: 11.5,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.25,
      valign: 'middle',
    },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const padX = 4;
        const lineY = data.cell.y + data.cell.height - 2.4;
        const att = state.attendees[data.row.index];
        if (att?.signature?.dataUrl && att.signature.width && att.signature.height) {
          try {
            const availW = data.cell.width - padX * 2;
            const availH = Math.max(5.5, lineY - data.cell.y - 1.6);
            const ratio = att.signature.width / Math.max(1, att.signature.height);
            let drawW = availW;
            let drawH = availW / ratio;
            if (drawH > availH) {
              drawH = availH;
              drawW = availH * ratio;
            }
            const ix = data.cell.x + (data.cell.width - drawW) / 2;
            const iy = lineY - drawH - 0.5;
            doc.addImage(att.signature.dataUrl, 'PNG', ix, iy, drawW, drawH);
          } catch {
            // Ignore malformed image
          }
        }
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.25);
        doc.line(data.cell.x + padX, lineY, data.cell.x + data.cell.width - padX, lineY);
      }
    },
    head: [['Nombre', 'Cargo / Rol', 'Organización', { content: 'Firma', styles: { halign: 'center' } }]],
    body: state.attendees.map((a) => [
      cleanControlledText(a.name),
      cleanControlledText(a.role),
      cleanControlledText(a.organization),
      '',
    ]),
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 46 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 44, halign: 'center' },
    },
  });
  y = getLastY(doc, y + 25) + 5;

  // 3. PUNTOS DE REVISIÓN TÉCNICA Y BRECHAS CONTRACTUALES
  y = ensureSpace(doc, y, 30, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '3. PUNTOS DE REVISIÓN TÉCNICA Y BRECHAS CONTRACTUALES (T-23-01)',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_SECONDARY,
      textColor: [255, 255, 255],
      fontSize: 6.9,
      fontStyle: 'bold',
      cellPadding: 1.75,
      valign: 'middle',
    },
    styles: {
      fontSize: 6.6,
      cellPadding: 1.65,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'top',
    },
    alternateRowStyles: { fillColor: BG_SOFT },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [
      [
        { content: 'N°', styles: { halign: 'center' } },
        'Partida / Ref.',
        'Área / Frente',
        'Alcance Revisado',
        'Brecha / Observación Técnica',
        { content: 'Estado', styles: { halign: 'center' } },
      ],
    ],
    body: state.scopePoints.map((pt) => {
      const pal = statusColorsScope(pt.estado);
      return [
        { content: String(pt.orden).padStart(2, '0'), styles: { halign: 'center', fontStyle: 'bold', cellWidth: 8, textColor: SLATE_900 } },
        { content: cleanControlledText(pt.capituloRef), styles: { fontStyle: 'bold', cellWidth: 20, textColor: HEAD_SECONDARY } },
        { content: cleanControlledText(pt.area), styles: { fontStyle: 'bold', cellWidth: 28, textColor: SLATE_900 } },
        { content: cleanControlledText(pt.alcanceRevisado), styles: { cellWidth: 46 } },
        { content: cleanControlledText(pt.brechaObservacion), styles: { cellWidth: 'auto' } },
        {
          content: cleanControlledText(pt.estado),
          styles: {
            cellWidth: 23,
            halign: 'center',
            fontStyle: 'bold',
            fillColor: pal.fill,
            textColor: pal.text,
          },
        },
      ];
    }),
  });
  y = getLastY(doc, y + 70) + 5;

  // 4. VISUALIZACIÓN COMPLETA CAPÍTULO 6.10 — PISO DEL TANQUE
  y = ensureSpace(doc, y, 30, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '4. VISUALIZACIÓN COMPLETA CAPÍTULO 6.10 — PISO DEL TANQUE (INCLUYE 6.10.8)',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 6.9,
      fontStyle: 'bold',
      cellPadding: 1.75,
      valign: 'middle',
    },
    styles: {
      fontSize: 6.6,
      cellPadding: 1.6,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'top',
    },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [
      [
        { content: 'Partida', styles: { halign: 'center' } },
        'Descripción Contractual (GTEC-IM-ET-2023-009 Rev. 4)',
        { content: 'Unidad', styles: { halign: 'center' } },
        { content: 'Cant.', styles: { halign: 'right' } },
        'Observación Alcance T-23-01',
      ],
    ],
    body: T2301_PISO_ITEMS_610.map((it) => {
      const isHighlight = it.codigo === '6.10.8';
      const fill: [number, number, number] | undefined = isHighlight ? [254, 243, 199] : undefined;
      return [
        {
          content: cleanControlledText(it.codigo),
          styles: {
            cellWidth: 16,
            halign: 'center',
            fontStyle: 'bold',
            fillColor: fill,
            textColor: isHighlight ? [146, 64, 14] : SLATE_900,
          },
        },
        {
          content: cleanControlledText(it.descripcion),
          styles: {
            fillColor: fill,
            fontStyle: isHighlight ? 'bold' : 'normal',
            textColor: isHighlight ? [120, 53, 15] : SLATE_800,
          },
        },
        {
          content: cleanControlledText(it.unidad),
          styles: { cellWidth: 16, halign: 'center', fillColor: fill },
        },
        {
          content: formatQtyVe(it.cantidad),
          styles: { cellWidth: 16, halign: 'right', fontStyle: 'bold', fillColor: fill },
        },
        {
          content: cleanControlledText(
            isHighlight
              ? 'INCLUIDA EXPRESAMENTE EN EL ALCANCE DE ESTA MINUTA.'
              : it.formaPagoNota || 'Vigente en tabla Rev. 4.'
          ),
          styles: {
            cellWidth: 46,
            fillColor: fill,
            fontStyle: isHighlight ? 'bold' : 'normal',
            textColor: isHighlight ? [146, 64, 14] : SLATE_700,
          },
        },
      ];
    }),
  });
  y = getLastY(doc, y + 40) + 3.5;

  y = ensureSpace(doc, y, 16, ensureHeaderOnCurrentPage);
  y =
    drawControlledCalloutBox(
      doc,
      y,
      MARGIN_X_MM,
      USABLE_W_MM,
      'Brecha Identificada en Piso (6.10):',
      'No figuran partidas contractuales explícitas de limpieza/lavado específico del piso, ultrasonido (UT) ni caja de vacío (Vacuum Box). Se requiere definición contractual.',
      'amber'
    ) + 5;

  // 5. REFERENCIA DE PARTIDAS REV. 4 (6.2.7, 6.8, 6.9, 6.11–6.17)
  y = ensureSpace(doc, y, 30, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '5. REFERENCIA DE PARTIDAS REV. 4 (6.2.7, 6.8, 6.9, 6.11 A 6.17)',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_SECONDARY,
      textColor: [255, 255, 255],
      fontSize: 6.7,
      fontStyle: 'bold',
      cellPadding: 1.55,
      valign: 'middle',
    },
    styles: {
      fontSize: 6.2,
      cellPadding: 1.35,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.2,
      valign: 'top',
    },
    alternateRowStyles: { fillColor: BG_SOFT },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [
      [
        { content: 'Partida', styles: { halign: 'center' } },
        { content: 'Cap.', styles: { halign: 'center' } },
        'Descripción (GTEC Rev. 4)',
        { content: 'Unid.', styles: { halign: 'center' } },
        { content: 'Cant.', styles: { halign: 'right' } },
      ],
    ],
    body: T2301_TECHNICAL_REFERENCE_ITEMS.map((it) => {
      const hl =
        it.codigo === '6.2.7' ||
        it.codigo === '6.10.8' ||
        it.codigo === '6.17.1';
      const fill: [number, number, number] | undefined = hl ? [239, 246, 255] : undefined;
      return [
        {
          content: cleanControlledText(it.codigo),
          styles: {
            cellWidth: 16,
            halign: 'center',
            fontStyle: 'bold',
            fillColor: fill,
            textColor: hl ? [30, 58, 138] : SLATE_900,
          },
        },
        {
          content: cleanControlledText(it.capituloCodigo),
          styles: { cellWidth: 13, halign: 'center', fillColor: fill, textColor: SLATE_500 },
        },
        {
          content: cleanControlledText(it.descripcion),
          styles: { fillColor: fill, fontStyle: hl ? 'bold' : 'normal' },
        },
        {
          content: cleanControlledText(it.unidad),
          styles: { cellWidth: 14, halign: 'center', fillColor: fill },
        },
        {
          content: formatQtyVe(it.cantidad),
          styles: { cellWidth: 15, halign: 'right', fontStyle: 'bold', fillColor: fill },
        },
      ];
    }),
  });
  y = getLastY(doc, y + 70) + 5;

  // 6. AUDITORÍA DE NUMERACIÓN MÚLTIPLE 6.18 / 6.17.x
  y = ensureSpace(doc, y, 30, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '6. AUDITORÍA DE NUMERACIÓN MÚLTIPLE 6.18 / 6.17.x (TABLA VS. ALCANCE)',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 6.8,
      fontStyle: 'bold',
      cellPadding: 1.7,
      valign: 'middle',
    },
    styles: {
      fontSize: 6.5,
      cellPadding: 1.55,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'top',
    },
    alternateRowStyles: { fillColor: BG_SOFT },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [['Tabla PDF (pág. 11)', 'Cód. Alcance', 'Capítulo', 'Descripción / Cant.', 'Observación Editorial']],
    body: T2301_KEY_DISCREPANCY_618_ROWS.map((r) => [
      { content: cleanControlledText(r.codigoTablaPdf), styles: { cellWidth: 28, fontStyle: 'bold', textColor: [153, 27, 27] } },
      { content: cleanControlledText(r.codigoAlcance), styles: { cellWidth: 18, fontStyle: 'bold', halign: 'center', textColor: [6, 95, 70] } },
      { content: cleanControlledText(r.capitulo), styles: { cellWidth: 27, fontStyle: 'bold' } },
      { content: cleanControlledText(`${r.descripcion} (${r.unidadCant})`), styles: { cellWidth: 52 } },
      { content: cleanControlledText(r.observacion), styles: { cellWidth: 'auto', textColor: SLATE_700 } },
    ]),
  });
  y = getLastY(doc, y + 36) + 5;

  // 7. DISEÑO ESQUEMATIZADO PRUEBA DE ESPUMA Ø 4" (PARTIDA 6.17.1)
  const schH = 77.5;
  y = ensureSpace(doc, y, schH + 14, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '7. DISEÑO ESQUEMATIZADO CONCEPTUAL — PRUEBA DE ESPUMA Ø 4" (PARTIDA 6.17.1)',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  if (schematicPngDataUrl) {
    try {
      doc.addImage(schematicPngDataUrl, 'PNG', MARGIN_X_MM, y, USABLE_W_MM, schH);
    } catch {
      drawVectorFallbackFoamSchematic(doc, MARGIN_X_MM, y, USABLE_W_MM, schH);
    }
  } else {
    drawVectorFallbackFoamSchematic(doc, MARGIN_X_MM, y, USABLE_W_MM, schH);
  }
  y += schH + 5;

  // 8. SOLICITUD FORMAL A ING. GUSTAVO FAJARDO (PDVSA) -> GERENCIA TÉCNICA
  y = ensureSpace(doc, y, 36, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '8. SOLICITUD FORMAL A PDVSA / GERENCIA TÉCNICA (ARREGLO INTERNO DE ESPUMA)',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  y =
    drawControlledCalloutBox(
      doc,
      y,
      MARGIN_X_MM,
      USABLE_W_MM,
      `Para ${state.pdvsaRepresentative} (PDVSA) -> Gerencia Técnica:`,
      state.formalRequestText,
      'amber'
    ) + 5.5;

  // 9. COMPROMISOS Y SEGUIMIENTO
  y = ensureSpace(doc, y, 34, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '9. COMPROMISOS, ACCIONES Y SEGUIMIENTO',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 7.2,
      fontStyle: 'bold',
      cellPadding: 1.8,
      valign: 'middle',
    },
    styles: {
      fontSize: 6.9,
      cellPadding: 1.7,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'top',
    },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [
      [
        { content: 'N°', styles: { halign: 'center' } },
        'Acción / Compromiso',
        'Responsable',
        { content: 'Fecha Obj.', styles: { halign: 'center' } },
        { content: 'Estado', styles: { halign: 'center' } },
      ],
    ],
    body: state.commitments.map((c, idx) => {
      const pal = statusColorsCommitment(c.status);
      return [
        { content: String(idx + 1).padStart(2, '0'), styles: { cellWidth: 10, halign: 'center', fontStyle: 'bold', textColor: SLATE_900 } },
        { content: cleanControlledText(c.action) },
        { content: cleanControlledText(c.responsible), styles: { cellWidth: 38 } },
        { content: cleanControlledText(c.targetDate ? formatControlledDateSlash(c.targetDate) : 'Por definir'), styles: { cellWidth: 22, halign: 'center' } },
        {
          content: cleanControlledText(c.status),
          styles: {
            cellWidth: 23,
            halign: 'center',
            fontStyle: 'bold',
            fillColor: pal.fill,
            textColor: pal.text,
          },
        },
      ];
    }),
  });
  y = getLastY(doc, y + 30) + 4;

  if (state.additionalNotes.trim()) {
    y = ensureSpace(doc, y, 22, ensureHeaderOnCurrentPage);
    y =
      drawControlledCalloutBox(
        doc,
        y,
        MARGIN_X_MM,
        USABLE_W_MM,
        'Notas de Trazabilidad:',
        state.additionalNotes.trim(),
        'slate'
      ) + 5;
  }

  // BLOQUE DE FIRMA DE CONFORMIDAD (los participantes ya firman en la Sección 2)
  y = ensureSpace(doc, y, 42, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '10. FIRMA DE CONFORMIDAD',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  const pdvsaOnly = buildControlledSignatureSlots(state).filter((s) =>
    /PDVSA/i.test(s.label)
  );
  drawControlledSignatureStrip(
    doc,
    y,
    MARGIN_X_MM,
    USABLE_W_MM,
    pdvsaOnly.length > 0 ? pdvsaOnly : buildControlledSignatureSlots(state).slice(-1)
  );

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: state.documentCode,
    revision: state.revision,
    dateLabel: longDate,
  });

  return doc;
}

export async function buildMinutaT2301PdfBlob(state: MinutaT2301State): Promise<Blob> {
  const raster = await rasterizeFoamTestSchematicToPngBytes(1840, 760);
  const doc = buildMinutaT2301PdfDoc(state, raster?.dataUrl ?? null);
  return doc.output('blob');
}

export async function exportMinutaT2301Pdf(state: MinutaT2301State): Promise<void> {
  const raster = await rasterizeFoamTestSchematicToPngBytes(1840, 760);
  const doc = buildMinutaT2301PdfDoc(state, raster?.dataUrl ?? null);
  doc.save(`MINUTA_TECNICA_T23-01_${state.dateYmd}.pdf`);
}

// ============================================================================
// WORD (.docx) GENERATOR — Editable Portrait Letter with Embedded Schematic
// ============================================================================
interface DocxImgBin {
  bytes: Uint8Array;
  width: number;
  height: number;
  type: 'jpg' | 'png';
}

function fitDims(srcW: number, srcH: number, maxW: number, maxH: number) {
  if (!srcW || !srcH || srcW <= 0 || srcH <= 0) {
    return { width: Math.round(maxW), height: Math.round(maxH) };
  }
  const ratio = Math.min(maxW / srcW, maxH / srcH);
  return {
    width: Math.max(16, Math.round(srcW * ratio)),
    height: Math.max(16, Math.round(srcH * ratio)),
  };
}

function getLogoBinary(): DocxImgBin | null {
  try {
    const bytes = dataUrlToUint8Array(OFFICIAL_LOGO_PNG_BASE64);
    const height = 200;
    const width = Math.round(height * (OFFICIAL_LOGO_ASPECT_RATIO || 1.4));
    return { bytes, width, height, type: 'png' };
  } catch {
    return null;
  }
}

function decodeSigBin(sig?: DigitalSignatureRecord): DocxImgBin | null {
  if (!sig?.dataUrl || !sig.width || !sig.height) return null;
  try {
    return {
      bytes: dataUrlToUint8Array(sig.dataUrl),
      width: sig.width,
      height: sig.height,
      type: sig.dataUrl.startsWith('data:image/jpeg') ? 'jpg' : 'png',
    };
  } catch {
    return null;
  }
}

function makeCell(opts: {
  text?: string;
  children?: Paragraph[];
  widthDxa?: number;
  bold?: boolean;
  fontSizeHalfPt?: number;
  textColor?: string;
  fillHex?: string;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  vAlign?: 'top' | 'center' | 'bottom';
  colSpan?: number;
  rowSpan?: number;
  borders?: ITableCellBorders;
  margins?: { top?: number; bottom?: number; left?: number; right?: number };
}): TableCell {
  const paragraphs =
    opts.children ??
    String(opts.text ?? '')
      .split(/\r?\n/)
      .map(
        (line) =>
          new Paragraph({
            alignment: opts.align ?? AlignmentType.LEFT,
            spacing: { before: 0, after: 0, line: 220 },
            children: [
              new TextRun({
                text: line,
                font: FONT_FAMILY,
                size: Math.round(opts.fontSizeHalfPt ?? 15),
                bold: opts.bold ?? false,
                color: opts.textColor ?? COLOR_SLATE_800,
              }),
            ],
          })
      );

  return new TableCell({
    width: opts.widthDxa ? { size: opts.widthDxa, type: WidthType.DXA } : undefined,
    columnSpan: opts.colSpan,
    rowSpan: opts.rowSpan,
    verticalAlign: opts.vAlign ?? VerticalAlign.CENTER,
    borders: opts.borders ?? GRID_BORDERS,
    shading: opts.fillHex
      ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fillHex }
      : undefined,
    margins: {
      top: opts.margins?.top ?? 50,
      bottom: opts.margins?.bottom ?? 50,
      left: opts.margins?.left ?? 80,
      right: opts.margins?.right ?? 80,
    },
    children: paragraphs,
  });
}

function makeDocxHeading(title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    spacing: { before: 200, after: 75 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' } },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        font: FONT_FAMILY,
        size: 18,
        bold: true,
        color: COLOR_SLATE_900,
      }),
    ],
  });
}

function makeDocxCallout(lead: string, body: string, tone: 'amber' | 'slate'): Table {
  const fill = tone === 'amber' ? 'FFFBEB' : 'F8FAFC';
  const borderColor = tone === 'amber' ? 'D97706' : '94A3B8';
  const leadColor = tone === 'amber' ? '92400E' : COLOR_SLATE_900;
  const textColor = tone === 'amber' ? '78350F' : COLOR_SLATE_800;
  const b = { style: BorderStyle.SINGLE, size: 8, color: borderColor } as const;
  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [USABLE_W_TWIPS],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
            borders: { top: b, bottom: b, left: b, right: b },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill },
            margins: { top: 85, bottom: 85, left: 120, right: 120 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0, line: 235 },
                children: [
                  new TextRun({ text: `${lead} `, font: FONT_FAMILY, size: 16, bold: true, color: leadColor }),
                  new TextRun({ text: body.trim(), font: FONT_FAMILY, size: 16, color: textColor }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function buildDocxHeader(state: MinutaT2301State, logo: DocxImgBin | null): Header {
  const companyFull = INSTITUTIONAL_META.empresa.toUpperCase();
  const logoColW = 1900;
  const centerColW = 5160;
  const ctrlLabelW = 1120;
  const ctrlValW = USABLE_W_TWIPS - logoColW - centerColW - ctrlLabelW;
  const logoFit = logo ? fitDims(logo.width, logo.height, 108, 56) : null;
  const issueSlash = formatControlledDateSlash(state.issueDateYmd || state.dateYmd);
  const weekdayLong = formatControlledDateLongEsWithWeekday(state.dateYmd);

  const ctrlRows: Array<{ label: string; value?: string; isPage?: boolean; bold?: boolean }> = [
    { label: 'Código:', value: state.documentCode, bold: true },
    { label: 'Revisión:', value: state.revision || '00', bold: true },
    { label: 'Emisión:', value: issueSlash },
    { label: 'Página:', isPage: true },
  ];

  const headerTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [logoColW, centerColW, ctrlLabelW, ctrlValW],
    rows: ctrlRows.map((row, idx) => {
      const cells: TableCell[] = [];
      if (idx === 0) {
        cells.push(
          makeCell({
            rowSpan: 4,
            widthDxa: logoColW,
            fillHex: 'FFFFFF',
            margins: { top: 55, bottom: 55, left: 55, right: 55 },
            children:
              logo && logoFit
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new ImageRun({ type: logo.type, data: logo.bytes, transformation: logoFit }),
                      ],
                    }),
                  ]
                : [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: companyFull, font: FONT_FAMILY, size: 13, bold: true })],
                    }),
                  ],
          }),
          makeCell({
            rowSpan: 4,
            widthDxa: centerColW,
            fillHex: 'FFFFFF',
            margins: { top: 65, bottom: 65, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: `${companyFull} | ${INSTITUTIONAL_META.rif}`,
                    font: FONT_FAMILY,
                    size: 14,
                    bold: true,
                    color: COLOR_BRAND_RED,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: `MINUTA TÉCNICA DE ALCANCE — TANQUE ${state.tankCode}`,
                    font: FONT_FAMILY,
                    size: 18,
                    bold: true,
                    color: COLOR_SLATE_900,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `Cómputos GTEC Rev. 4 · Prueba de Espuma 6.17.1 · Múltiples 6.18 | ${weekdayLong}`,
                    font: FONT_FAMILY,
                    size: 13,
                    color: '475569',
                  }),
                ],
              }),
            ],
          })
        );
      }
      cells.push(
        makeCell({
          text: row.label,
          widthDxa: ctrlLabelW,
          bold: true,
          fontSizeHalfPt: 13,
          fillHex: COLOR_BG_MUTED,
          textColor: COLOR_SLATE_900,
          margins: { top: 28, bottom: 28, left: 60, right: 45 },
        }),
        row.isPage
          ? makeCell({
              widthDxa: ctrlValW,
              fillHex: 'FFFFFF',
              margins: { top: 28, bottom: 28, left: 60, right: 50 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ children: [PageNumber.CURRENT], font: FONT_FAMILY, size: 13, color: COLOR_SLATE_800 }),
                    new TextRun({ text: ' de ', font: FONT_FAMILY, size: 13, color: COLOR_SLATE_800 }),
                    new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_FAMILY, size: 13, color: COLOR_SLATE_800 }),
                  ],
                }),
              ],
            })
          : makeCell({
              text: row.value ?? '',
              widthDxa: ctrlValW,
              bold: row.bold,
              fontSizeHalfPt: row.label === 'Código:' ? 12 : 13,
              fillHex: 'FFFFFF',
              textColor: COLOR_SLATE_900,
              margins: { top: 28, bottom: 28, left: 60, right: 50 },
            })
      );
      return new TableRow({ cantSplit: true, children: cells });
    }),
  });

  return new Header({
    children: [headerTable, new Paragraph({ spacing: { before: 0, after: 75 }, children: [] })],
  });
}

function buildDocxFooter(state: MinutaT2301State): Footer {
  const companyFull = INSTITUTIONAL_META.empresa.toUpperCase();
  const longDate = formatControlledDateLongEs(state.dateYmd);
  const topLine = { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER } as const;
  const fBorders = { top: topLine, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE };
  const leftW = 8160;
  const rightW = USABLE_W_TWIPS - leftW;

  return new Footer({
    children: [
      new Table({
        width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [leftW, rightW],
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              makeCell({
                widthDxa: leftW,
                borders: fBorders,
                margins: { top: 60, bottom: 0, left: 0, right: 70 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: `${companyFull} · ${INSTITUTIONAL_META.rif} · ${state.documentCode} · Rev. ${state.revision || '00'} · ${longDate}`,
                        font: FONT_FAMILY,
                        size: 13,
                        color: COLOR_SLATE_500,
                      }),
                    ],
                  }),
                ],
              }),
              makeCell({
                widthDxa: rightW,
                borders: fBorders,
                margins: { top: 60, bottom: 0, left: 70, right: 0 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({ text: 'Página ', font: FONT_FAMILY, size: 13, bold: true, color: COLOR_SLATE_700 }),
                      new TextRun({ children: [PageNumber.CURRENT], font: FONT_FAMILY, size: 13, bold: true, color: COLOR_SLATE_700 }),
                      new TextRun({ text: ' de ', font: FONT_FAMILY, size: 13, bold: true, color: COLOR_SLATE_700 }),
                      new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_FAMILY, size: 13, bold: true, color: COLOR_SLATE_700 }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

export async function buildMinutaT2301DocxBlob(state: MinutaT2301State): Promise<Blob> {
  const logo = getLogoBinary();
  const schematicRaster = await rasterizeFoamTestSchematicToPngBytes(1840, 760);
  const longDate = formatControlledDateLongEs(state.dateYmd);

  const metaWidths = [1940, 3390, 1980, USABLE_W_TWIPS - 1940 - 3390 - 1980];
  const metaTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: metaWidths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Empresa Ejecutora:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0] }),
          makeCell({ text: INSTITUTIONAL_META.empresa, widthDxa: metaWidths[1] }),
          makeCell({ text: 'Fecha de Minuta:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2] }),
          makeCell({ text: longDate, widthDxa: metaWidths[3] }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Instalación / Área:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0] }),
          makeCell({ text: state.location, widthDxa: metaWidths[1] }),
          makeCell({ text: 'Representante PDVSA:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2] }),
          makeCell({ text: state.pdvsaRepresentative, widthDxa: metaWidths[3] }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Ing. Residente:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0] }),
          makeCell({ text: state.residentEngineer, widthDxa: metaWidths[1] }),
          makeCell({ text: 'Gerencia Operaciones:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2] }),
          makeCell({ text: state.operationsManager, widthDxa: metaWidths[3] }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Activo / Tanque:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0] }),
          makeCell({
            text: `${state.tankCode} (${T2301_ASSET_INFO.tipoTecho} · Ø ${T2301_ASSET_INFO.diametroM} m × H ${T2301_ASSET_INFO.alturaM} m)`,
            widthDxa: metaWidths[1],
          }),
          makeCell({ text: 'Estado:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2] }),
          makeCell({ text: state.documentStatus, bold: true, textColor: '1E3A8A', widthDxa: metaWidths[3] }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Contrato / Spec:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0] }),
          makeCell({ text: state.contractRef, widthDxa: metaWidths[1] }),
          makeCell({ text: 'Planificación / SIHO:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2] }),
          makeCell({ text: state.planningSiho, widthDxa: metaWidths[3] }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Asunto:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0] }),
          makeCell({ text: state.subject, bold: true, colSpan: 3, widthDxa: metaWidths[1] + metaWidths[2] + metaWidths[3] }),
        ],
      }),
    ],
  });

  // Attendees table
  const attWidths = [2400, 2700, 3160, USABLE_W_TWIPS - 2400 - 2700 - 3160];
  const attendeesTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: attWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell({ text: 'Nombre', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: attWidths[0] }),
          makeCell({ text: 'Cargo / Rol', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: attWidths[1] }),
          makeCell({ text: 'Organización', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: attWidths[2] }),
          makeCell({ text: 'Firma', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: attWidths[3] }),
        ],
      }),
      ...state.attendees.map((att) => {
        const sigBin = decodeSigBin(att.signature);
        const sigFit = sigBin ? fitDims(sigBin.width, sigBin.height, 130, 38) : null;
        return new TableRow({
          cantSplit: true,
          children: [
            makeCell({ text: att.name, bold: true, textColor: COLOR_SLATE_900, widthDxa: attWidths[0] }),
            makeCell({ text: att.role, widthDxa: attWidths[1] }),
            makeCell({ text: att.organization, widthDxa: attWidths[2] }),
            makeCell({
              widthDxa: attWidths[3],
              align: AlignmentType.CENTER,
              children:
                sigBin && sigFit
                  ? [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [new ImageRun({ type: sigBin.type, data: sigBin.bytes, transformation: sigFit })],
                      }),
                    ]
                  : [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 180, after: 40 }, children: [new TextRun({ text: '____________________', color: '94A3B8', size: 12 })] })],
            }),
          ],
        });
      }),
    ],
  });

  // Scope points table (13 rows)
  const spWidths = [520, 1180, 1650, 2750, 3160, USABLE_W_TWIPS - 520 - 1180 - 1650 - 2750 - 3160];
  const scopeTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: spWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell({ text: 'N°', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: spWidths[0], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Ref.', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: spWidths[1], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Área / Frente', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: spWidths[2], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Alcance Revisado', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: spWidths[3], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Brecha / Observación', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: spWidths[4], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Estado', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: spWidths[5], fontSizeHalfPt: 13 }),
        ],
      }),
      ...state.scopePoints.map((pt) => {
        const pal = statusColorsScope(pt.estado);
        return new TableRow({
          cantSplit: true,
          children: [
            makeCell({ text: String(pt.orden).padStart(2, '0'), bold: true, align: AlignmentType.CENTER, widthDxa: spWidths[0], fontSizeHalfPt: 13 }),
            makeCell({ text: pt.capituloRef, bold: true, textColor: COLOR_HEAD_SECONDARY, widthDxa: spWidths[1], fontSizeHalfPt: 13 }),
            makeCell({ text: pt.area, bold: true, textColor: COLOR_SLATE_900, widthDxa: spWidths[2], fontSizeHalfPt: 13 }),
            makeCell({ text: pt.alcanceRevisado, widthDxa: spWidths[3], fontSizeHalfPt: 13 }),
            makeCell({ text: pt.brechaObservacion, widthDxa: spWidths[4], fontSizeHalfPt: 13 }),
            makeCell({ text: pt.estado, bold: true, align: AlignmentType.CENTER, fillHex: pal.hexFill, textColor: pal.hexText, widthDxa: spWidths[5], fontSizeHalfPt: 12 }),
          ],
        });
      }),
    ],
  });

  // Chapter 6.10 Piso Table
  const p610Widths = [1000, 4960, 1000, 950, USABLE_W_TWIPS - 1000 - 4960 - 1000 - 950];
  const piso610Table = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: p610Widths,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell({ text: 'Partida', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: p610Widths[0], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Descripción Contractual (Rev. 4)', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: p610Widths[1], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Unidad', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: p610Widths[2], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Cant.', bold: true, align: AlignmentType.RIGHT, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: p610Widths[3], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Observación', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: p610Widths[4], fontSizeHalfPt: 13 }),
        ],
      }),
      ...T2301_PISO_ITEMS_610.map((it) => {
        const hl = it.codigo === '6.10.8';
        return new TableRow({
          cantSplit: true,
          children: [
            makeCell({ text: it.codigo, bold: true, align: AlignmentType.CENTER, fillHex: hl ? 'FEF3C7' : undefined, textColor: hl ? '92400E' : COLOR_SLATE_900, widthDxa: p610Widths[0], fontSizeHalfPt: 13 }),
            makeCell({ text: it.descripcion, bold: hl, fillHex: hl ? 'FEF3C7' : undefined, textColor: hl ? '78350F' : COLOR_SLATE_800, widthDxa: p610Widths[1], fontSizeHalfPt: 13 }),
            makeCell({ text: it.unidad, align: AlignmentType.CENTER, fillHex: hl ? 'FEF3C7' : undefined, widthDxa: p610Widths[2], fontSizeHalfPt: 13 }),
            makeCell({ text: formatQtyVe(it.cantidad), bold: true, align: AlignmentType.RIGHT, fillHex: hl ? 'FEF3C7' : undefined, widthDxa: p610Widths[3], fontSizeHalfPt: 13 }),
            makeCell({
              text: hl ? 'INCLUIDA EXPRESAMENTE EN EL ALCANCE DE ESTA MINUTA.' : it.formaPagoNota || 'Vigente en tabla Rev. 4.',
              bold: hl,
              fillHex: hl ? 'FEF3C7' : undefined,
              textColor: hl ? '92400E' : COLOR_SLATE_700,
              widthDxa: p610Widths[4],
              fontSizeHalfPt: 12,
            }),
          ],
        });
      }),
    ],
  });

  // Reference Items Table
  const refWidths = [1000, 820, 6840, 1000, USABLE_W_TWIPS - 1000 - 820 - 6840 - 1000];
  const refTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: refWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell({ text: 'Partida', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: refWidths[0], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Cap.', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: refWidths[1], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Descripción (GTEC Rev. 4)', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: refWidths[2], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Unid.', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: refWidths[3], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Cant.', bold: true, align: AlignmentType.RIGHT, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: refWidths[4], fontSizeHalfPt: 13 }),
        ],
      }),
      ...T2301_TECHNICAL_REFERENCE_ITEMS.map((it) => {
        const hl = it.codigo === '6.2.7' || it.codigo === '6.10.8' || it.codigo === '6.17.1';
        return new TableRow({
          cantSplit: true,
          children: [
            makeCell({ text: it.codigo, bold: true, align: AlignmentType.CENTER, fillHex: hl ? 'EFF6FF' : undefined, textColor: hl ? '1E3A8A' : COLOR_SLATE_900, widthDxa: refWidths[0], fontSizeHalfPt: 12 }),
            makeCell({ text: it.capituloCodigo, align: AlignmentType.CENTER, fillHex: hl ? 'EFF6FF' : undefined, textColor: COLOR_SLATE_500, widthDxa: refWidths[1], fontSizeHalfPt: 12 }),
            makeCell({ text: it.descripcion, bold: hl, fillHex: hl ? 'EFF6FF' : undefined, widthDxa: refWidths[2], fontSizeHalfPt: 12 }),
            makeCell({ text: it.unidad, align: AlignmentType.CENTER, fillHex: hl ? 'EFF6FF' : undefined, widthDxa: refWidths[3], fontSizeHalfPt: 12 }),
            makeCell({ text: formatQtyVe(it.cantidad), bold: true, align: AlignmentType.RIGHT, fillHex: hl ? 'EFF6FF' : undefined, widthDxa: refWidths[4], fontSizeHalfPt: 12 }),
          ],
        });
      }),
    ],
  });

  // Multiple 6.18 Audit Table
  const dWidths = [1650, 1050, 1620, 3140, USABLE_W_TWIPS - 1650 - 1050 - 1620 - 3140];
  const discTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: dWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell({ text: 'Tabla PDF (pág. 11)', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: dWidths[0], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Cód. Alcance', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: dWidths[1], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Capítulo', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: dWidths[2], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Descripción / Cant.', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: dWidths[3], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Observación Editorial', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: dWidths[4], fontSizeHalfPt: 13 }),
        ],
      }),
      ...T2301_KEY_DISCREPANCY_618_ROWS.map(
        (r) =>
          new TableRow({
            cantSplit: true,
            children: [
              makeCell({ text: r.codigoTablaPdf, bold: true, textColor: '991B1B', widthDxa: dWidths[0], fontSizeHalfPt: 13 }),
              makeCell({ text: r.codigoAlcance, bold: true, align: AlignmentType.CENTER, textColor: '065F46', widthDxa: dWidths[1], fontSizeHalfPt: 13 }),
              makeCell({ text: r.capitulo, bold: true, widthDxa: dWidths[2], fontSizeHalfPt: 13 }),
              makeCell({ text: `${r.descripcion} (${r.unidadCant})`, widthDxa: dWidths[3], fontSizeHalfPt: 13 }),
              makeCell({ text: r.observacion, textColor: COLOR_SLATE_700, widthDxa: dWidths[4], fontSizeHalfPt: 12 }),
            ],
          })
      ),
    ],
  });

  // Commitments Table
  const cmpWidths = [560, 4800, 2400, 1400, USABLE_W_TWIPS - 560 - 4800 - 2400 - 1400];
  const commitmentsTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: cmpWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell({ text: 'N°', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: cmpWidths[0], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Acción / Compromiso', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: cmpWidths[1], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Responsable', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: cmpWidths[2], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Fecha Obj.', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: cmpWidths[3], fontSizeHalfPt: 13 }),
          makeCell({ text: 'Estado', bold: true, align: AlignmentType.CENTER, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: cmpWidths[4], fontSizeHalfPt: 13 }),
        ],
      }),
      ...state.commitments.map((c, idx) => {
        const pal = statusColorsCommitment(c.status);
        return new TableRow({
          cantSplit: true,
          children: [
            makeCell({ text: String(idx + 1).padStart(2, '0'), bold: true, align: AlignmentType.CENTER, widthDxa: cmpWidths[0], fontSizeHalfPt: 13 }),
            makeCell({ text: c.action, widthDxa: cmpWidths[1], fontSizeHalfPt: 13 }),
            makeCell({ text: c.responsible, widthDxa: cmpWidths[2], fontSizeHalfPt: 13 }),
            makeCell({ text: c.targetDate ? formatControlledDateSlash(c.targetDate) : 'Por definir', align: AlignmentType.CENTER, widthDxa: cmpWidths[3], fontSizeHalfPt: 13 }),
            makeCell({ text: c.status, bold: true, align: AlignmentType.CENTER, fillHex: pal.hexFill, textColor: pal.hexText, widthDxa: cmpWidths[4], fontSizeHalfPt: 13 }),
          ],
        });
      }),
    ],
  });

  // Signatures Strip (3 columns)
  const sigSlots = buildControlledSignatureSlots(state);
  const sigBaseW = Math.floor(USABLE_W_TWIPS / sigSlots.length);
  const sigWidths = sigSlots.map((_, i) =>
    i === sigSlots.length - 1 ? USABLE_W_TWIPS - sigBaseW * (sigSlots.length - 1) : sigBaseW
  );
  const signatureTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: sigWidths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: sigSlots.map((slot, i) => {
          const bin =
            slot.signatureDataUrl && slot.signatureWidth && slot.signatureHeight
              ? {
                  bytes: dataUrlToUint8Array(slot.signatureDataUrl),
                  width: slot.signatureWidth,
                  height: slot.signatureHeight,
                  type: 'png' as const,
                }
              : null;
          const fit = bin ? fitDims(bin.width, bin.height, 145, 52) : null;
          return makeCell({
            widthDxa: sigWidths[i],
            fillHex: COLOR_BG_SOFT,
            vAlign: VerticalAlign.BOTTOM,
            margins: { top: 80, bottom: 80, left: 70, right: 70 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: bin && fit ? 45 : 420 },
                children: [new TextRun({ text: slot.label, font: FONT_FAMILY, size: 14, bold: true, color: COLOR_SLATE_500 })],
              }),
              ...(bin && fit
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 30 },
                      children: [new ImageRun({ type: bin.type, data: bin.bytes, transformation: fit })],
                    }),
                  ]
                : []),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                border: { top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' } },
                children: [new TextRun({ text: slot.name, font: FONT_FAMILY, size: 15, bold: true, color: COLOR_SLATE_900 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: slot.role, font: FONT_FAMILY, size: 13, color: COLOR_SLATE_700 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: slot.organization, font: FONT_FAMILY, size: 12, color: COLOR_SLATE_500 })],
              }),
              ...(slot.signatureSignedAt
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: `Firmado: ${slot.signatureSignedAt}`, font: FONT_FAMILY, size: 11, color: '047857' })],
                    }),
                  ]
                : []),
            ],
          });
        }),
      }),
    ],
  });

  const children: Array<Paragraph | Table> = [
    makeDocxHeading('1. Datos Generales y Resumen Ejecutivo'),
    metaTable,
    new Paragraph({
      spacing: { before: 100, after: 90, line: 235 },
      children: [
        new TextRun({ text: 'Resumen Ejecutivo: ', font: FONT_FAMILY, size: 16, bold: true, color: COLOR_SLATE_900 }),
        new TextRun({ text: state.executiveSummary, font: FONT_FAMILY, size: 16, color: COLOR_SLATE_800 }),
      ],
    }),
    makeDocxHeading('2. Participantes y Representación'),
    attendeesTable,
    makeDocxHeading('3. Puntos de Revisión Técnica y Brechas Contractuales (T-23-01)'),
    scopeTable,
    makeDocxHeading('4. Visualización Completa Capítulo 6.10 — Piso del Tanque (Incluye 6.10.8)'),
    piso610Table,
    new Paragraph({ spacing: { before: 60, after: 60 }, children: [] }),
    makeDocxCallout(
      'Brecha Identificada en Piso (6.10):',
      'No figuran partidas contractuales explícitas de limpieza/lavado específico del piso, ultrasonido (UT) ni caja de vacío (Vacuum Box).',
      'amber'
    ),
    makeDocxHeading('5. Referencia de Partidas Rev. 4 (6.2.7, 6.8, 6.9, 6.11 a 6.17)'),
    refTable,
    makeDocxHeading('6. Auditoría de Numeración Múltiple 6.18 / 6.17.x (Tabla vs. Alcance)'),
    discTable,
    makeDocxHeading('7. Diseño Esquemático Conceptual — Prueba de Espuma Ø 4" (Partida 6.17.1)'),
  ];

  if (schematicRaster) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 80 },
        children: [
          new ImageRun({
            type: 'png',
            data: schematicRaster.bytes,
            transformation: { width: 690, height: 285 },
          }),
        ],
      })
    );
  } else {
    children.push(
      makeDocxCallout(
        'Esquema Conceptual 6.17.1:',
        'Red contra incendios Ø 4" -> Válvula V-1 corte -> Spool bridado 150# con válvula V-2 de prueba/aforo, manómetro PI (0-200 psi) y purga Ø 1" -> Válvula V-3 hacia riser y cámara de espuma en Tanque T-23-01 -> Arreglo interno sujeto a evaluación de Gerencia Técnica.',
        'slate'
      )
    );
  }

  children.push(
    makeDocxHeading('8. Solicitud Formal a PDVSA / Gerencia Técnica (Arreglo Interno de Espuma)'),
    makeDocxCallout(
      `Para ${state.pdvsaRepresentative} (PDVSA) → Gerencia Técnica:`,
      state.formalRequestText,
      'amber'
    ),
    makeDocxHeading('9. Compromisos, Acciones y Seguimiento'),
    commitmentsTable
  );

  if (state.additionalNotes.trim()) {
    children.push(
      new Paragraph({ spacing: { before: 60, after: 40 }, children: [] }),
      makeDocxCallout('Notas de Trazabilidad:', state.additionalNotes.trim(), 'slate')
    );
  }

  const conformityDocxTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [Math.floor(USABLE_W_TWIPS * 0.6), USABLE_W_TWIPS - Math.floor(USABLE_W_TWIPS * 0.6)],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({
            widthDxa: Math.floor(USABLE_W_TWIPS * 0.6),
            fillHex: 'F8FAFC',
            margins: { top: 100, bottom: 100, left: 140, right: 120 },
            children: [
              new Paragraph({
                spacing: { after: 30 },
                children: [
                  new TextRun({
                    text: 'FIRMA DE CONFORMIDAD — POR PDVSA (CLIENTE)',
                    font: FONT_FAMILY,
                    size: 13,
                    bold: true,
                    color: COLOR_HEAD_SECONDARY,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 20 },
                children: [
                  new TextRun({
                    text: state.pdvsaRepresentative,
                    font: FONT_FAMILY,
                    size: 16,
                    bold: true,
                    color: COLOR_SLATE_900,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 0 },
                children: [
                  new TextRun({
                    text: 'Inspector / Representante PDVSA · PDVSA — Planta Guatire',
                    font: FONT_FAMILY,
                    size: 13,
                    color: COLOR_SLATE_700,
                  }),
                ],
              }),
            ],
          }),
          makeCell({
            widthDxa: USABLE_W_TWIPS - Math.floor(USABLE_W_TWIPS * 0.6),
            fillHex: 'FFFFFF',
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [
              ...(state.signatures.pdvsa?.dataUrl
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 20, after: 20 },
                      children: [
                        new ImageRun({
                          type: 'png',
                          data: dataUrlToUint8Array(state.signatures.pdvsa.dataUrl),
                          transformation: fitDims(
                            state.signatures.pdvsa.width || 320,
                            state.signatures.pdvsa.height || 120,
                            145,
                            42
                          ),
                        }),
                      ],
                    }),
                  ]
                : [new Paragraph({ spacing: { before: 320, after: 0 }, children: [] })]),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: { top: { style: BorderStyle.SINGLE, size: 6, color: '64748B', space: 2 } },
                spacing: { before: 30, after: 0 },
                children: [
                  new TextRun({
                    text: 'RECIBIDO / APROBADO CONFORME',
                    font: FONT_FAMILY,
                    size: 12,
                    bold: true,
                    color: COLOR_SLATE_700,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  children.push(makeDocxHeading('10. Firma de Conformidad'), conformityDocxTable);

  const doc = new Document({
    creator: INSTITUTIONAL_META.empresa.toUpperCase(),
    title: `Minuta Técnica T-23-01 - ${state.documentCode}`,
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_WIDTH_TWIPS, height: PAGE_HEIGHT_TWIPS },
            margin: {
              top: 1580,
              right: MARGIN_X_TWIPS,
              bottom: 920,
              left: MARGIN_X_TWIPS,
              header: 420,
              footer: 400,
            },
          },
        },
        headers: { default: buildDocxHeader(state, logo) },
        footers: { default: buildDocxFooter(state) },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function exportMinutaT2301Docx(state: MinutaT2301State): Promise<void> {
  const blob = await buildMinutaT2301DocxBlob(state);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `MINUTA_TECNICA_T23-01_${state.dateYmd}.docx`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    link.remove();
  }, 1500);
}
