import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  HeightRule,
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
  DigitalSignatureRecord,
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
import { CHECKLIST_T2307_DOC_CODE } from './cierreT2307PdfExport';
import { formatControlledDateSlash } from './controlledDocPdfHeader';
import { OFFICIAL_LOGO_ASPECT_RATIO, OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';
import { LoadedPdfPhoto, loadResizedJpegDataUrl } from './t2307RetorquePdfExport';
import { dataUrlToUint8Array } from './testigosValuacionData';

export interface DocxImageBinary {
  bytes: Uint8Array;
  width: number;
  height: number;
  type: 'jpg' | 'png';
}

// Letter portrait: 8.5 x 11 in = 12240 x 15840 twips.
// Left/right margins = 790 twips (~13.9 mm) -> usable width = 10660 twips (~188 mm).
const PAGE_WIDTH_TWIPS = 12240;
const PAGE_HEIGHT_TWIPS = 15840;
const MARGIN_X_TWIPS = 790;
const USABLE_W_TWIPS = PAGE_WIDTH_TWIPS - MARGIN_X_TWIPS * 2; // 10660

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

const BORDER_THIN = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: COLOR_BORDER,
} as const;

const BORDER_NONE = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
} as const;

const GRID_BORDERS = {
  top: BORDER_THIN,
  bottom: BORDER_THIN,
  left: BORDER_THIN,
  right: BORDER_THIN,
};

const DRAIN_KEY_PHOTO_IDS = ['ph-04', 'ph-05', 'ph-12', 'ph-13', 'ph-14', 'ph-17'];

function fitDimensions(
  srcW: number,
  srcH: number,
  maxW: number,
  maxH: number
): { width: number; height: number } {
  if (!srcW || !srcH || srcW <= 0 || srcH <= 0) {
    return { width: Math.round(maxW), height: Math.round(maxH) };
  }
  const ratio = Math.min(maxW / srcW, maxH / srcH);
  return {
    width: Math.max(16, Math.round(srcW * ratio)),
    height: Math.max(16, Math.round(srcH * ratio)),
  };
}

function getOfficialLogoBinary(): DocxImageBinary | null {
  try {
    const bytes = dataUrlToUint8Array(OFFICIAL_LOGO_PNG_BASE64);
    const height = 200;
    const width = Math.round(height * (OFFICIAL_LOGO_ASPECT_RATIO || 1.4));
    return { bytes, width, height, type: 'png' };
  } catch {
    return null;
  }
}

function loadedPhotoToDocxBinary(photo: LoadedPdfPhoto | null | undefined): DocxImageBinary | null {
  if (!photo || !photo.dataUrl || photo.width <= 0 || photo.height <= 0) return null;
  try {
    const isPng = photo.dataUrl.startsWith('data:image/png');
    return {
      bytes: dataUrlToUint8Array(photo.dataUrl),
      width: photo.width,
      height: photo.height,
      type: isPng ? 'png' : 'jpg',
    };
  } catch {
    return null;
  }
}

async function loadPhotoBinaries(
  items: DrainPhotoEvidence[],
  maxDim: number,
  quality: number
): Promise<Record<string, DocxImageBinary>> {
  const result: Record<string, DocxImageBinary> = {};
  await Promise.all(
    items.map(async (item) => {
      const loaded = await loadResizedJpegDataUrl(item.imageUrl, maxDim, quality);
      const bin = loadedPhotoToDocxBinary(loaded);
      if (bin) result[item.id] = bin;
    })
  );
  return result;
}

function makeCell(opts: {
  text?: string;
  children?: Paragraph[];
  widthDxa?: number;
  bold?: boolean;
  italic?: boolean;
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
                size: Math.round(opts.fontSizeHalfPt ?? 16),
                bold: opts.bold ?? false,
                italics: opts.italic ?? false,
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
      top: opts.margins?.top ?? 55,
      bottom: opts.margins?.bottom ?? 55,
      left: opts.margins?.left ?? 85,
      right: opts.margins?.right ?? 85,
    },
    children: paragraphs,
  });
}

function makeSectionHeading(title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    spacing: { before: 210, after: 80 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
    },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        font: FONT_FAMILY,
        size: 19,
        bold: true,
        color: COLOR_SLATE_900,
      }),
    ],
  });
}

function makeExecutiveSynthesis(text: string): Paragraph[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  return [
    new Paragraph({
      spacing: { before: 110, after: 100, line: 245 },
      children: [
        new TextRun({
          text: 'Síntesis Ejecutiva: ',
          font: FONT_FAMILY,
          size: 17,
          bold: true,
          color: COLOR_SLATE_900,
        }),
        new TextRun({
          text: trimmed,
          font: FONT_FAMILY,
          size: 17,
          color: COLOR_SLATE_800,
        }),
      ],
    }),
  ];
}

function makeCalloutBox(lead: string, body: string, tone: 'amber' | 'emerald'): Table {
  const fill = tone === 'emerald' ? 'ECFDF5' : 'FFFBEB';
  const borderColor = tone === 'emerald' ? '059669' : 'D97706';
  const leadColor = tone === 'emerald' ? '064E3B' : '78350F';
  const textColor = tone === 'emerald' ? '065F46' : '78350F';
  const border = { style: BorderStyle.SINGLE, size: 8, color: borderColor } as const;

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
            borders: { top: border, bottom: border, left: border, right: border },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill },
            margins: { top: 90, bottom: 90, left: 130, right: 130 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0, line: 240 },
                children: [
                  new TextRun({
                    text: `${lead} `,
                    font: FONT_FAMILY,
                    size: 17,
                    bold: true,
                    color: leadColor,
                  }),
                  new TextRun({
                    text: body.trim(),
                    font: FONT_FAMILY,
                    size: 17,
                    color: textColor,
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

interface KpiCard {
  value: string;
  title: string;
  subtitle?: string;
  valueColor: string;
}

function makeKpiStrip(cards: KpiCard[]): Table {
  const cols = Math.max(1, cards.length);
  const baseW = Math.floor(USABLE_W_TWIPS / cols);
  const widths = cards.map((_, i) =>
    i === cols - 1 ? USABLE_W_TWIPS - baseW * (cols - 1) : baseW
  );
  const compact = !cards.some((c) => Boolean(c.subtitle));

  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: cards.map((card, i) =>
          makeCell({
            widthDxa: widths[i],
            fillHex: COLOR_BG_SOFT,
            margins: { top: 80, bottom: 80, left: 70, right: 70 },
            children: compact
              ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 20 },
                    children: [
                      new TextRun({
                        text: card.title,
                        font: FONT_FAMILY,
                        size: 14,
                        bold: true,
                        color: COLOR_SLATE_500,
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: card.value,
                        font: FONT_FAMILY,
                        size: 21,
                        bold: true,
                        color: card.valueColor,
                      }),
                    ],
                  }),
                ]
              : [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 25 },
                    children: [
                      new TextRun({
                        text: card.value,
                        font: FONT_FAMILY,
                        size: 24,
                        bold: true,
                        color: card.valueColor,
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 20 },
                    children: [
                      new TextRun({
                        text: card.title,
                        font: FONT_FAMILY,
                        size: 16,
                        bold: true,
                        color: COLOR_SLATE_800,
                      }),
                    ],
                  }),
                  ...(card.subtitle
                    ? [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          spacing: { before: 0, after: 0 },
                          children: [
                            new TextRun({
                              text: card.subtitle,
                              font: FONT_FAMILY,
                              size: 14,
                              color: COLOR_SLATE_500,
                            }),
                          ],
                        }),
                      ]
                    : []),
                ],
          })
        ),
      }),
    ],
  });
}

function buildControlledDocxHeader(opts: {
  title: string;
  subtitle: string;
  documentCode: string;
  revision: string;
  issueDateLabel: string;
  logo: DocxImageBinary | null;
}): Header {
  const companyFull = INSTITUTIONAL_META.empresa.toUpperCase();
  const rif = INSTITUTIONAL_META.rif;
  const rev = (opts.revision || '00').trim() || '00';

  // Single 4-column table with rowSpan=4 on logo and title blocks (avoids nested table quirks in Word/LibreOffice)
  const logoColW = 1900;
  const centerColW = 5160;
  const ctrlLabelW = 1120;
  const ctrlValW = USABLE_W_TWIPS - logoColW - centerColW - ctrlLabelW; // 2480

  const logoFit = opts.logo ? fitDimensions(opts.logo.width, opts.logo.height, 108, 56) : null;

  const ctrlRows: Array<{ label: string; value?: string; isPage?: boolean; boldVal?: boolean }> = [
    { label: 'Código:', value: opts.documentCode, boldVal: true },
    { label: 'Revisión:', value: rev, boldVal: true },
    { label: 'Emisión:', value: opts.issueDateLabel },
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
            margins: { top: 60, bottom: 60, left: 60, right: 60 },
            children:
              opts.logo && logoFit
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: [
                        new ImageRun({
                          type: opts.logo.type,
                          data: opts.logo.bytes,
                          transformation: logoFit,
                        }),
                      ],
                    }),
                  ]
                : [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: companyFull,
                          font: FONT_FAMILY,
                          size: 14,
                          bold: true,
                          color: COLOR_SLATE_900,
                        }),
                      ],
                    }),
                  ],
          }),
          makeCell({
            rowSpan: 4,
            widthDxa: centerColW,
            fillHex: 'FFFFFF',
            margins: { top: 70, bottom: 70, left: 120, right: 110 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 25 },
                children: [
                  new TextRun({
                    text: `${companyFull} | ${rif}`,
                    font: FONT_FAMILY,
                    size: 15,
                    bold: true,
                    color: COLOR_BRAND_RED,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 25 },
                children: [
                  new TextRun({
                    text: opts.title.toUpperCase(),
                    font: FONT_FAMILY,
                    size: 19,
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
                    text: opts.subtitle,
                    font: FONT_FAMILY,
                    size: 14,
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
          fontSizeHalfPt: 14,
          fillHex: COLOR_BG_MUTED,
          textColor: COLOR_SLATE_900,
          margins: { top: 32, bottom: 32, left: 65, right: 50 },
        }),
        row.isPage
          ? makeCell({
              widthDxa: ctrlValW,
              fillHex: 'FFFFFF',
              margins: { top: 32, bottom: 32, left: 65, right: 55 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      children: [PageNumber.CURRENT],
                      font: FONT_FAMILY,
                      size: 14,
                      color: COLOR_SLATE_800,
                    }),
                    new TextRun({
                      text: ' de ',
                      font: FONT_FAMILY,
                      size: 14,
                      color: COLOR_SLATE_800,
                    }),
                    new TextRun({
                      children: [PageNumber.TOTAL_PAGES],
                      font: FONT_FAMILY,
                      size: 14,
                      color: COLOR_SLATE_800,
                    }),
                  ],
                }),
              ],
            })
          : makeCell({
              text: row.value ?? '',
              widthDxa: ctrlValW,
              bold: row.boldVal,
              fontSizeHalfPt: row.label === 'Código:' ? 13 : 14,
              fillHex: 'FFFFFF',
              textColor: COLOR_SLATE_900,
              margins: { top: 32, bottom: 32, left: 65, right: 55 },
            })
      );

      return new TableRow({ cantSplit: true, children: cells });
    }),
  });

  return new Header({
    children: [
      headerTable,
      new Paragraph({ spacing: { before: 0, after: 80 }, children: [] }),
    ],
  });
}

function buildControlledDocxFooter(opts: {
  documentCode: string;
  revision: string;
  dateLabel: string;
}): Footer {
  const companyFull = INSTITUTIONAL_META.empresa.toUpperCase();
  const rev = (opts.revision || '00').trim() || '00';
  const topLine = { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER } as const;
  const footerBorders = {
    top: topLine,
    bottom: BORDER_NONE,
    left: BORDER_NONE,
    right: BORDER_NONE,
  };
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
                borders: footerBorders,
                margins: { top: 65, bottom: 0, left: 0, right: 80 },
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: `${companyFull} · ${INSTITUTIONAL_META.rif} · ${opts.documentCode} · Rev. ${rev} · ${opts.dateLabel}`,
                        font: FONT_FAMILY,
                        size: 14,
                        color: COLOR_SLATE_500,
                      }),
                    ],
                  }),
                ],
              }),
              makeCell({
                widthDxa: rightW,
                borders: footerBorders,
                margins: { top: 65, bottom: 0, left: 80, right: 0 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: 'Página ',
                        font: FONT_FAMILY,
                        size: 14,
                        bold: true,
                        color: COLOR_SLATE_700,
                      }),
                      new TextRun({
                        children: [PageNumber.CURRENT],
                        font: FONT_FAMILY,
                        size: 14,
                        bold: true,
                        color: COLOR_SLATE_700,
                      }),
                      new TextRun({
                        text: ' de ',
                        font: FONT_FAMILY,
                        size: 14,
                        bold: true,
                        color: COLOR_SLATE_700,
                      }),
                      new TextRun({
                        children: [PageNumber.TOTAL_PAGES],
                        font: FONT_FAMILY,
                        size: 14,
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
      }),
    ],
  });
}

function decodeSignaturePngBinary(
  sig?: DigitalSignatureRecord
): DocxImageBinary | null {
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

function buildConformitySignatureBox(slot: MinutaSignatureSlot): Table {
  const bin = decodeSignaturePngBinary(slot.signature);
  const leftW = Math.round(USABLE_W_TWIPS * 0.6);
  const rightW = USABLE_W_TWIPS - leftW;
  const fit = bin ? fitDimensions(bin.width, bin.height, Math.round(rightW / 15) - 30, 52) : null;
  const sigDate = slot.signature?.signedAt ? formatSignatureTimestamp(slot.signature.signedAt) : '';

  const accentBorder = {
    style: BorderStyle.SINGLE,
    size: 20,
    color: COLOR_HEAD_SECONDARY,
  } as const;

  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [leftW, rightW],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            columnSpan: 2,
            width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR_BG_SOFT },
            margins: { top: 65, bottom: 55, left: 130, right: 120 },
            borders: {
              top: BORDER_THIN,
              right: BORDER_THIN,
              bottom: BORDER_THIN,
              left: accentBorder,
            },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 35, line: 210 },
                children: [
                  new TextRun({
                    text: 'FIRMA DE CONFORMIDAD',
                    font: FONT_FAMILY,
                    size: 16,
                    bold: true,
                    color: COLOR_HEAD_SECONDARY,
                  }),
                  ...(bin
                    ? [
                        new TextRun({
                          text: '   ·   FIRMADO CONFORME',
                          font: FONT_FAMILY,
                          size: 14,
                          bold: true,
                          color: '047857',
                        }),
                      ]
                    : []),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0, line: 210 },
                children: [
                  new TextRun({
                    text: 'Declaración de Conformidad: ',
                    font: FONT_FAMILY,
                    size: 14,
                    bold: true,
                    color: COLOR_SLATE_900,
                  }),
                  new TextRun({
                    text: T2307_CONFORMITY_DECLARATION,
                    font: FONT_FAMILY,
                    size: 14,
                    color: COLOR_SLATE_800,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: leftW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.BOTTOM,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR_BG_SOFT },
            margins: { top: 75, bottom: 85, left: 130, right: 120 },
            borders: {
              top: BORDER_NONE,
              right: BORDER_THIN,
              bottom: BORDER_THIN,
              left: accentBorder,
            },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 25 },
                children: [
                  new TextRun({
                    text: 'REPRESENTANTE QUE RECIBE / APRUEBA CONFORME',
                    font: FONT_FAMILY,
                    size: 12,
                    bold: true,
                    color: COLOR_SLATE_500,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 15 },
                children: [
                  new TextRun({
                    text: slot.name,
                    font: FONT_FAMILY,
                    size: 17,
                    bold: true,
                    color: COLOR_SLATE_900,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 15 },
                children: [
                  new TextRun({
                    text: `${slot.role} · ${slot.organization}`,
                    font: FONT_FAMILY,
                    size: 14,
                    color: COLOR_SLATE_700,
                  }),
                ],
              }),
              ...(sigDate
                ? [
                    new Paragraph({
                      spacing: { before: 15, after: 0 },
                      children: [
                        new TextRun({
                          text: `Fecha y hora: ${sigDate}`,
                          font: FONT_FAMILY,
                          size: 12,
                          color: '047857',
                        }),
                      ],
                    }),
                  ]
                : []),
            ],
          }),
          new TableCell({
            width: { size: rightW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.BOTTOM,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 70, bottom: 75, left: 120, right: 120 },
            borders: {
              top: BORDER_NONE,
              right: BORDER_THIN,
              bottom: BORDER_THIN,
              left: BORDER_THIN,
            },
            children: [
              bin && fit
                ? new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 10, after: 35 },
                    children: [
                      new ImageRun({
                        type: bin.type,
                        data: bin.bytes,
                        transformation: fit,
                      }),
                    ],
                  })
                : new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 380, after: 0 },
                    children: [new TextRun({ text: ' ', font: FONT_FAMILY, size: 12 })],
                  }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                border: {
                  top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
                },
                children: [
                  new TextRun({
                    text: 'RECIBIDO / APROBADO CONFORME',
                    font: FONT_FAMILY,
                    size: 13,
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
}

function buildSignatureStrip(signatures: MinutaSignatureSlot[]): Table {
  const cols = Math.max(1, signatures.length);
  const baseW = Math.floor(USABLE_W_TWIPS / cols);
  const widths = signatures.map((_, i) =>
    i === cols - 1 ? USABLE_W_TWIPS - baseW * (cols - 1) : baseW
  );

  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: signatures.map((sig, i) => {
          const bin = decodeSignaturePngBinary(sig.signature);
          const fit = bin ? fitDimensions(bin.width, bin.height, Math.round(widths[i] / 15) - 24, 52) : null;
          const sigDate = sig.signature?.signedAt ? formatSignatureTimestamp(sig.signature.signedAt) : '';

          const cellChildren: Paragraph[] = [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: bin && fit ? 50 : 420 },
              children: [
                new TextRun({
                  text: sig.label,
                  font: FONT_FAMILY,
                  size: 15,
                  bold: true,
                  color: COLOR_SLATE_500,
                }),
              ],
            }),
          ];

          if (bin && fit) {
            cellChildren.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 35 },
                children: [
                  new ImageRun({
                    type: bin.type,
                    data: bin.bytes,
                    transformation: fit,
                  }),
                ],
              })
            );
          }

          cellChildren.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 25 },
              border: {
                top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
              },
              children: [
                new TextRun({
                  text: sig.name,
                  font: FONT_FAMILY,
                  size: 16,
                  bold: true,
                  color: COLOR_SLATE_900,
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 15 },
              children: [
                new TextRun({
                  text: sig.role,
                  font: FONT_FAMILY,
                  size: 14,
                  color: COLOR_SLATE_700,
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: sigDate ? 15 : 0 },
              children: [
                new TextRun({
                  text: sig.organization,
                  font: FONT_FAMILY,
                  size: 13,
                  color: COLOR_SLATE_500,
                }),
              ],
            })
          );

          if (sigDate) {
            cellChildren.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `Firmado: ${sigDate}`,
                    font: FONT_FAMILY,
                    size: 11,
                    color: '047857',
                  }),
                ],
              })
            );
          }

          return makeCell({
            widthDxa: widths[i],
            fillHex: COLOR_BG_SOFT,
            vAlign: VerticalAlign.BOTTOM,
            margins: { top: 85, bottom: 85, left: 70, right: 70 },
            children: cellChildren,
          });
        }),
      }),
    ],
  });
}

function buildPhotoGridTable(
  photos: DrainPhotoEvidence[],
  photoMap: Record<string, DocxImageBinary>,
  cols: 2 | 3,
  imgMaxH: number,
  includeFullCaption: boolean
): Table {
  const baseW = Math.floor(USABLE_W_TWIPS / cols);
  const widths = Array.from({ length: cols }, (_, i) =>
    i === cols - 1 ? USABLE_W_TWIPS - baseW * (cols - 1) : baseW
  );
  // 15 twips per px at 96 dpi; subtract horizontal cell padding
  const imgMaxW = Math.round(baseW / 15) - 18;

  const rows: TableRow[] = [];
  for (let start = 0; start < photos.length; start += cols) {
    const slice = photos.slice(start, start + cols);
    const cells: TableCell[] = [];
    for (let c = 0; c < cols; c += 1) {
      const ph = slice[c];
      if (!ph) {
        cells.push(makeCell({ widthDxa: widths[c], fillHex: COLOR_BG_SOFT, text: '' }));
        continue;
      }
      const bin = photoMap[ph.id];
      const fit = bin ? fitDimensions(bin.width, bin.height, imgMaxW, imgMaxH) : null;
      const cellChildren: Paragraph[] = [
        bin && fit
          ? new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 55 },
              children: [
                new ImageRun({
                  type: bin.type,
                  data: bin.bytes,
                  transformation: fit,
                }),
              ],
            })
          : new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 220, after: 220 },
              children: [
                new TextRun({
                  text: `[${ph.code}]`,
                  font: FONT_FAMILY,
                  size: 15,
                  color: COLOR_SLATE_500,
                }),
              ],
            }),
        new Paragraph({
          spacing: { before: 0, after: 20, line: 200 },
          children: [
            new TextRun({
              text: includeFullCaption ? `${ph.code} · ${ph.title}` : `${ph.code} · ${ph.stage}`,
              font: FONT_FAMILY,
              size: 14,
              bold: true,
              color: COLOR_SLATE_900,
            }),
          ],
        }),
        new Paragraph({
          spacing: { before: 0, after: 0, line: 195 },
          children: [
            new TextRun({
              text: includeFullCaption ? ph.caption : ph.title,
              font: FONT_FAMILY,
              size: includeFullCaption ? 12 : 13,
              color: COLOR_SLATE_700,
            }),
          ],
        }),
      ];
      cells.push(
        makeCell({
          widthDxa: widths[c],
          fillHex: 'FFFFFF',
          vAlign: VerticalAlign.TOP,
          margins: { top: 65, bottom: 65, left: 70, right: 70 },
          children: cellChildren,
        })
      );
    }
    rows.push(new TableRow({ cantSplit: true, children: cells }));
  }

  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    rows,
  });
}

function makeChecklistSubheadingTable(label: string, metaRight: string): Table {
  const leftW = 6800;
  const rightW = USABLE_W_TWIPS - leftW;
  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [leftW, rightW],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({
            text: label,
            bold: true,
            fillHex: COLOR_BG_MUTED,
            textColor: COLOR_SLATE_900,
            widthDxa: leftW,
            fontSizeHalfPt: 16,
            margins: { top: 45, bottom: 45, left: 85, right: 60 },
          }),
          makeCell({
            text: metaRight,
            fillHex: COLOR_BG_MUTED,
            textColor: COLOR_SLATE_500,
            align: AlignmentType.RIGHT,
            widthDxa: rightW,
            fontSizeHalfPt: 13,
            margins: { top: 45, bottom: 45, left: 60, right: 85 },
          }),
        ],
      }),
    ],
  });
}

function makePendingEvidenceTable(title: string, note: string): Table {
  const dashedBorder = {
    style: BorderStyle.DASHED,
    size: 6,
    color: '94A3B8',
  } as const;
  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [USABLE_W_TWIPS],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({
            widthDxa: USABLE_W_TWIPS,
            fillHex: COLOR_BG_SOFT,
            borders: {
              top: dashedBorder,
              bottom: dashedBorder,
              left: dashedBorder,
              right: dashedBorder,
            },
            margins: { top: 100, bottom: 100, left: 130, right: 130 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 30, line: 210 },
                children: [
                  new TextRun({
                    text: title,
                    font: FONT_FAMILY,
                    size: 15,
                    bold: true,
                    color: '475569',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0, line: 210 },
                children: [
                  new TextRun({
                    text: note,
                    font: FONT_FAMILY,
                    size: 14,
                    color: COLOR_SLATE_500,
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

function buildChecklistFieldPhotoGridTable(
  photos: ChecklistFieldPhoto[],
  photoMap: Record<string, DocxImageBinary>,
  cols: 3 = 3,
  imgMaxH = 180
): Table {
  const baseW = Math.floor(USABLE_W_TWIPS / cols);
  const widths = Array.from({ length: cols }, (_, i) =>
    i === cols - 1 ? USABLE_W_TWIPS - baseW * (cols - 1) : baseW
  );
  const imgMaxW = Math.round(baseW / 15) - 18;

  const rows: TableRow[] = [];
  for (let start = 0; start < photos.length; start += cols) {
    const slice = photos.slice(start, start + cols);
    const cells: TableCell[] = [];
    for (let c = 0; c < cols; c += 1) {
      const ph = slice[c];
      if (!ph) {
        cells.push(makeCell({ widthDxa: widths[c], fillHex: COLOR_BG_SOFT, text: '' }));
        continue;
      }
      const bin = photoMap[ph.id];
      const fit = bin ? fitDimensions(bin.width, bin.height, imgMaxW, imgMaxH) : null;
      const cellChildren: Paragraph[] = [
        bin && fit
          ? new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 50 },
              children: [
                new ImageRun({
                  type: bin.type,
                  data: bin.bytes,
                  transformation: fit,
                }),
              ],
            })
          : new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 200, after: 200 },
              children: [
                new TextRun({
                  text: `[${ph.code}]`,
                  font: FONT_FAMILY,
                  size: 15,
                  color: COLOR_SLATE_500,
                }),
              ],
            }),
        new Paragraph({
          spacing: { before: 0, after: 15, line: 195 },
          children: [
            new TextRun({
              text: `${ph.code} · ${ph.dateLabel}`,
              font: FONT_FAMILY,
              size: 13,
              bold: true,
              color: COLOR_SLATE_900,
            }),
          ],
        }),
        new Paragraph({
          spacing: { before: 0, after: 0, line: 190 },
          children: [
            new TextRun({
              text: ph.title,
              font: FONT_FAMILY,
              size: 13,
              color: COLOR_SLATE_700,
            }),
          ],
        }),
      ];
      cells.push(
        makeCell({
          widthDxa: widths[c],
          fillHex: 'FFFFFF',
          vAlign: VerticalAlign.TOP,
          margins: { top: 60, bottom: 60, left: 65, right: 65 },
          children: cellChildren,
        })
      );
    }
    rows.push(new TableRow({ cantSplit: true, children: cells }));
  }

  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    rows,
  });
}

function statusPaletteChecklist(status: ChecklistStatus): { fill: string; text: string } {
  if (status === 'Conforme') return { fill: 'ECFDF5', text: '065F46' };
  if (status === 'No conforme') return { fill: 'FEE2E2', text: '991B1B' };
  if (status === 'Pendiente') return { fill: 'FEF3C7', text: '92400E' };
  return { fill: 'F1F5F9', text: '475569' };
}

function statusPaletteCommitment(status: CommitmentStatus): { fill: string; text: string } {
  if (status === 'Cumplido') return { fill: 'ECFDF5', text: '065F46' };
  if (status === 'Pendiente') return { fill: 'FEE2E2', text: '991B1B' };
  return { fill: 'FEF3C7', text: '92400E' };
}

function renderDrainSchematicPng(m: HydraulicComparisonMetrics): DocxImageBinary | null {
  if (typeof document === 'undefined') return null;
  try {
    const w = 1120;
    const h = 368;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const midX = w / 2;
    const floorY = h - 82;
    const sumpTopY = 102;
    const pxPerIn = 17.5;
    const clampIn = (v: number) => Math.max(0.8, Math.min(9.0, v));
    const beforeBottom = floorY - clampIn(m.beforeIn) * pxPerIn;
    const afterBottom = floorY - clampIn(m.afterIn) * pxPerIn;
    const pipeW = 94;
    const sumpHalfW = 124;

    // Outer frame
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.beginPath();
    ctx.moveTo(midX, 18);
    ctx.lineTo(midX, h - 18);
    ctx.stroke();

    // Left: ANTES
    const lCx = w * 0.195;
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#92400E';
    ctx.fillText('CONDICIÓN INICIAL (ANTES)', 28, 38);
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText(`h₀ = ${formatNumVe(m.hdBefore, 2)}·D | Cortina restringida`, 28, 62);

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2;
    ctx.fillRect(lCx - sumpHalfW, sumpTopY, sumpHalfW * 2, floorY - sumpTopY);
    ctx.strokeRect(lCx - sumpHalfW, sumpTopY, sumpHalfW * 2, floorY - sumpTopY);

    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(lCx - sumpHalfW + 2, floorY - 18, sumpHalfW * 2 - 4, 16);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(lCx - sumpHalfW - 18, floorY, sumpHalfW * 2 + 36, 18);
    ctx.strokeRect(lCx - sumpHalfW - 18, floorY, sumpHalfW * 2 + 36, 18);

    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#334155';
    ctx.fillRect(lCx - pipeW / 2, sumpTopY - 18, pipeW, beforeBottom - (sumpTopY - 18));
    ctx.strokeRect(lCx - pipeW / 2, sumpTopY - 18, pipeW, beforeBottom - (sumpTopY - 18));

    if (beforeBottom > afterBottom + 6) {
      ctx.fillStyle = '#FDE68A';
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 2;
      ctx.fillRect(lCx - pipeW / 2, afterBottom, pipeW, beforeBottom - afterBottom);
      ctx.strokeRect(lCx - pipeW / 2, afterBottom, pipeW, beforeBottom - afterBottom);

      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(lCx - pipeW / 2 - 22, afterBottom);
      ctx.lineTo(lCx + pipeW / 2 + 22, afterBottom);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.textAlign = 'center';
      ctx.font = 'bold 14px Arial, sans-serif';
      ctx.fillStyle = '#78350F';
      ctx.fillText(`Corte ${formatNumVe(m.cutIn, 2)}"`, lCx, (afterBottom + beforeBottom) / 2 + 5);
    }

    ctx.textAlign = 'center';
    ctx.font = 'bold 17px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`Ø ${formatNumVe(m.pipeNominalIn, 0)}"`, lCx, sumpTopY + 30);

    const dimLx = lCx + sumpHalfW + 26;
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lCx + pipeW / 2 + 6, beforeBottom);
    ctx.lineTo(dimLx + 8, beforeBottom);
    ctx.moveTo(lCx + sumpHalfW + 6, floorY);
    ctx.lineTo(dimLx + 8, floorY);
    ctx.moveTo(dimLx, beforeBottom);
    ctx.lineTo(dimLx, floorY);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#92400E';
    ctx.fillText(`~${formatNumVe(m.beforeIn, 2)}"`, dimLx + 14, (beforeBottom + floorY) / 2 - 2);
    ctx.font = '14px Arial, sans-serif';
    ctx.fillText(`(${formatNumVe(m.beforeMm, 1)} mm)`, dimLx + 14, (beforeBottom + floorY) / 2 + 18);

    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(
      `A cortina = ${formatNumVe(m.areaRatioBefore, 2)}× A tubo (${formatNumVe(m.curtainBeforeCm2, 1)} cm²)`,
      w * 0.25,
      h - 36
    );
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = '#92400E';
    ctx.fillText(`v radial = ${formatNumVe(m.velFactorBefore * 100, 0)}% de v tubo`, w * 0.25, h - 14);

    // Center badge
    ctx.fillStyle = '#1E1E1E';
    ctx.beginPath();
    ctx.arc(midX, h / 2, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('→', midX, h / 2 + 8);

    // Right: DESPUÉS
    const rCx = midX + w * 0.195;
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#065F46';
    ctx.fillText('CONDICIÓN FINAL (VERIFICADA)', midX + 28, 38);
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText(`h = ${formatNumVe(m.hdAfter, 2)}·D | Criterio hidráulico cumplido`, midX + 28, 62);

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2;
    ctx.fillRect(rCx - sumpHalfW, sumpTopY, sumpHalfW * 2, floorY - sumpTopY);
    ctx.strokeRect(rCx - sumpHalfW, sumpTopY, sumpHalfW * 2, floorY - sumpTopY);

    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(rCx - sumpHalfW + 2, floorY - 18, sumpHalfW * 2 - 4, 16);

    ctx.fillStyle = '#DCFCE7';
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 2;
    ctx.fillRect(rCx - pipeW / 2, afterBottom, pipeW, floorY - afterBottom);
    ctx.strokeRect(rCx - pipeW / 2, afterBottom, pipeW, floorY - afterBottom);

    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#64748B';
    ctx.fillRect(rCx - sumpHalfW - 18, floorY, sumpHalfW * 2 + 36, 18);
    ctx.strokeRect(rCx - sumpHalfW - 18, floorY, sumpHalfW * 2 + 36, 18);

    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#065F46';
    ctx.lineWidth = 2.5;
    ctx.fillRect(rCx - pipeW / 2, sumpTopY - 18, pipeW, afterBottom - (sumpTopY - 18));
    ctx.strokeRect(rCx - pipeW / 2, sumpTopY - 18, pipeW, afterBottom - (sumpTopY - 18));

    ctx.textAlign = 'center';
    ctx.font = 'bold 17px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`Ø ${formatNumVe(m.pipeNominalIn, 0)}"`, rCx, sumpTopY + 30);

    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = '#065F46';
    ctx.fillText('Cortina', rCx, (afterBottom + floorY) / 2 + 5);

    const dimRx = rCx + sumpHalfW + 26;
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(rCx + pipeW / 2 + 6, afterBottom);
    ctx.lineTo(dimRx + 8, afterBottom);
    ctx.moveTo(rCx + sumpHalfW + 6, floorY);
    ctx.lineTo(dimRx + 8, floorY);
    ctx.moveTo(dimRx, afterBottom);
    ctx.lineTo(dimRx, floorY);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = 'bold 21px Arial, sans-serif';
    ctx.fillStyle = '#065F46';
    ctx.fillText(`${formatNumVe(m.afterIn, 2)}"`, dimRx + 14, (afterBottom + floorY) / 2 - 10);
    ctx.font = '14px Arial, sans-serif';
    ctx.fillText(`(${formatNumVe(m.afterMm, 1)} mm)`, dimRx + 14, (afterBottom + floorY) / 2 + 12);
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`h = ${formatNumVe(m.hdAfter, 2)}·D`, dimRx + 14, (afterBottom + floorY) / 2 + 32);

    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(
      `A cortina = ${formatNumVe(m.areaRatioAfter, 2)}× A tubo (${formatNumVe(m.curtainAfterCm2, 1)} cm²)`,
      midX + w * 0.25,
      h - 36
    );
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = '#065F46';
    ctx.fillText(
      `v radial = ${formatNumVe(m.velFactorAfter * 100, 0)}% de v tubo | +${formatNumVe(m.areaGainPct, 0)}% área`,
      midX + w * 0.25,
      h - 14
    );

    const dataUrl = canvas.toDataURL('image/png');
    return { bytes: dataUrlToUint8Array(dataUrl), width: w, height: h, type: 'png' };
  } catch {
    return null;
  }
}

function wrapControlledDocument(opts: {
  title: string;
  subtitle: string;
  documentCode: string;
  revision: string;
  issueDateLabel: string;
  dateLabelLong: string;
  logo: DocxImageBinary | null;
  children: Array<Paragraph | Table>;
}): Document {
  return new Document({
    creator: INSTITUTIONAL_META.empresa.toUpperCase(),
    title: `${opts.title} - ${opts.documentCode}`,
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
        headers: {
          default: buildControlledDocxHeader({
            title: opts.title,
            subtitle: opts.subtitle,
            documentCode: opts.documentCode,
            revision: opts.revision,
            issueDateLabel: opts.issueDateLabel,
            logo: opts.logo,
          }),
        },
        footers: {
          default: buildControlledDocxFooter({
            documentCode: opts.documentCode,
            revision: opts.revision,
            dateLabel: opts.dateLabelLong,
          }),
        },
        children: opts.children,
      },
    ],
  });
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    link.remove();
  }, 1500);
}

// ============================================================================
// 1. MINUTA DE CIERRE Y ENTREGA (.docx)
// ============================================================================
export async function buildMinutaCierreT2307DocxBlob(
  state: CierreT2307State,
  photoMap?: Record<string, DocxImageBinary>
): Promise<Blob> {
  const { minuta, checklist, drainReport } = state;
  const weekdayLongDate = formatDateLongEsWithWeekday(minuta.dateYmd);
  const longDate = formatDateLongEs(minuta.dateYmd);
  const logo = getOfficialLogoBinary();
  const uploadedFieldPhotos = (state.checklistPhotos ?? []).map(checklistUploadedToFieldPhoto);
  const resolvedPhotos: Record<string, DocxImageBinary> = photoMap
    ? { ...photoMap }
    : await (async () => {
        const bundledMap = await loadPhotoBinaries(
          [
            ...CIERRE_INTERIOR_CLOSURE_PHOTOS,
            ...CIERRE_STUD_SPEC_DRAWINGS,
            ...CHECKLIST_VERIFIED_PHOTOS.map((p) => ({
              id: p.id,
              code: p.code,
              stage: 'Bridas y Válvulas' as const,
              title: p.title,
              caption: p.caption,
              imageUrl: p.imageUrl,
              width: p.width,
              height: p.height,
            })),
          ],
          800,
          0.84
        );
        await Promise.all(
          (state.checklistPhotos ?? []).map(async (ph) => {
            const loaded = await loadResizedJpegDataUrl(ph.dataUrl, 720, 0.82);
            const bin = loadedPhotoToDocxBinary(loaded);
            if (bin) {
              bundledMap[ph.id] = bin;
            } else {
              try {
                const isPng = ph.dataUrl.startsWith('data:image/png');
                bundledMap[ph.id] = {
                  bytes: dataUrlToUint8Array(ph.dataUrl),
                  width: ph.width,
                  height: ph.height,
                  type: isPng ? 'png' : 'jpg',
                };
              } catch {
                // Skip invalid data URL cleanly
              }
            }
          })
        );
        return bundledMap;
      })();

  const metrics = computeHydraulicMetrics(
    drainReport.pipeNominalIn,
    drainReport.beforeIn,
    drainReport.afterIn
  );
  const okCount = checklist.filter((i) => i.status === 'Conforme').length;
  const pendingCount = checklist.filter((i) => i.status === 'Pendiente').length;

  const metaWidths = [1940, 3390, 1980, USABLE_W_TWIPS - 1940 - 3390 - 1980];
  const metaTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: metaWidths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Empresa Ejecutora:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 16 }),
          makeCell({ text: INSTITUTIONAL_META.empresa, widthDxa: metaWidths[1], fontSizeHalfPt: 16 }),
          makeCell({ text: 'Fecha de Cierre:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 16 }),
          makeCell({ text: longDate, widthDxa: metaWidths[3], fontSizeHalfPt: 16 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Instalación / Área:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 16 }),
          makeCell({ text: minuta.location, widthDxa: metaWidths[1], fontSizeHalfPt: 16 }),
          makeCell({ text: 'Ing. Residente:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 16 }),
          makeCell({ text: minuta.residentEngineer, widthDxa: metaWidths[3], fontSizeHalfPt: 16 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Gerencia Operaciones:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 16 }),
          makeCell({ text: minuta.operationsManager, widthDxa: metaWidths[1], fontSizeHalfPt: 16 }),
          makeCell({ text: 'Planificación / SIHO:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 16 }),
          makeCell({ text: minuta.planningSiho, widthDxa: metaWidths[3], fontSizeHalfPt: 16 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Proceso / Área:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 16 }),
          makeCell({ text: minuta.processArea, widthDxa: metaWidths[1], fontSizeHalfPt: 16 }),
          makeCell({ text: 'Estado del Registro:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 16 }),
          makeCell({ text: minuta.documentStatus, bold: true, textColor: '065F46', widthDxa: metaWidths[3], fontSizeHalfPt: 16 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Activo / Tanque:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 16 }),
          makeCell({ text: minuta.tankCode, widthDxa: metaWidths[1], fontSizeHalfPt: 16 }),
          makeCell({ text: 'Referencia / Contrato:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 16 }),
          makeCell({ text: minuta.contractRef, widthDxa: metaWidths[3], fontSizeHalfPt: 16 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Asunto:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 16 }),
          makeCell({
            text: minuta.subject,
            bold: true,
            colSpan: 3,
            widthDxa: USABLE_W_TWIPS - metaWidths[0],
            fontSizeHalfPt: 16,
          }),
        ],
      }),
    ],
  });

  const attWidths = [2200, 2500, 2960, USABLE_W_TWIPS - 2200 - 2500 - 2960];
  const attendeesTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: attWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeCell({ text: 'Nombre', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: attWidths[0], fontSizeHalfPt: 16 }),
          makeCell({ text: 'Cargo / Rol', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: attWidths[1], fontSizeHalfPt: 16 }),
          makeCell({ text: 'Organización', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: attWidths[2], fontSizeHalfPt: 16 }),
          makeCell({ text: 'Firma', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: attWidths[3], fontSizeHalfPt: 16 }),
        ],
      }),
      ...minuta.attendees.map((att, idx) => {
        const bin = decodeSignaturePngBinary(att.signature);
        const fit = bin ? fitDimensions(bin.width, bin.height, Math.round(attWidths[3] / 15) - 24, 38) : null;
        return new TableRow({
          cantSplit: true,
          height: { value: 760, rule: HeightRule.ATLEAST },
          children: [
            makeCell({ text: att.name, bold: true, textColor: COLOR_SLATE_900, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', widthDxa: attWidths[0], fontSizeHalfPt: 15 }),
            makeCell({ text: att.role, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', widthDxa: attWidths[1], fontSizeHalfPt: 15 }),
            makeCell({ text: att.organization, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', widthDxa: attWidths[2], fontSizeHalfPt: 15 }),
            makeCell({
              fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF',
              widthDxa: attWidths[3],
              vAlign: VerticalAlign.BOTTOM,
              margins: { top: 45, bottom: 95, left: 110, right: 110 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: bin && fit ? 20 : 320, after: 0 },
                  border: {
                    bottom: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
                  },
                  children:
                    bin && fit
                      ? [
                          new ImageRun({
                            type: bin.type,
                            data: bin.bytes,
                            transformation: fit,
                          }),
                        ]
                      : [new TextRun({ text: ' ', font: FONT_FAMILY, size: 12 })],
                }),
              ],
            }),
          ],
        });
      }),
    ],
  });

  const agendaWidths = [700, USABLE_W_TWIPS - 700];
  const agendaTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: agendaWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeCell({ text: 'N°', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: agendaWidths[0], fontSizeHalfPt: 16 }),
          makeCell({ text: 'Punto de Agenda', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: agendaWidths[1], fontSizeHalfPt: 16 }),
        ],
      }),
      ...minuta.agenda.map(
        (pt, idx) =>
          new TableRow({
            cantSplit: true,
            children: [
              makeCell({ text: String(idx + 1).padStart(2, '0'), bold: true, textColor: COLOR_SLATE_900, align: AlignmentType.CENTER, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', widthDxa: agendaWidths[0], fontSizeHalfPt: 15 }),
              makeCell({ text: pt, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', widthDxa: agendaWidths[1], fontSizeHalfPt: 15 }),
            ],
          })
      ),
    ],
  });

  const narrativeTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [USABLE_W_TWIPS],
    rows: minuta.sections.flatMap((sec) => [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({
            text: sec.title,
            bold: true,
            fillHex: COLOR_BG_MUTED,
            textColor: COLOR_SLATE_900,
            widthDxa: USABLE_W_TWIPS,
            fontSizeHalfPt: 16,
            margins: { top: 55, bottom: 55, left: 100, right: 100 },
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({
            text: sec.body,
            fillHex: 'FFFFFF',
            textColor: COLOR_SLATE_800,
            widthDxa: USABLE_W_TWIPS,
            fontSizeHalfPt: 15,
            margins: { top: 70, bottom: 75, left: 100, right: 100 },
          }),
        ],
      }),
    ]),
  });

  const comWidths = [820, 4840, 2150, 1400, USABLE_W_TWIPS - 820 - 4840 - 2150 - 1400];
  const commitmentsTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: comWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeCell({ text: 'Cód.', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: comWidths[0], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Acuerdo / Acción', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: comWidths[1], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Responsable', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: comWidths[2], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Plazo', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: comWidths[3], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Estado', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: comWidths[4], fontSizeHalfPt: 15 }),
        ],
      }),
      ...minuta.commitments.map((c) => {
        const pal = statusPaletteCommitment(c.status);
        return new TableRow({
          cantSplit: true,
          children: [
            makeCell({ text: c.code, bold: true, textColor: COLOR_SLATE_900, align: AlignmentType.CENTER, vAlign: VerticalAlign.TOP, widthDxa: comWidths[0], fontSizeHalfPt: 15 }),
            makeCell({ text: c.description, vAlign: VerticalAlign.TOP, widthDxa: comWidths[1], fontSizeHalfPt: 15 }),
            makeCell({ text: c.responsible, vAlign: VerticalAlign.TOP, widthDxa: comWidths[2], fontSizeHalfPt: 15 }),
            makeCell({ text: c.dueDate, align: AlignmentType.CENTER, vAlign: VerticalAlign.TOP, widthDxa: comWidths[3], fontSizeHalfPt: 15 }),
            makeCell({ text: c.status, bold: true, fillHex: pal.fill, textColor: pal.text, align: AlignmentType.CENTER, vAlign: VerticalAlign.TOP, widthDxa: comWidths[4], fontSizeHalfPt: 15 }),
          ],
        });
      }),
    ],
  });

  const children: Array<Paragraph | Table> = [
    makeSectionHeading('1. Datos Generales y Resumen Ejecutivo'),
    metaTable,
    ...makeExecutiveSynthesis(minuta.executiveSummary),
    makeKpiStrip([
      {
        value: 'Cerrado',
        title: 'Tanque T-23-07 (2 Manholes)',
        subtitle: 'MH-1 (42 esp.) y MH-2 (22 esp.) · 0 incidentes',
        valueColor: '047857',
      },
      {
        value: `${formatNumVe(metrics.afterIn, 2)}"`,
        title: `Drenaje de Fondo Ø 6" (${formatNumVe(metrics.afterMm, 1)} mm)`,
        subtitle: `Antes ${formatNumVe(metrics.beforeIn, 2)}" · h = ${formatNumVe(metrics.hdAfter, 2)}·D · Cortina ${formatNumVe(metrics.areaRatioAfter, 2)}× A tubo`,
        valueColor: '047857',
      },
      {
        value: `${okCount} / ${checklist.length}`,
        title: 'Checklist de Entrega T23-07',
        subtitle: `${okCount} conformes · ${pendingCount} pendiente(s)`,
        valueColor: COLOR_SLATE_900,
      },
    ]),
    makeSectionHeading('2. Participantes y Representación'),
    attendeesTable,
    makeSectionHeading('3. Agenda Tratada'),
    agendaTable,
    makeSectionHeading('4. Desarrollo Técnico de la Jornada'),
    narrativeTable,
    makeSectionHeading('5. Acuerdos y Compromisos'),
    commitmentsTable,
  ];

  if (minuta.generalRemarks.trim()) {
    children.push(
      new Paragraph({ spacing: { before: 100, after: 0 }, children: [] }),
      makeCalloutBox('Observaciones Generales y Cierre:', minuta.generalRemarks, 'amber')
    );
  }

  let nextSec = 6;
  const hasInteriorPhotos = CIERRE_INTERIOR_CLOSURE_PHOTOS.some((p) => Boolean(resolvedPhotos[p.id]));
  if (hasInteriorPhotos) {
    children.push(
      makeSectionHeading(
        `${nextSec}. Anexo: Registro Fotográfico — Inspección Interna de Cierre (FIG-16 a FIG-20)`
      ),
      buildPhotoGridTable(CIERRE_INTERIOR_CLOSURE_PHOTOS, resolvedPhotos, 3, 195, false)
    );
    nextSec += 1;
  }

  const hasDrawings = CIERRE_STUD_SPEC_DRAWINGS.some((d) => Boolean(resolvedPhotos[d.id]));
  if (hasDrawings) {
    children.push(
      makeSectionHeading(`${nextSec}. Anexo: Planos de Especificación Técnica de Tornillería (B7/2H)`),
      buildPhotoGridTable(CIERRE_STUD_SPEC_DRAWINGS, resolvedPhotos, 2, 225, true)
    );
    nextSec += 1;
  }

  children.push(
    makeSectionHeading(`${nextSec}. Anexo: Testigos Fotográficos del Checklist de Entrega (T-23-07)`)
  );
  CHECKLIST_PHOTO_GROUPS.forEach((group) => {
    const groupPhotos: ChecklistFieldPhoto[] = [
      ...CHECKLIST_VERIFIED_PHOTOS.filter((p) => p.group === group.key),
      ...uploadedFieldPhotos.filter((p) => p.group === group.key),
    ];
    children.push(
      new Paragraph({ spacing: { before: 80, after: 0 }, children: [] }),
      makeChecklistSubheadingTable(
        `${group.number} ${group.title}`,
        `${group.checklistRef} · ${groupPhotos.length > 0 ? `${groupPhotos.length} foto(s)` : 'Pendiente'}`
      )
    );
    if (groupPhotos.length > 0) {
      children.push(
        new Paragraph({ spacing: { before: 35, after: 0 }, children: [] }),
        buildChecklistFieldPhotoGridTable(groupPhotos, resolvedPhotos, 3, 175)
      );
      if (group.extraPendingNote) {
        children.push(
          new Paragraph({ spacing: { before: 40, after: 0 }, children: [] }),
          makePendingEvidenceTable('Registro complementario pendiente', group.extraPendingNote)
        );
      }
    } else {
      children.push(
        new Paragraph({ spacing: { before: 35, after: 0 }, children: [] }),
        makePendingEvidenceTable(
          'Evidencia fotográfica pendiente de carga (T-23-07)',
          group.pendingNote
        )
      );
    }
  });
  nextSec += 1;

  children.push(
    makeSectionHeading(`${nextSec}. Control de Aprobación y Firmas`),
    buildSignatureStrip(minuta.signatures),
    new Paragraph({ spacing: { before: 90, after: 0 }, children: [] }),
    buildConformitySignatureBox(minuta.conformitySignature ?? createDefaultConformitySignature())
  );

  const doc = wrapControlledDocument({
    title: `MINUTA DE CIERRE Y ENTREGA — TANQUE ${T2307_ASSET_SUMMARY.tankCode}`,
    subtitle: `Activo: Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product}) | Fecha: ${weekdayLongDate}`,
    documentCode: minuta.documentCode,
    revision: minuta.revision,
    issueDateLabel: formatControlledDateSlash(minuta.issueDateYmd || minuta.dateYmd),
    dateLabelLong: longDate,
    logo,
    children,
  });

  return Packer.toBlob(doc);
}

export async function exportMinutaCierreT2307Docx(state: CierreT2307State): Promise<void> {
  const blob = await buildMinutaCierreT2307DocxBlob(state);
  triggerBlobDownload(blob, `MINUTA_CIERRE_T23-07_${state.minuta.dateYmd}.docx`);
}

// ============================================================================
// 2. CHECKLIST COMPLETO DE ENTREGA (.docx)
// ============================================================================
export async function buildChecklistCierreT2307DocxBlob(
  state: CierreT2307State,
  photoMap?: Record<string, DocxImageBinary>
): Promise<Blob> {
  const { checklist, minuta } = state;
  const weekdayLongDate = formatDateLongEsWithWeekday(minuta.dateYmd);
  const longDate = formatDateLongEs(minuta.dateYmd);
  const logo = getOfficialLogoBinary();
  const uploadedFieldPhotos = (state.checklistPhotos ?? []).map(checklistUploadedToFieldPhoto);
  const resolvedPhotos: Record<string, DocxImageBinary> = photoMap
    ? { ...photoMap }
    : await (async () => {
        const bundledMap = await loadPhotoBinaries(
          [
            ...CIERRE_INTERIOR_CLOSURE_PHOTOS,
            ...CHECKLIST_VERIFIED_PHOTOS.map((p) => ({
              id: p.id,
              code: p.code,
              stage: 'Bridas y Válvulas' as const,
              title: p.title,
              caption: p.caption,
              imageUrl: p.imageUrl,
              width: p.width,
              height: p.height,
            })),
          ],
          720,
          0.84
        );
        await Promise.all(
          (state.checklistPhotos ?? []).map(async (ph) => {
            const loaded = await loadResizedJpegDataUrl(ph.dataUrl, 720, 0.82);
            const bin = loadedPhotoToDocxBinary(loaded);
            if (bin) {
              bundledMap[ph.id] = bin;
            } else {
              try {
                const isPng = ph.dataUrl.startsWith('data:image/png');
                bundledMap[ph.id] = {
                  bytes: dataUrlToUint8Array(ph.dataUrl),
                  width: ph.width,
                  height: ph.height,
                  type: isPng ? 'png' : 'jpg',
                };
              } catch {
                // Skip invalid data URL cleanly
              }
            }
          })
        );
        return bundledMap;
      })();

  const okCount = checklist.filter((i) => i.status === 'Conforme').length;
  const pendCount = checklist.filter((i) => i.status === 'Pendiente').length;
  const ncCount = checklist.filter((i) => i.status === 'No conforme').length;
  const naCount = checklist.filter((i) => i.status === 'No aplica').length;
  const applicable = Math.max(1, checklist.length - naCount);
  const pct = Math.round((okCount / applicable) * 100);

  const metaWidths = [1940, 3390, 1980, USABLE_W_TWIPS - 1940 - 3390 - 1980];
  const metaTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: metaWidths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Empresa Ejecutora:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 15 }),
          makeCell({ text: INSTITUTIONAL_META.empresa, widthDxa: metaWidths[1], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Fecha de Cierre:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 15 }),
          makeCell({ text: longDate, widthDxa: metaWidths[3], fontSizeHalfPt: 15 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Activo / Tanque:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 15 }),
          makeCell({ text: `${minuta.tankCode} (${T2307_ASSET_SUMMARY.product})`, widthDxa: metaWidths[1], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Instalación / Área:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 15 }),
          makeCell({ text: minuta.location, widthDxa: metaWidths[3], fontSizeHalfPt: 15 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Normativa Aplicable:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 15 }),
          makeCell({ text: 'API 650 / API 653 / ASME PCC-1', widthDxa: metaWidths[1], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Referencia / Contrato:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 15 }),
          makeCell({ text: minuta.contractRef, widthDxa: metaWidths[3], fontSizeHalfPt: 15 }),
        ],
      }),
    ],
  });

  const chkWidths = [780, 3380, 1360, 1520, 1180, USABLE_W_TWIPS - 780 - 3380 - 1360 - 1520 - 1180];
  const checklistTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: chkWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeCell({ text: 'Cód.', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: chkWidths[0], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Categoría / Punto de verificación y criterio', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: chkWidths[1], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Norma / Ref.', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: chkWidths[2], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Medición / Registro', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: chkWidths[3], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Estado', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: chkWidths[4], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Observaciones', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: chkWidths[5], fontSizeHalfPt: 14 }),
        ],
      }),
      ...checklist.map((row, idx) => {
        const pal = statusPaletteChecklist(row.status);
        const rowFill = idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF';
        return new TableRow({
          cantSplit: true,
          children: [
            makeCell({ text: row.code, bold: true, textColor: COLOR_SLATE_900, fillHex: rowFill, align: AlignmentType.CENTER, vAlign: VerticalAlign.TOP, widthDxa: chkWidths[0], fontSizeHalfPt: 14 }),
            makeCell({
              widthDxa: chkWidths[1],
              fillHex: rowFill,
              vAlign: VerticalAlign.TOP,
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 15, line: 195 },
                  children: [
                    new TextRun({ text: `[${row.category}]`, font: FONT_FAMILY, size: 13, bold: true, color: COLOR_SLATE_500 }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 0, after: 15, line: 195 },
                  children: [
                    new TextRun({ text: row.item, font: FONT_FAMILY, size: 14, bold: true, color: COLOR_SLATE_900 }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 0, after: 0, line: 195 },
                  children: [
                    new TextRun({ text: `Criterio: ${row.criteria}`, font: FONT_FAMILY, size: 13, color: COLOR_SLATE_700 }),
                  ],
                }),
              ],
            }),
            makeCell({ text: row.standardRef, fillHex: rowFill, textColor: COLOR_SLATE_700, vAlign: VerticalAlign.TOP, widthDxa: chkWidths[2], fontSizeHalfPt: 13 }),
            makeCell({ text: row.measurement, bold: true, fillHex: rowFill, textColor: COLOR_SLATE_900, vAlign: VerticalAlign.TOP, widthDxa: chkWidths[3], fontSizeHalfPt: 13 }),
            makeCell({ text: row.status, bold: true, fillHex: pal.fill, textColor: pal.text, align: AlignmentType.CENTER, vAlign: VerticalAlign.TOP, widthDxa: chkWidths[4], fontSizeHalfPt: 13 }),
            makeCell({ text: row.notes, fillHex: rowFill, textColor: COLOR_SLATE_700, vAlign: VerticalAlign.TOP, widthDxa: chkWidths[5], fontSizeHalfPt: 13 }),
          ],
        });
      }),
    ],
  });

  const children: Array<Paragraph | Table> = [
    makeSectionHeading('1. Datos Generales y Resumen de Verificación'),
    metaTable,
    new Paragraph({ spacing: { before: 70, after: 0 }, children: [] }),
    makeKpiStrip([
      { title: 'Conformes', value: `${okCount} / ${checklist.length}`, valueColor: '047857' },
      { title: 'Pendientes', value: String(pendCount), valueColor: '92400E' },
      { title: 'No conformes', value: String(ncCount), valueColor: ncCount > 0 ? '991B1B' : COLOR_SLATE_500 },
      { title: 'No aplica', value: String(naCount), valueColor: COLOR_SLATE_700 },
      { title: 'Cumplimiento', value: `${pct}%`, valueColor: COLOR_SLATE_900 },
    ]),
    makeSectionHeading(`2. Lista de Verificación Integral (${checklist.length} Puntos)`),
    checklistTable,
  ];

  let nextSec = 3;
  children.push(
    makeSectionHeading(`${nextSec}. Evidencia Fotográfica de Revisión de Campo (T-23-07)`)
  );
  CHECKLIST_PHOTO_GROUPS.forEach((group) => {
    const groupPhotos: ChecklistFieldPhoto[] = [
      ...CHECKLIST_VERIFIED_PHOTOS.filter((p) => p.group === group.key),
      ...uploadedFieldPhotos.filter((p) => p.group === group.key),
    ];
    children.push(
      new Paragraph({ spacing: { before: 80, after: 0 }, children: [] }),
      makeChecklistSubheadingTable(
        `${group.number} ${group.title}`,
        `${group.checklistRef} · ${groupPhotos.length > 0 ? `${groupPhotos.length} foto(s)` : 'Pendiente'}`
      )
    );
    if (groupPhotos.length > 0) {
      children.push(
        new Paragraph({ spacing: { before: 35, after: 0 }, children: [] }),
        buildChecklistFieldPhotoGridTable(groupPhotos, resolvedPhotos, 3, 175)
      );
      if (group.extraPendingNote) {
        children.push(
          new Paragraph({ spacing: { before: 40, after: 0 }, children: [] }),
          makePendingEvidenceTable('Registro complementario pendiente', group.extraPendingNote)
        );
      }
    } else {
      children.push(
        new Paragraph({ spacing: { before: 35, after: 0 }, children: [] }),
        makePendingEvidenceTable(
          'Evidencia fotográfica pendiente de carga (T-23-07)',
          group.pendingNote
        )
      );
    }
  });
  nextSec += 1;

  if (CIERRE_INTERIOR_CLOSURE_PHOTOS.some((p) => Boolean(resolvedPhotos[p.id]))) {
    children.push(
      makeSectionHeading(
        `${nextSec}. Evidencia Fotográfica — Inspección Interna Previa al Cierre (CHK-03 / CHK-04)`
      ),
      buildPhotoGridTable(CIERRE_INTERIOR_CLOSURE_PHOTOS, resolvedPhotos, 3, 185, false)
    );
    nextSec += 1;
  }

  const api653Widths = [1920, 1780, 4660, USABLE_W_TWIPS - 1920 - 1780 - 4660];
  const api653Table = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: api653Widths,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeCell({ text: 'Actividad / Sistema', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: api653Widths[0], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Base Normativa API 653 / Ref.', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: api653Widths[1], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Fundamentación Técnica y Alcance', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: api653Widths[2], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Seguimiento / Observación', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: api653Widths[3], fontSizeHalfPt: 14 }),
        ],
      }),
      ...CHECKLIST_API653_FOUNDATION.map((row, idx) => {
        const fill = idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF';
        return new TableRow({
          cantSplit: true,
          children: [
            makeCell({
              widthDxa: api653Widths[0],
              fillHex: fill,
              vAlign: VerticalAlign.TOP,
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 18, line: 195 },
                  children: [
                    new TextRun({ text: row.activity, font: FONT_FAMILY, size: 13, bold: true, color: COLOR_SLATE_900 }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 0, after: 0, line: 185 },
                  children: [
                    new TextRun({ text: `[${row.evidenceCodes}]`, font: FONT_FAMILY, size: 12, color: COLOR_SLATE_500 }),
                  ],
                }),
              ],
            }),
            makeCell({
              widthDxa: api653Widths[1],
              fillHex: fill,
              vAlign: VerticalAlign.TOP,
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 18, line: 195 },
                  children: [
                    new TextRun({ text: row.api653Clause, font: FONT_FAMILY, size: 13, bold: true, color: COLOR_HEAD_SECONDARY }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 0, after: 0, line: 185 },
                  children: [
                    new TextRun({ text: `Ref.: ${row.complementaryRef}`, font: FONT_FAMILY, size: 12, color: COLOR_SLATE_500 }),
                  ],
                }),
              ],
            }),
            makeCell({
              text: row.justification,
              fillHex: fill,
              textColor: COLOR_SLATE_800,
              vAlign: VerticalAlign.TOP,
              widthDxa: api653Widths[2],
              fontSizeHalfPt: 13,
            }),
            makeCell({
              text: row.operationalNote,
              fillHex: fill,
              textColor: COLOR_SLATE_700,
              vAlign: VerticalAlign.TOP,
              widthDxa: api653Widths[3],
              fontSizeHalfPt: 12,
            }),
          ],
        });
      }),
    ],
  });

  const conclusionTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [USABLE_W_TWIPS],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({
            widthDxa: USABLE_W_TWIPS,
            fillHex: COLOR_BG_MUTED,
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
              left: { style: BorderStyle.SINGLE, size: 18, color: COLOR_HEAD_SECONDARY },
              right: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
            },
            margins: { top: 90, bottom: 90, left: 120, right: 120 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 30, line: 210 },
                children: [
                  new TextRun({
                    text: 'CONCLUSIÓN TÉCNICA DE CONFORMIDAD (API Std 653):',
                    font: FONT_FAMILY,
                    size: 14,
                    bold: true,
                    color: COLOR_SLATE_900,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0, line: 220 },
                children: [
                  new TextRun({
                    text: API653_CONCLUSION_SUMMARY,
                    font: FONT_FAMILY,
                    size: 14,
                    color: COLOR_SLATE_800,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  children.push(
    makeSectionHeading(`${nextSec}. Fundamentación Técnica según API Std 653`),
    api653Table,
    new Paragraph({ spacing: { before: 70, after: 0 }, children: [] }),
    conclusionTable
  );
  nextSec += 1;

  children.push(
    makeSectionHeading(`${nextSec}. Control de Aprobación y Firmas`),
    buildSignatureStrip(minuta.signatures),
    new Paragraph({ spacing: { before: 90, after: 0 }, children: [] }),
    buildConformitySignatureBox(minuta.conformitySignature ?? createDefaultConformitySignature())
  );

  const doc = wrapControlledDocument({
    title: `CHECKLIST DE ENTREGA — TANQUE ${T2307_ASSET_SUMMARY.tankCode} (${checklist.length} PUNTOS)`,
    subtitle: `Activo: Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product}) | Fecha: ${weekdayLongDate}`,
    documentCode: CHECKLIST_T2307_DOC_CODE,
    revision: minuta.revision,
    issueDateLabel: formatControlledDateSlash(minuta.issueDateYmd || minuta.dateYmd),
    dateLabelLong: longDate,
    logo,
    children,
  });

  return Packer.toBlob(doc);
}

export async function exportChecklistCierreT2307Docx(state: CierreT2307State): Promise<void> {
  const blob = await buildChecklistCierreT2307DocxBlob(state);
  triggerBlobDownload(blob, `CHECKLIST_ENTREGA_T23-07_${state.minuta.dateYmd}.docx`);
}

// ============================================================================
// 3. INFORME TÉCNICO AJUSTE DRENAJE DE FONDO Ø 6" (.docx)
// (Excluye intencionalmente los planos de especificación técnica de tornillería B7/2H)
// ============================================================================
export async function buildInformeDrenajeT2307DocxBlob(
  state: CierreT2307State,
  photoMap?: Record<string, DocxImageBinary>
): Promise<Blob> {
  const { drainReport, minuta } = state;
  const metrics = computeHydraulicMetrics(
    drainReport.pipeNominalIn,
    drainReport.beforeIn,
    drainReport.afterIn
  );
  const weekdayLongDate = formatDateLongEsWithWeekday(drainReport.dateYmd);
  const longDate = formatDateLongEs(drainReport.dateYmd);
  const logo = getOfficialLogoBinary();
  const keyPhotos = CIERRE_PHOTO_GALLERY.filter((p) => DRAIN_KEY_PHOTO_IDS.includes(p.id));
  const resolvedPhotos =
    photoMap ??
    (await loadPhotoBinaries([...keyPhotos, ...CIERRE_INTERIOR_CLOSURE_PHOTOS], 720, 0.84));
  const schematic = renderDrainSchematicPng(metrics);

  const metaWidths = [1940, 3390, 2020, USABLE_W_TWIPS - 1940 - 3390 - 2020];
  const metaTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: metaWidths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Empresa Ejecutora:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 15 }),
          makeCell({ text: INSTITUTIONAL_META.empresa, widthDxa: metaWidths[1], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Fecha de Emisión:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 15 }),
          makeCell({ text: longDate, widthDxa: metaWidths[3], fontSizeHalfPt: 15 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Activo / Tanque:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 15 }),
          makeCell({ text: `Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product} · Techo Flotante)`, widthDxa: metaWidths[1], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Instalación / Área:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 15 }),
          makeCell({ text: minuta.location, widthDxa: metaWidths[3], fontSizeHalfPt: 15 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Tubería / Calibre:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 15 }),
          makeCell({ text: `Ø ${formatNumVe(drainReport.pipeNominalIn, 0)}" NPS Sch 40`, widthDxa: metaWidths[1], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Material:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 15 }),
          makeCell({ text: drainReport.pipeMaterial, widthDxa: metaWidths[3], fontSizeHalfPt: 15 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'OD / ID / Espesor:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 15 }),
          makeCell({
            text: `${formatNumVe(drainReport.pipeOdMm, 2)} / ${formatNumVe(drainReport.pipeIdMm, 2)} / ${formatNumVe(drainReport.pipeWallMm, 2)} mm`,
            widthDxa: metaWidths[1],
            fontSizeHalfPt: 15,
          }),
          makeCell({ text: 'Referencia / Contrato:', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[2], fontSizeHalfPt: 15 }),
          makeCell({ text: minuta.contractRef, widthDxa: metaWidths[3], fontSizeHalfPt: 15 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Altura Inicial (Antes):', bold: true, fillHex: COLOR_BG_MUTED, widthDxa: metaWidths[0], fontSizeHalfPt: 15 }),
          makeCell({
            text: `~${formatNumVe(metrics.beforeIn, 2)}" (${formatNumVe(metrics.beforeMm, 1)} mm) · h₀ = ${formatNumVe(metrics.hdBefore, 2)}·D`,
            widthDxa: metaWidths[1],
            fontSizeHalfPt: 15,
          }),
          makeCell({ text: 'Altura Final Verificada:', bold: true, fillHex: 'ECFDF5', textColor: '065F46', widthDxa: metaWidths[2], fontSizeHalfPt: 15 }),
          makeCell({
            text: `${formatNumVe(metrics.afterIn, 2)}" (${formatNumVe(metrics.afterMm, 1)} mm) · h = ${formatNumVe(metrics.hdAfter, 2)}·D`,
            bold: true,
            fillHex: 'ECFDF5',
            textColor: '065F46',
            widthDxa: metaWidths[3],
            fontSizeHalfPt: 15,
          }),
        ],
      }),
    ],
  });

  const hydWidths = [2560, 1800, 1280, 2140, 1480, USABLE_W_TWIPS - 2560 - 1800 - 1280 - 2140 - 1480];
  const hydraulicTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: hydWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeCell({ text: 'Condición', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', widthDxa: hydWidths[0], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Holgura h', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: hydWidths[1], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Relación h / D', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: hydWidths[2], fontSizeHalfPt: 14 }),
          makeCell({ text: 'Área cortina (π·D·h)', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: hydWidths[3], fontSizeHalfPt: 14 }),
          makeCell({ text: 'A cortina / A tubo', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: hydWidths[4], fontSizeHalfPt: 14 }),
          makeCell({ text: 'v radial / v tubo', bold: true, fillHex: COLOR_HEAD_PRIMARY, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: hydWidths[5], fontSizeHalfPt: 14 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Sección transversal tubo', widthDxa: hydWidths[0], fontSizeHalfPt: 14 }),
          makeCell({ text: `D = ${formatNumVe(metrics.pipeNominalIn, 2)}"`, align: AlignmentType.CENTER, widthDxa: hydWidths[1], fontSizeHalfPt: 14 }),
          makeCell({ text: '—', align: AlignmentType.CENTER, widthDxa: hydWidths[2], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.pipeAreaIn2, 2)} in² (${formatNumVe(metrics.pipeAreaCm2, 1)} cm²)`, align: AlignmentType.CENTER, widthDxa: hydWidths[3], fontSizeHalfPt: 14 }),
          makeCell({ text: '1,00× (ref.)', align: AlignmentType.CENTER, widthDxa: hydWidths[4], fontSizeHalfPt: 14 }),
          makeCell({ text: '100%', align: AlignmentType.CENTER, widthDxa: hydWidths[5], fontSizeHalfPt: 14 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Mínimo geométrico (h = D/4)', fillHex: COLOR_BG_SOFT, widthDxa: hydWidths[0], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.minEqualAreaIn, 2)}" (${formatNumVe(metrics.minEqualAreaMm, 1)} mm)`, fillHex: COLOR_BG_SOFT, align: AlignmentType.CENTER, widthDxa: hydWidths[1], fontSizeHalfPt: 14 }),
          makeCell({ text: '0,25·D', fillHex: COLOR_BG_SOFT, align: AlignmentType.CENTER, widthDxa: hydWidths[2], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.pipeAreaIn2, 2)} in² (${formatNumVe(metrics.pipeAreaCm2, 1)} cm²)`, fillHex: COLOR_BG_SOFT, align: AlignmentType.CENTER, widthDxa: hydWidths[3], fontSizeHalfPt: 14 }),
          makeCell({ text: '1,00×', fillHex: COLOR_BG_SOFT, align: AlignmentType.CENTER, widthDxa: hydWidths[4], fontSizeHalfPt: 14 }),
          makeCell({ text: '100%', fillHex: COLOR_BG_SOFT, align: AlignmentType.CENTER, widthDxa: hydWidths[5], fontSizeHalfPt: 14 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Condición inicial (antes)', bold: true, fillHex: 'FEF3C7', textColor: '78350F', widthDxa: hydWidths[0], fontSizeHalfPt: 14 }),
          makeCell({ text: `~${formatNumVe(metrics.beforeIn, 2)}" (${formatNumVe(metrics.beforeMm, 1)} mm)`, fillHex: 'FEF3C7', textColor: '78350F', align: AlignmentType.CENTER, widthDxa: hydWidths[1], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.hdBefore, 2)}·D`, fillHex: 'FEF3C7', textColor: '78350F', align: AlignmentType.CENTER, widthDxa: hydWidths[2], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.curtainBeforeIn2, 2)} in² (${formatNumVe(metrics.curtainBeforeCm2, 1)} cm²)`, fillHex: 'FEF3C7', textColor: '78350F', align: AlignmentType.CENTER, widthDxa: hydWidths[3], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.areaRatioBefore, 2)}×`, bold: true, fillHex: 'FEF3C7', textColor: '78350F', align: AlignmentType.CENTER, widthDxa: hydWidths[4], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.velFactorBefore * 100, 0)}%`, fillHex: 'FEF3C7', textColor: '78350F', align: AlignmentType.CENTER, widthDxa: hydWidths[5], fontSizeHalfPt: 14 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeCell({ text: 'Condición final (verificada)', bold: true, fillHex: 'ECFDF5', textColor: '065F46', widthDxa: hydWidths[0], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.afterIn, 2)}" (${formatNumVe(metrics.afterMm, 1)} mm)`, bold: true, fillHex: 'ECFDF5', textColor: '065F46', align: AlignmentType.CENTER, widthDxa: hydWidths[1], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.hdAfter, 2)}·D`, bold: true, fillHex: 'ECFDF5', textColor: '065F46', align: AlignmentType.CENTER, widthDxa: hydWidths[2], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.curtainAfterIn2, 2)} in² (${formatNumVe(metrics.curtainAfterCm2, 1)} cm²)`, fillHex: 'ECFDF5', textColor: '065F46', align: AlignmentType.CENTER, widthDxa: hydWidths[3], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.areaRatioAfter, 2)}×`, bold: true, fillHex: 'ECFDF5', textColor: '065F46', align: AlignmentType.CENTER, widthDxa: hydWidths[4], fontSizeHalfPt: 14 }),
          makeCell({ text: `${formatNumVe(metrics.velFactorAfter * 100, 0)}%`, bold: true, fillHex: 'ECFDF5', textColor: '065F46', align: AlignmentType.CENTER, widthDxa: hydWidths[5], fontSizeHalfPt: 14 }),
        ],
      }),
    ],
  });

  const normWidths = [1720, 2600, USABLE_W_TWIPS - 1720 - 2600];
  const normativeTable = new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: normWidths,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeCell({ text: 'Norma', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: normWidths[0], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Cláusula / Alcance', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: normWidths[1], fontSizeHalfPt: 15 }),
          makeCell({ text: 'Aplicación directa en el Tanque T-23-07', bold: true, fillHex: COLOR_HEAD_SECONDARY, textColor: 'FFFFFF', widthDxa: normWidths[2], fontSizeHalfPt: 15 }),
        ],
      }),
      ...NORMATIVE_CALLOUTS.map(
        (n, idx) =>
          new TableRow({
            cantSplit: true,
            children: [
              makeCell({ text: n.standard, bold: true, textColor: COLOR_SLATE_900, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', vAlign: VerticalAlign.TOP, widthDxa: normWidths[0], fontSizeHalfPt: 14 }),
              makeCell({ text: `${n.clause}\n${n.scope}`, textColor: COLOR_SLATE_700, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', vAlign: VerticalAlign.TOP, widthDxa: normWidths[1], fontSizeHalfPt: 14 }),
              makeCell({ text: n.application, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', vAlign: VerticalAlign.TOP, widthDxa: normWidths[2], fontSizeHalfPt: 14 }),
            ],
          })
      ),
    ],
  });

  const makeNumberedTable = (headerLabel: string, headHex: string, items: string[]): Table => {
    const widths = [700, USABLE_W_TWIPS - 700];
    return new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: widths,
      rows: [
        new TableRow({
          tableHeader: true,
          cantSplit: true,
          children: [
            makeCell({ text: 'N°', bold: true, fillHex: headHex, textColor: 'FFFFFF', align: AlignmentType.CENTER, widthDxa: widths[0], fontSizeHalfPt: 15 }),
            makeCell({ text: headerLabel, bold: true, fillHex: headHex, textColor: 'FFFFFF', widthDxa: widths[1], fontSizeHalfPt: 15 }),
          ],
        }),
        ...items.map(
          (item, idx) =>
            new TableRow({
              cantSplit: true,
              children: [
                makeCell({ text: String(idx + 1).padStart(2, '0'), bold: true, textColor: COLOR_SLATE_900, align: AlignmentType.CENTER, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', widthDxa: widths[0], fontSizeHalfPt: 14 }),
                makeCell({ text: item, fillHex: idx % 2 === 1 ? COLOR_BG_SOFT : 'FFFFFF', widthDxa: widths[1], fontSizeHalfPt: 14 }),
              ],
            })
        ),
      ],
    });
  };

  const schematicBlock: Array<Paragraph | Table> = schematic
    ? [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 40 },
          children: [
            new ImageRun({
              type: 'png',
              data: schematic.bytes,
              transformation: fitDimensions(schematic.width, schematic.height, 704, 236),
            }),
          ],
        }),
        new Paragraph({
          spacing: { before: 20, after: 40 },
          children: [
            new TextRun({ text: 'Antes: ', font: FONT_FAMILY, size: 14, bold: true, color: '92400E' }),
            new TextRun({ text: `${drainReport.beforeReadingNote}   `, font: FONT_FAMILY, size: 14, color: COLOR_SLATE_700 }),
            new TextRun({ text: 'Después: ', font: FONT_FAMILY, size: 14, bold: true, color: '065F46' }),
            new TextRun({ text: drainReport.afterReadingNote, font: FONT_FAMILY, size: 14, color: COLOR_SLATE_700 }),
          ],
        }),
      ]
    : [
        makeCalloutBox(
          'Lecturas Comparativas:',
          `Antes: ${drainReport.beforeReadingNote} | Después: ${drainReport.afterReadingNote}`,
          'amber'
        ),
      ];

  const children: Array<Paragraph | Table> = [
    makeSectionHeading('1. Datos Generales y Resumen Ejecutivo'),
    metaTable,
    ...makeExecutiveSynthesis(drainReport.executiveSummary),
    makeKpiStrip([
      {
        value: `~${formatNumVe(metrics.beforeIn, 2)}"`,
        title: 'Condición Inicial (Antes)',
        subtitle: `${formatNumVe(metrics.beforeMm, 1)} mm · h₀ = ${formatNumVe(metrics.hdBefore, 2)}·D · Cortina ${formatNumVe(metrics.areaRatioBefore, 2)}×`,
        valueColor: '92400E',
      },
      {
        value: `${formatNumVe(metrics.afterIn, 2)}"`,
        title: `Altura Final Verificada (${formatNumVe(metrics.afterMm, 1)} mm)`,
        subtitle: `h = ${formatNumVe(metrics.hdAfter, 2)}·D · Anillo retirado ${formatNumVe(metrics.cutIn, 2)}"`,
        valueColor: '047857',
      },
      {
        value: `${formatNumVe(metrics.areaRatioAfter, 2)}×`,
        title: 'Relación A cortina / A tubo',
        subtitle: `+${formatNumVe(metrics.areaGainPct, 0)}% área · v radial = ${formatNumVe(metrics.velFactorAfter * 100, 0)}% de v tubo`,
        valueColor: '047857',
      },
    ]),
    makeSectionHeading('2. Esquema Comparativo en Sumidero (Antes vs. Después)'),
    ...schematicBlock,
    makeSectionHeading(
      `3. Justificación Hidráulica (Base Nominal D = ${formatNumVe(metrics.pipeNominalIn, 2)}" / ${formatNumVe(metrics.pipeNominalIn * 25.4, 1)} mm)`
    ),
    hydraulicTable,
    makeSectionHeading('4. Marco y Llamados Normativos'),
    normativeTable,
    makeSectionHeading('5. Secuencia de Ejecución en Campo'),
    makeNumberedTable('Actividad Ejecutada en Sitio', COLOR_HEAD_SECONDARY, drainReport.executionSteps),
    makeSectionHeading('6. Consideraciones Técnicas y Operativas'),
    makeNumberedTable('Consideración Técnica / Operativa', COLOR_HEAD_PRIMARY, drainReport.considerations),
    makeSectionHeading('7. Conclusión Técnica'),
    makeCalloutBox('Conclusión Técnica:', drainReport.conclusions, 'emerald'),
  ];

  let nextSec = 8;
  const loadedCount = keyPhotos.filter((p) => Boolean(resolvedPhotos[p.id])).length;
  if (loadedCount > 0) {
    children.push(
      makeSectionHeading(`${nextSec}. Registro Fotográfico de Campo (Antes, Corte y Verificación Final)`),
      buildPhotoGridTable(keyPhotos, resolvedPhotos, 3, 175, false)
    );
    nextSec += 1;
  }

  if (CIERRE_INTERIOR_CLOSURE_PHOTOS.some((p) => Boolean(resolvedPhotos[p.id]))) {
    children.push(
      makeSectionHeading(
        `${nextSec}. Registro Fotográfico — Inspección Interna Conjunta (Fondo y Sumidero)`
      ),
      buildPhotoGridTable(CIERRE_INTERIOR_CLOSURE_PHOTOS, resolvedPhotos, 3, 190, false)
    );
    nextSec += 1;
  }

  children.push(
    makeSectionHeading(`${nextSec}. Control de Aprobación y Firmas`),
    buildSignatureStrip(minuta.signatures)
  );

  const doc = wrapControlledDocument({
    title: 'INFORME TÉCNICO — AJUSTE DRENAJE DE FONDO Ø 6"',
    subtitle: `Activo: Tanque ${T2307_ASSET_SUMMARY.tankCode} (${T2307_ASSET_SUMMARY.product}) | Fecha: ${weekdayLongDate}`,
    documentCode: drainReport.documentCode,
    revision: drainReport.revision,
    issueDateLabel: formatControlledDateSlash(drainReport.dateYmd),
    dateLabelLong: longDate,
    logo,
    children,
  });

  return Packer.toBlob(doc);
}

export async function exportInformeDrenajeT2307Docx(state: CierreT2307State): Promise<void> {
  const blob = await buildInformeDrenajeT2307DocxBlob(state);
  triggerBlobDownload(blob, `INFORME_DRENAJE_FONDO_T23-07_${state.drainReport.dateYmd}.docx`);
}
