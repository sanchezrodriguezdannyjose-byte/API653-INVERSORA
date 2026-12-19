import { jsPDF } from 'jspdf';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import { OFFICIAL_LOGO_ASPECT_RATIO } from './officialLogoBase64';

export interface ControlledHeaderOptions {
  title: string;
  subtitle?: string;
  documentCode: string;
  revision?: string;
  issueDateLabel: string;
  companyName?: string;
  companyRif?: string;
  marginX?: number;
  headerY?: number;
  minHeaderH?: number;
  maxHeaderH?: number;
  logoColW?: number;
  ctrlColW?: number;
  ctrlLabelW?: number;
  contentGap?: number;
  compact?: boolean;
  pageText?: string;
}

export interface ControlledHeaderGeometry {
  headerY: number;
  headerH: number;
  contentTopY: number;
  marginX: number;
  usableW: number;
  pageW: number;
  pageH: number;
  logoColW: number;
  ctrlColW: number;
  ctrlLabelW: number;
  pageValueX: number;
  pageValueY: number;
  pageFontSize: number;
  compact: boolean;
}

export interface ControlledSignatureSlot {
  label: string;
  name: string;
  role: string;
  organization: string;
  signatureDataUrl?: string;
  signatureWidth?: number;
  signatureHeight?: number;
  signatureSignedAt?: string;
}

const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_800: [number, number, number] = [30, 41, 59];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_600: [number, number, number] = [71, 85, 105];
const SLATE_500: [number, number, number] = [100, 116, 139];
const SLATE_400: [number, number, number] = [148, 163, 184];
const BORDER: [number, number, number] = [203, 213, 225];
const BG_SOFT: [number, number, number] = [248, 250, 252];
const BG_MUTED: [number, number, number] = [241, 245, 249];
const BRAND_RED: [number, number, number] = [185, 28, 28];

const MONTHS_ES = [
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

const WEEKDAYS_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

/**
 * Normalizes a single line of text for jsPDF built-in Helvetica (ISO-8859-1),
 * preserving Spanish accents and Latin-1 engineering glyphs (², ³, Ø, °, ·, ×, ±, §)
 * while converting unsupported Unicode symbols safely.
 */
export function cleanControlledText(raw: string | number | undefined | null): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/\u00A0/g, ' ')
    .replace(/[\r\t]+/g, ' ')
    .replace(/—/g, ' - ')
    .replace(/–/g, '-')
    .replace(/…/g, '...')
    .replace(/[‘’‚]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[•▪▸►]/g, '-')
    .replace(/π/g, 'pi')
    .replace(/Δ/g, 'Delta ')
    .replace(/≈/g, '~')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/↔/g, '<->')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4')
    .replace(/®/g, '(R)')
    .replace(/™/g, '(TM)')
    .replace(/º/g, '°')
    .replace(/ {2,}/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
}

/**
 * Cleans multi-line text while preserving explicit newline breaks (`\n`)
 * so jspdf-autotable renders each line separately instead of concatenating them.
 */
export function cleanControlledMultiline(raw: string | number | undefined | null): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .split('\n')
    .map((line) => cleanControlledText(line))
    .join('\n');
}

export function formatControlledDateSlash(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '').trim());
  if (!m) return String(ymd || '').trim();
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatControlledDateLongEs(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '').trim());
  if (!m) return String(ymd || '').trim();
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const monthName = MONTHS_ES[monthIdx] ?? m[2];
  return `${day} de ${monthName} de ${m[1]}`;
}

export function formatControlledDateLongEsWithWeekday(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '').trim());
  if (!m) return String(ymd || '').trim();
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const dt = new Date(Date.UTC(year, monthIdx, day));
  const weekday = WEEKDAYS_ES[dt.getUTCDay()] ?? '';
  const monthName = MONTHS_ES[monthIdx] ?? m[2];
  return `${weekday}, ${day} de ${monthName} de ${year}`;
}

function getHeaderTypography(compact: boolean) {
  if (compact) {
    return {
      companyFs: 5.9,
      titleFs: 8.3,
      titleStep: 3.3,
      metaFs: 5.7,
      metaStep: 2.5,
      labelFs: 5.2,
      codeFs: 5.0,
      valFs: 5.2,
      companyGap: 3.7,
      metaGap: 0.4,
      blockPad: 4.0,
      maxTitleLines: 2,
      maxMetaLines: 1,
      logoPadX: 5.0,
      logoPadY: 3.0,
      centerPadX: 2.4,
      pageTextOffset: 0.85,
    };
  }
  return {
    companyFs: 7.1,
    titleFs: 9.5,
    titleStep: 4.0,
    metaFs: 6.9,
    metaStep: 3.1,
    labelFs: 6.4,
    codeFs: 6.0,
    valFs: 6.4,
    companyGap: 4.9,
    metaGap: 0.6,
    blockPad: 8.0,
    maxTitleLines: 3,
    maxMetaLines: 2,
    logoPadX: 7.0,
    logoPadY: 5.5,
    centerPadX: 3.2,
    pageTextOffset: 1.0,
  };
}

export function computeControlledHeaderGeometry(
  doc: jsPDF,
  opts: ControlledHeaderOptions
): ControlledHeaderGeometry {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const compact = Boolean(opts.compact);
  const isLandscape = pageW > pageH;
  const marginX = opts.marginX ?? (isLandscape ? 8 : 14);
  const usableW = pageW - marginX * 2;
  const headerY = opts.headerY ?? (compact ? 8 : 11);
  const logoColW = opts.logoColW ?? (compact ? (isLandscape ? 32 : 30) : 36);
  const ctrlColW = opts.ctrlColW ?? (isLandscape ? 58 : compact ? 50 : 54);
  const ctrlLabelW = opts.ctrlLabelW ?? (compact ? 13.5 : 15.5);
  const minHeaderH = opts.minHeaderH ?? (compact ? 16 : 24);
  const contentGap = opts.contentGap ?? (compact ? 3 : 6);
  const typo = getHeaderTypography(compact);
  const centerMaxW = Math.max(40, usableW - logoColW - ctrlColW - typo.centerPadX * 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(typo.titleFs);
  const rawTitleLines = doc.splitTextToSize(cleanControlledText(opts.title).toUpperCase(), centerMaxW) as string[];
  const titleLines = rawTitleLines.slice(0, typo.maxTitleLines);

  const subtitleClean = cleanControlledText(opts.subtitle ?? '');
  let metaLines: string[] = [];
  if (subtitleClean) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(typo.metaFs);
    metaLines = (doc.splitTextToSize(subtitleClean, centerMaxW) as string[]).slice(0, typo.maxMetaLines);
  }

  const blockH =
    (compact ? 2.4 : 3.6) +
    (compact ? 1.0 : 1.6) +
    Math.max(1, titleLines.length) * typo.titleStep +
    (metaLines.length > 0 ? (compact ? 0.8 : 1.3) + metaLines.length * typo.metaStep : 0);

  let headerH = Math.max(minHeaderH, blockH + typo.blockPad);
  if (typeof opts.maxHeaderH === 'number') {
    headerH = Math.min(opts.maxHeaderH, headerH);
  }

  const rowH = headerH / 4;
  const ctrlX = marginX + usableW - ctrlColW;

  return {
    headerY,
    headerH,
    contentTopY: headerY + headerH + contentGap,
    marginX,
    usableW,
    pageW,
    pageH,
    logoColW,
    ctrlColW,
    ctrlLabelW,
    pageValueX: ctrlX + ctrlLabelW + 1.8,
    pageValueY: headerY + rowH * 3 + rowH / 2 + typo.pageTextOffset,
    pageFontSize: typo.valFs,
    compact,
  };
}

/**
 * Draws the official white bordered 3-column controlled document header:
 * [ Logo | Company/RIF + Bold Title + Subtitle | 4-row Código / Revisión / Emisión / Página ]
 */
export function drawControlledDocHeader(
  doc: jsPDF,
  opts: ControlledHeaderOptions,
  precomputedGeom?: ControlledHeaderGeometry
): ControlledHeaderGeometry {
  const geom = precomputedGeom ?? computeControlledHeaderGeometry(doc, opts);
  const { headerY, headerH, marginX, usableW, logoColW, ctrlColW, ctrlLabelW, compact } = geom;
  const typo = getHeaderTypography(compact);
  const centerX = marginX + logoColW + typo.centerPadX;
  const centerMaxW = Math.max(40, usableW - logoColW - ctrlColW - typo.centerPadX * 2);
  const ctrlX = marginX + usableW - ctrlColW;
  const rowH = headerH / 4;

  const companyName = (opts.companyName || INSTITUTIONAL_META.empresa).toUpperCase();
  const companyRif = opts.companyRif || INSTITUTIONAL_META.rif;
  const revision = (opts.revision ?? '00').trim() || '00';

  // Outer white bordered box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...SLATE_400);
  doc.setLineWidth(0.35);
  doc.rect(marginX, headerY, usableW, headerH, 'FD');

  // Vertical column dividers
  doc.line(marginX + logoColW, headerY, marginX + logoColW, headerY + headerH);
  doc.line(ctrlX, headerY, ctrlX, headerY + headerH);

  // Left cell: proportional official logo
  const maxLogoW = Math.max(10, logoColW - typo.logoPadX);
  const maxLogoH = Math.max(8, headerH - typo.logoPadY);
  let renderLogoW = maxLogoW;
  let renderLogoH = renderLogoW / OFFICIAL_LOGO_ASPECT_RATIO;
  if (renderLogoH > maxLogoH) {
    renderLogoH = maxLogoH;
    renderLogoW = renderLogoH * OFFICIAL_LOGO_ASPECT_RATIO;
  }
  const logoX = marginX + (logoColW - renderLogoW) / 2;
  const logoY = headerY + (headerH - renderLogoH) / 2;
  drawOfficialLogoInPdf(doc, logoX, logoY, renderLogoW, renderLogoH, false);

  // Center cell: vertically centered red identity, bold uppercase title, subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(typo.titleFs);
  const titleLines = (
    doc.splitTextToSize(cleanControlledText(opts.title).toUpperCase(), centerMaxW) as string[]
  ).slice(0, typo.maxTitleLines);

  const subtitleClean = cleanControlledText(opts.subtitle ?? '');
  let metaLines: string[] = [];
  if (subtitleClean) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(typo.metaFs);
    metaLines = (doc.splitTextToSize(subtitleClean, centerMaxW) as string[]).slice(0, typo.maxMetaLines);
  }

  const hasMeta = metaLines.length > 0;
  const totalTextH =
    (compact ? 2.1 : 2.8) +
    typo.companyGap +
    (Math.max(1, titleLines.length) - 1) * typo.titleStep +
    (hasMeta ? (compact ? 3.2 : 4.4) + (metaLines.length - 1) * typo.metaStep : 0);

  const companyBaselineY = headerY + (headerH - totalTextH) / 2 + (compact ? 2.0 : 2.5);
  const titleBaselineY = companyBaselineY + typo.companyGap;
  const metaBaselineY = titleBaselineY + Math.max(1, titleLines.length) * typo.titleStep + typo.metaGap;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(typo.companyFs);
  doc.setTextColor(...BRAND_RED);
  doc.text(cleanControlledText(`${companyName} | ${companyRif}`), centerX, companyBaselineY, {
    maxWidth: centerMaxW,
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(typo.titleFs);
  doc.setTextColor(...SLATE_900);
  doc.text(titleLines, centerX, titleBaselineY);

  if (hasMeta) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(typo.metaFs);
    doc.setTextColor(...SLATE_600);
    doc.text(metaLines, centerX, metaBaselineY);
  }

  // Right cell: 4-row document control matrix
  const ctrlRows: Array<{ label: string; value: string; bold?: boolean; isCode?: boolean }> = [
    { label: 'Código:', value: cleanControlledText(opts.documentCode), bold: true, isCode: true },
    { label: 'Revisión:', value: cleanControlledText(revision), bold: true },
    { label: 'Emisión:', value: cleanControlledText(opts.issueDateLabel) },
    { label: 'Página:', value: cleanControlledText(opts.pageText ?? '') },
  ];

  const valMaxW = ctrlColW - ctrlLabelW - 2.8;
  ctrlRows.forEach((row, idx) => {
    const ry = headerY + idx * rowH;
    doc.setFillColor(...BG_MUTED);
    doc.setDrawColor(...SLATE_400);
    doc.setLineWidth(0.25);
    doc.rect(ctrlX, ry, ctrlLabelW, rowH, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(ctrlX + ctrlLabelW, ry, ctrlColW - ctrlLabelW, rowH, 'FD');

    const textY = ry + rowH / 2 + typo.pageTextOffset;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(typo.labelFs);
    doc.setTextColor(...SLATE_900);
    doc.text(row.label, ctrlX + 1.5, textY);

    if (row.value) {
      doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
      let fs = row.isCode ? typo.codeFs : typo.valFs;
      doc.setFontSize(fs);
      if (row.isCode) {
        while (fs > 4.2 && doc.getTextWidth(row.value) > valMaxW) {
          fs -= 0.25;
          doc.setFontSize(fs);
        }
      }
      doc.setTextColor(...SLATE_800);
      doc.text(row.value, ctrlX + ctrlLabelW + 1.8, textY, { maxWidth: valMaxW });
    }
  });

  return geom;
}

/**
 * Draws an underlined bold uppercase section heading matching the official daily report and minutes.
 */
export function drawControlledSectionHeading(
  doc: jsPDF,
  y: number,
  label: string,
  marginX: number,
  usableW: number,
  opts?: { fontSize?: number; compact?: boolean }
): number {
  const compact = Boolean(opts?.compact);
  const fontSize = opts?.fontSize ?? (compact ? 7.4 : 9.8);
  const textY = y + (compact ? 3.2 : 3.2);
  const ruleY = y + (compact ? 4.4 : 4.9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  doc.setTextColor(...SLATE_900);
  doc.text(cleanControlledText(label), marginX, textY, { maxWidth: usableW });

  doc.setDrawColor(...SLATE_400);
  doc.setLineWidth(compact ? 0.28 : 0.3);
  doc.line(marginX, ruleY, marginX + usableW, ruleY);
  return y + (compact ? 5.6 : 7.5);
}

/**
 * Draws a contiguous equal-width bordered approval signature strip (up to 4 columns per row).
 */
export function drawControlledSignatureStrip(
  doc: jsPDF,
  y: number,
  marginX: number,
  usableW: number,
  slots: ControlledSignatureSlot[],
  opts?: { boxH?: number }
): number {
  const visible = slots.slice(0, 4);
  const cols = Math.max(1, visible.length);
  const colW = usableW / cols;
  const boxH = opts?.boxH ?? 34;

  doc.setFillColor(...BG_SOFT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.rect(marginX, y, usableW, boxH, 'FD');

  visible.forEach((slot, idx) => {
    const sx = marginX + idx * colW;
    const cx = sx + colW / 2;
    if (idx > 0) {
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.25);
      doc.line(sx, y, sx, y + boxH);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...SLATE_600);
    doc.text(cleanControlledText(slot.label), cx, y + 4.9, { align: 'center', maxWidth: colW - 4 });

    doc.setDrawColor(...SLATE_400);
    doc.setLineWidth(0.3);
    const hasSig = Boolean(slot.signatureDataUrl);
    const lineY = y + Math.max(16, boxH - (hasSig ? 14.5 : 13.5));

    if (slot.signatureDataUrl && slot.signatureWidth && slot.signatureHeight) {
      try {
        const availW = colW - 10;
        const availH = Math.max(8, lineY - (y + 6.4));
        const ratio = slot.signatureWidth / Math.max(1, slot.signatureHeight);
        let drawW = availW;
        let drawH = availW / ratio;
        if (drawH > availH) {
          drawH = availH;
          drawW = availH * ratio;
        }
        const ix = cx - drawW / 2;
        const iy = lineY - drawH - 0.8;
        doc.addImage(slot.signatureDataUrl, 'PNG', ix, iy, drawW, drawH);
      } catch {
        // Ignore malformed signature image cleanly
      }
    }

    doc.line(sx + 6, lineY, sx + colW - 6, lineY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE_900);
    doc.text(cleanControlledText(slot.name), cx, lineY + 3.6, { align: 'center', maxWidth: colW - 4 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...SLATE_600);
    doc.text(cleanControlledText(slot.role), cx, lineY + 6.9, { align: 'center', maxWidth: colW - 4 });

    doc.setFontSize(5.8);
    doc.setTextColor(...SLATE_500);
    doc.text(cleanControlledText(slot.organization), cx, lineY + 9.9, {
      align: 'center',
      maxWidth: colW - 4,
    });

    if (slot.signatureSignedAt) {
      doc.setFontSize(5.2);
      doc.setTextColor(71, 85, 105);
      doc.text(cleanControlledText(`Firmado: ${slot.signatureSignedAt}`), cx, lineY + 12.6, {
        align: 'center',
        maxWidth: colW - 4,
      });
    }
  });

  return y + boxH;
}

/**
 * Draws a clean full-perimeter bordered callout box (no thick left stripe).
 */
export function drawControlledCalloutBox(
  doc: jsPDF,
  y: number,
  marginX: number,
  usableW: number,
  lead: string,
  body: string,
  tone: 'amber' | 'emerald' | 'slate' = 'amber'
): number {
  const palette =
    tone === 'emerald'
      ? { fill: [236, 253, 245] as const, border: [5, 150, 105] as const, lead: [6, 95, 70] as const, text: [6, 78, 59] as const }
      : tone === 'slate'
        ? { fill: [248, 250, 252] as const, border: [148, 163, 184] as const, lead: [15, 23, 42] as const, text: [30, 41, 59] as const }
        : { fill: [255, 251, 235] as const, border: [217, 119, 6] as const, lead: [146, 64, 14] as const, text: [69, 26, 3] as const };

  const cleanLead = cleanControlledText(lead);
  const leadWithSpace = cleanLead ? `${cleanLead} ` : '';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  const noteLines = doc.splitTextToSize(
    cleanControlledText(`${leadWithSpace}${body}`),
    usableW - 7
  ) as string[];
  const boxH = Math.max(13, noteLines.length * 3.85 + 5.0);

  doc.setFillColor(palette.fill[0], palette.fill[1], palette.fill[2]);
  doc.setDrawColor(palette.border[0], palette.border[1], palette.border[2]);
  doc.setLineWidth(0.4);
  doc.rect(marginX, y, usableW, boxH, 'FD');

  let noteY = y + 4.8;
  noteLines.forEach((line, idx) => {
    if (idx === 0 && leadWithSpace && line.startsWith(leadWithSpace)) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(palette.lead[0], palette.lead[1], palette.lead[2]);
      doc.text(leadWithSpace, marginX + 3.5, noteY);
      const lw = doc.getTextWidth(leadWithSpace);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(palette.text[0], palette.text[1], palette.text[2]);
      doc.text(line.slice(leadWithSpace.length), marginX + 3.5 + lw, noteY);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(palette.text[0], palette.text[1], palette.text[2]);
      doc.text(line, marginX + 3.5, noteY);
    }
    noteY += 3.85;
  });

  return y + boxH;
}

/**
 * Stamps dynamic `p de total` inside the controlled header's `Página:` cell
 * (for pages in `pageNumbersWithHeader`, defaulting to all pages) and renders
 * the matching institutional footer hairline on every page.
 */
export function stampControlledDocPaginationAndFooter(
  doc: jsPDF,
  opts: {
    geom: ControlledHeaderGeometry;
    documentCode: string;
    revision?: string;
    dateLabel: string;
    companyName?: string;
    companyRif?: string;
    extraNote?: string;
    pageNumbersWithHeader?: Iterable<number>;
    footerLineOffset?: number;
    footerTextOffset?: number;
    fontSize?: number;
    skipFooter?: boolean;
  }
): void {
  const { geom } = opts;
  const totalPages = doc.getNumberOfPages();
  const headerPages = opts.pageNumbersWithHeader
    ? new Set<number>(opts.pageNumbersWithHeader)
    : null;
  const companyFull = (opts.companyName || INSTITUTIONAL_META.empresa).toUpperCase();
  const rif = opts.companyRif || INSTITUTIONAL_META.rif;
  const rev = (opts.revision ?? '00').trim() || '00';
  const lineOffset = opts.footerLineOffset ?? (geom.compact ? 9.2 : 13.0);
  const textOffset = opts.footerTextOffset ?? (geom.compact ? 5.6 : 9.0);
  const fontSize = opts.fontSize ?? (geom.compact ? 5.7 : 7.0);

  const parts = [companyFull, rif, opts.documentCode, `Rev. ${rev}`, opts.dateLabel];
  if (opts.extraNote) parts.push(opts.extraNote);
  const leftFooter = cleanControlledText(parts.filter(Boolean).join(' · '));

  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();

    if (!headerPages || headerPages.has(p)) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(geom.pageFontSize);
      doc.setTextColor(...SLATE_800);
      doc.text(`${p} de ${totalPages}`, geom.pageValueX, geom.pageValueY);
    }

    if (!opts.skipFooter) {
      const mX = geom.marginX;
      const rightX = pageW - mX;
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.25);
      doc.line(mX, pageH - lineOffset, rightX, pageH - lineOffset);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(...SLATE_500);
      doc.text(leftFooter, mX, pageH - textOffset, { maxWidth: rightX - mX - 28 });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...SLATE_700);
      doc.text(`Página ${p} de ${totalPages}`, rightX, pageH - textOffset, { align: 'right' });
    }
  }
}
