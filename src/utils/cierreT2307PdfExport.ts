import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import {
  API653_CONCLUSION_SUMMARY,
  CHECKLIST_API653_FOUNDATION,
  CHECKLIST_PHOTO_GROUPS,
  CHECKLIST_VERIFIED_PHOTOS,
  CIERRE_INTERIOR_CLOSURE_PHOTOS,
  CIERRE_PHOTO_GALLERY,
  CIERRE_STUD_SPEC_DRAWINGS,
  ChecklistFieldPhoto,
  ChecklistStatus,
  CierreT2307State,
  CommitmentStatus,
  DrainPhotoEvidence,
  HydraulicComparisonMetrics,
  MinutaSignatureSlot,
  NORMATIVE_CALLOUTS,
  T2307_ASSET_SUMMARY,
  T2307_CONFORMITY_DECLARATION,
  checklistUploadedToFieldPhoto,
  computeHydraulicMetrics,
  createDefaultConformitySignature,
  formatDateLongEs,
  formatDateLongEsWithWeekday,
  formatNumVe,
  formatSignatureTimestamp,
} from '../data/cierreT2307Data';
import {
  ControlledSignatureSlot,
  cleanControlledMultiline,
  cleanControlledText,
  computeControlledHeaderGeometry,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { LoadedPdfPhoto, loadResizedJpegDataUrl } from './t2307RetorquePdfExport';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY?: number };
};

const PAGE_W = 215.9; // Letter Portrait mm
const PAGE_H = 279.4;
const MARGIN_X = 14;
const USABLE_W = PAGE_W - MARGIN_X * 2;

const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_800: [number, number, number] = [30, 41, 59];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const BORDER: [number, number, number] = [203, 213, 225];
const BG_SOFT: [number, number, number] = [248, 250, 252];
const BG_MUTED: [number, number, number] = [241, 245, 249];
const HEAD_PRIMARY: [number, number, number] = [30, 30, 30];
const HEAD_SECONDARY: [number, number, number] = [15, 55, 95];

const DRAIN_KEY_PHOTO_IDS = ['ph-04', 'ph-05', 'ph-12', 'ph-13', 'ph-14', 'ph-17'];

function getLastY(doc: jsPDF, fallback: number): number {
  const withTable = doc as JsPdfWithAutoTable;
  return typeof withTable.lastAutoTable?.finalY === 'number'
    ? withTable.lastAutoTable.finalY
    : fallback;
}

function ensureSpace(doc: jsPDF, currentY: number, needed: number, onNewPage: () => number): number {
  if (currentY + needed <= PAGE_H - 16) return currentY;
  doc.addPage();
  return onNewPage();
}

function estimateCalloutHeight(doc: jsPDF, usableW: number, lead: string, body: string): number {
  const cleanLead = cleanControlledText(lead);
  const leadWithSpace = cleanLead ? `${cleanLead} ` : '';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  const lines = doc.splitTextToSize(cleanControlledText(`${leadWithSpace}${body}`), usableW - 7) as string[];
  return Math.max(13, lines.length * 3.85 + 5.0);
}

function drawExecutiveSynthesis(
  doc: jsPDF,
  startY: number,
  marginX: number,
  usableW: number,
  text: string,
  onNewPage: () => number
): number {
  const trimmed = text.trim();
  if (!trimmed) return startY;
  const synPrefix = 'Síntesis Ejecutiva: ';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.15);
  const synLines = doc.splitTextToSize(cleanControlledText(`${synPrefix}${trimmed}`), usableW) as string[];
  let y = ensureSpace(doc, startY, synLines.length * 3.8 + 3, onNewPage);
  synLines.forEach((line, idx) => {
    if (idx === 0 && line.startsWith(synPrefix)) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...SLATE_900);
      doc.text(synPrefix, marginX, y);
      const pw = doc.getTextWidth(synPrefix);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE_800);
      doc.text(line.slice(synPrefix.length), marginX + pw, y);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE_800);
      doc.text(line, marginX, y);
    }
    y += 3.8;
  });
  return y + 2.2;
}

interface KpiStripCard {
  value: string;
  title: string;
  subtitle?: string;
  valueColor: [number, number, number];
}

function drawContiguousKpiStrip(
  doc: jsPDF,
  y: number,
  marginX: number,
  usableW: number,
  cards: KpiStripCard[],
  cardH = 20.5
): number {
  const cols = Math.max(1, cards.length);
  const cardW = usableW / cols;
  const compact = !cards.some((c) => Boolean(c.subtitle));

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);

  cards.forEach((card, i) => {
    const cx = marginX + i * cardW;
    const centerX = cx + cardW / 2;
    doc.setFillColor(...BG_SOFT);
    doc.rect(cx, y, cardW, cardH, 'FD');

    if (compact) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...SLATE_500);
      doc.text(cleanControlledText(card.title), centerX, y + 4.8, { align: 'center', maxWidth: cardW - 3 });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.0);
      doc.setTextColor(...card.valueColor);
      doc.text(cleanControlledText(card.value), centerX, y + 10.6, { align: 'center', maxWidth: cardW - 3 });
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(...card.valueColor);
      doc.text(cleanControlledText(card.value), centerX, y + 6.9, { align: 'center', maxWidth: cardW - 4 });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(...SLATE_800);
      doc.text(cleanControlledText(card.title), centerX, y + 12.0, { align: 'center', maxWidth: cardW - 4 });

      if (card.subtitle) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.35);
        doc.setTextColor(...SLATE_500);
        doc.text(cleanControlledText(card.subtitle), centerX, y + 16.2, { align: 'center', maxWidth: cardW - 4 });
      }
    }
  });

  return y + cardH;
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
  onNewPage: () => number
): number {
  const drawings = CIERRE_STUD_SPEC_DRAWINGS;
  const loadedAny = drawings.some((d) => Boolean(photoMap[d.id]));
  if (!loadedAny) return startY;

  const cols = 2;
  const cellW = USABLE_W / cols;
  const imgH = 60;
  const cellH = imgH + 20.5;
  const needed = 10 + cellH + 5;

  let y = ensureSpace(doc, startY, needed, onNewPage);
  y = drawControlledSectionHeading(doc, y, headingLabel, MARGIN_X, USABLE_W);

  drawings.forEach((dr, idx) => {
    const cx = MARGIN_X + idx * cellW;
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
    doc.setTextColor(...SLATE_900);
    doc.text(cleanControlledText(`${dr.code} · ${dr.title}`), cx + 2.2, y + imgH + 4.0, {
      maxWidth: cellW - 4.4,
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.75);
    doc.setTextColor(...SLATE_700);
    const capLines = doc.splitTextToSize(cleanControlledText(dr.caption), cellW - 4.4) as string[];
    doc.text(capLines.slice(0, 4), cx + 2.2, y + imgH + 7.5);
  });

  return y + cellH + 5;
}

function drawFieldPhotoGridSection(
  doc: jsPDF,
  startY: number,
  headingLabel: string,
  photos: DrainPhotoEvidence[],
  photoMap: Record<string, LoadedPdfPhoto>,
  onNewPage: () => number,
  imgH = 48
): number {
  const loadedAny = photos.some((p) => Boolean(photoMap[p.id]));
  if (!loadedAny || photos.length === 0) return startY;

  const cols = 3;
  const gapX = 3.5;
  const gapY = 3.5;
  const cellW = (USABLE_W - gapX * (cols - 1)) / cols;
  const captionH = 14.5;
  const cellH = imgH + captionH;

  let y = ensureSpace(doc, startY, 10 + cellH + 4, onNewPage);
  y = drawControlledSectionHeading(doc, y, headingLabel, MARGIN_X, USABLE_W);

  for (let i = 0; i < photos.length; i += cols) {
    const rowPhotos = photos.slice(i, i + cols);
    if (i > 0) {
      y = ensureSpace(doc, y + gapY, cellH + 3, onNewPage);
    }

    rowPhotos.forEach((ph, col) => {
      const cx = MARGIN_X + col * (cellW + gapX);
      const cy = y;

      doc.setFillColor(15, 23, 42);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.25);
      doc.rect(cx, cy, cellW, cellH, 'FD');

      const loaded = photoMap[ph.id];
      if (loaded && loaded.dataUrl && loaded.width > 0 && loaded.height > 0) {
        const boxW = cellW - 1.6;
        const boxH = imgH - 1.6;
        const ratio = loaded.width / loaded.height;
        let drawW = boxW;
        let drawH = boxH;
        if (ratio > boxW / boxH) {
          drawH = boxW / ratio;
        } else {
          drawW = boxH * ratio;
        }
        const ix = cx + (cellW - drawW) / 2;
        const iy = cy + 0.8 + (boxH - drawH) / 2;
        doc.addImage(loaded.dataUrl, 'JPEG', ix, iy, drawW, drawH);
      }

      doc.setFillColor(...BG_SOFT);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.2);
      doc.rect(cx + 0.1, cy + imgH, cellW - 0.2, captionH - 0.1, 'F');
      doc.line(cx, cy + imgH, cx + cellW, cy + imgH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...SLATE_900);
      doc.text(cleanControlledText(`${ph.code} · ${ph.stage}`), cx + 2, cy + imgH + 3.8, {
        maxWidth: cellW - 4,
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.9);
      doc.setTextColor(...SLATE_700);
      const capLines = doc.splitTextToSize(cleanControlledText(ph.title), cellW - 4) as string[];
      doc.text(capLines.slice(0, 3), cx + 2, cy + imgH + 7.4);
    });

    y += cellH;
  }

  return y + 5.5;
}

function drawChecklistSubheading(
  doc: jsPDF,
  y: number,
  label: string,
  metaRight: string
): number {
  doc.setFillColor(...BG_MUTED);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.rect(MARGIN_X, y, USABLE_W, 6.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_900);
  doc.text(cleanControlledText(label), MARGIN_X + 2.6, y + 4.2);

  if (metaRight) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...SLATE_500);
    doc.text(cleanControlledText(metaRight), MARGIN_X + USABLE_W - 2.6, y + 4.1, {
      align: 'right',
    });
  }
  return y + 7.6;
}

function drawPendingEvidenceBox(
  doc: jsPDF,
  startY: number,
  title: string,
  note: string,
  onNewPage: () => number,
  minH = 17
): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  const noteLines = doc.splitTextToSize(cleanControlledText(note), USABLE_W - 10) as string[];
  const boxH = Math.max(minH, 9.2 + noteLines.length * 3.3);
  const y = ensureSpace(doc, startY, boxH + 3, onNewPage);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([1.6, 1.2], 0);
  doc.rect(MARGIN_X, y, USABLE_W, boxH, 'FD');
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(71, 85, 105);
  doc.text(cleanControlledText(title), MARGIN_X + 4, y + 5.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(100, 116, 139);
  doc.text(noteLines, MARGIN_X + 4, y + 9.2);

  return y + boxH + 3.5;
}

function drawChecklistFieldPhotoCards(
  doc: jsPDF,
  startY: number,
  photos: ChecklistFieldPhoto[],
  photoMap: Record<string, LoadedPdfPhoto>,
  onNewPage: () => number,
  imgH = 44
): number {
  if (photos.length === 0) return startY;

  const cols = 3;
  const gapX = 3.5;
  const gapY = 3.2;
  const cellW = (USABLE_W - gapX * (cols - 1)) / cols;
  const captionH = 14.2;
  const cellH = imgH + captionH;

  let y = startY;
  for (let i = 0; i < photos.length; i += cols) {
    const rowPhotos = photos.slice(i, i + cols);
    if (i > 0) {
      y += gapY;
    }
    y = ensureSpace(doc, y, cellH + 2.5, onNewPage);

    rowPhotos.forEach((ph, col) => {
      const cx = MARGIN_X + col * (cellW + gapX);
      const cy = y;

      doc.setFillColor(15, 23, 42);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.25);
      doc.rect(cx, cy, cellW, cellH, 'FD');

      const loaded = photoMap[ph.id];
      if (loaded && loaded.dataUrl && loaded.width > 0 && loaded.height > 0) {
        const boxW = cellW - 1.6;
        const boxH = imgH - 1.6;
        const ratio = loaded.width / loaded.height;
        let drawW = boxW;
        let drawH = boxH;
        if (ratio > boxW / boxH) {
          drawH = boxW / ratio;
        } else {
          drawW = boxH * ratio;
        }
        const ix = cx + (cellW - drawW) / 2;
        const iy = cy + 0.8 + (boxH - drawH) / 2;
        const imgFmt = loaded.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(loaded.dataUrl, imgFmt, ix, iy, drawW, drawH);
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(203, 213, 225);
        doc.text(cleanControlledText(ph.code), cx + cellW / 2, cy + imgH / 2, {
          align: 'center',
        });
      }

      doc.setFillColor(...BG_SOFT);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.2);
      doc.rect(cx + 0.1, cy + imgH, cellW - 0.2, captionH - 0.1, 'F');
      doc.line(cx, cy + imgH, cx + cellW, cy + imgH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...SLATE_900);
      doc.text(cleanControlledText(`${ph.code} · ${ph.dateLabel}`), cx + 2, cy + imgH + 3.8, {
        maxWidth: cellW - 4,
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.85);
      doc.setTextColor(...SLATE_700);
      const capLines = doc.splitTextToSize(cleanControlledText(ph.title), cellW - 4) as string[];
      doc.text(capLines.slice(0, 3), cx + 2, cy + imgH + 7.2);
    });

    y += cellH;
  }

  return y + 3.5;
}

function mapSignatureSlotsForPdf(
  slots: CierreT2307State['minuta']['signatures']
): ControlledSignatureSlot[] {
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

function drawConformitySignatureBlockPdf(
  doc: jsPDF,
  startY: number,
  slot: MinutaSignatureSlot,
  onNewPage: () => number
): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  const declLines = doc.splitTextToSize(
    cleanControlledText(`Declaración de Conformidad: ${T2307_CONFORMITY_DECLARATION}`),
    USABLE_W - 8
  ) as string[];
  const boxH = Math.max(32, 9 + declLines.length * 3.3 + 18.5);
  const y = ensureSpace(doc, startY, boxH + 2, onNewPage);

  // Outer box with navy left accent matching UI
  doc.setFillColor(...BG_SOFT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.28);
  doc.rect(MARGIN_X, y, USABLE_W, boxH, 'FD');

  doc.setFillColor(...HEAD_SECONDARY);
  doc.rect(MARGIN_X, y, 1.4, boxH, 'F');

  // Header row
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(...HEAD_SECONDARY);
  doc.text('FIRMA DE CONFORMIDAD', MARGIN_X + 4, y + 4.8);

  const hasSig = Boolean(slot.signature?.dataUrl);
  if (hasSig) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(4, 120, 87);
    doc.text('FIRMADO CONFORME', MARGIN_X + USABLE_W - 4, y + 4.8, { align: 'right' });
  }

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.2);
  doc.line(MARGIN_X + 3.5, y + 6.4, MARGIN_X + USABLE_W - 3.5, y + 6.4);

  // Conformity declaration paragraph
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(...SLATE_800);
  doc.text(declLines, MARGIN_X + 4, y + 10.1);

  const lowerTopY = y + 10.1 + declLines.length * 3.3 + 1.5;
  const splitX = MARGIN_X + USABLE_W * 0.6;

  // Left: signer details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.0);
  doc.setTextColor(...SLATE_500);
  doc.text('REPRESENTANTE QUE RECIBE / APRUEBA CONFORME', MARGIN_X + 4, lowerTopY + 2.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...SLATE_900);
  doc.text(cleanControlledText(slot.name), MARGIN_X + 4, lowerTopY + 6.6, {
    maxWidth: splitX - MARGIN_X - 8,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...SLATE_700);
  doc.text(cleanControlledText(`${slot.role} · ${slot.organization}`), MARGIN_X + 4, lowerTopY + 10.2, {
    maxWidth: splitX - MARGIN_X - 8,
  });

  if (hasSig && slot.signature?.signedAt) {
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.0);
    doc.setTextColor(71, 85, 105);
    doc.text(
      cleanControlledText(`Fecha y hora: ${formatSignatureTimestamp(slot.signature.signedAt)}`),
      MARGIN_X + 4,
      lowerTopY + 13.8
    );
  }

  // Right: white signature pad frame
  const padX = splitX + 2;
  const padW = MARGIN_X + USABLE_W - 4 - padX;
  const padH = 16.0;
  const padY = y + boxH - padH - 2.6;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.22);
  doc.rect(padX, padY, padW, padH, 'FD');

  const sigLineY = padY + 11.4;
  if (hasSig && slot.signature?.dataUrl && slot.signature.width && slot.signature.height) {
    try {
      const availW = padW - 6;
      const availH = 9.4;
      const ratio = slot.signature.width / Math.max(1, slot.signature.height);
      let drawW = availW;
      let drawH = availW / ratio;
      if (drawH > availH) {
        drawH = availH;
        drawW = availH * ratio;
      }
      const imgType = slot.signature.dataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(
        slot.signature.dataUrl,
        imgType,
        padX + (padW - drawW) / 2,
        sigLineY - drawH - 0.6,
        drawW,
        drawH
      );
    } catch {
      // Skip malformed signature cleanly
    }
  }

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.28);
  doc.line(padX + 5, sigLineY, padX + padW - 5, sigLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.9);
  doc.setTextColor(...SLATE_700);
  doc.text('RECIBIDO / APROBADO CONFORME', padX + padW / 2, sigLineY + 3.1, { align: 'center' });

  return y + boxH;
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
  const weekdayLongDate = formatDateLongEsWithWeekday(minuta.dateYmd);
  const longDate = formatDateLongEs(minuta.dateYmd);
  const headerOpts = {
    title: `MINUTA DE CIERRE Y ENTREGA - TANQUE ${T2307_ASSET_SUMMARY.tankCode}`,
    subtitle: `Activo: Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product}) | Fecha: ${weekdayLongDate}`,
    documentCode: minuta.documentCode,
    revision: minuta.revision,
    issueDateLabel: formatControlledDateSlash(minuta.issueDateYmd || minuta.dateYmd),
    marginX: MARGIN_X,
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
  y = drawControlledSectionHeading(doc, y, '1. DATOS GENERALES Y RESUMEN EJECUTIVO', MARGIN_X, USABLE_W);

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    styles: {
      fontSize: 7.7,
      cellPadding: 2.0,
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
      ['Empresa Ejecutora:', cleanControlledText(INSTITUTIONAL_META.empresa), 'Fecha de Cierre:', cleanControlledText(longDate)],
      ['Instalación / Área:', cleanControlledText(minuta.location), 'Ing. Residente:', cleanControlledText(minuta.residentEngineer)],
      [
        'Gerencia Operaciones:',
        cleanControlledText(minuta.operationsManager),
        'Planificación / SIHO:',
        cleanControlledText(minuta.planningSiho),
      ],
      [
        'Proceso / Área:',
        cleanControlledText(minuta.processArea),
        'Estado del Registro:',
        { content: cleanControlledText(minuta.documentStatus), styles: { fontStyle: 'bold', textColor: [6, 95, 70] } },
      ],
      ['Activo / Tanque:', cleanControlledText(minuta.tankCode), 'Referencia / Contrato:', cleanControlledText(minuta.contractRef)],
      ['Asunto:', { content: cleanControlledText(minuta.subject), colSpan: 3, styles: { fontStyle: 'bold' } }],
    ],
  });
  y = getLastY(doc, y + 36) + 4.5;

  y = drawExecutiveSynthesis(doc, y, MARGIN_X, USABLE_W, minuta.executiveSummary, ensureHeaderOnCurrentPage);

  // 3-Column KPI Highlight Strip matching official daily report
  const metrics = computeHydraulicMetrics(
    drainReport.pipeNominalIn,
    drainReport.beforeIn,
    drainReport.afterIn
  );
  const okCount = checklist.filter((i) => i.status === 'Conforme').length;
  const pendingCount = checklist.filter((i) => i.status === 'Pendiente').length;
  y = ensureSpace(doc, y, 26.5, ensureHeaderOnCurrentPage);
  y = drawContiguousKpiStrip(doc, y, MARGIN_X, USABLE_W, [
    {
      value: 'Cerrado',
      title: 'Tanque T-23-07 (2 Manholes)',
      subtitle: 'MH-1 (42 esp.) y MH-2 (22 esp.) · 0 incidentes',
      valueColor: [4, 120, 87],
    },
    {
      value: `${formatNumVe(metrics.afterIn, 2)}"`,
      title: `Drenaje de Fondo Ø 6" (${formatNumVe(metrics.afterMm, 1)} mm)`,
      subtitle: `Antes ${formatNumVe(metrics.beforeIn, 2)}" · h = ${formatNumVe(metrics.hdAfter, 2)}·D · Cortina ${formatNumVe(metrics.areaRatioAfter, 2)}× A tubo`,
      valueColor: [4, 120, 87],
    },
    {
      value: `${okCount} / ${checklist.length}`,
      title: 'Checklist de Entrega T23-07',
      subtitle: `${okCount} conformes · ${pendingCount} pendiente(s)`,
      valueColor: SLATE_900,
    },
  ]);
  y += 6;

  // 2. PARTICIPANTES Y REPRESENTACIÓN
  y = ensureSpace(doc, y, 30, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, '2. PARTICIPANTES Y REPRESENTACIÓN', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 7.8,
      fontStyle: 'bold',
      cellPadding: 2.1,
      valign: 'middle',
    },
    styles: {
      fontSize: 7.5,
      cellPadding: 1.9,
      minCellHeight: 13,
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
        const lineY = data.cell.y + data.cell.height - 2.6;
        const att = minuta.attendees[data.row.index];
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
            const ix = data.cell.x + (data.cell.width - drawW) / 2;
            const iy = lineY - drawH - 0.6;
            doc.addImage(att.signature.dataUrl, 'PNG', ix, iy, drawW, drawH);
          } catch {
            // Keep blank signature line cleanly on decode error
          }
        }
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.25);
        doc.line(data.cell.x + padX, lineY, data.cell.x + data.cell.width - padX, lineY);
      }
    },
    head: [
      [
        'Nombre',
        'Cargo / Rol',
        'Organización',
        { content: 'Firma', styles: { halign: 'center' } },
      ],
    ],
    body: minuta.attendees.map((att) => [
      cleanControlledText(att.name),
      cleanControlledText(att.role),
      cleanControlledText(att.organization),
      '',
    ]),
    columnStyles: {
      0: { cellWidth: 40, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 46 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 48, halign: 'center' },
    },
  });
  y = getLastY(doc, y + 25) + 6;

  // 3. AGENDA TRATADA
  y = ensureSpace(doc, y, 28, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, '3. AGENDA TRATADA', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_SECONDARY,
      textColor: [255, 255, 255],
      fontSize: 7.8,
      fontStyle: 'bold',
      cellPadding: 2.0,
      valign: 'middle',
    },
    styles: {
      fontSize: 7.4,
      cellPadding: 1.8,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.25,
      valign: 'middle',
    },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [[{ content: 'N°', styles: { halign: 'center' } }, 'Punto de Agenda']],
    body: minuta.agenda.map((point, idx) => [String(idx + 1).padStart(2, '0'), cleanControlledText(point)]),
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 'auto' },
    },
  });
  y = getLastY(doc, y + 25) + 6;

  // 4. DESARROLLO TÉCNICO DE LA JORNADA
  y = ensureSpace(doc, y, 32, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, '4. DESARROLLO TÉCNICO DE LA JORNADA', MARGIN_X, USABLE_W);
  minuta.sections.forEach((sec) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.45);
    const bodyLines = doc.splitTextToSize(cleanControlledText(sec.body), USABLE_W - 6) as string[];
    const barH = 5.6;
    const bodyH = Math.max(9, bodyLines.length * 3.55 + 4.0);
    y = ensureSpace(doc, y, barH + bodyH + 2.5, ensureHeaderOnCurrentPage);

    doc.setFillColor(...BG_MUTED);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN_X, y, USABLE_W, barH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.7);
    doc.setTextColor(...SLATE_900);
    doc.text(cleanControlledText(sec.title), MARGIN_X + 3, y + 3.9);

    doc.setFillColor(255, 255, 255);
    doc.rect(MARGIN_X, y + barH, USABLE_W, bodyH, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.45);
    doc.setTextColor(...SLATE_800);
    doc.text(bodyLines, MARGIN_X + 3, y + barH + 4.1);
    y += barH + bodyH + 2.2;
  });
  y += 3.5;

  // 5. ACUERDOS Y COMPROMISOS
  y = ensureSpace(doc, y, 34, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, '5. ACUERDOS Y COMPROMISOS', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 7.7,
      fontStyle: 'bold',
      cellPadding: 2.0,
      valign: 'middle',
    },
    styles: {
      fontSize: 7.25,
      cellPadding: 1.9,
      textColor: SLATE_800,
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
        { content: cleanControlledText(c.code), styles: { fontStyle: 'bold', cellWidth: 14, halign: 'center', textColor: SLATE_900 } },
        { content: cleanControlledText(c.description) },
        { content: cleanControlledText(c.responsible), styles: { cellWidth: 38 } },
        { content: cleanControlledText(c.dueDate), styles: { cellWidth: 23, halign: 'center' } },
        {
          content: cleanControlledText(c.status),
          styles: { cellWidth: 24, fillColor: pal.fill, textColor: pal.text, fontStyle: 'bold', halign: 'center' },
        },
      ];
    }),
  });
  y = getLastY(doc, y + 28) + 4.5;

  // Amber Callout Box matching Official Daily Report
  if (minuta.generalRemarks.trim()) {
    const lead = 'Observaciones Generales y Cierre:';
    const estH = estimateCalloutHeight(doc, USABLE_W, lead, minuta.generalRemarks.trim());
    y = ensureSpace(doc, y, estH + 6, ensureHeaderOnCurrentPage);
    y = drawControlledCalloutBox(doc, y, MARGIN_X, USABLE_W, lead, minuta.generalRemarks.trim(), 'amber') + 6;
  }

  let nextSectionNum = 6;

  // ANEXO: REGISTRO FOTOGRÁFICO — INSPECCIÓN INTERNA DE CIERRE (FIG-16 A FIG-20)
  const hasInteriorPhotos = CIERRE_INTERIOR_CLOSURE_PHOTOS.some((p) => Boolean(photoMap[p.id]));
  if (hasInteriorPhotos) {
    y = drawFieldPhotoGridSection(
      doc,
      y,
      `${nextSectionNum}. ANEXO: REGISTRO FOTOGRÁFICO — INSPECCIÓN INTERNA DE CIERRE (FIG-16 A FIG-20)`,
      CIERRE_INTERIOR_CLOSURE_PHOTOS,
      photoMap,
      ensureHeaderOnCurrentPage,
      49
    );
    nextSectionNum += 1;
  }

  // ANEXO: PLANOS DE ESPECIFICACIÓN TÉCNICA DE TORNILLERÍA (B7/2H) (preserved in Minuta)
  const hasDrawings = CIERRE_STUD_SPEC_DRAWINGS.some((d) => Boolean(photoMap[d.id]));
  if (hasDrawings) {
    y = drawStudSpecDrawingsSection(
      doc,
      y,
      `${nextSectionNum}. ANEXO: PLANOS DE ESPECIFICACIÓN TÉCNICA DE TORNILLERÍA (B7/2H)`,
      photoMap,
      ensureHeaderOnCurrentPage
    );
    y += 1.5;
    nextSectionNum += 1;
  }

  // ANEXO: TESTIGOS FOTOGRÁFICOS DEL CHECKLIST DE ENTREGA (T-23-07)
  const uploadedChecklistPhotos = (state.checklistPhotos ?? []).map(checklistUploadedToFieldPhoto);
  y = ensureSpace(doc, y, 28, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    `${nextSectionNum}. ANEXO: TESTIGOS FOTOGRÁFICOS DEL CHECKLIST DE ENTREGA (T-23-07)`,
    MARGIN_X,
    USABLE_W
  );

  CHECKLIST_PHOTO_GROUPS.forEach((group) => {
    const groupPhotos: ChecklistFieldPhoto[] = [
      ...CHECKLIST_VERIFIED_PHOTOS.filter((p) => p.group === group.key),
      ...uploadedChecklistPhotos.filter((p) => p.group === group.key),
    ];

    const neededH = groupPhotos.length > 0 ? 7.6 + 58.2 + 4 : 7.6 + 21;
    y = ensureSpace(doc, y, neededH, ensureHeaderOnCurrentPage);
    y = drawChecklistSubheading(
      doc,
      y,
      `${group.number} ${group.title}`,
      `${group.checklistRef} · ${groupPhotos.length > 0 ? `${groupPhotos.length} foto(s)` : 'Pendiente'}`
    );

    if (groupPhotos.length > 0) {
      y = drawChecklistFieldPhotoCards(doc, y, groupPhotos, photoMap, ensureHeaderOnCurrentPage, 44);
      if (group.extraPendingNote) {
        y = drawPendingEvidenceBox(
          doc,
          y,
          'Registro complementario pendiente',
          group.extraPendingNote,
          ensureHeaderOnCurrentPage,
          13
        );
      }
    } else {
      y = drawPendingEvidenceBox(
        doc,
        y,
        'Evidencia fotográfica pendiente de carga (T-23-07)',
        group.pendingNote,
        ensureHeaderOnCurrentPage,
        18
      );
    }
    y += 1.5;
  });
  nextSectionNum += 1;

  // CONTROL DE APROBACIÓN Y FIRMAS + FIRMA DE CONFORMIDAD
  y = ensureSpace(doc, y, 43, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, `${nextSectionNum}. CONTROL DE APROBACIÓN Y FIRMAS`, MARGIN_X, USABLE_W);
  y = drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, mapSignatureSlotsForPdf(minuta.signatures));
  drawConformitySignatureBlockPdf(
    doc,
    y + 3.5,
    minuta.conformitySignature ?? createDefaultConformitySignature(),
    ensureHeaderOnCurrentPage
  );

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: minuta.documentCode,
    revision: minuta.revision,
    dateLabel: longDate,
  });

  return doc;
}

async function preloadMinutaPhotoMap(state: CierreT2307State): Promise<Record<string, LoadedPdfPhoto>> {
  const photoMap: Record<string, LoadedPdfPhoto> = {};
  const assets = [...CIERRE_INTERIOR_CLOSURE_PHOTOS, ...CIERRE_STUD_SPEC_DRAWINGS];
  const uploadedAssets = state.checklistPhotos ?? [];
  await Promise.all([
    ...assets.map(async (item) => {
      const maxDim = item.stage === 'Planos Técnicos' ? 960 : 720;
      const loaded = await loadResizedJpegDataUrl(item.imageUrl, maxDim, 0.85);
      if (loaded) {
        photoMap[item.id] = loaded;
      }
    }),
    ...CHECKLIST_VERIFIED_PHOTOS.map(async (ph) => {
      const loaded = await loadResizedJpegDataUrl(ph.imageUrl, 720, 0.84);
      if (loaded) {
        photoMap[ph.id] = loaded;
      }
    }),
    ...uploadedAssets.map(async (ph) => {
      const loaded = await loadResizedJpegDataUrl(ph.dataUrl, 720, 0.82);
      if (loaded) {
        photoMap[ph.id] = loaded;
      } else {
        photoMap[ph.id] = { dataUrl: ph.dataUrl, width: ph.width, height: ph.height };
      }
    }),
  ]);
  return photoMap;
}

export async function buildMinutaCierreT2307PdfBlob(state: CierreT2307State): Promise<Blob> {
  const photoMap = await preloadMinutaPhotoMap(state);
  return buildMinutaCierreT2307PdfDoc(state, photoMap).output('blob');
}

export async function exportMinutaCierreT2307Pdf(state: CierreT2307State): Promise<void> {
  const photoMap = await preloadMinutaPhotoMap(state);
  const doc = buildMinutaCierreT2307PdfDoc(state, photoMap);
  doc.save(`MINUTA_CIERRE_T23-07_${state.minuta.dateYmd}.pdf`);
}

// ============================================================================
// 2. CHECKLIST COMPLETO DE ENTREGA (15 PUNTOS) — Formato estructurado oficial
// ============================================================================
export const CHECKLIST_T2307_DOC_CODE = 'CHK-SGM-653-T2307-20261217';

export function buildChecklistCierreT2307PdfDoc(
  state: CierreT2307State,
  photoMap: Record<string, LoadedPdfPhoto> = {}
): jsPDF {
  const { checklist, minuta } = state;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const weekdayLongDate = formatDateLongEsWithWeekday(minuta.dateYmd);
  const longDate = formatDateLongEs(minuta.dateYmd);
  const headerOpts = {
    title: `CHECKLIST DE ENTREGA - TANQUE ${T2307_ASSET_SUMMARY.tankCode} (15 PUNTOS)`,
    subtitle: `Activo: Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product}) | Fecha: ${weekdayLongDate}`,
    documentCode: CHECKLIST_T2307_DOC_CODE,
    revision: minuta.revision,
    issueDateLabel: formatControlledDateSlash(minuta.issueDateYmd || minuta.dateYmd),
    marginX: MARGIN_X,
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

  const okCount = checklist.filter((i) => i.status === 'Conforme').length;
  const pendCount = checklist.filter((i) => i.status === 'Pendiente').length;
  const ncCount = checklist.filter((i) => i.status === 'No conforme').length;
  const naCount = checklist.filter((i) => i.status === 'No aplica').length;
  const applicable = Math.max(1, checklist.length - naCount);
  const pct = Math.round((okCount / applicable) * 100);

  // 1. DATOS GENERALES Y RESUMEN DE VERIFICACIÓN
  y = drawControlledSectionHeading(doc, y, '1. DATOS GENERALES Y RESUMEN DE VERIFICACIÓN', MARGIN_X, USABLE_W);

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    styles: {
      fontSize: 7.4,
      cellPadding: 1.8,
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
      ['Empresa Ejecutora:', cleanControlledText(INSTITUTIONAL_META.empresa), 'Fecha de Cierre:', cleanControlledText(longDate)],
      ['Activo / Tanque:', cleanControlledText(`${minuta.tankCode} (${T2307_ASSET_SUMMARY.product})`), 'Instalación / Área:', cleanControlledText(minuta.location)],
      ['Normativa Aplicable:', 'API 650 / API 653 / ASME PCC-1', 'Referencia / Contrato:', cleanControlledText(minuta.contractRef)],
    ],
  });
  y = getLastY(doc, y + 18) + 3.5;

  // Contiguous 5-column KPI strip
  y = drawContiguousKpiStrip(
    doc,
    y,
    MARGIN_X,
    USABLE_W,
    [
      { title: 'Conformes', value: `${okCount} / ${checklist.length}`, valueColor: [4, 120, 87] },
      { title: 'Pendientes', value: String(pendCount), valueColor: [146, 64, 14] },
      { title: 'No conformes', value: String(ncCount), valueColor: ncCount > 0 ? [153, 27, 27] : SLATE_500 },
      { title: 'No aplica', value: String(naCount), valueColor: SLATE_700 },
      { title: 'Cumplimiento', value: `${pct}%`, valueColor: SLATE_900 },
    ],
    13.2
  );
  y += 5.5;

  // 2. LISTA DE VERIFICACIÓN INTEGRAL (15 PUNTOS)
  y = drawControlledSectionHeading(
    doc,
    y,
    `2. LISTA DE VERIFICACIÓN INTEGRAL (${checklist.length} PUNTOS)`,
    MARGIN_X,
    USABLE_W
  );

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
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
      fontSize: 6.55,
      cellPadding: 1.65,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'top',
    },
    alternateRowStyles: { fillColor: BG_SOFT },
    head: [
      [
        { content: 'Cód.', styles: { halign: 'center' } },
        'Categoría / Punto de verificación y criterio',
        'Norma / Ref.',
        'Medición / Registro',
        { content: 'Estado', styles: { halign: 'center' } },
        'Observaciones',
      ],
    ],
    body: checklist.map((row) => {
      const pal = statusColorsChecklist(row.status);
      return [
        { content: cleanControlledText(row.code), styles: { fontStyle: 'bold', cellWidth: 13.5, halign: 'center', textColor: SLATE_900 } },
        {
          content: cleanControlledMultiline(`[${row.category}]\n${row.item}\nCriterio: ${row.criteria}`),
          styles: { cellWidth: 59.5, textColor: SLATE_900 },
        },
        { content: cleanControlledText(row.standardRef), styles: { cellWidth: 24, textColor: SLATE_700 } },
        { content: cleanControlledText(row.measurement), styles: { cellWidth: 27, fontStyle: 'bold', textColor: SLATE_900 } },
        {
          content: cleanControlledText(row.status),
          styles: { cellWidth: 20.5, fillColor: pal.fill, textColor: pal.text, fontStyle: 'bold', halign: 'center' },
        },
        { content: cleanControlledText(row.notes), styles: { cellWidth: 'auto', textColor: SLATE_700 } },
      ];
    }),
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
  });

  y = getLastY(doc, y + 120) + 5.5;

  let nextSec = 3;
  const uploadedFieldPhotos = (state.checklistPhotos ?? []).map(checklistUploadedToFieldPhoto);

  // 3. EVIDENCIA FOTOGRÁFICA DE REVISIÓN DE CAMPO (5 GRUPOS SOLICITADOS)
  y = ensureSpace(doc, y, 28, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    `${nextSec}. EVIDENCIA FOTOGRÁFICA DE REVISIÓN DE CAMPO (T-23-07)`,
    MARGIN_X,
    USABLE_W
  );

  CHECKLIST_PHOTO_GROUPS.forEach((group) => {
    const groupPhotos: ChecklistFieldPhoto[] = [
      ...CHECKLIST_VERIFIED_PHOTOS.filter((p) => p.group === group.key),
      ...uploadedFieldPhotos.filter((p) => p.group === group.key),
    ];

    const neededH = groupPhotos.length > 0 ? 7.6 + 58.2 + 4 : 7.6 + 21;
    y = ensureSpace(doc, y, neededH, ensureHeaderOnCurrentPage);
    y = drawChecklistSubheading(
      doc,
      y,
      `${group.number} ${group.title}`,
      `${group.checklistRef} · ${groupPhotos.length > 0 ? `${groupPhotos.length} foto(s)` : 'Pendiente'}`
    );

    if (groupPhotos.length > 0) {
      y = drawChecklistFieldPhotoCards(doc, y, groupPhotos, photoMap, ensureHeaderOnCurrentPage, 44);
      if (group.extraPendingNote) {
        y = drawPendingEvidenceBox(
          doc,
          y,
          'Registro complementario pendiente',
          group.extraPendingNote,
          ensureHeaderOnCurrentPage,
          13
        );
      }
    } else {
      y = drawPendingEvidenceBox(
        doc,
        y,
        'Evidencia fotográfica pendiente de carga (T-23-07)',
        group.pendingNote,
        ensureHeaderOnCurrentPage,
        18
      );
    }
    y += 1.5;
  });
  nextSec += 1;

  const hasInterior = CIERRE_INTERIOR_CLOSURE_PHOTOS.some((p) => Boolean(photoMap[p.id]));
  if (hasInterior) {
    y = drawFieldPhotoGridSection(
      doc,
      y,
      `${nextSec}. EVIDENCIA FOTOGRÁFICA — INSPECCIÓN INTERNA PREVIA AL CIERRE (CHK-03 / CHK-04)`,
      CIERRE_INTERIOR_CLOSURE_PHOTOS,
      photoMap,
      ensureHeaderOnCurrentPage,
      46
    );
    nextSec += 1;
  }

  // FUNDAMENTACIÓN TÉCNICA SEGÚN API Std 653
  y = ensureSpace(doc, y, 40, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    `${nextSec}. FUNDAMENTACIÓN TÉCNICA SEGÚN API Std 653`,
    MARGIN_X,
    USABLE_W
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_SECONDARY,
      textColor: [255, 255, 255],
      fontSize: 6.9,
      fontStyle: 'bold',
      cellPadding: 1.8,
      valign: 'middle',
    },
    styles: {
      fontSize: 6.5,
      cellPadding: 1.7,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'top',
    },
    alternateRowStyles: { fillColor: BG_SOFT },
    head: [
      [
        'Actividad / Sistema',
        'Base Normativa API 653 / Ref.',
        'Fundamentación Técnica y Alcance',
        'Seguimiento / Observación',
      ],
    ],
    body: CHECKLIST_API653_FOUNDATION.map((row) => [
      {
        content: cleanControlledMultiline(`${row.activity}\n[${row.evidenceCodes}]`),
        styles: { cellWidth: 33, fontStyle: 'bold', textColor: SLATE_900 },
      },
      {
        content: cleanControlledMultiline(`${row.api653Clause}\nRef.: ${row.complementaryRef}`),
        styles: { cellWidth: 31, textColor: [15, 55, 95], fontStyle: 'bold' },
      },
      {
        content: cleanControlledText(row.justification),
        styles: { cellWidth: 'auto', textColor: SLATE_800 },
      },
      {
        content: cleanControlledText(row.operationalNote),
        styles: { cellWidth: 42, textColor: SLATE_700 },
      },
    ]),
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
  });
  y = getLastY(doc, y + 60) + 3.5;

  y = ensureSpace(doc, y, 24, ensureHeaderOnCurrentPage);
  y = drawControlledCalloutBox(
    doc,
    y,
    MARGIN_X,
    USABLE_W,
    'CONCLUSIÓN TÉCNICA DE CONFORMIDAD (API Std 653):',
    cleanControlledText(API653_CONCLUSION_SUMMARY),
    'slate'
  );
  y += 5;
  nextSec += 1;

  // CONTROL DE APROBACIÓN Y FIRMAS + FIRMA DE CONFORMIDAD
  y = ensureSpace(doc, y, 42, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, `${nextSec}. CONTROL DE APROBACIÓN Y FIRMAS`, MARGIN_X, USABLE_W);
  y = drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, mapSignatureSlotsForPdf(minuta.signatures));
  drawConformitySignatureBlockPdf(
    doc,
    y + 3.5,
    minuta.conformitySignature ?? createDefaultConformitySignature(),
    ensureHeaderOnCurrentPage
  );

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: CHECKLIST_T2307_DOC_CODE,
    revision: minuta.revision,
    dateLabel: longDate,
  });

  return doc;
}

async function preloadChecklistPhotoMap(state: CierreT2307State): Promise<Record<string, LoadedPdfPhoto>> {
  const photoMap: Record<string, LoadedPdfPhoto> = {};
  const bundledAssets = [...CHECKLIST_VERIFIED_PHOTOS, ...CIERRE_INTERIOR_CLOSURE_PHOTOS];
  const uploadedAssets = state.checklistPhotos ?? [];
  await Promise.all([
    ...bundledAssets.map(async (ph) => {
      const loaded = await loadResizedJpegDataUrl(ph.imageUrl, 720, 0.84);
      if (loaded) {
        photoMap[ph.id] = loaded;
      }
    }),
    ...uploadedAssets.map(async (ph) => {
      const loaded = await loadResizedJpegDataUrl(ph.dataUrl, 720, 0.82);
      if (loaded) {
        photoMap[ph.id] = loaded;
      } else {
        photoMap[ph.id] = { dataUrl: ph.dataUrl, width: ph.width, height: ph.height };
      }
    }),
  ]);
  return photoMap;
}

export async function buildChecklistCierreT2307PdfBlob(state: CierreT2307State): Promise<Blob> {
  const photoMap = await preloadChecklistPhotoMap(state);
  return buildChecklistCierreT2307PdfDoc(state, photoMap).output('blob');
}

export async function exportChecklistCierreT2307Pdf(state: CierreT2307State): Promise<void> {
  const photoMap = await preloadChecklistPhotoMap(state);
  const doc = buildChecklistCierreT2307PdfDoc(state, photoMap);
  doc.save(`CHECKLIST_ENTREGA_T23-07_${state.minuta.dateYmd}.pdf`);
}

// ============================================================================
// 3. INFORME TÉCNICO AJUSTE DRENAJE DE FONDO Ø 6" — Formato estructurado oficial
// ============================================================================
function drawVectorDrainSchematic(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  m: HydraulicComparisonMetrics
): void {
  doc.setFillColor(...BG_SOFT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'FD');

  const midX = x + w / 2;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.22);
  doc.line(midX, y + 3, midX, y + h - 3);

  const floorY = y + h - 13.5;
  const sumpTopY = y + 16.5;
  const pxPerIn = 2.85;
  const clampIn = (v: number) => Math.max(0.8, Math.min(9.0, v));
  const beforeBottom = floorY - clampIn(m.beforeIn) * pxPerIn;
  const afterBottom = floorY - clampIn(m.afterIn) * pxPerIn;
  const pipeW = 16;

  // Left: ANTES
  const lCx = x + w * 0.20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(146, 64, 14);
  doc.text('CONDICIÓN INICIAL (ANTES)', x + 5, y + 6.3);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.3);
  doc.setTextColor(...SLATE_700);
  doc.text(cleanControlledText(`h0 = ${formatNumVe(m.hdBefore, 2)}·D | Cortina restringida`), x + 5, y + 10.2);

  // Sump cavity left
  const sumpHalfW = 21;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...SLATE_500);
  doc.setLineWidth(0.35);
  doc.rect(lCx - sumpHalfW, sumpTopY, sumpHalfW * 2, floorY - sumpTopY, 'FD');
  doc.setFillColor(254, 243, 199);
  doc.rect(lCx - sumpHalfW + 0.4, floorY - 3, sumpHalfW * 2 - 0.8, 2.8, 'F');
  doc.setFillColor(...BORDER);
  doc.rect(lCx - sumpHalfW - 3, floorY, sumpHalfW * 2 + 6, 3, 'FD');

  // Pipe left
  doc.setFillColor(...BORDER);
  doc.setDrawColor(...SLATE_700);
  doc.rect(lCx - pipeW / 2, sumpTopY - 3, pipeW, beforeBottom - (sumpTopY - 3), 'FD');
  if (beforeBottom > afterBottom + 1) {
    doc.setFillColor(253, 230, 138);
    doc.setDrawColor(180, 83, 9);
    doc.setLineWidth(0.3);
    doc.rect(lCx - pipeW / 2, afterBottom, pipeW, beforeBottom - afterBottom, 'FD');
    doc.setDrawColor(185, 28, 28);
    doc.line(lCx - pipeW / 2 - 4, afterBottom, lCx + pipeW / 2 + 4, afterBottom);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(120, 53, 15);
    doc.text(cleanControlledText(`Corte ${formatNumVe(m.cutIn, 2)}"`), lCx, (afterBottom + beforeBottom) / 2 + 1.5, { align: 'center' });
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...SLATE_900);
  doc.text(cleanControlledText(`Ø ${formatNumVe(m.pipeNominalIn, 0)}"`), lCx, sumpTopY + 5, { align: 'center' });

  // Dimension arrow left (positioned cleanly outside the sump wall)
  const dimLx = lCx + sumpHalfW + 5;
  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.35);
  doc.line(lCx + pipeW / 2 + 1, beforeBottom, dimLx + 1.5, beforeBottom);
  doc.line(lCx + sumpHalfW + 1, floorY, dimLx + 1.5, floorY);
  doc.line(dimLx, beforeBottom, dimLx, floorY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(146, 64, 14);
  doc.text(cleanControlledText(`~${formatNumVe(m.beforeIn, 2)}"`), dimLx + 2.4, (beforeBottom + floorY) / 2 - 0.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.text(cleanControlledText(`(${formatNumVe(m.beforeMm, 1)} mm)`), dimLx + 2.4, (beforeBottom + floorY) / 2 + 2.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...SLATE_900);
  doc.text(
    cleanControlledText(`A cortina = ${formatNumVe(m.areaRatioBefore, 2)}× A tubo (${formatNumVe(m.curtainBeforeCm2, 1)} cm²)`),
    x + w * 0.25,
    y + h - 6.6,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(146, 64, 14);
  doc.text(
    cleanControlledText(`v radial = ${formatNumVe(m.velFactorBefore * 100, 0)}% de v tubo`),
    x + w * 0.25,
    y + h - 3.0,
    { align: 'center' }
  );

  // Center arrow
  doc.setFillColor(...HEAD_PRIMARY);
  doc.circle(midX, y + h / 2, 3.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('>', midX, y + h / 2 + 2.3, { align: 'center' });

  // Right: DESPUÉS
  const rCx = midX + w * 0.20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(6, 95, 70);
  doc.text('CONDICIÓN FINAL (VERIFICADA)', midX + 5, y + 6.3);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.3);
  doc.setTextColor(...SLATE_700);
  doc.text(cleanControlledText(`h = ${formatNumVe(m.hdAfter, 2)}·D | Criterio hidráulico cumplido`), midX + 5, y + 10.2);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...SLATE_500);
  doc.setLineWidth(0.35);
  doc.rect(rCx - sumpHalfW, sumpTopY, sumpHalfW * 2, floorY - sumpTopY, 'FD');
  doc.setFillColor(226, 232, 240);
  doc.rect(rCx - sumpHalfW + 0.4, floorY - 3, sumpHalfW * 2 - 0.8, 2.8, 'F');
  doc.setFillColor(220, 252, 231);
  doc.setDrawColor(16, 185, 129);
  doc.rect(rCx - pipeW / 2, afterBottom, pipeW, floorY - afterBottom, 'FD');
  doc.setFillColor(...BORDER);
  doc.setDrawColor(...SLATE_500);
  doc.rect(rCx - sumpHalfW - 3, floorY, sumpHalfW * 2 + 6, 3, 'FD');

  // Pipe right
  doc.setFillColor(...BORDER);
  doc.setDrawColor(6, 95, 70);
  doc.setLineWidth(0.45);
  doc.rect(rCx - pipeW / 2, sumpTopY - 3, pipeW, afterBottom - (sumpTopY - 3), 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...SLATE_900);
  doc.text(cleanControlledText(`Ø ${formatNumVe(m.pipeNominalIn, 0)}"`), rCx, sumpTopY + 5, { align: 'center' });

  doc.setFontSize(5.7);
  doc.setTextColor(6, 95, 70);
  doc.text('Cortina', rCx, (afterBottom + floorY) / 2 + 1, { align: 'center' });

  // Dimension arrow right (positioned cleanly outside the sump wall)
  const dimRx = rCx + sumpHalfW + 5;
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(0.4);
  doc.line(rCx + pipeW / 2 + 1, afterBottom, dimRx + 1.5, afterBottom);
  doc.line(rCx + sumpHalfW + 1, floorY, dimRx + 1.5, floorY);
  doc.line(dimRx, afterBottom, dimRx, floorY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(6, 95, 70);
  doc.text(cleanControlledText(`${formatNumVe(m.afterIn, 2)}"`), dimRx + 2.4, (afterBottom + floorY) / 2 - 1.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.9);
  doc.text(cleanControlledText(`(${formatNumVe(m.afterMm, 1)} mm)`), dimRx + 2.4, (afterBottom + floorY) / 2 + 2.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...SLATE_900);
  doc.text(cleanControlledText(`h = ${formatNumVe(m.hdAfter, 2)}·D`), dimRx + 2.4, (afterBottom + floorY) / 2 + 5.4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...SLATE_900);
  doc.text(
    cleanControlledText(`A cortina = ${formatNumVe(m.areaRatioAfter, 2)}× A tubo (${formatNumVe(m.curtainAfterCm2, 1)} cm²)`),
    midX + w * 0.25,
    y + h - 6.6,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(6, 95, 70);
  doc.text(
    cleanControlledText(`v radial = ${formatNumVe(m.velFactorAfter * 100, 0)}% de v tubo | +${formatNumVe(m.areaGainPct, 0)}% área`),
    midX + w * 0.25,
    y + h - 3.0,
    { align: 'center' }
  );
}

export function buildInformeDrenajeT2307PdfDoc(
  state: CierreT2307State,
  photoMap: Record<string, LoadedPdfPhoto> = {}
): jsPDF {
  const { drainReport, minuta } = state;
  const metrics = computeHydraulicMetrics(
    drainReport.pipeNominalIn,
    drainReport.beforeIn,
    drainReport.afterIn
  );
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const weekdayLongDate = formatDateLongEsWithWeekday(drainReport.dateYmd);
  const longDate = formatDateLongEs(drainReport.dateYmd);
  const headerOpts = {
    title: 'INFORME TÉCNICO - AJUSTE DRENAJE DE FONDO Ø 6"',
    subtitle: `Activo: Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product}) | Fecha: ${weekdayLongDate}`,
    documentCode: drainReport.documentCode,
    revision: drainReport.revision,
    issueDateLabel: formatControlledDateSlash(drainReport.dateYmd),
    marginX: MARGIN_X,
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
  y = drawControlledSectionHeading(doc, y, '1. DATOS GENERALES Y RESUMEN EJECUTIVO', MARGIN_X, USABLE_W);

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    styles: {
      fontSize: 7.35,
      cellPadding: 1.75,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 34, fillColor: BG_MUTED, textColor: SLATE_900 },
      1: { cellWidth: 59 },
      2: { fontStyle: 'bold', cellWidth: 36, fillColor: BG_MUTED, textColor: SLATE_900 },
      3: { cellWidth: 'auto' },
    },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    body: [
      ['Empresa Ejecutora:', cleanControlledText(INSTITUTIONAL_META.empresa), 'Fecha de Emisión:', cleanControlledText(longDate)],
      [
        'Activo / Tanque:',
        cleanControlledText(`Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product} · Techo Flotante)`),
        'Instalación / Área:',
        cleanControlledText(minuta.location),
      ],
      [
        'Tubería / Calibre:',
        cleanControlledText(`Ø ${formatNumVe(drainReport.pipeNominalIn, 0)}" NPS Sch 40`),
        'Material:',
        cleanControlledText(drainReport.pipeMaterial),
      ],
      [
        'OD / ID / Espesor:',
        cleanControlledText(
          `${formatNumVe(drainReport.pipeOdMm, 2)} / ${formatNumVe(drainReport.pipeIdMm, 2)} / ${formatNumVe(drainReport.pipeWallMm, 2)} mm`
        ),
        'Referencia / Contrato:',
        cleanControlledText(minuta.contractRef),
      ],
      [
        'Altura Inicial (Antes):',
        cleanControlledText(`~${formatNumVe(metrics.beforeIn, 2)}" (${formatNumVe(metrics.beforeMm, 1)} mm) · h0 = ${formatNumVe(metrics.hdBefore, 2)}·D`),
        { content: 'Altura Final Verificada:', styles: { fillColor: [236, 253, 245], textColor: [6, 95, 70] } },
        {
          content: cleanControlledText(
            `${formatNumVe(metrics.afterIn, 2)}" (${formatNumVe(metrics.afterMm, 1)} mm) · h = ${formatNumVe(metrics.hdAfter, 2)}·D`
          ),
          styles: { fontStyle: 'bold', fillColor: [236, 253, 245], textColor: [6, 95, 70] },
        },
      ],
    ],
  });
  y = getLastY(doc, y + 30) + 4.0;

  y = drawExecutiveSynthesis(doc, y, MARGIN_X, USABLE_W, drainReport.executiveSummary, ensureHeaderOnCurrentPage);

  // 3-Column KPI Strip matching Minuta & Daily Report
  y = ensureSpace(doc, y, 24, ensureHeaderOnCurrentPage);
  y = drawContiguousKpiStrip(
    doc,
    y,
    MARGIN_X,
    USABLE_W,
    [
      {
        value: `~${formatNumVe(metrics.beforeIn, 2)}"`,
        title: 'Condición Inicial (Antes)',
        subtitle: `${formatNumVe(metrics.beforeMm, 1)} mm · h0 = ${formatNumVe(metrics.hdBefore, 2)}·D · Cortina ${formatNumVe(metrics.areaRatioBefore, 2)}×`,
        valueColor: [146, 64, 14],
      },
      {
        value: `${formatNumVe(metrics.afterIn, 2)}"`,
        title: `Altura Final Verificada (${formatNumVe(metrics.afterMm, 1)} mm)`,
        subtitle: `h = ${formatNumVe(metrics.hdAfter, 2)}·D · Anillo retirado ${formatNumVe(metrics.cutIn, 2)}"`,
        valueColor: [4, 120, 87],
      },
      {
        value: `${formatNumVe(metrics.areaRatioAfter, 2)}×`,
        title: 'Relación A cortina / A tubo',
        subtitle: `+${formatNumVe(metrics.areaGainPct, 0)}% área · v radial = ${formatNumVe(metrics.velFactorAfter * 100, 0)}% de v tubo`,
        valueColor: [4, 120, 87],
      },
    ],
    19.5
  );
  y += 5.5;

  // 2. ESQUEMA COMPARATIVO EN SUMIDERO (ANTES VS. DESPUÉS)
  y = ensureSpace(doc, y, 72, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    '2. ESQUEMA COMPARATIVO EN SUMIDERO (ANTES VS. DESPUÉS)',
    MARGIN_X,
    USABLE_W
  );
  drawVectorDrainSchematic(doc, MARGIN_X, y, USABLE_W, 60, metrics);
  y += 65;

  // 3. JUSTIFICACIÓN HIDRÁULICA
  y = ensureSpace(doc, y, 42, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    `3. JUSTIFICACIÓN HIDRÁULICA (BASE NOMINAL D = ${formatNumVe(metrics.pipeNominalIn, 2)}" / ${formatNumVe(metrics.pipeNominalIn * 25.4, 1)} mm)`,
    MARGIN_X,
    USABLE_W
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 7.0,
      fontStyle: 'bold',
      cellPadding: 1.7,
      valign: 'middle',
    },
    styles: {
      fontSize: 6.9,
      cellPadding: 1.65,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'middle',
    },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [
      [
        'Condición',
        { content: 'Holgura h', styles: { halign: 'center' } },
        { content: 'Relación h / D', styles: { halign: 'center' } },
        { content: 'Área cortina (pi·D·h)', styles: { halign: 'center' } },
        { content: 'A cortina / A tubo', styles: { halign: 'center' } },
        { content: 'v radial / v tubo', styles: { halign: 'center' } },
      ],
    ],
    columnStyles: {
      0: { cellWidth: 46 },
      1: { halign: 'center' },
      2: { halign: 'center', cellWidth: 24 },
      3: { halign: 'center' },
      4: { halign: 'center', cellWidth: 27 },
      5: { halign: 'center', cellWidth: 24 },
    },
    body: [
      [
        'Sección transversal tubo',
        cleanControlledText(`D = ${formatNumVe(metrics.pipeNominalIn, 2)}"`),
        '-',
        cleanControlledText(`${formatNumVe(metrics.pipeAreaIn2, 2)} in² (${formatNumVe(metrics.pipeAreaCm2, 1)} cm²)`),
        '1,00× (ref.)',
        '100%',
      ],
      [
        'Mínimo geométrico (h = D/4)',
        cleanControlledText(`${formatNumVe(metrics.minEqualAreaIn, 2)}" (${formatNumVe(metrics.minEqualAreaMm, 1)} mm)`),
        '0,25·D',
        cleanControlledText(`${formatNumVe(metrics.pipeAreaIn2, 2)} in² (${formatNumVe(metrics.pipeAreaCm2, 1)} cm²)`),
        '1,00×',
        '100%',
      ],
      [
        { content: 'Condición inicial (antes)', styles: { fillColor: [254, 243, 199], fontStyle: 'bold', textColor: [120, 53, 15] } },
        { content: cleanControlledText(`~${formatNumVe(metrics.beforeIn, 2)}" (${formatNumVe(metrics.beforeMm, 1)} mm)`), styles: { fillColor: [254, 243, 199], textColor: [120, 53, 15] } },
        { content: cleanControlledText(`${formatNumVe(metrics.hdBefore, 2)}·D`), styles: { fillColor: [254, 243, 199], textColor: [120, 53, 15] } },
        { content: cleanControlledText(`${formatNumVe(metrics.curtainBeforeIn2, 2)} in² (${formatNumVe(metrics.curtainBeforeCm2, 1)} cm²)`), styles: { fillColor: [254, 243, 199], textColor: [120, 53, 15] } },
        { content: cleanControlledText(`${formatNumVe(metrics.areaRatioBefore, 2)}×`), styles: { fillColor: [254, 243, 199], fontStyle: 'bold', textColor: [120, 53, 15] } },
        { content: cleanControlledText(`${formatNumVe(metrics.velFactorBefore * 100, 0)}%`), styles: { fillColor: [254, 243, 199], textColor: [120, 53, 15] } },
      ],
      [
        { content: 'Condición final (verificada)', styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
        { content: cleanControlledText(`${formatNumVe(metrics.afterIn, 2)}" (${formatNumVe(metrics.afterMm, 1)} mm)`), styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
        { content: cleanControlledText(`${formatNumVe(metrics.hdAfter, 2)}·D`), styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
        { content: cleanControlledText(`${formatNumVe(metrics.curtainAfterIn2, 2)} in² (${formatNumVe(metrics.curtainAfterCm2, 1)} cm²)`), styles: { fillColor: [236, 253, 245], textColor: [6, 95, 70] } },
        { content: cleanControlledText(`${formatNumVe(metrics.areaRatioAfter, 2)}×`), styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
        { content: cleanControlledText(`${formatNumVe(metrics.velFactorAfter * 100, 0)}%`), styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [6, 95, 70] } },
      ],
    ],
  });
  y = getLastY(doc, y + 32) + 5.5;

  // 4. MARCO Y LLAMADOS NORMATIVOS
  y = ensureSpace(doc, y, 50, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, '4. MARCO Y LLAMADOS NORMATIVOS', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_SECONDARY,
      textColor: [255, 255, 255],
      fontSize: 7.2,
      fontStyle: 'bold',
      cellPadding: 1.8,
      valign: 'middle',
    },
    styles: {
      fontSize: 6.95,
      cellPadding: 1.8,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'top',
    },
    alternateRowStyles: { fillColor: BG_SOFT },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [['Norma', 'Cláusula / Alcance', 'Aplicación directa en el Tanque T-23-07']],
    body: NORMATIVE_CALLOUTS.map((n) => [
      { content: cleanControlledText(n.standard), styles: { fontStyle: 'bold', cellWidth: 30, textColor: SLATE_900 } },
      { content: cleanControlledMultiline(`${n.clause}\n${n.scope}`), styles: { cellWidth: 46, textColor: SLATE_700 } },
      { content: cleanControlledText(n.application) },
    ]),
  });
  y = getLastY(doc, y + 40) + 5.5;

  // 5. SECUENCIA DE EJECUCIÓN EN CAMPO (structured table matching Minuta Agenda)
  y = ensureSpace(doc, y, 36, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, '5. SECUENCIA DE EJECUCIÓN EN CAMPO', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_SECONDARY,
      textColor: [255, 255, 255],
      fontSize: 7.2,
      fontStyle: 'bold',
      cellPadding: 1.75,
      valign: 'middle',
    },
    styles: {
      fontSize: 7.0,
      cellPadding: 1.7,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'middle',
    },
    alternateRowStyles: { fillColor: BG_SOFT },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [[{ content: 'N°', styles: { halign: 'center' } }, 'Actividad Ejecutada en Sitio']],
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 'auto' },
    },
    body: drainReport.executionSteps.map((step, idx) => [
      String(idx + 1).padStart(2, '0'),
      cleanControlledText(step),
    ]),
  });
  y = getLastY(doc, y + 32) + 5.5;

  // 6. CONSIDERACIONES TÉCNICAS Y OPERATIVAS
  y = ensureSpace(doc, y, 36, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, '6. CONSIDERACIONES TÉCNICAS Y OPERATIVAS', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_PRIMARY,
      textColor: [255, 255, 255],
      fontSize: 7.2,
      fontStyle: 'bold',
      cellPadding: 1.75,
      valign: 'middle',
    },
    styles: {
      fontSize: 7.0,
      cellPadding: 1.7,
      textColor: SLATE_800,
      lineColor: BORDER,
      lineWidth: 0.22,
      valign: 'middle',
    },
    alternateRowStyles: { fillColor: BG_SOFT },
    didDrawPage: () => {
      ensureHeaderOnCurrentPage();
    },
    head: [[{ content: 'N°', styles: { halign: 'center' } }, 'Consideración Técnica / Operativa']],
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 'auto' },
    },
    body: drainReport.considerations.map((note, idx) => [
      String(idx + 1).padStart(2, '0'),
      cleanControlledText(note),
    ]),
  });
  y = getLastY(doc, y + 28) + 5.5;

  // 7. CONCLUSIÓN TÉCNICA
  const concLead = 'Conclusión Técnica:';
  const concH = estimateCalloutHeight(doc, USABLE_W, concLead, drainReport.conclusions);
  y = ensureSpace(doc, y, concH + 14, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(doc, y, '7. CONCLUSIÓN TÉCNICA', MARGIN_X, USABLE_W);
  y = drawControlledCalloutBox(doc, y, MARGIN_X, USABLE_W, concLead, drainReport.conclusions, 'emerald') + 6;

  // 8. REGISTRO FOTOGRÁFICO DE CAMPO (6 key field photos; stud-bolt drawings intentionally excluded)
  const keyPhotos = CIERRE_PHOTO_GALLERY.filter((p) => DRAIN_KEY_PHOTO_IDS.includes(p.id));
  let nextSectionNum = 8;

  if (keyPhotos.some((p) => Boolean(photoMap[p.id]))) {
    y = drawFieldPhotoGridSection(
      doc,
      y,
      `${nextSectionNum}. REGISTRO FOTOGRÁFICO DE CAMPO (ANTES, CORTE Y VERIFICACIÓN FINAL)`,
      keyPhotos,
      photoMap,
      ensureHeaderOnCurrentPage,
      44
    );
    nextSectionNum += 1;
  }

  // 9. REGISTRO FOTOGRÁFICO — INSPECCIÓN INTERNA CONJUNTA (FIG-16 A FIG-20)
  if (CIERRE_INTERIOR_CLOSURE_PHOTOS.some((p) => Boolean(photoMap[p.id]))) {
    y = drawFieldPhotoGridSection(
      doc,
      y,
      `${nextSectionNum}. REGISTRO FOTOGRÁFICO — INSPECCIÓN INTERNA CONJUNTA (FONDO Y SUMIDERO)`,
      CIERRE_INTERIOR_CLOSURE_PHOTOS,
      photoMap,
      ensureHeaderOnCurrentPage,
      48
    );
    nextSectionNum += 1;
  }

  // 10. CONTROL DE APROBACIÓN Y FIRMAS
  y = ensureSpace(doc, y, 42, ensureHeaderOnCurrentPage);
  y = drawControlledSectionHeading(
    doc,
    y,
    `${nextSectionNum}. CONTROL DE APROBACIÓN Y FIRMAS`,
    MARGIN_X,
    USABLE_W
  );
  drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, mapSignatureSlotsForPdf(minuta.signatures));

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: drainReport.documentCode,
    revision: drainReport.revision,
    dateLabel: longDate,
  });

  return doc;
}

export async function exportInformeDrenajeT2307Pdf(state: CierreT2307State): Promise<void> {
  const keyPhotos = CIERRE_PHOTO_GALLERY.filter((p) => DRAIN_KEY_PHOTO_IDS.includes(p.id));
  const allPhotos = [...keyPhotos, ...CIERRE_INTERIOR_CLOSURE_PHOTOS];
  const photoMap: Record<string, LoadedPdfPhoto> = {};
  await Promise.all(
    allPhotos.map(async (ph) => {
      const loaded = await loadResizedJpegDataUrl(ph.imageUrl, 720, 0.84);
      if (loaded) {
        photoMap[ph.id] = loaded;
      }
    })
  );
  const doc = buildInformeDrenajeT2307PdfDoc(state, photoMap);
  doc.save(`INFORME_DRENAJE_FONDO_T23-07_${state.drainReport.dateYmd}.pdf`);
}
