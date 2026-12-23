import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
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
  VerticalAlignTable,
  WidthType,
} from 'docx';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { DigitalSignatureRecord, formatSignatureTimestamp } from '../data/cierreT2307Data';
import { ComunicadoParalizacionState } from '../data/comunicadoParalizacionData';
import {
  ControlledSignatureSlot,
  cleanControlledText,
  computeControlledHeaderGeometry,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  formatControlledDateLongEs,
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
const BORDER: [number, number, number] = [203, 213, 225];
const BG_SOFT: [number, number, number] = [248, 250, 252];
const BG_MUTED: [number, number, number] = [241, 245, 249];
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
const COLOR_HEAD_SECONDARY = '0F375F';
const COLOR_BRAND_RED = 'B91C1C';
const COLOR_AMBER_BG = 'FFFBEB';
const COLOR_AMBER_BORDER = 'D97706';
const COLOR_AMBER_LEAD = '92400E';
const COLOR_AMBER_TEXT = '451A03';

const BORDER_THIN = { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER } as const;
const BORDER_AMBER = { style: BorderStyle.SINGLE, size: 8, color: COLOR_AMBER_BORDER } as const;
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
  if (currentY + needed <= PAGE_H_MM - 18) return currentY;
  doc.addPage();
  return onNewPage();
}

function buildEndDateYmd(startYmd: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(startYmd.trim());
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + Math.max(0, days - 1));
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

function buildSignatureSlots(state: ComunicadoParalizacionState): ControlledSignatureSlot[] {
  const toSlot = (
    label: string,
    name: string,
    role: string,
    organization: string,
    sig?: DigitalSignatureRecord
  ): ControlledSignatureSlot => ({
    label,
    name,
    role,
    organization,
    signatureDataUrl: sig?.dataUrl,
    signatureWidth: sig?.width,
    signatureHeight: sig?.height,
    signatureSignedAt: sig?.signedAt ? formatSignatureTimestamp(sig.signedAt) : undefined,
  });

  return [
    toSlot(
      'Elaborado / Remitente',
      state.senderName,
      state.senderRole,
      INSTITUTIONAL_META.empresa,
      state.signatures.elaborado
    ),
    toSlot(
      'Recibido por (PDVSA)',
      state.recipientName,
      state.recipientRole,
      state.recipientOrg,
      state.signatures.recibido
    ),
    toSlot(
      'Conocimiento (PDVSA)',
      state.pdvsaCcName,
      state.pdvsaCcRole,
      state.recipientOrg,
      state.signatures.conocimiento
    ),
  ];
}

function drawParagraphBlock(
  doc: jsPDF,
  y: number,
  text: string,
  fontSize: number,
  lineHeight: number,
  onNewPage: () => number,
  options?: { bold?: boolean; color?: [number, number, number] }
): number {
  doc.setFont('helvetica', options?.bold ? 'bold' : 'normal');
  doc.setFontSize(fontSize);
  const rgb = options?.color ?? SLATE_800;
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);

  const lines = doc.splitTextToSize(cleanControlledText(text), USABLE_W_MM) as string[];
  let cursor = y;
  lines.forEach((line) => {
    cursor = ensureSpace(doc, cursor, lineHeight + 2, onNewPage);
    doc.text(line, MARGIN_X_MM, cursor + fontSize * 0.35);
    cursor += lineHeight;
  });
  return cursor;
}

export function buildComunicadoParalizacionPdfBlob(
  state: ComunicadoParalizacionState
): { blob: Blob; fileName: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const dateSlash = formatControlledDateSlash(state.dateYmd);
  const dateLong = formatControlledDateLongEs(state.dateYmd);
  const endDateYmd = buildEndDateYmd(state.startDateYmd, state.durationDays);
  const endDateSlash = endDateYmd ? formatControlledDateSlash(endDateYmd) : '';
  const headerOpts = {
    title: 'COMUNICADO OFICIAL — PARALIZACIÓN PROVISIONAL',
    subtitle: `Solicitud de Formato PDVSA y Entrega de Anexos Certificados · Contrato ${state.contractNumber} · ${state.tankCode}`,
    documentCode: state.documentCode,
    revision: state.revision,
    issueDateLabel: dateSlash,
  };
  const headerGeom = computeControlledHeaderGeometry(doc, headerOpts);
  const drawHeader = () => {
    drawControlledDocHeader(doc, headerOpts, headerGeom);
    return headerGeom.contentTopY;
  };

  let y = drawHeader();

  // Place & Date + Correlativo line
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...HEAD_SECONDARY);
  doc.text(cleanControlledText(`N° ${state.correlativo}`), MARGIN_X_MM, y + 3);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_700);
  doc.text(
    cleanControlledText(`Guatire, ${dateLong}`),
    MARGIN_X_MM + USABLE_W_MM,
    y + 3,
    { align: 'right' }
  );
  y += 6.5;

  // Recipient & Control Metadata Table
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.7,
      cellPadding: 2.0,
      lineColor: BORDER,
      lineWidth: 0.25,
      textColor: SLATE_800,
      valign: 'top',
    },
    columnStyles: {
      0: { cellWidth: 32, fillColor: BG_MUTED, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: USABLE_W_MM / 2 - 32 },
      2: { cellWidth: 32, fillColor: BG_MUTED, fontStyle: 'bold', textColor: SLATE_900 },
      3: { cellWidth: USABLE_W_MM / 2 - 32 },
    },
    body: [
      [
        'PARA / ATN.:',
        cleanControlledText(`${state.recipientName}\n${state.recipientRole}\n${state.recipientOrg}`),
        'CONTRATO N°:',
        cleanControlledText(`${state.contractNumber}\nEsp.: ${state.specRef}`),
      ],
      [
        'DE:',
        cleanControlledText(`${state.senderName}\n${state.senderRole}\n${INSTITUTIONAL_META.empresa}`),
        'TANQUE / PLANTA:',
        cleanControlledText(`${state.tankCode}\n${state.location}`),
      ],
      [
        'MODALIDAD:',
        cleanControlledText(`${state.stoppageType} (Mutuo Acuerdo)\nNo definitiva`),
        'LAPSO PROPUESTO:',
        cleanControlledText(
          `Hasta ${state.durationDays} días continuos (<= 20 días)\nDesde: ${formatControlledDateSlash(state.startDateYmd)}${endDateSlash ? ` hasta ${endDateSlash}` : ''}`
        ),
      ],
      [
        'REFERENCIAS:',
        {
          colSpan: 3,
          content: cleanControlledText(
            `${state.cartaEntregaRef} · Minuta Técnica: ${state.minutaRef}`
          ),
        },
      ],
      [
        'CON COPIA (C.C.):',
        { colSpan: 3, content: cleanControlledText(state.ccRecipients) },
      ],
      [
        'ASUNTO:',
        {
          colSpan: 3,
          content: cleanControlledText(state.subject),
          styles: { fontStyle: 'bold', textColor: SLATE_900, fillColor: BG_SOFT },
        },
      ],
    ],
  });
  y = getLastY(doc, y) + 5;

  // Formal Greeting + Opening
  y = drawParagraphBlock(doc, y, state.greetingText, 8.6, 4.4, drawHeader, {
    bold: true,
    color: SLATE_900,
  });
  y += 1.5;
  y = drawParagraphBlock(doc, y, state.openingParagraph, 8.2, 4.1, drawHeader);
  y += 3.5;

  // 1. Background
  y = ensureSpace(doc, y, 24, drawHeader);
  y = drawControlledSectionHeading(
    doc,
    y,
    '1. ANTECEDENTES Y REFERENCIA DOCUMENTAL EN CARPETA',
    MARGIN_X_MM,
    USABLE_W_MM,
    { fontSize: 8.6 }
  );
  y = drawParagraphBlock(doc, y, state.backgroundParagraph, 8.2, 4.1, drawHeader);
  y += 3.5;

  // 2. Provisional Stoppage Proposal
  y = ensureSpace(doc, y, 30, drawHeader);
  y = drawControlledSectionHeading(
    doc,
    y,
    `2. PROPUESTA DE PARALIZACIÓN PROVISIONAL DE MUTUO ACUERDO (HASTA ${state.durationDays} DÍAS)`,
    MARGIN_X_MM,
    USABLE_W_MM,
    { fontSize: 8.6 }
  );
  y = drawParagraphBlock(doc, y, state.proposalParagraph, 8.2, 4.1, drawHeader);
  y += 2.5;

  // Highlight Callout Box
  y = ensureSpace(doc, y, 22, drawHeader);
  y = drawControlledCalloutBox(
    doc,
    y,
    MARGIN_X_MM,
    USABLE_W_MM,
    'SOLICITUD DEL FORMATO OFICIAL PDVSA:',
    state.formatRequestParagraph,
    'amber'
  );
  y += 4;

  // 3. Delivered Documents / Annexes
  if (state.deliveredDocuments.length > 0) {
    y = ensureSpace(doc, y, 34, drawHeader);
    y = drawControlledSectionHeading(
      doc,
      y,
      '3. ANEXOS Y DOCUMENTOS ENTREGADOS (NOTA DE ENTREGA — TANQUE T23-07)',
      MARGIN_X_MM,
      USABLE_W_MM,
      { fontSize: 8.6 }
    );
    y = drawParagraphBlock(doc, y, state.deliveredDocsIntro, 8.1, 4.0, drawHeader);
    y += 2.2;

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X_MM, right: MARGIN_X_MM },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: 2.1,
        lineColor: BORDER,
        lineWidth: 0.25,
        textColor: SLATE_800,
        valign: 'middle',
      },
      headStyles: {
        fillColor: HEAD_SECONDARY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5,
        halign: 'center',
      },
      columnStyles: {
        0: { cellWidth: 13, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: USABLE_W_MM - 69 },
        3: { cellWidth: 19, halign: 'center', fontStyle: 'bold' },
        4: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
      },
      head: [['Ítem', 'Partida', 'Descripción', 'Unidad', 'Cant.']],
      body: state.deliveredDocuments.map((d) => [
        cleanControlledText(d.item),
        cleanControlledText(d.partida),
        cleanControlledText(d.descripcion),
        cleanControlledText(d.unidad),
        cleanControlledText(d.cantidad),
      ]),
      didDrawPage: (data) => {
        if (data.pageNumber > 1) {
          drawHeader();
        }
      },
    });
    y = getLastY(doc, y) + 4;
  }

  // Closing
  y = ensureSpace(doc, y, 16, drawHeader);
  y = drawParagraphBlock(doc, y, state.closingParagraph, 8.2, 4.1, drawHeader);
  y += 4;

  // 4. Signatures & Acknowledgment Strip (3 slots, no Samuel)
  y = ensureSpace(doc, y, 52, drawHeader);
  y = drawControlledSectionHeading(
    doc,
    y,
    '4. CONSTANCIA DE EMISIÓN Y ACUSE DE RECIBO',
    MARGIN_X_MM,
    USABLE_W_MM,
    { fontSize: 8.6 }
  );
  y = drawControlledSignatureStrip(doc, y, MARGIN_X_MM, USABLE_W_MM, buildSignatureSlots(state), {
    boxH: 36,
  });

  if (state.receivedDateText.trim()) {
    y += 2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_700);
    doc.text(
      cleanControlledText(`Fecha / hora de recepción registrada: ${state.receivedDateText}`),
      MARGIN_X_MM,
      y + 3
    );
  }

  stampControlledDocPaginationAndFooter(doc, {
    geom: headerGeom,
    documentCode: state.documentCode,
    revision: state.revision,
    dateLabel: dateSlash,
    extraNote: `Contrato ${state.contractNumber} · ${state.tankCode}`,
  });

  const safeCode = state.documentCode.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fileName = `Comunicado_Paralizacion_Provisional_${safeCode}.pdf`;
  return { blob: doc.output('blob'), fileName };
}

export function exportComunicadoParalizacionPdf(state: ComunicadoParalizacionState): string {
  const { blob, fileName } = buildComunicadoParalizacionPdfBlob(state);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}

// ---------------------------------------------------------------------------
// WORD (.docx) EXPORT
// ---------------------------------------------------------------------------

function makeCell(
  children: Paragraph[],
  opts?: {
    widthTwips?: number;
    fill?: string;
    colSpan?: number;
    valign?: (typeof VerticalAlignTable)[keyof typeof VerticalAlignTable];
    pad?: { top?: number; bottom?: number; left?: number; right?: number };
    borders?: ITableCellBorders;
  }
): TableCell {
  return new TableCell({
    width: opts?.widthTwips ? { size: opts.widthTwips, type: WidthType.DXA } : undefined,
    columnSpan: opts?.colSpan,
    verticalAlign: opts?.valign ?? VerticalAlign.TOP,
    shading: opts?.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    borders: opts?.borders ?? GRID_BORDERS,
    margins: {
      top: opts?.pad?.top ?? 70,
      bottom: opts?.pad?.bottom ?? 70,
      left: opts?.pad?.left ?? 100,
      right: opts?.pad?.right ?? 100,
    },
    children,
  });
}

function makeTextPara(
  text: string,
  opts?: {
    bold?: boolean;
    color?: string;
    sizePt?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    spaceBefore?: number;
    spaceAfter?: number;
  }
): Paragraph {
  return new Paragraph({
    alignment: opts?.align ?? AlignmentType.LEFT,
    spacing: {
      before: opts?.spaceBefore ?? 0,
      after: opts?.spaceAfter ?? 60,
    },
    children: [
      new TextRun({
        text,
        font: FONT_FAMILY,
        bold: opts?.bold ?? false,
        color: opts?.color ?? COLOR_SLATE_800,
        size: Math.round((opts?.sizePt ?? 9.5) * 2),
      }),
    ],
  });
}

function makeSectionHeadingPara(title: string): Paragraph {
  return new Paragraph({
    spacing: { before: 180, after: 80 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR_HEAD_SECONDARY },
    },
    children: [
      new TextRun({
        text: title,
        font: FONT_FAMILY,
        bold: true,
        color: COLOR_HEAD_SECONDARY,
        size: 19,
      }),
    ],
  });
}

function buildDocxHeaderTable(
  state: ComunicadoParalizacionState,
  dateSlash: string
): Table {
  const logoColW = 1950;
  const ctrlColW = 3000;
  const centerColW = USABLE_W_TWIPS - logoColW - ctrlColW;

  const logoBytes = dataUrlToUint8Array(`data:image/png;base64,${OFFICIAL_LOGO_PNG_BASE64}`);
  const logoW = 92;
  const logoH = Math.round(logoW / OFFICIAL_LOGO_ASPECT_RATIO);

  const ctrlRows: Array<[string, string, boolean]> = [
    ['Código:', state.documentCode, true],
    ['Revisión:', state.revision, true],
    ['Emisión:', dateSlash, false],
  ];

  const ctrlTable = new Table({
    width: { size: ctrlColW, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      ...ctrlRows.map(
        ([label, val, isBold]) =>
          new TableRow({
            children: [
              makeCell(
                [makeTextPara(label, { bold: true, sizePt: 8, color: COLOR_SLATE_900, spaceAfter: 0 })],
                { widthTwips: 1050, fill: COLOR_BG_MUTED, pad: { top: 45, bottom: 45, left: 70, right: 60 } }
              ),
              makeCell(
                [makeTextPara(val, { bold: isBold, sizePt: 8, color: COLOR_SLATE_800, spaceAfter: 0 })],
                { widthTwips: ctrlColW - 1050, pad: { top: 45, bottom: 45, left: 70, right: 60 } }
              ),
            ],
          })
      ),
      new TableRow({
        children: [
          makeCell(
            [makeTextPara('Página:', { bold: true, sizePt: 8, color: COLOR_SLATE_900, spaceAfter: 0 })],
            { widthTwips: 1050, fill: COLOR_BG_MUTED, pad: { top: 45, bottom: 45, left: 70, right: 60 } }
          ),
          makeCell(
            [
              new Paragraph({
                spacing: { after: 0 },
                children: [
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_FAMILY, size: 16, color: COLOR_SLATE_800 }),
                  new TextRun({ text: ' de ', font: FONT_FAMILY, size: 16, color: COLOR_SLATE_800 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_FAMILY, size: 16, color: COLOR_SLATE_800 }),
                ],
              }),
            ],
            { widthTwips: ctrlColW - 1050, pad: { top: 45, bottom: 45, left: 70, right: 60 } }
          ),
        ],
      }),
    ],
  });

  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          makeCell(
            [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 0 },
                children: [
                  new ImageRun({
                    data: logoBytes,
                    transformation: { width: logoW, height: logoH },
                    type: 'png',
                  }),
                ],
              }),
            ],
            { widthTwips: logoColW, valign: VerticalAlign.CENTER, pad: { top: 60, bottom: 60, left: 60, right: 60 } }
          ),
          makeCell(
            [
              makeTextPara(
                `${INSTITUTIONAL_META.empresa.toUpperCase()} | ${INSTITUTIONAL_META.rif}`,
                { bold: true, color: COLOR_BRAND_RED, sizePt: 8, spaceAfter: 25 }
              ),
              makeTextPara('COMUNICADO OFICIAL — PARALIZACIÓN PROVISIONAL', {
                bold: true,
                color: COLOR_SLATE_900,
                sizePt: 11,
                spaceAfter: 20,
              }),
              makeTextPara(
                `Solicitud de Formato PDVSA y Entrega de Anexos Certificados · Contrato ${state.contractNumber} · ${state.tankCode}`,
                { color: COLOR_SLATE_500, sizePt: 7.5, spaceAfter: 0 }
              ),
            ],
            { widthTwips: centerColW, valign: VerticalAlign.CENTER, pad: { top: 70, bottom: 70, left: 120, right: 100 } }
          ),
          new TableCell({
            width: { size: ctrlColW, type: WidthType.DXA },
            borders: GRID_BORDERS,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            verticalAlign: VerticalAlign.CENTER,
            children: [ctrlTable],
          }),
        ],
      }),
    ],
  });
}

function buildSignatureCell(
  label: string,
  name: string,
  role: string,
  org: string,
  widthTwips: number,
  sig?: DigitalSignatureRecord
): TableCell {
  const paras: Paragraph[] = [
    makeTextPara(label, {
      bold: true,
      sizePt: 7.5,
      color: COLOR_SLATE_700,
      align: AlignmentType.CENTER,
      spaceAfter: 60,
    }),
  ];

  if (sig?.dataUrl) {
    try {
      const isJpeg = sig.dataUrl.startsWith('data:image/jpeg');
      const imgBytes = dataUrlToUint8Array(sig.dataUrl);
      const ratio = (sig.width || 240) / Math.max(1, sig.height || 90);
      const maxH = 44;
      const maxW = 126;
      let w = maxW;
      let h = Math.round(w / ratio);
      if (h > maxH) {
        h = maxH;
        w = Math.round(h * ratio);
      }
      paras.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 20, after: 40 },
          children: [
            new ImageRun({
              data: imgBytes,
              transformation: { width: w, height: h },
              type: isJpeg ? 'jpg' : 'png',
            }),
          ],
        })
      );
    } catch {
      paras.push(makeTextPara(' ', { spaceAfter: 360 }));
    }
  } else {
    paras.push(makeTextPara(' ', { spaceAfter: 360 }));
  }

  paras.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      border: { top: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' } },
      spacing: { before: 20, after: 20 },
      children: [new TextRun({ text: name, font: FONT_FAMILY, bold: true, size: 16, color: COLOR_SLATE_900 })],
    }),
    makeTextPara(role, { sizePt: 7.5, color: COLOR_SLATE_700, align: AlignmentType.CENTER, spaceAfter: 10 }),
    makeTextPara(org, { sizePt: 7, color: COLOR_SLATE_500, align: AlignmentType.CENTER, spaceAfter: 0 })
  );

  if (sig?.signedAt) {
    paras.push(
      makeTextPara(`Firmado: ${formatSignatureTimestamp(sig.signedAt)}`, {
        sizePt: 6.5,
        color: COLOR_SLATE_500,
        align: AlignmentType.CENTER,
        spaceAfter: 0,
      })
    );
  }

  return makeCell(paras, {
    widthTwips,
    fill: COLOR_BG_SOFT,
    valign: VerticalAlign.BOTTOM,
    pad: { top: 80, bottom: 80, left: 70, right: 70 },
  });
}

export async function buildComunicadoParalizacionDocxBlob(
  state: ComunicadoParalizacionState
): Promise<{ blob: Blob; fileName: string }> {
  const dateSlash = formatControlledDateSlash(state.dateYmd);
  const dateLong = formatControlledDateLongEs(state.dateYmd);
  const endDateYmd = buildEndDateYmd(state.startDateYmd, state.durationDays);
  const endDateSlash = endDateYmd ? formatControlledDateSlash(endDateYmd) : '';
  const halfW = Math.floor(USABLE_W_TWIPS / 2);
  const lblW = 1850;
  const valW = halfW - lblW;
  const sigColW = Math.floor(USABLE_W_TWIPS / 3);

  const metaTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          makeCell([makeTextPara('PARA / ATN.:', { bold: true, sizePt: 8.5, spaceAfter: 0 })], { widthTwips: lblW, fill: COLOR_BG_MUTED }),
          makeCell(
            [
              makeTextPara(state.recipientName, { bold: true, sizePt: 8.5, color: COLOR_SLATE_900, spaceAfter: 10 }),
              makeTextPara(state.recipientRole, { sizePt: 8, spaceAfter: 10 }),
              makeTextPara(state.recipientOrg, { sizePt: 8, color: COLOR_SLATE_500, spaceAfter: 0 }),
            ],
            { widthTwips: valW }
          ),
          makeCell([makeTextPara('CONTRATO N°:', { bold: true, sizePt: 8.5, spaceAfter: 0 })], { widthTwips: lblW, fill: COLOR_BG_MUTED }),
          makeCell(
            [
              makeTextPara(state.contractNumber, { bold: true, sizePt: 8.5, color: COLOR_SLATE_900, spaceAfter: 10 }),
              makeTextPara(`Esp.: ${state.specRef}`, { sizePt: 8, spaceAfter: 0 }),
            ],
            { widthTwips: valW }
          ),
        ],
      }),
      new TableRow({
        children: [
          makeCell([makeTextPara('DE:', { bold: true, sizePt: 8.5, spaceAfter: 0 })], { widthTwips: lblW, fill: COLOR_BG_MUTED }),
          makeCell(
            [
              makeTextPara(state.senderName, { bold: true, sizePt: 8.5, color: COLOR_SLATE_900, spaceAfter: 10 }),
              makeTextPara(state.senderRole, { sizePt: 8, spaceAfter: 10 }),
              makeTextPara(INSTITUTIONAL_META.empresa, { sizePt: 8, color: COLOR_SLATE_500, spaceAfter: 0 }),
            ],
            { widthTwips: valW }
          ),
          makeCell([makeTextPara('TANQUE / PLANTA:', { bold: true, sizePt: 8.5, spaceAfter: 0 })], { widthTwips: lblW, fill: COLOR_BG_MUTED }),
          makeCell(
            [
              makeTextPara(state.tankCode, { bold: true, sizePt: 8.5, color: COLOR_SLATE_900, spaceAfter: 10 }),
              makeTextPara(state.location, { sizePt: 8, spaceAfter: 0 }),
            ],
            { widthTwips: valW }
          ),
        ],
      }),
      new TableRow({
        children: [
          makeCell([makeTextPara('MODALIDAD:', { bold: true, sizePt: 8.5, spaceAfter: 0 })], { widthTwips: lblW, fill: COLOR_BG_MUTED }),
          makeCell(
            [
              makeTextPara(`${state.stoppageType} (Mutuo Acuerdo)`, { bold: true, sizePt: 8.5, color: COLOR_SLATE_900, spaceAfter: 10 }),
              makeTextPara('Carácter temporal — No definitiva', { sizePt: 8, color: COLOR_SLATE_500, spaceAfter: 0 }),
            ],
            { widthTwips: valW }
          ),
          makeCell([makeTextPara('LAPSO PROPUESTO:', { bold: true, sizePt: 8.5, spaceAfter: 0 })], { widthTwips: lblW, fill: COLOR_BG_MUTED }),
          makeCell(
            [
              makeTextPara(`Hasta ${state.durationDays} días continuos (≤ 20 días)`, { bold: true, sizePt: 8.5, color: COLOR_SLATE_900, spaceAfter: 10 }),
              makeTextPara(
                `Desde: ${formatControlledDateSlash(state.startDateYmd)}${endDateSlash ? ` hasta ${endDateSlash}` : ''}`,
                { sizePt: 8, spaceAfter: 0 }
              ),
            ],
            { widthTwips: valW }
          ),
        ],
      }),
      new TableRow({
        children: [
          makeCell([makeTextPara('REFERENCIAS:', { bold: true, sizePt: 8.5, spaceAfter: 0 })], { widthTwips: lblW, fill: COLOR_BG_MUTED }),
          makeCell(
            [makeTextPara(`${state.cartaEntregaRef} · Minuta Técnica: ${state.minutaRef}`, { sizePt: 8, spaceAfter: 0 })],
            { widthTwips: USABLE_W_TWIPS - lblW, colSpan: 3 }
          ),
        ],
      }),
      new TableRow({
        children: [
          makeCell([makeTextPara('CON COPIA (C.C.):', { bold: true, sizePt: 8.5, spaceAfter: 0 })], { widthTwips: lblW, fill: COLOR_BG_MUTED }),
          makeCell(
            [makeTextPara(state.ccRecipients, { sizePt: 8, spaceAfter: 0 })],
            { widthTwips: USABLE_W_TWIPS - lblW, colSpan: 3 }
          ),
        ],
      }),
      new TableRow({
        children: [
          makeCell([makeTextPara('ASUNTO:', { bold: true, sizePt: 8.5, spaceAfter: 0 })], { widthTwips: lblW, fill: COLOR_BG_MUTED }),
          makeCell(
            [makeTextPara(state.subject, { bold: true, sizePt: 8.5, color: COLOR_SLATE_900, spaceAfter: 0 })],
            { widthTwips: USABLE_W_TWIPS - lblW, colSpan: 3, fill: COLOR_BG_SOFT }
          ),
        ],
      }),
    ],
  });

  const deliveredTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell([makeTextPara('Ítem', { bold: true, color: 'FFFFFF', sizePt: 8.5, align: AlignmentType.CENTER, spaceAfter: 0 })], { widthTwips: 760, fill: COLOR_HEAD_SECONDARY }),
          makeCell([makeTextPara('Partida', { bold: true, color: 'FFFFFF', sizePt: 8.5, align: AlignmentType.CENTER, spaceAfter: 0 })], { widthTwips: 1180, fill: COLOR_HEAD_SECONDARY }),
          makeCell([makeTextPara('Descripción', { bold: true, color: 'FFFFFF', sizePt: 8.5, spaceAfter: 0 })], { widthTwips: USABLE_W_TWIPS - 4040, fill: COLOR_HEAD_SECONDARY }),
          makeCell([makeTextPara('Unidad', { bold: true, color: 'FFFFFF', sizePt: 8.5, align: AlignmentType.CENTER, spaceAfter: 0 })], { widthTwips: 1100, fill: COLOR_HEAD_SECONDARY }),
          makeCell([makeTextPara('Cant.', { bold: true, color: 'FFFFFF', sizePt: 8.5, align: AlignmentType.CENTER, spaceAfter: 0 })], { widthTwips: 1000, fill: COLOR_HEAD_SECONDARY }),
        ],
      }),
      ...state.deliveredDocuments.map(
        (d) =>
          new TableRow({
            children: [
              makeCell([makeTextPara(d.item, { bold: true, sizePt: 8.5, align: AlignmentType.CENTER, spaceAfter: 0 })], { widthTwips: 760, valign: VerticalAlign.CENTER }),
              makeCell([makeTextPara(d.partida, { bold: true, sizePt: 8.5, align: AlignmentType.CENTER, spaceAfter: 0 })], { widthTwips: 1180, valign: VerticalAlign.CENTER }),
              makeCell([makeTextPara(d.descripcion, { sizePt: 8.5, spaceAfter: 0 })], { widthTwips: USABLE_W_TWIPS - 4040, valign: VerticalAlign.CENTER }),
              makeCell([makeTextPara(d.unidad, { bold: true, sizePt: 8.5, align: AlignmentType.CENTER, spaceAfter: 0 })], { widthTwips: 1100, valign: VerticalAlign.CENTER }),
              makeCell([makeTextPara(d.cantidad, { bold: true, sizePt: 8.5, align: AlignmentType.CENTER, spaceAfter: 0 })], { widthTwips: 1000, valign: VerticalAlign.CENTER }),
            ],
          })
      ),
    ],
  });

  const calloutTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          makeCell(
            [
              new Paragraph({
                spacing: { after: 0 },
                children: [
                  new TextRun({
                    text: 'SOLICITUD DEL FORMATO OFICIAL PDVSA: ',
                    font: FONT_FAMILY,
                    bold: true,
                    color: COLOR_AMBER_LEAD,
                    size: 18,
                  }),
                  new TextRun({
                    text: state.formatRequestParagraph,
                    font: FONT_FAMILY,
                    color: COLOR_AMBER_TEXT,
                    size: 18,
                  }),
                ],
              }),
            ],
            {
              widthTwips: USABLE_W_TWIPS,
              fill: COLOR_AMBER_BG,
              pad: { top: 110, bottom: 110, left: 150, right: 150 },
              borders: {
                top: BORDER_AMBER,
                bottom: BORDER_AMBER,
                left: BORDER_AMBER,
                right: BORDER_AMBER,
              },
            }
          ),
        ],
      }),
    ],
  });

  const sigTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          buildSignatureCell(
            'Elaborado / Remitente',
            state.senderName,
            state.senderRole,
            INSTITUTIONAL_META.empresa,
            sigColW,
            state.signatures.elaborado
          ),
          buildSignatureCell(
            'Recibido por (PDVSA)',
            state.recipientName,
            state.recipientRole,
            state.recipientOrg,
            sigColW,
            state.signatures.recibido
          ),
          buildSignatureCell(
            'Conocimiento (PDVSA)',
            state.pdvsaCcName,
            state.pdvsaCcRole,
            state.recipientOrg,
            USABLE_W_TWIPS - sigColW * 2,
            state.signatures.conocimiento
          ),
        ],
      }),
    ],
  });

  const children: Array<Paragraph | Table> = [
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: Math.floor(USABLE_W_TWIPS / 2), type: WidthType.DXA },
              borders: {
                top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              },
              children: [
                makeTextPara(`N° ${state.correlativo}`, {
                  bold: true,
                  color: COLOR_HEAD_SECONDARY,
                  sizePt: 9.5,
                  spaceAfter: 60,
                }),
              ],
            }),
            new TableCell({
              width: { size: Math.ceil(USABLE_W_TWIPS / 2), type: WidthType.DXA },
              borders: {
                top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              },
              children: [
                makeTextPara(`Guatire, ${dateLong}`, {
                  color: COLOR_SLATE_700,
                  sizePt: 9.5,
                  align: AlignmentType.RIGHT,
                  spaceAfter: 60,
                }),
              ],
            }),
          ],
        }),
      ],
    }),
    metaTable,
    makeTextPara(state.greetingText, {
      bold: true,
      color: COLOR_SLATE_900,
      sizePt: 9.5,
      spaceBefore: 140,
      spaceAfter: 60,
    }),
    makeTextPara(state.openingParagraph, { align: AlignmentType.JUSTIFIED, sizePt: 9.5 }),
    makeSectionHeadingPara('1. ANTECEDENTES Y REFERENCIA DOCUMENTAL EN CARPETA'),
    makeTextPara(state.backgroundParagraph, { align: AlignmentType.JUSTIFIED, sizePt: 9.5 }),
    makeSectionHeadingPara(
      `2. PROPUESTA DE PARALIZACIÓN PROVISIONAL DE MUTUO ACUERDO (HASTA ${state.durationDays} DÍAS)`
    ),
    makeTextPara(state.proposalParagraph, { align: AlignmentType.JUSTIFIED, sizePt: 9.5, spaceAfter: 90 }),
    calloutTable,
  ];

  if (state.deliveredDocuments.length > 0) {
    children.push(
      makeSectionHeadingPara('3. ANEXOS Y DOCUMENTOS ENTREGADOS (NOTA DE ENTREGA — TANQUE T23-07)'),
      makeTextPara(state.deliveredDocsIntro, { align: AlignmentType.JUSTIFIED, sizePt: 9.5, spaceAfter: 80 }),
      deliveredTable
    );
  }

  children.push(
    makeTextPara(state.closingParagraph, {
      align: AlignmentType.JUSTIFIED,
      sizePt: 9.5,
      spaceBefore: 140,
      spaceAfter: 100,
    }),
    makeSectionHeadingPara('4. CONSTANCIA DE EMISIÓN Y ACUSE DE RECIBO'),
    sigTable
  );

  if (state.receivedDateText.trim()) {
    children.push(
      makeTextPara(`Fecha / hora de recepción registrada: ${state.receivedDateText}`, {
        sizePt: 8.5,
        color: COLOR_SLATE_700,
        spaceBefore: 60,
      })
    );
  }

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_WIDTH_TWIPS, height: PAGE_HEIGHT_TWIPS },
            margin: {
              top: 1500,
              bottom: 900,
              left: MARGIN_X_TWIPS,
              right: MARGIN_X_TWIPS,
              header: 360,
              footer: 420,
            },
          },
        },
        headers: {
          default: new Header({
            children: [buildDocxHeaderTable(state, dateSlash)],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER } },
                spacing: { before: 60, after: 0 },
                children: [
                  new TextRun({
                    text: `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.rif} · ${state.documentCode} · Rev. ${state.revision} · ${dateSlash} · Contrato ${state.contractNumber} (${state.tankCode})`,
                    font: FONT_FAMILY,
                    size: 15,
                    color: COLOR_SLATE_500,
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

  const blob = await Packer.toBlob(wordDoc);
  const safeCode = state.documentCode.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fileName = `Comunicado_Paralizacion_Provisional_${safeCode}.docx`;
  return { blob, fileName };
}

export async function exportComunicadoParalizacionDocx(
  state: ComunicadoParalizacionState
): Promise<string> {
  const { blob, fileName } = await buildComunicadoParalizacionDocxBlob(state);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}
