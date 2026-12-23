import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import type { DigitalSignatureRecord } from '../data/cierreT2307Data';
import { cleanControlledText } from './controlledDocPdfHeader';
import {
  TestigoSheetPage,
  TestigoValuacionFormState,
  UploadedPhotoSlot,
  buildDefaultPdvsaLogoSvgString,
  dataUrlToUint8Array,
  formatDateDdMmYy,
  formatDateDdMmYyyy,
  rasterizeImageUrlToPngBytes,
} from './testigosValuacionData';

export interface TestigoDigitalSignatures {
  contratista?: DigitalSignatureRecord;
  pdvsa?: DigitalSignatureRecord;
}

export interface GenerateTestigoDocxParams {
  form: TestigoValuacionFormState;
  photos: {
    antes: UploadedPhotoSlot | null;
    durante: UploadedPhotoSlot | null;
    despues: UploadedPhotoSlot | null;
  };
  logos: {
    contratistaDataUrl: string;
    pdvsaDataUrl: string | null;
    contratistaScale?: number;
    pdvsaScale?: number;
  };
  signatures?: TestigoDigitalSignatures;
  pages?: TestigoSheetPage[];
}

const THIN_BLACK = {
  style: BorderStyle.SINGLE,
  size: 6,
  color: '000000',
} as const;

const MED_BLACK = {
  style: BorderStyle.SINGLE,
  size: 12,
  color: '000000',
} as const;

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
} as const;

const ALL_NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
};

function upper(val: string | undefined | null): string {
  return (val ?? '').trim().toUpperCase();
}

function fitDimensionsProportionally(
  srcW: number,
  srcH: number,
  maxW: number,
  maxH: number
): { width: number; height: number } {
  if (!srcW || !srcH) return { width: maxW, height: maxH };
  const ratio = Math.min(maxW / srcW, maxH / srcH);
  return {
    width: Math.max(20, Math.round(srcW * ratio)),
    height: Math.max(20, Math.round(srcH * ratio)),
  };
}

function makeBorderedCell(opts: {
  text: string;
  widthTwips?: number;
  bold?: boolean;
  fontSizeHalfPt?: number;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  vAlign?: 'top' | 'center' | 'bottom';
  colSpan?: number;
  rowSpan?: number;
  borders?: {
    top: typeof THIN_BLACK | typeof MED_BLACK | typeof NO_BORDER;
    bottom: typeof THIN_BLACK | typeof MED_BLACK | typeof NO_BORDER;
    left: typeof THIN_BLACK | typeof MED_BLACK | typeof NO_BORDER;
    right: typeof THIN_BLACK | typeof MED_BLACK | typeof NO_BORDER;
  };
  marginTwips?: { top?: number; bottom?: number; left?: number; right?: number };
}): TableCell {
  const lines = (opts.text ?? '').split(/\r?\n/);
  return new TableCell({
    width: opts.widthTwips
      ? { size: opts.widthTwips, type: WidthType.DXA }
      : undefined,
    columnSpan: opts.colSpan,
    rowSpan: opts.rowSpan,
    verticalAlign: opts.vAlign ?? VerticalAlign.CENTER,
    borders: opts.borders ?? {
      top: THIN_BLACK,
      bottom: THIN_BLACK,
      left: THIN_BLACK,
      right: THIN_BLACK,
    },
    margins: {
      top: opts.marginTwips?.top ?? 40,
      bottom: opts.marginTwips?.bottom ?? 40,
      left: opts.marginTwips?.left ?? 75,
      right: opts.marginTwips?.right ?? 75,
    },
    children: lines.map(
      (line) =>
        new Paragraph({
          alignment: opts.align ?? AlignmentType.LEFT,
          spacing: { before: 0, after: 0, line: 220 },
          children: [
            new TextRun({
              text: line,
              font: 'Arial',
              size: opts.fontSizeHalfPt ?? 14, // 7pt matching PDF
              bold: opts.bold ?? false,
              color: '000000',
            }),
          ],
        })
    ),
  });
}

async function resolveLogoBinary(
  urlOrSvg: string | null,
  fallbackSvg?: string
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  if (urlOrSvg) {
    const res = await rasterizeImageUrlToPngBytes(urlOrSvg);
    if (res) return res;
  }
  if (fallbackSvg) {
    const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(fallbackSvg)}`;
    return rasterizeImageUrlToPngBytes(svgDataUrl);
  }
  return null;
}

function uint8ToDataUrlPng(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

/**
 * Generates a Word (.docx) valuation photo sheet 100% identical in structure
 * to the official PDF Testigos_Valuacion_17_7be95176.pdf.
 */
function buildTestigoDocxSection(opts: {
  form: TestigoValuacionFormState;
  photos: GenerateTestigoDocxParams['photos'];
  signatures?: TestigoDigitalSignatures;
  contratistaLogoBin: { bytes: Uint8Array; width: number; height: number } | null;
  pdvsaLogoBin: { bytes: Uint8Array; width: number; height: number } | null;
  contratistaScale?: number;
  pdvsaScale?: number;
}) {
  const {
    form,
    photos,
    signatures,
    contratistaLogoBin,
    pdvsaLogoBin,
    contratistaScale,
    pdvsaScale,
  } = opts;
  const isLandscape = form.orientacionDocx === 'landscape';
  const cScale = Math.max(0.5, Math.min(2, (contratistaScale ?? 100) / 100));
  const pScale = Math.max(0.5, Math.min(2, (pdvsaScale ?? 100) / 100));

  const portraitWidthTwips = 12240; // 8.5 in
  const portraitHeightTwips = 15840; // 11 in
  const marginSide = 360; // tight clean edge like official PDF
  const contentWidthTwips =
    (isLandscape ? portraitHeightTwips : portraitWidthTwips) - marginSide * 2;
  const contentWidthPx = Math.round(contentWidthTwips / 15);

  const leftLogoFit = contratistaLogoBin
    ? fitDimensionsProportionally(
        contratistaLogoBin.width,
        contratistaLogoBin.height,
        Math.round(145 * cScale),
        Math.round(58 * cScale)
      )
    : null;
  const pdvsaLogoFit = pdvsaLogoBin
    ? fitDimensionsProportionally(
        pdvsaLogoBin.width,
        pdvsaLogoBin.height,
        Math.round(195 * pScale),
        Math.round(62 * pScale)
      )
    : null;

  // 1. Top Header (no outer border around logos, unbordered labels + bordered white value box on right)
  const ctrlLabelW = Math.round(contentWidthTwips * 0.14);
  const ctrlValW = Math.round(contentWidthTwips * 0.14);
  const rightBlockW = ctrlLabelW + ctrlValW;
  const centerHeaderW = Math.round(contentWidthTwips * 0.42);
  const leftHeaderW = contentWidthTwips - centerHeaderW - rightBlockW;

  const rightControlSubTable = new Table({
    width: { size: rightBlockW, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [ctrlLabelW, ctrlValW],
    rows: [
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'FECHA:',
            widthTwips: ctrlLabelW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.RIGHT,
            borders: ALL_NO_BORDERS,
            marginTwips: { top: 24, bottom: 24, left: 40, right: 60 },
          }),
          makeBorderedCell({
            text: formatDateDdMmYyyy(form.fechaDocumento) || ' ',
            widthTwips: ctrlValW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: THIN_BLACK, left: MED_BLACK, right: MED_BLACK },
            marginTwips: { top: 24, bottom: 24, left: 40, right: 40 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'VALUACIÓN N°:',
            widthTwips: ctrlLabelW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.RIGHT,
            borders: ALL_NO_BORDERS,
            marginTwips: { top: 24, bottom: 24, left: 40, right: 60 },
          }),
          makeBorderedCell({
            text: upper(form.valuacionNumero) || ' ',
            widthTwips: ctrlValW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: MED_BLACK, right: MED_BLACK },
            marginTwips: { top: 24, bottom: 24, left: 40, right: 40 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'CONTRATO N°:',
            widthTwips: ctrlLabelW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.RIGHT,
            borders: ALL_NO_BORDERS,
            marginTwips: { top: 24, bottom: 24, left: 40, right: 60 },
          }),
          makeBorderedCell({
            text: upper(form.contratoNumero) || ' ',
            widthTwips: ctrlValW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: THIN_BLACK, bottom: MED_BLACK, left: MED_BLACK, right: MED_BLACK },
            marginTwips: { top: 24, bottom: 24, left: 40, right: 40 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'PERIODO DE VALUACIÓN',
            widthTwips: rightBlockW,
            colSpan: 2,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: ALL_NO_BORDERS,
            marginTwips: { top: 55, bottom: 20, left: 20, right: 20 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'DESDE:',
            widthTwips: ctrlLabelW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: THIN_BLACK, left: MED_BLACK, right: THIN_BLACK },
            marginTwips: { top: 22, bottom: 22, left: 40, right: 40 },
          }),
          makeBorderedCell({
            text: formatDateDdMmYy(form.periodoDesde) || ' ',
            widthTwips: ctrlValW,
            bold: false,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: MED_BLACK },
            marginTwips: { top: 22, bottom: 22, left: 40, right: 40 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'HASTA:',
            widthTwips: ctrlLabelW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: THIN_BLACK, bottom: NO_BORDER, left: MED_BLACK, right: THIN_BLACK },
            marginTwips: { top: 22, bottom: 22, left: 40, right: 40 },
          }),
          makeBorderedCell({
            text: formatDateDdMmYy(form.periodoHasta) || ' ',
            widthTwips: ctrlValW,
            bold: false,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: THIN_BLACK, bottom: NO_BORDER, left: THIN_BLACK, right: MED_BLACK },
            marginTwips: { top: 22, bottom: 22, left: 40, right: 40 },
          }),
        ],
      }),
    ],
  });

  const headerLayoutTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [leftHeaderW, centerHeaderW, rightBlockW],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: leftHeaderW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: ALL_NO_BORDERS,
            margins: { top: 0, bottom: 40, left: 0, right: 60 },
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 0, after: 0 },
                children:
                  contratistaLogoBin && leftLogoFit
                    ? [
                        new ImageRun({
                          type: 'png',
                          data: contratistaLogoBin.bytes,
                          transformation: leftLogoFit,
                        }),
                      ]
                    : [
                        new TextRun({
                          text: upper(form.contratista),
                          font: 'Arial',
                          size: 16,
                          bold: true,
                        }),
                      ],
              }),
            ],
          }),
          new TableCell({
            width: { size: centerHeaderW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: ALL_NO_BORDERS,
            margins: { top: 20, bottom: 40, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children:
                  pdvsaLogoBin && pdvsaLogoFit
                    ? [
                        new ImageRun({
                          type: 'png',
                          data: pdvsaLogoBin.bytes,
                          transformation: pdvsaLogoFit,
                        }),
                      ]
                    : [
                        new TextRun({
                          text: 'PDVSA',
                          font: 'Arial',
                          size: 28,
                          bold: true,
                          color: 'DC2626',
                        }),
                      ],
              }),
            ],
          }),
          new TableCell({
            width: { size: rightBlockW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.BOTTOM,
            borders: ALL_NO_BORDERS,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            children: [rightControlSubTable],
          }),
        ],
      }),
    ],
  });

  // 2. Main Metadata Table (Pure White, Thick Black Outer Border, Exact Column Geometry)
  const w1 = Math.round(contentWidthTwips * 0.13);
  const w2 = Math.round(contentWidthTwips * 0.34);
  const w3 = Math.round(contentWidthTwips * 0.25);
  const w4 = Math.round(contentWidthTwips * 0.14);
  const w5 = contentWidthTwips - w1 - w2 - w3 - w4;

  const generalDataTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [w1, w2, w3, w4, w5],
    rows: [
      // Row 1: CONTRATISTA: | NAME | RIF: ... (spans 3)
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'CONTRATISTA:',
            widthTwips: w1,
            bold: true,
            align: AlignmentType.RIGHT,
            borders: { top: MED_BLACK, bottom: THIN_BLACK, left: MED_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: upper(form.contratista),
            widthTwips: w2,
            bold: true,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: `RIF: ${upper(form.rifContratista)}`,
            widthTwips: w3 + w4 + w5,
            colSpan: 3,
            bold: true,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: MED_BLACK },
          }),
        ],
      }),
      // Row 2: CLIENTE: | PDVSA PETRÓLEO, S.A. | RIF.: ... | SOLICITADO POR: | GUSTAVO FAJARDO.
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'CLIENTE:',
            widthTwips: w1,
            bold: true,
            align: AlignmentType.RIGHT,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: MED_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: upper(form.cliente),
            widthTwips: w2,
            bold: true,
            align: AlignmentType.CENTER,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: `RIF.: ${upper(form.rifCliente)}`,
            widthTwips: w3,
            bold: true,
            align: AlignmentType.CENTER,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: 'SOLICITADO POR:',
            widthTwips: w4,
            bold: true,
            align: AlignmentType.RIGHT,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: upper(form.solicitadoPor),
            widthTwips: w5,
            bold: true,
            align: AlignmentType.LEFT,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: MED_BLACK },
          }),
        ],
      }),
      // Row 3: SERVICIO: | "..." (colSpan 2) | LUGAR DONDE SE EJECUTÓ LA ACTIVIDAD: | TANQUE XX
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'SERVICIO:',
            widthTwips: w1,
            bold: true,
            align: AlignmentType.RIGHT,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: MED_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: `"${upper(form.servicio).replace(/^"+|"+$/g, '')}"`,
            widthTwips: w2 + w3,
            colSpan: 2,
            bold: false,
            fontSizeHalfPt: 13,
            align: AlignmentType.LEFT,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: 'LUGAR DONDE\nSE EJECUTÓ LA\nACTIVIDAD:',
            widthTwips: w4,
            bold: true,
            fontSizeHalfPt: 13,
            align: AlignmentType.LEFT,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: upper(form.lugarActividad),
            widthTwips: w5,
            bold: false,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: MED_BLACK },
          }),
        ],
      }),
      // Row 4: RESUMEN DE LA ACTIVIDAD EJECUTADA: | ... (colSpan 4)
      new TableRow({
        height: { value: 640, rule: HeightRule.ATLEAST },
        children: [
          makeBorderedCell({
            text: 'RESUMEN DE LA\nACTIVIDAD\nEJECUTADA:',
            widthTwips: w1,
            bold: true,
            fontSizeHalfPt: 13,
            align: AlignmentType.RIGHT,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: MED_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: upper(form.resumenActividad) || ' ',
            widthTwips: w2 + w3 + w4 + w5,
            colSpan: 4,
            bold: false,
            fontSizeHalfPt: 14,
            align: AlignmentType.LEFT,
            borders: { top: THIN_BLACK, bottom: THIN_BLACK, left: THIN_BLACK, right: MED_BLACK },
          }),
        ],
      }),
      // Row 5: DESCRIPCION DE PARTIDA: | ... (colSpan 3) | Single right cell with N° PARTIDA: + code
      new TableRow({
        height: { value: 680, rule: HeightRule.ATLEAST },
        children: [
          makeBorderedCell({
            text: 'DESCRIPCION DE\nPARTIDA:',
            widthTwips: w1,
            bold: true,
            fontSizeHalfPt: 13,
            align: AlignmentType.RIGHT,
            borders: { top: THIN_BLACK, bottom: MED_BLACK, left: MED_BLACK, right: THIN_BLACK },
          }),
          makeBorderedCell({
            text: upper(form.partidaDescripcion) || ' ',
            widthTwips: w2 + w3 + w4,
            colSpan: 3,
            bold: false,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: THIN_BLACK, bottom: MED_BLACK, left: THIN_BLACK, right: THIN_BLACK },
          }),
          new TableCell({
            width: { size: w5, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: { top: THIN_BLACK, bottom: MED_BLACK, left: THIN_BLACK, right: MED_BLACK },
            margins: { top: 45, bottom: 45, left: 50, right: 50 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 140 },
                children: [
                  new TextRun({
                    text: 'N° PARTIDA:',
                    font: 'Arial',
                    size: 13,
                    bold: true,
                    color: '000000',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: upper(form.partidaCodigo) || '—',
                    font: 'Arial',
                    size: 15,
                    bold: false,
                    color: '000000',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // 3. MEMORIA FOTOGRAFICA plain centered title + 3-column framed photo grid
  const memoriaHeading = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 70, after: 35 },
    children: [
      new TextRun({
        text: 'MEMORIA FOTOGRAFICA',
        font: 'Arial',
        size: 16,
        bold: true,
        color: '000000',
      }),
    ],
  });

  const photoColW = Math.floor(contentWidthTwips / 3);
  const photoCol3W = contentWidthTwips - photoColW * 2;
  const photoRowHeightTwips = isLandscape ? 3900 : 4800; // tall cells like official PDF
  const photoCellPxW = Math.floor(contentWidthPx / 3) - 24;
  const photoCellPxH = isLandscape ? 235 : 292;

  const makePhotoCell = (
    slot: UploadedPhotoSlot | null,
    colW: number,
    isLeft: boolean,
    isRight: boolean
  ): TableCell => {
    const outerBorders = {
      top: THIN_BLACK,
      bottom: MED_BLACK,
      left: isLeft ? MED_BLACK : THIN_BLACK,
      right: isRight ? MED_BLACK : THIN_BLACK,
    };

    if (!slot) {
      return new TableCell({
        width: { size: colW, type: WidthType.DXA },
        verticalAlign: VerticalAlign.CENTER,
        borders: outerBorders,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
            children: [
              new TextRun({
                text: ' ',
                font: 'Arial',
                size: 14,
              }),
            ],
          }),
        ],
      });
    }

    const fitted = fitDimensionsProportionally(
      slot.width,
      slot.height,
      photoCellPxW,
      photoCellPxH
    );

    // Wrap image inside a tight black-bordered single-cell table so the photo itself has a crisp black border
    const framedImageTable = new Table({
      width: { size: fitted.width * 15, type: WidthType.DXA },
      alignment: AlignmentType.CENTER,
      layout: TableLayoutType.FIXED,
      columnWidths: [fitted.width * 15],
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: fitted.width * 15, type: WidthType.DXA },
              margins: { top: 0, bottom: 0, left: 0, right: 0 },
              borders: {
                top: MED_BLACK,
                bottom: MED_BLACK,
                left: MED_BLACK,
                right: MED_BLACK,
              },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new ImageRun({
                      type: slot.mimeType === 'image/png' ? 'png' : 'jpg',
                      data: dataUrlToUint8Array(slot.dataUrl),
                      transformation: fitted,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });

    return new TableCell({
      width: { size: colW, type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      borders: outerBorders,
      margins: { top: 90, bottom: 90, left: 90, right: 90 },
      children: [framedImageTable],
    });
  };

  const photoTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [photoColW, photoColW, photoCol3W],
    rows: [
      new TableRow({
        children: [
          makeBorderedCell({
            text: 'ANTES',
            widthTwips: photoColW,
            bold: true,
            fontSizeHalfPt: 15,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: MED_BLACK, left: MED_BLACK, right: THIN_BLACK },
            marginTwips: { top: 28, bottom: 28, left: 40, right: 40 },
          }),
          makeBorderedCell({
            text: 'DURANTE',
            widthTwips: photoColW,
            bold: true,
            fontSizeHalfPt: 15,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: MED_BLACK, left: THIN_BLACK, right: THIN_BLACK },
            marginTwips: { top: 28, bottom: 28, left: 40, right: 40 },
          }),
          makeBorderedCell({
            text: 'DESPUES',
            widthTwips: photoCol3W,
            bold: true,
            fontSizeHalfPt: 15,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: MED_BLACK, left: THIN_BLACK, right: MED_BLACK },
            marginTwips: { top: 28, bottom: 28, left: 40, right: 40 },
          }),
        ],
      }),
      new TableRow({
        height: { value: photoRowHeightTwips, rule: HeightRule.EXACT },
        cantSplit: true,
        children: [
          makePhotoCell(photos.antes, photoColW, true, false),
          makePhotoCell(photos.durante, photoColW, false, false),
          makePhotoCell(photos.despues, photoCol3W, false, true),
        ],
      }),
    ],
  });

  // 4. Bottom Signatures Block (100% width, ~38% contractor / ~62% PDVSA matching exact PDF)
  const sigLeftW = Math.round(contentWidthTwips * 0.375);
  const sigRightW = contentWidthTwips - sigLeftW;
  const fechaEntLabel = `FECHA ENTREGA: ${formatDateDdMmYyyy(form.fechaEntrega)}`;
  const fechaInspLabel = `FECHA DE INSPECCION: ${formatDateDdMmYyyy(form.fechaInspeccion)}`;

  const signaturesTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [sigLeftW, sigRightW],
    rows: [
      new TableRow({
        children: [
          makeBorderedCell({
            text: `Por: ${upper(form.contratista)}`,
            widthTwips: sigLeftW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: MED_BLACK, left: MED_BLACK, right: MED_BLACK },
            marginTwips: { top: 26, bottom: 26, left: 60, right: 60 },
          }),
          makeBorderedCell({
            text: 'Por: PDVSA',
            widthTwips: sigRightW,
            bold: true,
            fontSizeHalfPt: 14,
            align: AlignmentType.CENTER,
            borders: { top: MED_BLACK, bottom: MED_BLACK, left: MED_BLACK, right: MED_BLACK },
            marginTwips: { top: 26, bottom: 26, left: 60, right: 60 },
          }),
        ],
      }),
      new TableRow({
        height: { value: 1450, rule: HeightRule.EXACT },
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: sigLeftW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: { top: MED_BLACK, bottom: MED_BLACK, left: MED_BLACK, right: MED_BLACK },
            margins: { top: 55, bottom: 40, left: 85, right: 85 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: signatures?.contratista?.dataUrl ? 30 : 760 },
                indent: { left: 160 },
                children: [
                  new TextRun({
                    text: upper(form.representanteContratista) || ' ',
                    font: 'Arial',
                    size: 14,
                    bold: false,
                    color: '000000',
                  }),
                ],
              }),
              ...(signatures?.contratista?.dataUrl
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 30 },
                      children: [
                        new ImageRun({
                          type: 'png',
                          data: dataUrlToUint8Array(signatures.contratista.dataUrl),
                          transformation: fitDimensionsProportionally(
                            signatures.contratista.width || 240,
                            signatures.contratista.height || 80,
                            130,
                            46
                          ),
                        }),
                      ],
                    }),
                  ]
                : []),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: fechaEntLabel.trim(),
                    font: 'Arial',
                    size: 14,
                    bold: true,
                    color: '000000',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: sigRightW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: { top: MED_BLACK, bottom: MED_BLACK, left: MED_BLACK, right: MED_BLACK },
            margins: { top: 55, bottom: 40, left: 85, right: 85 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: signatures?.pdvsa?.dataUrl ? 30 : 760 },
                indent: { left: 600 },
                children: [
                  new TextRun({
                    text: upper(form.solicitadoPor) || ' ',
                    font: 'Arial',
                    size: 14,
                    bold: false,
                    color: '000000',
                  }),
                ],
              }),
              ...(signatures?.pdvsa?.dataUrl
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 30 },
                      children: [
                        new ImageRun({
                          type: 'png',
                          data: dataUrlToUint8Array(signatures.pdvsa.dataUrl),
                          transformation: fitDimensionsProportionally(
                            signatures.pdvsa.width || 240,
                            signatures.pdvsa.height || 80,
                            150,
                            46
                          ),
                        }),
                      ],
                    }),
                  ]
                : []),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: fechaInspLabel.trim(),
                    font: 'Arial',
                    size: 14,
                    bold: true,
                    color: '000000',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const thinGap = new Paragraph({
    spacing: { before: 0, after: 140 },
    children: [],
  });

  return {
    properties: {
      page: {
        size: {
          width: portraitWidthTwips,
          height: portraitHeightTwips,
          orientation: isLandscape
            ? PageOrientation.LANDSCAPE
            : PageOrientation.PORTRAIT,
        },
        margin: {
          top: 520,
          bottom: 360,
          left: marginSide,
          right: marginSide,
        },
      },
    },
    children: [
      headerLayoutTable,
      generalDataTable,
      memoriaHeading,
      photoTable,
      thinGap,
      signaturesTable,
    ],
  };
}

/**
 * Generates a single- or multi-page Word (.docx) valuation photo dossier
 * 100% identical in structure to the official PDF Testigos_Valuacion_17_7be95176.pdf.
 */
export async function buildTestigoValuacionDocxBlob(
  params: GenerateTestigoDocxParams
): Promise<Blob> {
  const { logos } = params;
  const effectivePages: TestigoSheetPage[] =
    params.pages && params.pages.length > 0
      ? params.pages
      : [
          {
            id: 'single',
            form: params.form,
            photos: params.photos,
            signatures: params.signatures ?? {},
          },
        ];

  const [contratistaLogoBin, pdvsaLogoBin] = await Promise.all([
    resolveLogoBinary(logos.contratistaDataUrl),
    resolveLogoBinary(logos.pdvsaDataUrl, buildDefaultPdvsaLogoSvgString()),
  ]);

  const sections = effectivePages.map((p) =>
    buildTestigoDocxSection({
      form: p.form,
      photos: p.photos,
      signatures: p.signatures,
      contratistaLogoBin,
      pdvsaLogoBin,
      contratistaScale: logos.contratistaScale,
      pdvsaScale: logos.pdvsaScale,
    })
  );

  const firstForm = effectivePages[0].form;
  const doc = new Document({
    creator: upper(firstForm.contratista),
    title:
      effectivePages.length > 1
        ? `Testigos Fotográficos - Valuación ${upper(firstForm.valuacionNumero)} (${effectivePages.length} páginas)`
        : `Testigo Fotográfico - Partida ${upper(firstForm.partidaCodigo)} - Valuación ${upper(firstForm.valuacionNumero)}`,
    description: `Memoria fotográfica Valuación ${upper(firstForm.valuacionNumero)} Contrato ${upper(firstForm.contratoNumero)}`,
    sections,
  });

  return Packer.toBlob(doc);
}

function drawTestigoPdfPage(opts: {
  doc: jsPDF;
  form: TestigoValuacionFormState;
  photos: GenerateTestigoDocxParams['photos'];
  signatures?: TestigoDigitalSignatures;
  contratistaLogoBin: { bytes: Uint8Array; width: number; height: number } | null;
  pdvsaLogoBin: { bytes: Uint8Array; width: number; height: number } | null;
  contratistaScale?: number;
  pdvsaScale?: number;
}): void {
  const {
    doc,
    form,
    photos,
    signatures,
    contratistaLogoBin,
    pdvsaLogoBin,
    contratistaScale,
    pdvsaScale,
  } = opts;
  const isLandscape = form.orientacionDocx === 'landscape';
  const cScale = Math.max(0.5, Math.min(2, (contratistaScale ?? 100) / 100));
  const pScale = Math.max(0.5, Math.min(2, (pdvsaScale ?? 100) / 100));
  const pageW = doc.internal.pageSize.getWidth();
  const marginX = 6.5;
  const usableW = pageW - marginX * 2;

  const topY = isLandscape ? 12 : 42;
  const ctrlLabelW = 22;
  const ctrlValW = 19;
  const ctrlX = marginX + usableW - (ctrlLabelW + ctrlValW);
  const rowH = 4.6;
  const estTblY = topY + 4.5 + rowH * 3 + 3.6 + 1.2 + rowH * 2;

  // Contractor logo (left)
  if (contratistaLogoBin) {
    const maxW = 28 * cScale;
    const maxH = 16 * cScale;
    const ratio = contratistaLogoBin.width / Math.max(1, contratistaLogoBin.height);
    let dw = maxW;
    let dh = dw / ratio;
    if (dh > maxH) {
      dh = maxH;
      dw = dh * ratio;
    }
    const logoY = Math.max(3, Math.min(estTblY - dh - 1.5, topY + 2));
    try {
      doc.addImage(uint8ToDataUrlPng(contratistaLogoBin.bytes), 'PNG', marginX + 1, logoY, dw, dh);
    } catch {
      // ignore invalid logo
    }
  }

  // PDVSA logo (center)
  if (pdvsaLogoBin) {
    const maxW = 39 * pScale;
    const maxH = 14 * pScale;
    const ratio = pdvsaLogoBin.width / Math.max(1, pdvsaLogoBin.height);
    let dw = maxW;
    let dh = dw / ratio;
    if (dh > maxH) {
      dh = maxH;
      dw = dh * ratio;
    }
    const logoY = Math.max(3, Math.min(estTblY - dh - 1.5, topY + 1));
    try {
      doc.addImage(
        uint8ToDataUrlPng(pdvsaLogoBin.bytes),
        'PNG',
        pageW / 2 - dw / 2 - 4,
        logoY,
        dw,
        dh
      );
    } catch {
      // ignore invalid logo
    }
  }

  // Top-right unbordered labels + bordered white value boxes
  const rightMetaRows = [
    { label: 'FECHA:', value: formatDateDdMmYyyy(form.fechaDocumento) },
    { label: 'VALUACIÓN N°:', value: upper(form.valuacionNumero) },
    { label: 'CONTRATO N°:', value: upper(form.contratoNumero) },
  ];

  let ry = topY + 4.5;
  doc.setDrawColor(0, 0, 0);
  doc.setTextColor(0, 0, 0);
  rightMetaRows.forEach((r) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.text(cleanControlledText(r.label), ctrlX + ctrlLabelW - 1.5, ry + 3.1, { align: 'right' });
    doc.setLineWidth(0.45);
    doc.rect(ctrlX + ctrlLabelW, ry, ctrlValW, rowH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.text(cleanControlledText(r.value), ctrlX + ctrlLabelW + ctrlValW / 2, ry + 3.1, {
      align: 'center',
    });
    ry += rowH;
  });

  // PERIODO DE VALUACIÓN heading + DESDE / HASTA flush on main table
  ry += 3.6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('PERIODO DE VALUACIÓN', ctrlX + (ctrlLabelW + ctrlValW) / 2, ry, { align: 'center' });
  ry += 1.2;

  const periodRows = [
    { label: 'DESDE:', value: formatDateDdMmYy(form.periodoDesde) },
    { label: 'HASTA:', value: formatDateDdMmYy(form.periodoHasta) },
  ];
  periodRows.forEach((pr, idx) => {
    doc.setLineWidth(idx === 0 ? 0.5 : 0.3);
    doc.rect(ctrlX, ry, ctrlLabelW, rowH);
    doc.rect(ctrlX + ctrlLabelW, ry, ctrlValW, rowH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.text(pr.label, ctrlX + ctrlLabelW / 2, ry + 3.1, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(cleanControlledText(pr.value), ctrlX + ctrlLabelW + ctrlValW / 2, ry + 3.1, {
      align: 'center',
    });
    ry += rowH;
  });

  // Outer thick border around right period block
  doc.setLineWidth(0.5);
  doc.rect(ctrlX, ry - rowH * 2, ctrlLabelW + ctrlValW, rowH * 2);

  // 2. Main Metadata Table (pure white, thick black outer border)
  const tblY = ry;
  const col1W = usableW * 0.13;
  const col2W = usableW * 0.34;
  const col3W = usableW * 0.25;
  const col4W = usableW * 0.14;
  const col5W = usableW - col1W - col2W - col3W - col4W;

  const r1H = 4.6;
  const r2H = 4.6;
  const r3H = 9.5;
  const r4H = 10.5;
  const r5H = 11.5;
  const totalMetaH = r1H + r2H + r3H + r4H + r5H;

  let cy = tblY;
  doc.setLineWidth(0.25);

  // Row 1
  doc.rect(marginX, cy, col1W, r1H);
  doc.rect(marginX + col1W, cy, col2W, r1H);
  doc.rect(marginX + col1W + col2W, cy, col3W + col4W + col5W, r1H);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.text('CONTRATISTA:', marginX + col1W - 1.5, cy + 3.1, { align: 'right' });
  doc.text(cleanControlledText(upper(form.contratista)), marginX + col1W + col2W / 2, cy + 3.1, {
    align: 'center',
  });
  doc.text(
    cleanControlledText(`RIF: ${upper(form.rifContratista)}`),
    marginX + col1W + col2W + (col3W + col4W + col5W) / 2,
    cy + 3.1,
    { align: 'center' }
  );
  cy += r1H;

  // Row 2
  doc.rect(marginX, cy, col1W, r2H);
  doc.rect(marginX + col1W, cy, col2W, r2H);
  doc.rect(marginX + col1W + col2W, cy, col3W, r2H);
  doc.rect(marginX + col1W + col2W + col3W, cy, col4W, r2H);
  doc.rect(marginX + col1W + col2W + col3W + col4W, cy, col5W, r2H);
  doc.text('CLIENTE:', marginX + col1W - 1.5, cy + 3.1, { align: 'right' });
  doc.text(cleanControlledText(upper(form.cliente)), marginX + col1W + col2W / 2, cy + 3.1, {
    align: 'center',
  });
  doc.text(
    cleanControlledText(`RIF.: ${upper(form.rifCliente)}`),
    marginX + col1W + col2W + col3W / 2,
    cy + 3.1,
    { align: 'center' }
  );
  doc.text('SOLICITADO POR:', marginX + col1W + col2W + col3W + col4W - 1.2, cy + 3.1, {
    align: 'right',
  });
  doc.text(
    cleanControlledText(upper(form.solicitadoPor)),
    marginX + col1W + col2W + col3W + col4W + 1.5,
    cy + 3.1
  );
  cy += r2H;

  // Row 3: SERVICIO
  doc.rect(marginX, cy, col1W, r3H);
  doc.rect(marginX + col1W, cy, col2W + col3W, r3H);
  doc.rect(marginX + col1W + col2W + col3W, cy, col4W, r3H);
  doc.rect(marginX + col1W + col2W + col3W + col4W, cy, col5W, r3H);
  doc.text('SERVICIO:', marginX + col1W - 1.5, cy + 5.3, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.1);
  const servLines = doc.splitTextToSize(
    cleanControlledText(`"${upper(form.servicio).replace(/^"+|"+$/g, '')}"`),
    col2W + col3W - 3
  ) as string[];
  doc.text(servLines.slice(0, 3), marginX + col1W + 1.5, cy + 3.9);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.9);
  doc.text(
    ['LUGAR DONDE', 'SE EJECUTÓ LA', 'ACTIVIDAD:'],
    marginX + col1W + col2W + col3W + 1.2,
    cy + 3.2
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.3);
  doc.text(
    cleanControlledText(upper(form.lugarActividad)),
    marginX + col1W + col2W + col3W + col4W + col5W / 2,
    cy + 5.4,
    { align: 'center' }
  );
  cy += r3H;

  // Row 4: RESUMEN DE LA ACTIVIDAD EJECUTADA
  doc.rect(marginX, cy, col1W, r4H);
  doc.rect(marginX + col1W, cy, col2W + col3W + col4W + col5W, r4H);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.9);
  doc.text(
    ['RESUMEN DE LA', 'ACTIVIDAD', 'EJECUTADA:'],
    marginX + col1W - 1.5,
    cy + 3.6,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  const resLines = doc.splitTextToSize(
    cleanControlledText(upper(form.resumenActividad)),
    col2W + col3W + col4W + col5W - 3
  ) as string[];
  doc.text(resLines.slice(0, 3), marginX + col1W + 1.5, cy + 5.6);
  cy += r4H;

  // Row 5: DESCRIPCION DE PARTIDA + single right cell N° PARTIDA
  doc.rect(marginX, cy, col1W, r5H);
  doc.rect(marginX + col1W, cy, col2W + col3W + col4W, r5H);
  doc.rect(marginX + col1W + col2W + col3W + col4W, cy, col5W, r5H);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.9);
  doc.text(['DESCRIPCION DE', 'PARTIDA:'], marginX + col1W - 1.5, cy + 4.9, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  const partLines = doc.splitTextToSize(
    cleanControlledText(upper(form.partidaDescripcion)),
    col2W + col3W + col4W - 4
  ) as string[];
  doc.text(
    partLines.slice(0, 3),
    marginX + col1W + (col2W + col3W + col4W) / 2,
    cy + (partLines.length > 1 ? 4.8 : 6.2),
    { align: 'center' }
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.1);
  doc.text('N° PARTIDA:', marginX + col1W + col2W + col3W + col4W + col5W / 2, cy + 3.4, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(
    cleanControlledText(upper(form.partidaCodigo) || '-'),
    marginX + col1W + col2W + col3W + col4W + col5W / 2,
    cy + 8.6,
    { align: 'center' }
  );
  cy += r5H;

  // Thick outer border on Metadata Table
  doc.setLineWidth(0.55);
  doc.rect(marginX, tblY, usableW, totalMetaH);

  // 3. MEMORIA FOTOGRAFICA plain centered title + 3-column framed photos
  cy += 3.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text('MEMORIA FOTOGRAFICA', pageW / 2, cy, { align: 'center' });
  cy += 1.2;

  const pHdrH = 4.2;
  const pBodyH = isLandscape ? 72 : 76;
  const pColW = usableW / 3;

  const pHeaders = ['ANTES', 'DURANTE', 'DESPUES'] as const;
  const pSlots = [photos.antes, photos.durante, photos.despues];

  doc.setLineWidth(0.35);
  pHeaders.forEach((lbl, idx) => {
    const px = marginX + idx * pColW;
    doc.rect(px, cy, pColW, pHdrH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.text(lbl, px + pColW / 2, cy + 3.0, { align: 'center' });

    doc.rect(px, cy + pHdrH, pColW, pBodyH);
    const slot = pSlots[idx];
    if (slot) {
      const availW = pColW - 6;
      const availH = pBodyH - 6;
      const ratio = slot.width / Math.max(1, slot.height);
      let dw = availW;
      let dh = dw / ratio;
      if (dh > availH) {
        dh = availH;
        dw = dh * ratio;
      }
      const ix = px + (pColW - dw) / 2;
      const iy = cy + pHdrH + (pBodyH - dh) / 2;
      try {
        doc.addImage(
          slot.dataUrl,
          slot.mimeType === 'image/png' ? 'PNG' : 'JPEG',
          ix,
          iy,
          dw,
          dh
        );
        doc.setLineWidth(0.45);
        doc.setDrawColor(0, 0, 0);
        doc.rect(ix, iy, dw, dh);
      } catch {
        // ignore invalid photo
      }
    }
  });

  doc.setLineWidth(0.55);
  doc.rect(marginX, cy, usableW, pHdrH + pBodyH);
  doc.line(marginX, cy + pHdrH, marginX + usableW, cy + pHdrH);

  // 4. Bottom Signatures Block (100% width, ~37.5% left / ~62.5% right)
  cy += pHdrH + pBodyH + 3.2;
  const sigHdrH = 4.2;
  const sigBodyH = 21;
  const sigLeftW = usableW * 0.375;
  const sigRightW = usableW - sigLeftW;

  doc.setLineWidth(0.55);
  doc.rect(marginX, cy, sigLeftW, sigHdrH);
  doc.rect(marginX + sigLeftW, cy, sigRightW, sigHdrH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.text(
    cleanControlledText(`Por: ${upper(form.contratista)}`),
    marginX + sigLeftW / 2,
    cy + 3.0,
    { align: 'center' }
  );
  doc.text('Por: PDVSA', marginX + sigLeftW + sigRightW / 2, cy + 3.0, { align: 'center' });

  doc.rect(marginX, cy + sigHdrH, sigLeftW, sigBodyH);
  doc.rect(marginX + sigLeftW, cy + sigHdrH, sigRightW, sigBodyH);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.text(cleanControlledText(upper(form.representanteContratista)), marginX + 4.5, cy + sigHdrH + 3.6);
  doc.text(
    cleanControlledText(upper(form.solicitadoPor)),
    marginX + sigLeftW + 17,
    cy + sigHdrH + 3.6
  );

  // Embedded digital signature images (if signed)
  if (signatures?.contratista?.dataUrl) {
    try {
      const fit = fitDimensionsProportionally(
        signatures.contratista.width || 240,
        signatures.contratista.height || 80,
        sigLeftW - 10,
        sigBodyH - 9.5
      );
      doc.addImage(
        signatures.contratista.dataUrl,
        'PNG',
        marginX + (sigLeftW - fit.width) / 2,
        cy + sigHdrH + 4.5,
        fit.width,
        fit.height
      );
    } catch {
      // Skip invalid image safely
    }
  }
  if (signatures?.pdvsa?.dataUrl) {
    try {
      const fit = fitDimensionsProportionally(
        signatures.pdvsa.width || 240,
        signatures.pdvsa.height || 80,
        sigRightW - 16,
        sigBodyH - 9.5
      );
      doc.addImage(
        signatures.pdvsa.dataUrl,
        'PNG',
        marginX + sigLeftW + (sigRightW - fit.width) / 2,
        cy + sigHdrH + 4.5,
        fit.width,
        fit.height
      );
    } catch {
      // Skip invalid image safely
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.text(
    cleanControlledText(`FECHA ENTREGA: ${formatDateDdMmYyyy(form.fechaEntrega)}`.trim()),
    marginX + 1.5,
    cy + sigHdrH + sigBodyH - 1.8
  );
  doc.text(
    cleanControlledText(`FECHA DE INSPECCION: ${formatDateDdMmYyyy(form.fechaInspeccion)}`.trim()),
    marginX + sigLeftW + 1.5,
    cy + sigHdrH + sigBodyH - 1.8
  );
}

/**
 * Generates a single- or multi-page vector PDF valuation photo dossier
 * 100% identical in layout and proportions to the official PDF Testigos_Valuacion_17_7be95176.pdf.
 */
export async function buildTestigoValuacionPdfBlob(
  params: GenerateTestigoDocxParams
): Promise<Blob> {
  const { logos } = params;
  const effectivePages: TestigoSheetPage[] =
    params.pages && params.pages.length > 0
      ? params.pages
      : [
          {
            id: 'single',
            form: params.form,
            photos: params.photos,
            signatures: params.signatures ?? {},
          },
        ];

  const firstOrient = effectivePages[0].form.orientacionDocx === 'landscape' ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation: firstOrient,
    unit: 'mm',
    format: 'letter',
  });

  const [contratistaLogoBin, pdvsaLogoBin] = await Promise.all([
    resolveLogoBinary(logos.contratistaDataUrl),
    resolveLogoBinary(logos.pdvsaDataUrl, buildDefaultPdvsaLogoSvgString()),
  ]);

  effectivePages.forEach((p, idx) => {
    const pageOrient = p.form.orientacionDocx === 'landscape' ? 'landscape' : 'portrait';
    if (idx > 0) {
      doc.addPage('letter', pageOrient);
    }
    drawTestigoPdfPage({
      doc,
      form: p.form,
      photos: p.photos,
      signatures: p.signatures,
      contratistaLogoBin,
      pdvsaLogoBin,
      contratistaScale: logos.contratistaScale,
      pdvsaScale: logos.pdvsaScale,
    });
  });

  return doc.output('blob');
}
