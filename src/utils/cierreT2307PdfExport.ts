import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import {
  CIERRE_PHOTO_GALLERY,
  CIERRE_STUD_SPEC_DRAWINGS,
  CierreT2307State,
  ChecklistStatus,
  CommitmentStatus,
  HydraulicComparisonMetrics,
  NORMATIVE_CALLOUTS,
  T2307_ASSET_SUMMARY,
  computeHydraulicMetrics,
  formatDateLongEs,
  formatDateLongEsWithWeekday,
  formatDateSlash,
  formatNumVe,
} from '../data/cierreT2307Data';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import { OFFICIAL_LOGO_ASPECT_RATIO } from './officialLogoBase64';
import { LoadedPdfPhoto, loadResizedJpegDataUrl } from './t2307RetorquePdfExport';
import { pdfSafeText } from './tankCleaningPdfExport';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY?: number };
};

const PAGE_W = 215.9; // Letter Portrait mm
const PAGE_H = 279.4;
const MARGIN_X = 12;
const USABLE_W = PAGE_W - MARGIN_X * 2;

const NAVY: [number, number, number] = [15, 61, 86];
const SKY: [number, number, number] = [2, 132, 199];
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const BORDER: [number, number, number] = [203, 213, 225];
const BG_SOFT: [number, number, number] = [248, 250, 252];
const BG_MUTED: [number, number, number] = [241, 245, 249];

function clean(raw: string | number | undefined | null): string {
  if (raw === null || raw === undefined) return '';
  return pdfSafeText(String(raw))
    .replace(/ft·lb/g, 'ft-lb')
    .replace(/N·m/g, 'N-m')
    .replace(/kgf·m/g, 'kgf-m')
    .replace(/π/g, 'pi')
    .replace(/Δ/g, 'Delta ')
    .replace(/↔/g, '<->')
    .replace(/→/g, '->')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/³/g, '3')
    .replace(/²/g, '2')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/…/g, '...')
    .replace(/«/g, '"')
    .replace(/»/g, '"')
    .replace(/®/g, '(R)')
    .replace(/—/g, ' - ')
    .replace(/–/g, '-')
    .replace(/(\d)·([A-Za-z])/g, '$1*$2')
    .replace(/·/g, ' | ')
    .replace(/Ø\s*/g, 'D=')
    .replace(/×/g, 'x')
    .replace(/±/g, '+/-')
    .replace(/≈/g, '~')
    .replace(/§/g, 'Sec. ')
    .replace(/º/g, 'o')
    .replace(/N°/g, 'N_ORD_')
    .replace(/°/g, ' deg')
    .replace(/N_ORD_/g, 'N°')
    .replace(/ {2,}/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function cleanMinuta(raw: string | number | undefined | null): string {
  if (raw === null || raw === undefined) return '';
  return pdfSafeText(String(raw))
    .replace(/↔/g, '<->')
    .replace(/→/g, '->')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/«/g, '"')
    .replace(/»/g, '"')
    .replace(/®/g, '(R)')
    .replace(/º/g, '°')
    .replace(/ {2,}/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
}

function getLastY(doc: jsPDF, fallback: number): number {
  const withTable = doc as JsPdfWithAutoTable;
  return typeof withTable.lastAutoTable?.finalY === 'number'
    ? withTable.lastAutoTable.finalY
    : fallback;
}

function drawInstitutionalHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  docCode: string,
  revision: string,
  dateYmd: string
): number {
  const y = 9;
  const h = 18;
  doc.setFillColor(...NAVY);
  doc.rect(MARGIN_X, y, USABLE_W, h, 'F');
  doc.setFillColor(...SKY);
  doc.rect(MARGIN_X, y + h - 1.1, USABLE_W, 1.1, 'F');

  const logoW = drawOfficialLogoInPdf(doc, MARGIN_X + 2.5, y + 2.2, 26, 12.6, true);
  const textX = MARGIN_X + Math.max(29, logoW + 6);
  const rightBoxW = 46;

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(clean(title), textX, y + 6.8, { maxWidth: USABLE_W - (textX - MARGIN_X) - rightBoxW - 3 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(203, 213, 225);
  doc.text(clean(subtitle), textX, y + 11.4, { maxWidth: USABLE_W - (textX - MARGIN_X) - rightBoxW - 3 });

  doc.setFontSize(6.9);
  doc.setTextColor(148, 163, 184);
  doc.text(
    clean(`${T2307_ASSET_SUMMARY.contractor} | RIF ${T2307_ASSET_SUMMARY.rif} | ${T2307_ASSET_SUMMARY.plant}`),
    textX,
    y + 15.2,
    { maxWidth: USABLE_W - (textX - MARGIN_X) - rightBoxW - 3 }
  );

  // Right document code block
  const rx = MARGIN_X + USABLE_W - rightBoxW;
  doc.setFillColor(10, 43, 61);
  doc.rect(rx, y + 1.5, rightBoxW - 1.5, h - 4, 'F');
  doc.setTextColor(125, 211, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('CODIGO / CONTROL', rx + 2.5, y + 5.2);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(6.7);
  doc.text(clean(docCode), rx + 2.5, y + 9.2, { maxWidth: rightBoxW - 5 });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(226, 232, 240);
  doc.text(clean(`Rev. ${revision} | Fecha: ${formatDateSlash(dateYmd)}`), rx + 2.5, y + 13.3);

  return y + h + 4;
}

function drawSectionHeading(doc: jsPDF, y: number, label: string): number {
  doc.setFillColor(...BG_MUTED);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.rect(MARGIN_X, y, USABLE_W, 6.2, 'FD');
  doc.setFillColor(...SKY);
  doc.rect(MARGIN_X, y, USABLE_W, 0.7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text(clean(label), MARGIN_X + 2.5, y + 4.3);
  return y + 8;
}

function drawFooters(doc: jsPDF, docCode: string, footerNote: string): void {
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i += 1) {
    doc.setPage(i);
    const fy = PAGE_H - 9;
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, fy - 2.5, MARGIN_X + USABLE_W, fy - 2.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_500);
    doc.text(
      clean(`${INSTITUTIONAL_META.empresa} | ${docCode} | ${footerNote}`),
      MARGIN_X,
      fy + 0.8
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(`Pagina ${i} de ${total}`, MARGIN_X + USABLE_W, fy + 0.8, { align: 'right' });
  }
}

function ensureSpace(doc: jsPDF, currentY: number, needed: number, onNewPage: () => number): number {
  if (currentY + needed <= PAGE_H - 16) return currentY;
  doc.addPage();
  return onNewPage();
}

function drawSignatureGrid(
  doc: jsPDF,
  startY: number,
  slots: Array<{ label: string; name: string; role: string; organization: string }>,
  onNewPage: () => number
): number {
  const y = ensureSpace(doc, startY, 32, onNewPage);
  const cols = Math.min(4, Math.max(1, slots.length));
  const gap = 3.5;
  const boxW = (USABLE_W - gap * (cols - 1)) / cols;
  const boxH = 26;

  slots.slice(0, cols).forEach((slot, idx) => {
    const x = MARGIN_X + idx * (boxW + gap);
    doc.setFillColor(...BG_SOFT);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.rect(x, y, boxW, boxH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...SKY);
    doc.text(clean(slot.label), x + boxW / 2, y + 4.2, { align: 'center', maxWidth: boxW - 3 });

    doc.setDrawColor(...SLATE_500);
    doc.setLineWidth(0.3);
    doc.line(x + 4, y + 15.2, x + boxW - 4, y + 15.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...SLATE_900);
    doc.text(clean(slot.name), x + boxW / 2, y + 18.7, { align: 'center', maxWidth: boxW - 3 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(...SLATE_700);
    doc.text(clean(slot.role), x + boxW / 2, y + 21.8, { align: 'center', maxWidth: boxW - 3 });
    doc.setTextColor(...SLATE_500);
    doc.text(clean(slot.organization), x + boxW / 2, y + 24.4, { align: 'center', maxWidth: boxW - 3 });
  });

  return y + boxH + 4;
}

function statusColorsChecklist(status: ChecklistStatus): {
  fill: [number, number, number];
  text: [number, number, number];
} {
  if (status === 'Conforme') return { fill: [236, 253, 245], text: [6, 95, 70] };
  if (status === 'No conforme') return { fill: [254, 226, 226], text: [153, 27, 27] };
  if (status === 'Pendiente') return { fill: [254, 243, 199], text: [146, 64, 14] };
  return { fill: [241, 245, 249], text: [71, 85, 105] };
}

function statusColorsCommitment(status: CommitmentStatus): {
  fill: [number, number, number];
  text: [number, number, number];
} {
  if (status === 'Cumplido') return { fill: [236, 253, 245], text: [6, 95, 70] };
  if (status === 'Pendiente') return { fill: [254, 226, 226], text: [153, 27, 27] };
  return { fill: [254, 243, 199], text: [146, 64, 14] };
}

function drawStudSpecDrawingsSection(
  doc: jsPDF,
  startY: number,
  headingLabel: string,
  photoMap: Record<string, LoadedPdfPhoto>,
  onNewPage: () => number,
  opts?: { marginX?: number; usableW?: number; dailyStyle?: boolean }
): number {
  const drawings = CIERRE_STUD_SPEC_DRAWINGS;
  const loadedAny = drawings.some((d) => Boolean(photoMap[d.id]));
  if (!loadedAny) return startY;

  const mX = opts?.marginX ?? MARGIN_X;
  const uW = opts?.usableW ?? USABLE_W;
  const gapX = opts?.dailyStyle ? 0 : 4;
  const cols = 2;
  const cellW = (uW - gapX * (cols - 1)) / cols;
  const imgH = opts?.dailyStyle ? 60 : 68;
  const cellH = opts?.dailyStyle ? imgH + 20.5 : imgH + 17;
  const needed = 10 + cellH + 5;
  const fmt = opts?.dailyStyle ? cleanMinuta : clean;

  let y = ensureSpace(doc, startY, needed, onNewPage);
  if (opts?.dailyStyle) {
    y = drawDailyStyleSectionHeading(doc, y, headingLabel, mX, uW);
  } else {
    y = drawSectionHeading(doc, y, headingLabel);
  }

  drawings.forEach((dr, idx) => {
    const cx = mX + idx * (cellW + gapX);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.rect(cx, y, cellW, cellH, 'FD');

    const loaded = photoMap[dr.id];
    if (loaded && loaded.dataUrl && loaded.width > 0 && loaded.height > 0) {
      const boxW = cellW - 2.4;
      const boxH = imgH - 2;
      const ratio = loaded.width / loaded.height;
      let drawW = boxW;
      let drawH = boxH;
      if (ratio > boxW / boxH) {
        drawH = boxW / ratio;
      } else {
        drawW = boxH * ratio;
      }
      const ix = cx + (cellW - drawW) / 2;
      const iy = y + 1 + (boxH - drawH) / 2;
      doc.addImage(loaded.dataUrl, 'JPEG', ix, iy, drawW, drawH);
    }

    doc.setFillColor(...BG_SOFT);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.line(cx, y + imgH, cx + cellW, y + imgH);
    doc.rect(cx + 0.1, y + imgH + 0.1, cellW - 0.2, cellH - imgH - 0.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...(opts?.dailyStyle ? SLATE_900 : NAVY));
    doc.text(
      fmt(`${dr.code} · ${dr.title}`),
      cx + 2.2,
      y + imgH + 4.0,
      { maxWidth: cellW - 4.4 }
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.75);
    doc.setTextColor(...SLATE_700);
    const capLines = doc.splitTextToSize(fmt(dr.caption), cellW - 4.4) as string[];
    doc.text(capLines.slice(0, opts?.dailyStyle ? 4 : 3), cx + 2.2, y + imgH + 7.5);
  });

  return y + cellH + 5;
}

function drawDailyStyleSectionHeading(
  doc: jsPDF,
  y: number,
  label: string,
  marginX: number,
  usableW: number
): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(...SLATE_900);
  doc.text(cleanMinuta(label), marginX, y + 3.2);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(marginX, y + 4.9, marginX + usableW, y + 4.9);
  return y + 7.5;
}

interface MinutaHeaderGeometry {
  headerY: number;
  headerH: number;
  contentTopY: number;
  pageValueX: number;
  pageValueY: number;
}

function computeMinutaHeaderGeometry(
  doc: jsPDF,
  marginX: number,
  usableW: number,
  weekdayLongDate: string
): MinutaHeaderGeometry {
  const headerY = 11;
  const logoColW = 36;
  const ctrlColW = 54;
  const centerMaxW = usableW - logoColW - ctrlColW - 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const titleLines = doc.splitTextToSize(
    cleanMinuta(`MINUTA DE CIERRE Y ENTREGA - TANQUE ${T2307_ASSET_SUMMARY.tankCode}`),
    centerMaxW
  ) as string[];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  const metaLines = doc.splitTextToSize(
    cleanMinuta(`Activo: Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product}) | Fecha: ${weekdayLongDate}`),
    centerMaxW
  ) as string[];

  const blockH = 3.6 + 1.6 + Math.max(1, titleLines.length) * 4.0 + 1.3 + Math.max(1, metaLines.length) * 3.1;
  const headerH = Math.max(24, blockH + 8.0);
  const rowH = headerH / 4;
  const ctrlLabelW = 15.5;
  const ctrlX = marginX + usableW - ctrlColW;

  return {
    headerY,
    headerH,
    contentTopY: headerY + headerH + 6,
    pageValueX: ctrlX + ctrlLabelW + 2,
    pageValueY: headerY + rowH * 3 + rowH / 2 + 1.0,
  };
}

function drawMinutaControlledHeader(
  doc: jsPDF,
  minuta: CierreT2307State['minuta'],
  marginX: number,
  usableW: number,
  weekdayLongDate: string,
  geom: MinutaHeaderGeometry
): number {
  const { headerY, headerH } = geom;
  const logoColW = 36;
  const ctrlColW = 54;
  const ctrlLabelW = 15.5;
  const centerX = marginX + logoColW + 3.2;
  const centerMaxW = usableW - logoColW - ctrlColW - 6.4;
  const ctrlX = marginX + usableW - ctrlColW;
  const rowH = headerH / 4;

  // Outer white bordered box matching official daily report
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.rect(marginX, headerY, usableW, headerH, 'FD');

  // Vertical column dividers
  doc.line(marginX + logoColW, headerY, marginX + logoColW, headerY + headerH);
  doc.line(ctrlX, headerY, ctrlX, headerY + headerH);

  // Left cell: proportional official logo with balanced breathing margin
  const maxLogoW = logoColW - 7;
  const maxLogoH = headerH - 5.5;
  let renderLogoW = maxLogoW;
  let renderLogoH = renderLogoW / OFFICIAL_LOGO_ASPECT_RATIO;
  if (renderLogoH > maxLogoH) {
    renderLogoH = maxLogoH;
    renderLogoW = renderLogoH * OFFICIAL_LOGO_ASPECT_RATIO;
  }
  const logoX = marginX + (logoColW - renderLogoW) / 2;
  const logoY = headerY + (headerH - renderLogoH) / 2;
  drawOfficialLogoInPdf(doc, logoX, logoY, renderLogoW, renderLogoH, false);

  // Center cell: vertically centered red identity, bold title, active/date subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const titleLines = doc.splitTextToSize(
    cleanMinuta(`MINUTA DE CIERRE Y ENTREGA - TANQUE ${T2307_ASSET_SUMMARY.tankCode}`),
    centerMaxW
  ) as string[];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  const metaLines = doc.splitTextToSize(
    cleanMinuta(`Activo: Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product}) | Fecha: ${weekdayLongDate}`),
    centerMaxW
  ) as string[];

  const totalTextH = 2.8 + 4.9 + (Math.max(1, titleLines.length) - 1) * 4.0 + 4.4 + (Math.max(1, metaLines.length) - 1) * 3.1;
  const companyBaselineY = headerY + (headerH - totalTextH) / 2 + 2.5;
  const titleBaselineY = companyBaselineY + 4.9;
  const metaBaselineY = titleBaselineY + Math.max(1, titleLines.length) * 4.0 + 0.6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(185, 28, 28);
  doc.text(
    cleanMinuta(`${INSTITUTIONAL_META.empresa.toUpperCase()} | ${INSTITUTIONAL_META.rif}`),
    centerX,
    companyBaselineY,
    { maxWidth: centerMaxW }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE_900);
  doc.text(titleLines, centerX, titleBaselineY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(71, 85, 105);
  doc.text(metaLines, centerX, metaBaselineY);

  // Right cell: 4-row document control matrix (page number stamped in final loop)
  const ctrlRows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Código:', value: cleanMinuta(minuta.documentCode), bold: true },
    { label: 'Revisión:', value: cleanMinuta(minuta.revision), bold: true },
    { label: 'Emisión:', value: cleanMinuta(formatDateSlash(minuta.issueDateYmd || minuta.dateYmd)) },
    { label: 'Página:', value: '' },
  ];

  ctrlRows.forEach((row, idx) => {
    const ry = headerY + idx * rowH;
    doc.setFillColor(...BG_MUTED);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.rect(ctrlX, ry, ctrlLabelW, rowH, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(ctrlX + ctrlLabelW, ry, ctrlColW - ctrlLabelW, rowH, 'FD');

    const textY = ry + rowH / 2 + 1.0;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...SLATE_900);
    doc.text(row.label, ctrlX + 1.8, textY);

    if (row.value) {
      doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
      doc.setFontSize(idx === 0 ? 6.0 : 6.4);
      doc.setTextColor(30, 41, 59);
      doc.text(row.value, ctrlX + ctrlLabelW + 2, textY, {
        maxWidth: ctrlColW - ctrlLabelW - 3.2,
      });
    }
  });

  return geom.contentTopY;
}

// ============================================================================
// 1. MINUTA DE CIERRE CONJUNTA (Formato estructurado oficial)
// ============================================================================
export function buildMinutaCierreT2307PdfDoc(
  state: CierreT2307State,
  photoMap: Record<string, LoadedPdfPhoto> = {}
): jsPDF {
  const { minuta, checklist, drainReport } = state;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const mX = 14;
  const uW = PAGE_W - mX * 2;
  const weekdayLongDate = formatDateLongEsWithWeekday(minuta.dateYmd);
  const longDate = formatDateLongEs(minuta.dateYmd);
  const companyFull = INSTITUTIONAL_META.empresa.toUpperCase();
  const geom = computeMinutaHeaderGeometry(doc, mX, uW, weekdayLongDate);
  const drawnHeaderPages = new Set<number>();

  const ensureHeaderOnCurrentPage = (): number => {
    const pageNum = doc.getCurrentPageInfo().pageNumber;
    if (!drawnHeaderPages.has(pageNum)) {
      drawnHeaderPages.add(pageNum);
      drawMinutaControlledHeader(doc, minuta, mX, uW, weekdayLongDate, geom);
    }
    return geom.contentTopY;
  };

  let y = ensureHeaderOnCurrentPage();

  // 1. DATOS GENERALES Y RESUMEN EJECUTIVO
  y = drawDailyStyleSectionHeading(doc, y, '1. DATOS GENERALES Y RESUMEN EJECUTIVO', mX, uW);

  autoTable(doc, {
    startY: y,
    margin: { left: mX, right: mX, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    styles: {
      fontSize: 7.7,
      cellPadding: 2.0,
      textColor: [30, 41, 59],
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
      ['Empresa Ejecutora:', cleanMinuta(INSTITUTIONAL_META.empresa), 'Fecha de Cierre:', cleanMinuta(longDate)],
      ['Instalación / Área:', cleanMinuta(minuta.location), 'Ing. Residente:', cleanMinuta(minuta.residentEngineer)],
      [
        'Gerencia Operaciones:',
        cleanMinuta(minuta.operationsManager),
        'Planificación / SIHO:',
        cleanMinuta(minuta.planningSiho),
      ],
      [
        'Proceso / Área:',
        cleanMinuta(minuta.processArea),
        'Estado del Registro:',
        { content: cleanMinuta(minuta.documentStatus), styles: { fontStyle: 'bold', textColor: [6, 95, 70] } },
      ],
      ['Activo / Tanque:', cleanMinuta(minuta.tankCode), 'Referencia / Contrato:', cleanMinuta(minuta.contractRef)],
      ['Asunto:', { content: cleanMinuta(minuta.subject), colSpan: 3, styles: { fontStyle: 'bold' } }],
    ],
  });
  y = getLastY(doc, y + 36) + 4.5;

  // Síntesis Ejecutiva
  if (minuta.executiveSummary.trim()) {
    const synPrefix = 'Síntesis Ejecutiva: ';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    const synLines = doc.splitTextToSize(
      cleanMinuta(`${synPrefix}${minuta.executiveSummary.trim()}`),
      uW
    ) as string[];
    y = ensureSpace(doc, y, synLines.length * 3.8 + 3, ensureHeaderOnCurrentPage);
    synLines.forEach((line, idx) => {
      if (idx === 0 && line.startsWith(synPrefix)) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...SLATE_900);
        doc.text(synPrefix, mX, y);
        const pw = doc.getTextWidth(synPrefix);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 41, 59);
        doc.text(line.slice(synPrefix.length), mX + pw, y);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 41, 59);
        doc.text(line, mX, y);
      }
      y += 3.8;
    });
    y += 2.2;
  }

  // 3-Column KPI Highlight Strip matching official daily report
  const metrics = computeHydraulicMetrics(
    drainReport.pipeNominalIn,
    drainReport.beforeIn,
    drainReport.afterIn
  );
  const okCount = checklist.filter((i) => i.status === 'Conforme').length;
  const pendingCount = checklist.filter((i) => i.status === 'Pendiente').length;
  const kpiCards: Array<{
    value: string;
    title: string;
    subtitle: string;
    tone: 'ok' | 'neutral';
  }> = [
    {
      value: 'Cerrado',
      title: 'Tanque T-23-07 (2 Manholes)',
      subtitle: 'MH-1 (42 esp.) y MH-2 (22 esp.) · 0 incidentes',
      tone: 'ok',
    },
    {
      value: `${formatNumVe(metrics.afterIn, 2)}"`,
      title: `Drenaje de Fondo Ø 6" (${formatNumVe(metrics.afterMm, 1)} mm)`,
      subtitle: `Antes ${formatNumVe(metrics.beforeIn, 2)}" · h = ${formatNumVe(metrics.hdAfter, 2)}·D · Cortina ${formatNumVe(metrics.areaRatioAfter, 2)}× A tubo`,
      tone: 'ok',
    },
    {
      value: `${okCount} / ${checklist.length}`,
      title: 'Checklist de Entrega T23-07',
      subtitle: `${okCount} conformes · ${pendingCount} pendiente(s)`,
      tone: 'neutral',
    },
  ];

  const kpiW = uW / 3;
  const kpiH = 20.5;
  y = ensureSpace(doc, y, kpiH + 6, ensureHeaderOnCurrentPage);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  kpiCards.forEach((card, i) => {
    const cx = mX + i * kpiW;
    const centerX = cx + kpiW / 2;
    doc.setFillColor(...BG_SOFT);
    doc.rect(cx, y, kpiW, kpiH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    if (card.tone === 'ok') {
      doc.setTextColor(4, 120, 87);
    } else {
      doc.setTextColor(...SLATE_900);
    }
    doc.text(cleanMinuta(card.value), centerX, y + 6.9, { align: 'center', maxWidth: kpiW - 4 });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(30, 41, 59);
    doc.text(cleanMinuta(card.title), centerX, y + 12.0, { align: 'center', maxWidth: kpiW - 4 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...SLATE_500);
    doc.text(cleanMinuta(card.subtitle), centerX, y + 16.2, { align: 'center', maxWidth: kpiW - 4 });
  });
  y += kpiH + 6;

  // 2. PARTICIPANTES Y REPRESENTACIÓN
  y = ensureSpace(doc, y, 30, ensureHeaderOnCurrentPage);
  y = drawDailyStyleSectionHeading(doc, y, '2. PARTICIPANTES Y REPRESENTACIÓN', mX, uW);
  autoTable(doc, {
    startY: y,
    margin: { left: mX, right: mX, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: [30, 30, 30],
      textColor: [255, 255, 255],
      fontSize: 7.8,
      fontStyle: 'bold',
      cellPadding: 2.1,
      valign: 'middle',
    },
    styles: {
      fontSize: 7.5,
      cellPadding: 1.9,
      textColor: [30, 41, 59],
      lineColor: BORDER,
      lineWidth: 0.25,
      valign: 'middle',
    },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [
      [
        'Nombre',
        'Cargo / Rol',
        'Organización',
        { content: 'Modalidad', styles: { halign: 'center' } },
      ],
    ],
    body: minuta.attendees.map((att) => [
      cleanMinuta(att.name),
      cleanMinuta(att.role),
      cleanMinuta(att.organization),
      cleanMinuta(att.attendance),
    ]),
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 50 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 38, halign: 'center' },
    },
  });
  y = getLastY(doc, y + 25) + 6;

  // 3. AGENDA TRATADA
  y = ensureSpace(doc, y, 28, ensureHeaderOnCurrentPage);
  y = drawDailyStyleSectionHeading(doc, y, '3. AGENDA TRATADA', mX, uW);
  autoTable(doc, {
    startY: y,
    margin: { left: mX, right: mX, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: [15, 55, 95],
      textColor: [255, 255, 255],
      fontSize: 7.8,
      fontStyle: 'bold',
      cellPadding: 2.0,
      valign: 'middle',
    },
    styles: {
      fontSize: 7.4,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      lineColor: BORDER,
      lineWidth: 0.25,
      valign: 'middle',
    },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [[{ content: 'N°', styles: { halign: 'center' } }, 'Punto de Agenda']],
    body: minuta.agenda.map((point, idx) => [String(idx + 1).padStart(2, '0'), cleanMinuta(point)]),
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 'auto' },
    },
  });
  y = getLastY(doc, y + 25) + 6;

  // 4. DESARROLLO TÉCNICO DE LA JORNADA
  y = ensureSpace(doc, y, 32, ensureHeaderOnCurrentPage);
  y = drawDailyStyleSectionHeading(doc, y, '4. DESARROLLO TÉCNICO DE LA JORNADA', mX, uW);
  minuta.sections.forEach((sec) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.45);
    const bodyLines = doc.splitTextToSize(cleanMinuta(sec.body), uW - 6) as string[];
    const barH = 5.6;
    const bodyH = Math.max(9, bodyLines.length * 3.55 + 4.0);
    y = ensureSpace(doc, y, barH + bodyH + 2.5, ensureHeaderOnCurrentPage);

    doc.setFillColor(...BG_MUTED);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.rect(mX, y, uW, barH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.7);
    doc.setTextColor(...SLATE_900);
    doc.text(cleanMinuta(sec.title), mX + 3, y + 3.9);

    doc.setFillColor(255, 255, 255);
    doc.rect(mX, y + barH, uW, bodyH, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.45);
    doc.setTextColor(30, 41, 59);
    doc.text(bodyLines, mX + 3, y + barH + 4.1);
    y += barH + bodyH + 2.2;
  });
  y += 3.5;

  // 5. ACUERDOS Y COMPROMISOS
  y = ensureSpace(doc, y, 34, ensureHeaderOnCurrentPage);
  y = drawDailyStyleSectionHeading(doc, y, '5. ACUERDOS Y COMPROMISOS', mX, uW);
  autoTable(doc, {
    startY: y,
    margin: { left: mX, right: mX, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: [30, 30, 30],
      textColor: [255, 255, 255],
      fontSize: 7.7,
      fontStyle: 'bold',
      cellPadding: 2.0,
      valign: 'middle',
    },
    styles: {
      fontSize: 7.25,
      cellPadding: 1.9,
      textColor: [30, 41, 59],
      lineColor: BORDER,
      lineWidth: 0.25,
      valign: 'top',
    },
    head: [
      [
        { content: 'Cód.', styles: { halign: 'center' } },
        'Acuerdo / Acción',
        'Responsable',
        { content: 'Plazo', styles: { halign: 'center' } },
        { content: 'Estado', styles: { halign: 'center' } },
      ],
    ],
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    body: minuta.commitments.map((c) => {
      const pal = statusColorsCommitment(c.status);
      return [
        { content: cleanMinuta(c.code), styles: { fontStyle: 'bold', cellWidth: 14, halign: 'center', textColor: SLATE_900 } },
        { content: cleanMinuta(c.description) },
        { content: cleanMinuta(c.responsible), styles: { cellWidth: 38 } },
        { content: cleanMinuta(c.dueDate), styles: { cellWidth: 23, halign: 'center' } },
        {
          content: cleanMinuta(c.status),
          styles: { cellWidth: 24, fillColor: pal.fill, textColor: pal.text, fontStyle: 'bold', halign: 'center' },
        },
      ];
    }),
  });
  y = getLastY(doc, y + 28) + 4.5;

  // Amber Callout Box matching Official Daily Report
  if (minuta.generalRemarks.trim()) {
    const lead = 'Observaciones Generales y Cierre: ';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    const noteLines = doc.splitTextToSize(
      cleanMinuta(`${lead}${minuta.generalRemarks.trim()}`),
      uW - 7
    ) as string[];
    const boxH = Math.max(13, noteLines.length * 3.85 + 5.0);
    y = ensureSpace(doc, y, boxH + 6, ensureHeaderOnCurrentPage);

    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.4);
    doc.rect(mX, y, uW, boxH, 'FD');

    let noteY = y + 4.8;
    noteLines.forEach((line, idx) => {
      if (idx === 0 && line.startsWith(lead)) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(146, 64, 14);
        doc.text(lead, mX + 3.5, noteY);
        const lw = doc.getTextWidth(lead);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(69, 26, 3);
        doc.text(line.slice(lead.length), mX + 3.5 + lw, noteY);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(69, 26, 3);
        doc.text(line, mX + 3.5, noteY);
      }
      noteY += 3.85;
    });
    y += boxH + 6;
  }

  // 6. ANEXO: PLANOS DE ESPECIFICACIÓN TÉCNICA DE TORNILLERÍA (B7/2H)
  const hasDrawings = CIERRE_STUD_SPEC_DRAWINGS.some((d) => Boolean(photoMap[d.id]));
  if (hasDrawings) {
    y = drawStudSpecDrawingsSection(
      doc,
      y,
      '6. ANEXO: PLANOS DE ESPECIFICACIÓN TÉCNICA DE TORNILLERÍA (B7/2H)',
      photoMap,
      ensureHeaderOnCurrentPage,
      { marginX: mX, usableW: uW, dailyStyle: true }
    );
    y += 1.5;
  }

  // 7. CONTROL DE APROBACIÓN Y FIRMAS (contiguous equal-width 4-column box matching daily report)
  const sigSectionNum = hasDrawings ? '7' : '6';
  const sigSlots = minuta.signatures.slice(0, 4);
  const sigCols = Math.max(1, sigSlots.length);
  const sigColW = uW / sigCols;
  const sigBoxH = 31;
  y = ensureSpace(doc, y, sigBoxH + 12, ensureHeaderOnCurrentPage);
  y = drawDailyStyleSectionHeading(doc, y, `${sigSectionNum}. CONTROL DE APROBACIÓN Y FIRMAS`, mX, uW);

  doc.setFillColor(...BG_SOFT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.rect(mX, y, uW, sigBoxH, 'FD');

  sigSlots.forEach((slot, idx) => {
    const sx = mX + idx * sigColW;
    const cx = sx + sigColW / 2;
    if (idx > 0) {
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.25);
      doc.line(sx, y, sx, y + sigBoxH);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(71, 85, 105);
    doc.text(cleanMinuta(slot.label), cx, y + 5.2, { align: 'center', maxWidth: sigColW - 4 });

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(sx + 6, y + 17.5, sx + sigColW - 6, y + 17.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE_900);
    doc.text(cleanMinuta(slot.name), cx, y + 21.3, { align: 'center', maxWidth: sigColW - 4 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.setTextColor(71, 85, 105);
    doc.text(cleanMinuta(slot.role), cx, y + 24.7, { align: 'center', maxWidth: sigColW - 4 });

    doc.setFontSize(5.9);
    doc.setTextColor(...SLATE_500);
    doc.text(cleanMinuta(slot.organization), cx, y + 27.8, { align: 'center', maxWidth: sigColW - 4 });
  });

  // Final pass: stamp exact page count in BOTH the controlled header and footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(30, 41, 59);
    doc.text(`${p} de ${pageCount}`, geom.pageValueX, geom.pageValueY);

    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.line(mX, PAGE_H - 13, PAGE_W - mX, PAGE_H - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...SLATE_500);
    doc.text(
      cleanMinuta(`${companyFull} · ${INSTITUTIONAL_META.rif} · ${minuta.documentCode} · Rev. ${minuta.revision} · ${longDate}`),
      mX,
      PAGE_H - 9.0
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_700);
    doc.text(`Página ${p} de ${pageCount}`, PAGE_W - mX, PAGE_H - 9.0, { align: 'right' });
  }

  return doc;
}

export async function exportMinutaCierreT2307Pdf(state: CierreT2307State): Promise<void> {
  const photoMap: Record<string, LoadedPdfPhoto> = {};
  await Promise.all(
    CIERRE_STUD_SPEC_DRAWINGS.map(async (dr) => {
      const loaded = await loadResizedJpegDataUrl(dr.imageUrl, 960, 0.85);
      if (loaded) {
        photoMap[dr.id] = loaded;
      }
    })
  );
  const doc = buildMinutaCierreT2307PdfDoc(state, photoMap);
  doc.save(`MINUTA_CIERRE_T23-07_${state.minuta.dateYmd}.pdf`);
}

// ============================================================================
// 2. CHECKLIST COMPLETO DE ENTREGA (15 PUNTOS)
// ============================================================================
export function buildChecklistCierreT2307PdfDoc(state: CierreT2307State): jsPDF {
  const { checklist, minuta } = state;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const docCode = 'CHK-SGM-653-T2307-20261217';
  const renderHeader = () =>
    drawInstitutionalHeader(
      doc,
      'CHECKLIST DE ENTREGA - TANQUE T-23-07 (15 PUNTOS)',
      'Verificacion integral previa a cierre mecanico y entrega operativa | API 650 / API 653 / ASME PCC-1',
      docCode,
      minuta.revision,
      minuta.dateYmd
    );

  let y = renderHeader();

  const okCount = checklist.filter((i) => i.status === 'Conforme').length;
  const pendCount = checklist.filter((i) => i.status === 'Pendiente').length;
  const ncCount = checklist.filter((i) => i.status === 'No conforme').length;
  const naCount = checklist.filter((i) => i.status === 'No aplica').length;
  const applicable = Math.max(1, checklist.length - naCount);
  const pct = Math.round((okCount / applicable) * 100);

  // Compact KPI summary strip
  const kpis: Array<{ label: string; value: string; color: [number, number, number] }> = [
    { label: 'Tanque / Producto', value: 'T-23-07 (Gasolina)', color: NAVY },
    { label: 'Conformes', value: `${okCount} / ${checklist.length}`, color: [6, 95, 70] },
    { label: 'Pendientes', value: String(pendCount), color: [146, 64, 14] },
    { label: 'No conformes', value: String(ncCount), color: ncCount > 0 ? [153, 27, 27] : SLATE_500 },
    { label: 'Cumplimiento', value: `${pct}%`, color: SKY },
  ];
  const gap = 2.5;
  const cardW = (USABLE_W - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((k, idx) => {
    const x = MARGIN_X + idx * (cardW + gap);
    doc.setFillColor(...BG_SOFT);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.rect(x, y, cardW, 12.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_500);
    doc.text(clean(k.label), x + cardW / 2, y + 4.3, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...k.color);
    doc.text(clean(k.value), x + cardW / 2, y + 10, { align: 'center' });
  });
  y += 15.5;

  // 15-point checklist table
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: 31, bottom: 16 },
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontSize: 6.7, fontStyle: 'bold', cellPadding: 1.6 },
    styles: { fontSize: 6.5, cellPadding: 1.55, textColor: SLATE_900, lineColor: BORDER, lineWidth: 0.2, valign: 'top' },
    alternateRowStyles: { fillColor: BG_SOFT },
    head: [['Cod.', 'Categoria / Punto de verificacion', 'Norma / Ref.', 'Medicion / Registro', 'Estado', 'Observaciones']],
    body: checklist.map((row) => {
      const pal = statusColorsChecklist(row.status);
      return [
        { content: clean(row.code), styles: { fontStyle: 'bold', cellWidth: 13.5 } },
        { content: clean(`[${row.category}]\n${row.item}\nCriterio: ${row.criteria}`), styles: { cellWidth: 62 } },
        { content: clean(row.standardRef), styles: { cellWidth: 24, textColor: SLATE_700 } },
        { content: clean(row.measurement), styles: { cellWidth: 28, fontStyle: 'bold' } },
        {
          content: clean(row.status),
          styles: { cellWidth: 20.5, fillColor: pal.fill, textColor: pal.text, fontStyle: 'bold', halign: 'center' },
        },
        { content: clean(row.notes), styles: { cellWidth: 43.9, textColor: SLATE_700 } },
      ];
    }),
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        renderHeader();
      }
    },
  });

  y = getLastY(doc, y + 120) + 5;
  drawSignatureGrid(doc, y, minuta.signatures, renderHeader);
  drawFooters(doc, docCode, 'Checklist de Entrega Tanque T-23-07');
  return doc;
}

export function exportChecklistCierreT2307Pdf(state: CierreT2307State): void {
  const doc = buildChecklistCierreT2307PdfDoc(state);
  doc.save(`CHECKLIST_ENTREGA_T23-07_${state.minuta.dateYmd}.pdf`);
}

// ============================================================================
// 3. INFORME TECNICO AJUSTE DRENAJE DE FONDO D=6"
// ============================================================================
function drawVectorDrainSchematic(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  m: HydraulicComparisonMetrics
): void {
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'FD');

  const midX = x + w / 2;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(midX, y + 3, midX, y + h - 3);

  const floorY = y + h - 14;
  const sumpTopY = y + 17;
  const pxPerIn = 2.9;
  const clampIn = (v: number) => Math.max(0.8, Math.min(9.0, v));
  const beforeBottom = floorY - clampIn(m.beforeIn) * pxPerIn;
  const afterBottom = floorY - clampIn(m.afterIn) * pxPerIn;
  const pipeW = 16;

  // Left: ANTES
  const lCx = x + w * 0.23;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(146, 64, 14);
  doc.text('CONDICION INICIAL (ANTES)', x + 5, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.3);
  doc.setTextColor(...SLATE_700);
  doc.text(clean(`h0 = ${formatNumVe(m.hdBefore, 2)}*D | Cortina restringida`), x + 5, y + 10.5);

  // Sump cavity left
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.rect(lCx - 25, sumpTopY, 50, floorY - sumpTopY, 'FD');
  doc.setFillColor(254, 243, 199);
  doc.rect(lCx - 24.6, floorY - 3, 49.2, 2.8, 'F');
  doc.setFillColor(203, 213, 225);
  doc.rect(lCx - 28, floorY, 56, 3, 'FD');

  // Pipe left
  doc.setFillColor(203, 213, 225);
  doc.setDrawColor(51, 65, 85);
  doc.rect(lCx - pipeW / 2, sumpTopY - 3, pipeW, beforeBottom - (sumpTopY - 3), 'FD');
  if (beforeBottom > afterBottom + 1) {
    doc.setFillColor(253, 230, 138);
    doc.setDrawColor(180, 83, 9);
    doc.setLineWidth(0.3);
    doc.rect(lCx - pipeW / 2, afterBottom, pipeW, beforeBottom - afterBottom, 'FD');
    doc.setDrawColor(220, 38, 38);
    doc.line(lCx - pipeW / 2 - 4, afterBottom, lCx + pipeW / 2 + 4, afterBottom);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(120, 53, 15);
    doc.text(clean(`Corte ${formatNumVe(m.cutIn, 2)}"`), lCx, (afterBottom + beforeBottom) / 2 + 1.5, { align: 'center' });
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...NAVY);
  doc.text(clean(`D=${formatNumVe(m.pipeNominalIn, 0)}"`), lCx, sumpTopY + 5, { align: 'center' });

  // Dimension arrow left
  const dimLx = lCx + pipeW / 2 + 7;
  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.35);
  doc.line(lCx + pipeW / 2 + 1, beforeBottom, dimLx + 2, beforeBottom);
  doc.line(dimLx, beforeBottom, dimLx, floorY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(146, 64, 14);
  doc.text(clean(`~${formatNumVe(m.beforeIn, 2)}"`), dimLx + 2.5, (beforeBottom + floorY) / 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.text(clean(`(${formatNumVe(m.beforeMm, 1)} mm)`), dimLx + 2.5, (beforeBottom + floorY) / 2 + 3.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...SLATE_900);
  doc.text(
    clean(`A cortina = ${formatNumVe(m.areaRatioBefore, 2)}x A tubo (${formatNumVe(m.curtainBeforeCm2, 1)} cm2)`),
    x + w * 0.25,
    y + h - 6.8,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(146, 64, 14);
  doc.text(
    clean(`v radial = ${formatNumVe(m.velFactorBefore * 100, 0)}% de v tubo`),
    x + w * 0.25,
    y + h - 3.2,
    { align: 'center' }
  );

  // Center arrow
  doc.setFillColor(...NAVY);
  doc.circle(midX, y + h / 2, 4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('>', midX, y + h / 2 + 2.4, { align: 'center' });

  // Right: DESPUES
  const rCx = midX + w * 0.23;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(6, 95, 70);
  doc.text('CONDICION FINAL (VERIFICADA)', midX + 5, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.3);
  doc.setTextColor(...SLATE_700);
  doc.text(clean(`h = ${formatNumVe(m.hdAfter, 2)}*D | Criterio hidraulico cumplido`), midX + 5, y + 10.5);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.rect(rCx - 25, sumpTopY, 50, floorY - sumpTopY, 'FD');
  doc.setFillColor(226, 232, 240);
  doc.rect(rCx - 24.6, floorY - 3, 49.2, 2.8, 'F');
  doc.setFillColor(220, 252, 231);
  doc.setDrawColor(16, 185, 129);
  doc.rect(rCx - pipeW / 2, afterBottom, pipeW, floorY - afterBottom, 'FD');
  doc.setFillColor(203, 213, 225);
  doc.setDrawColor(100, 116, 139);
  doc.rect(rCx - 28, floorY, 56, 3, 'FD');

  // Pipe right
  doc.setFillColor(203, 213, 225);
  doc.setDrawColor(6, 95, 70);
  doc.setLineWidth(0.45);
  doc.rect(rCx - pipeW / 2, sumpTopY - 3, pipeW, afterBottom - (sumpTopY - 3), 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...NAVY);
  doc.text(clean(`D=${formatNumVe(m.pipeNominalIn, 0)}"`), rCx, sumpTopY + 5, { align: 'center' });

  doc.setFontSize(5.7);
  doc.setTextColor(6, 95, 70);
  doc.text('Cortina', rCx, (afterBottom + floorY) / 2 + 1, { align: 'center' });

  // Dimension arrow right
  const dimRx = rCx + pipeW / 2 + 7;
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.4);
  doc.line(rCx + pipeW / 2 + 1, afterBottom, dimRx + 2, afterBottom);
  doc.line(dimRx, afterBottom, dimRx, floorY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(6, 95, 70);
  doc.text(clean(`${formatNumVe(m.afterIn, 2)}"`), dimRx + 2.5, (afterBottom + floorY) / 2 - 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.9);
  doc.text(clean(`(${formatNumVe(m.afterMm, 1)} mm)`), dimRx + 2.5, (afterBottom + floorY) / 2 + 2.4);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...NAVY);
  doc.text(clean(`h=${formatNumVe(m.hdAfter, 2)}*D`), dimRx + 2.5, (afterBottom + floorY) / 2 + 5.6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...SLATE_900);
  doc.text(
    clean(`A cortina = ${formatNumVe(m.areaRatioAfter, 2)}x A tubo (${formatNumVe(m.curtainAfterCm2, 1)} cm2)`),
    midX + w * 0.25,
    y + h - 6.8,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(6, 95, 70);
  doc.text(
    clean(`v radial = ${formatNumVe(m.velFactorAfter * 100, 0)}% de v tubo | +${formatNumVe(m.areaGainPct, 0)}% area`),
    midX + w * 0.25,
    y + h - 3.2,
    { align: 'center' }
  );
}

export function buildInformeDrenajeT2307PdfDoc(
  state: CierreT2307State,
  photoMap: Record<string, LoadedPdfPhoto> = {}
): jsPDF {
  const { drainReport } = state;
  const metrics = computeHydraulicMetrics(
    drainReport.pipeNominalIn,
    drainReport.beforeIn,
    drainReport.afterIn
  );
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const renderHeader = () =>
    drawInstitutionalHeader(
      doc,
      'INFORME TECNICO - AJUSTE DRENAJE DE FONDO D=6"',
      'Tanque T-23-07 | Justificacion hidraulica (h = 1*D) y llamado normativo API 650 / API 653 / ASME B31.3',
      drainReport.documentCode,
      drainReport.revision,
      drainReport.dateYmd
    );

  let y = renderHeader();

  // Identification strip
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    styles: { fontSize: 7.1, cellPadding: 1.7, textColor: SLATE_900, lineColor: BORDER, lineWidth: 0.2 },
    body: [
      [
        { content: 'Activo:', styles: { fontStyle: 'bold', fillColor: BG_MUTED, textColor: NAVY, cellWidth: 22 } },
        { content: 'Tanque T-23-07 (Gasolina | Techo Flotante)', styles: { cellWidth: 74 } },
        { content: 'Tuberia:', styles: { fontStyle: 'bold', fillColor: BG_MUTED, textColor: NAVY, cellWidth: 22 } },
        { content: clean(`D=${formatNumVe(drainReport.pipeNominalIn, 0)}" NPS Sch 40`) },
      ],
      [
        { content: 'Material:', styles: { fontStyle: 'bold', fillColor: BG_MUTED, textColor: NAVY } },
        { content: clean(drainReport.pipeMaterial) },
        { content: 'OD / ID / t:', styles: { fontStyle: 'bold', fillColor: BG_MUTED, textColor: NAVY } },
        {
          content: clean(
            `${formatNumVe(drainReport.pipeOdMm, 2)} / ${formatNumVe(drainReport.pipeIdMm, 2)} / ${formatNumVe(drainReport.pipeWallMm, 2)} mm`
          ),
        },
      ],
      [
        { content: 'Altura antes:', styles: { fontStyle: 'bold', fillColor: BG_MUTED, textColor: NAVY } },
        { content: clean(`~${formatNumVe(metrics.beforeIn, 2)}" (${formatNumVe(metrics.beforeMm, 1)} mm)`) },
        { content: 'Altura final:', styles: { fontStyle: 'bold', fillColor: [236, 253, 245], textColor: [6, 95, 70] } },
        {
          content: clean(`${formatNumVe(metrics.afterIn, 2)}" (${formatNumVe(metrics.afterMm, 1)} mm) | h=${formatNumVe(metrics.hdAfter, 2)}*D`),
          styles: { fontStyle: 'bold', textColor: [6, 95, 70] },
        },
      ],
    ],
  });
  y = getLastY(doc, y + 18) + 4;

  // Executive summary
  y = drawSectionHeading(doc, y, '1. RESUMEN EJECUTIVO');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.35);
  doc.setTextColor(...SLATE_900);
  const sumLines = doc.splitTextToSize(clean(drainReport.executiveSummary), USABLE_W - 2) as string[];
  doc.text(sumLines, MARGIN_X + 1, y + 2.5);
  y += sumLines.length * 3.45 + 4;

  // Vector comparative schematic
  y = drawSectionHeading(doc, y, '2. ESQUEMA COMPARATIVO EN SUMIDERO (ANTES VS. DESPUES)');
  drawVectorDrainSchematic(doc, MARGIN_X, y, USABLE_W, 64, metrics);
  y += 68;

  // Hydraulic justification table
  y = ensureSpace(doc, y, 42, renderHeader);
  y = drawSectionHeading(doc, y, '3. JUSTIFICACION HIDRAULICA (BASE NOMINAL D = 6,00" / 152,4 mm)');
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontSize: 6.9, fontStyle: 'bold', cellPadding: 1.6 },
    styles: { fontSize: 6.9, cellPadding: 1.6, textColor: SLATE_900, lineColor: BORDER, lineWidth: 0.2 },
    head: [['Condicion', 'Holgura h', 'Relacion h/D', 'Area cortina (pi*D*h)', 'A cortina / A tubo', 'v radial / v tubo']],
    body: [
      [
        'Seccion transversal tubo',
        clean(`D = ${formatNumVe(metrics.pipeNominalIn, 2)}"`),
        '-',
        clean(`${formatNumVe(metrics.pipeAreaIn2, 2)} in2 (${formatNumVe(metrics.pipeAreaCm2, 1)} cm2)`),
        '1,00x (ref.)',
        '100%',
      ],
      [
        'Minimo geometrico (D/4)',
        clean(`${formatNumVe(metrics.minEqualAreaIn, 2)}" (${formatNumVe(metrics.minEqualAreaMm, 1)} mm)`),
        '0,25*D',
        clean(`${formatNumVe(metrics.pipeAreaIn2, 2)} in2 (${formatNumVe(metrics.pipeAreaCm2, 1)} cm2)`),
        '1,00x',
        '100%',
      ],
      [
        { content: 'Condicion inicial (antes)', styles: { fillColor: [254, 243, 199], fontStyle: 'bold' } },
        { content: clean(`~${formatNumVe(metrics.beforeIn, 2)}" (${formatNumVe(metrics.beforeMm, 1)} mm)`), styles: { fillColor: [254, 243, 199] } },
        { content: clean(`${formatNumVe(metrics.hdBefore, 2)}*D`), styles: { fillColor: [254, 243, 199] } },
        { content: clean(`${formatNumVe(metrics.curtainBeforeIn2, 2)} in2 (${formatNumVe(metrics.curtainBeforeCm2, 1)} cm2)`), styles: { fillColor: [254, 243, 199] } },
        { content: clean(`${formatNumVe(metrics.areaRatioBefore, 2)}x`), styles: { fillColor: [254, 243, 199], fontStyle: 'bold' } },
        { content: clean(`${formatNumVe(metrics.velFactorBefore * 100, 0)}%`), styles: { fillColor: [254, 243, 199] } },
      ],
      [
        { content: 'Condicion final (verificada)', styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
        { content: clean(`${formatNumVe(metrics.afterIn, 2)}" (${formatNumVe(metrics.afterMm, 1)} mm)`), styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
        { content: clean(`${formatNumVe(metrics.hdAfter, 2)}*D`), styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
        { content: clean(`${formatNumVe(metrics.curtainAfterIn2, 2)} in2 (${formatNumVe(metrics.curtainAfterCm2, 1)} cm2)`), styles: { fillColor: [236, 253, 245], textColor: [6, 95, 70] } },
        { content: clean(`${formatNumVe(metrics.areaRatioAfter, 2)}x`), styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
        { content: clean(`${formatNumVe(metrics.velFactorAfter * 100, 0)}%`), styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
      ],
    ],
  });
  y = getLastY(doc, y + 32) + 4;

  // Normative callouts (page 2 cleanly if needed)
  y = ensureSpace(doc, y, 52, renderHeader);
  y = drawSectionHeading(doc, y, '4. MARCO Y LLAMADOS NORMATIVOS');
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: 31, bottom: 16 },
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontSize: 6.9, fontStyle: 'bold', cellPadding: 1.6 },
    styles: { fontSize: 6.8, cellPadding: 1.7, textColor: SLATE_900, lineColor: BORDER, lineWidth: 0.2, valign: 'top' },
    alternateRowStyles: { fillColor: BG_SOFT },
    head: [['Norma', 'Clausula / Seccion', 'Aplicacion directa en el T-23-07']],
    body: NORMATIVE_CALLOUTS.map((n) => [
      { content: clean(n.standard), styles: { fontStyle: 'bold', cellWidth: 28, textColor: NAVY } },
      { content: clean(`${n.clause}\n${n.scope}`), styles: { cellWidth: 46, textColor: SLATE_700 } },
      { content: clean(n.application) },
    ]),
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        renderHeader();
      }
    },
  });
  y = getLastY(doc, y + 40) + 4;

  // Execution steps & considerations
  y = ensureSpace(doc, y, 42, renderHeader);
  y = drawSectionHeading(doc, y, '5. SECUENCIA DE EJECUCION EN CAMPO');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...SLATE_900);
  drainReport.executionSteps.forEach((step, idx) => {
    const lines = doc.splitTextToSize(clean(`${idx + 1}. ${step}`), USABLE_W - 4) as string[];
    y = ensureSpace(doc, y, lines.length * 3.4 + 1.4, renderHeader);
    doc.text(lines, MARGIN_X + 2, y + 2.5);
    y += lines.length * 3.35 + 1.2;
  });
  y += 3;

  y = ensureSpace(doc, y, 36, renderHeader);
  y = drawSectionHeading(doc, y, '6. CONSIDERACIONES TECNICAS Y OPERATIVAS');
  drainReport.considerations.forEach((note) => {
    const lines = doc.splitTextToSize(clean(`- ${note}`), USABLE_W - 4) as string[];
    y = ensureSpace(doc, y, lines.length * 3.4 + 1.4, renderHeader);
    doc.text(lines, MARGIN_X + 2, y + 2.5);
    y += lines.length * 3.35 + 1.2;
  });
  y += 3;

  // Conclusions box
  const concLines = doc.splitTextToSize(clean(drainReport.conclusions), USABLE_W - 6) as string[];
  const concH = Math.max(14, concLines.length * 3.45 + 7);
  y = ensureSpace(doc, y, concH + 6, renderHeader);
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.setLineWidth(0.3);
  doc.rect(MARGIN_X, y, USABLE_W, concH, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(6, 95, 70);
  doc.text('7. CONCLUSION TECNICA', MARGIN_X + 3, y + 4.3);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...SLATE_900);
  doc.text(concLines, MARGIN_X + 3, y + 8.1);
  y += concH + 5;

  // Embedded photo evidence page (6 key photos)
  const keyPhotos = CIERRE_PHOTO_GALLERY.filter((p) =>
    ['ph-04', 'ph-05', 'ph-12', 'ph-13', 'ph-14', 'ph-17'].includes(p.id)
  );
  const loadedCount = keyPhotos.filter((p) => Boolean(photoMap[p.id])).length;
  if (loadedCount > 0) {
    doc.addPage();
    y = renderHeader();
    y = drawSectionHeading(doc, y, '8. REGISTRO FOTOGRAFICO DE CAMPO (ANTES, CORTE Y VERIFICACION FINAL)');
    const cols = 3;
    const gapX = 3.5;
    const gapY = 4.5;
    const cellW = (USABLE_W - gapX * (cols - 1)) / cols;
    const imgH = 56;
    const cellH = imgH + 17;

    keyPhotos.forEach((ph, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = MARGIN_X + col * (cellW + gapX);
      const cy = y + row * (cellH + gapY);

      doc.setFillColor(...BG_SOFT);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.25);
      doc.rect(cx, cy, cellW, cellH, 'FD');

      const loaded = photoMap[ph.id];
      if (loaded) {
        const ratio = loaded.width / Math.max(1, loaded.height);
        const boxRatio = (cellW - 2) / (imgH - 2);
        let drawW = cellW - 2;
        let drawH = imgH - 2;
        if (ratio > boxRatio) {
          drawH = drawW / ratio;
        } else {
          drawW = drawH * ratio;
        }
        const ix = cx + (cellW - drawW) / 2;
        const iy = cy + (imgH - drawH) / 2;
        doc.addImage(loaded.dataUrl, 'JPEG', ix, iy, drawW, drawH);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...NAVY);
      doc.text(clean(`${ph.code} | ${ph.stage}`), cx + 2, cy + imgH + 3.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.1);
      doc.setTextColor(...SLATE_700);
      const capLines = doc.splitTextToSize(clean(ph.title), cellW - 4) as string[];
      doc.text(capLines.slice(0, 2), cx + 2, cy + imgH + 7.2);
    });
    y += Math.ceil(keyPhotos.length / cols) * (cellH + gapY) + 4;
  }

  y = drawStudSpecDrawingsSection(
    doc,
    y,
    '9. PLANOS DE ESPECIFICACION TECNICA DE TORNILLERIA (B7/2H)',
    photoMap,
    renderHeader
  );

  drawSignatureGrid(doc, y, state.minuta.signatures, renderHeader);
  drawFooters(doc, drainReport.documentCode, 'Informe Tecnico Ajuste Drenaje de Fondo T-23-07');
  return doc;
}

export async function exportInformeDrenajeT2307Pdf(state: CierreT2307State): Promise<void> {
  const keyPhotos = CIERRE_PHOTO_GALLERY.filter((p) =>
    ['ph-04', 'ph-05', 'ph-12', 'ph-13', 'ph-14', 'ph-17'].includes(p.id)
  );
  const photoMap: Record<string, LoadedPdfPhoto> = {};
  await Promise.all([
    ...keyPhotos.map(async (ph) => {
      const loaded = await loadResizedJpegDataUrl(ph.imageUrl, 640, 0.8);
      if (loaded) {
        photoMap[ph.id] = loaded;
      }
    }),
    ...CIERRE_STUD_SPEC_DRAWINGS.map(async (dr) => {
      const loaded = await loadResizedJpegDataUrl(dr.imageUrl, 960, 0.85);
      if (loaded) {
        photoMap[dr.id] = loaded;
      }
    }),
  ]);
  const doc = buildInformeDrenajeT2307PdfDoc(state, photoMap);
  doc.save(`INFORME_DRENAJE_FONDO_T23-07_${state.drainReport.dateYmd}.pdf`);
}
