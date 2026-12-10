import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
  ImageRun,
  Packer,
  PageNumber,
  PageOrientation,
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
import {
  TestigoValuacionFormState,
  UploadedPhotoSlot,
  buildDefaultPdvsaLogoSvgString,
  dataUrlToUint8Array,
  formatDateDdMmYyyy,
  rasterizeImageUrlToPngBytes,
} from './testigosValuacionData';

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
  };
}

const THIN_BLACK_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '000000',
} as const;

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
} as const;

const ALL_BLACK_BORDERS = {
  top: THIN_BLACK_BORDER,
  bottom: THIN_BLACK_BORDER,
  left: THIN_BLACK_BORDER,
  right: THIN_BLACK_BORDER,
};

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

function makeTextCell(opts: {
  text: string;
  widthTwips?: number;
  bold?: boolean;
  fontSizeHalfPt?: number;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  vAlign?: 'top' | 'center' | 'bottom';
  shadingHex?: string;
  colSpan?: number;
  rowSpan?: number;
  borders?: typeof ALL_BLACK_BORDERS | typeof ALL_NO_BORDERS;
  marginTwips?: { top?: number; bottom?: number; left?: number; right?: number };
}): TableCell {
  return new TableCell({
    width: opts.widthTwips
      ? { size: opts.widthTwips, type: WidthType.DXA }
      : undefined,
    columnSpan: opts.colSpan,
    rowSpan: opts.rowSpan,
    verticalAlign: opts.vAlign ?? VerticalAlign.CENTER,
    borders: opts.borders ?? ALL_BLACK_BORDERS,
    shading: opts.shadingHex
      ? {
          type: ShadingType.CLEAR,
          color: 'auto',
          fill: opts.shadingHex,
        }
      : undefined,
    margins: {
      top: opts.marginTwips?.top ?? 45,
      bottom: opts.marginTwips?.bottom ?? 45,
      left: opts.marginTwips?.left ?? 80,
      right: opts.marginTwips?.right ?? 80,
    },
    children: (() => {
      const lines = (opts.text ?? '').split(/\r?\n/);
      return lines.map(
        (line) =>
          new Paragraph({
            alignment: opts.align ?? AlignmentType.LEFT,
            spacing: { before: 0, after: 0, line: 230 },
            children: [
              new TextRun({
                text: line,
                font: 'Arial',
                size: opts.fontSizeHalfPt ?? 16, // 8pt default
                bold: opts.bold ?? false,
                color: '000000',
              }),
            ],
          })
      );
    })(),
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

export async function buildTestigoValuacionDocxBlob(
  params: GenerateTestigoDocxParams
): Promise<Blob> {
  const { form, photos, logos } = params;
  const isLandscape = form.orientacionDocx === 'landscape';

  // docx automatically swaps width & height when PageOrientation.LANDSCAPE is specified
  const portraitWidthTwips = 12240; // 8.5 in
  const portraitHeightTwips = 15840; // 11 in
  const marginSide = 520;
  const contentWidthTwips =
    (isLandscape ? portraitHeightTwips : portraitWidthTwips) - marginSide * 2;
  const contentWidthPx = Math.round(contentWidthTwips / 15); // ~986px landscape, ~746px portrait

  const [contratistaLogoBin, pdvsaLogoBin] = await Promise.all([
    resolveLogoBinary(logos.contratistaDataUrl),
    resolveLogoBinary(logos.pdvsaDataUrl, buildDefaultPdvsaLogoSvgString()),
  ]);

  // 1. Top Header & Control Block
  const leftHeaderW = Math.round(contentWidthTwips * 0.34);
  const centerHeaderW = Math.round(contentWidthTwips * 0.28);
  const rightHeaderW = contentWidthTwips - leftHeaderW - centerHeaderW;

  const leftLogoFit = contratistaLogoBin
    ? fitDimensionsProportionally(
        contratistaLogoBin.width,
        contratistaLogoBin.height,
        175,
        62
      )
    : null;

  const pdvsaLogoFit = pdvsaLogoBin
    ? fitDimensionsProportionally(
        pdvsaLogoBin.width,
        pdvsaLogoBin.height,
        155,
        52
      )
    : null;

  const ctrlHalfW = Math.round(rightHeaderW / 2);

  const controlSubTable = new Table({
    width: { size: rightHeaderW, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [ctrlHalfW, rightHeaderW - ctrlHalfW],
    rows: [
      new TableRow({
        children: [
          makeTextCell({
            text: 'FECHA:',
            widthTwips: ctrlHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            marginTwips: { top: 30, bottom: 30, left: 70, right: 70 },
          }),
          makeTextCell({
            text: formatDateDdMmYyyy(form.fechaDocumento) || '—',
            widthTwips: rightHeaderW - ctrlHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            marginTwips: { top: 30, bottom: 30, left: 70, right: 70 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell({
            text: 'VALUACIÓN N°:',
            widthTwips: ctrlHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            marginTwips: { top: 30, bottom: 30, left: 70, right: 70 },
          }),
          makeTextCell({
            text: upper(form.valuacionNumero) || '—',
            widthTwips: rightHeaderW - ctrlHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            marginTwips: { top: 30, bottom: 30, left: 70, right: 70 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell({
            text: 'CONTRATO N°:',
            widthTwips: ctrlHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            marginTwips: { top: 30, bottom: 30, left: 70, right: 70 },
          }),
          makeTextCell({
            text: upper(form.contratoNumero) || '—',
            widthTwips: rightHeaderW - ctrlHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            marginTwips: { top: 30, bottom: 30, left: 70, right: 70 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell({
            text: 'PERIODO DE VALUACIÓN',
            widthTwips: rightHeaderW,
            colSpan: 2,
            bold: true,
            fontSizeHalfPt: 15,
            align: AlignmentType.CENTER,
            shadingHex: 'D9D9D9',
            marginTwips: { top: 28, bottom: 28, left: 70, right: 70 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell({
            text: `DESDE: ${formatDateDdMmYyyy(form.periodoDesde) || '—'}`,
            widthTwips: ctrlHalfW,
            bold: true,
            fontSizeHalfPt: 15,
            align: AlignmentType.CENTER,
            marginTwips: { top: 28, bottom: 28, left: 50, right: 50 },
          }),
          makeTextCell({
            text: `HASTA: ${formatDateDdMmYyyy(form.periodoHasta) || '—'}`,
            widthTwips: rightHeaderW - ctrlHalfW,
            bold: true,
            fontSizeHalfPt: 15,
            align: AlignmentType.CENTER,
            marginTwips: { top: 28, bottom: 28, left: 50, right: 50 },
          }),
        ],
      }),
    ],
  });

  const headerLayoutTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [leftHeaderW, centerHeaderW, rightHeaderW],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: leftHeaderW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: ALL_NO_BORDERS,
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
                          size: 18,
                          bold: true,
                        }),
                      ],
              }),
            ],
          }),
          new TableCell({
            width: { size: centerHeaderW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: ALL_NO_BORDERS,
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
                          size: 24,
                          bold: true,
                        }),
                      ],
              }),
            ],
          }),
          new TableCell({
            width: { size: rightHeaderW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: ALL_NO_BORDERS,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            children: [controlSubTable],
          }),
        ],
      }),
    ],
  });

  // 2. Main General Data Table (6-column exact grid matching Excel "Testigos Valuacion 17" sheet 6.2.4)
  const w1 = Math.round(contentWidthTwips * 0.17);
  const w2 = Math.round(contentWidthTwips * 0.29);
  const w3 = Math.round(contentWidthTwips * 0.06);
  const w4 = Math.round(contentWidthTwips * 0.13);
  const w5 = Math.round(contentWidthTwips * 0.18);
  const w6 = contentWidthTwips - w1 - w2 - w3 - w4 - w5;

  const generalDataTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [w1, w2, w3, w4, w5, w6],
    rows: [
      // Row 1: CONTRATISTA | INVERSORA... | RIF: | J-410856882 (colSpan 3)
      new TableRow({
        children: [
          makeTextCell({
            text: 'CONTRATISTA:',
            widthTwips: w1,
            bold: true,
            fontSizeHalfPt: 16,
            shadingHex: 'F3F4F6',
          }),
          makeTextCell({
            text: upper(form.contratista),
            widthTwips: w2,
            bold: true,
            fontSizeHalfPt: 16,
          }),
          makeTextCell({
            text: 'RIF:',
            widthTwips: w3,
            bold: true,
            fontSizeHalfPt: 16,
            shadingHex: 'F3F4F6',
          }),
          makeTextCell({
            text: upper(form.rifContratista),
            widthTwips: w4 + w5 + w6,
            colSpan: 3,
            bold: true,
            fontSizeHalfPt: 16,
          }),
        ],
      }),
      // Row 2: CLIENTE | PDVSA PETROLEO, S.A. | RIF.: | J-00123072-6 | SOLICITADO POR: | GUSTAVO FAJARDO.
      new TableRow({
        children: [
          makeTextCell({
            text: 'CLIENTE:',
            widthTwips: w1,
            bold: true,
            fontSizeHalfPt: 16,
            shadingHex: 'F3F4F6',
          }),
          makeTextCell({
            text: upper(form.cliente),
            widthTwips: w2,
            bold: true,
            fontSizeHalfPt: 16,
          }),
          makeTextCell({
            text: 'RIF.:',
            widthTwips: w3,
            bold: true,
            fontSizeHalfPt: 16,
            shadingHex: 'F3F4F6',
          }),
          makeTextCell({
            text: upper(form.rifCliente),
            widthTwips: w4,
            bold: true,
            fontSizeHalfPt: 16,
          }),
          makeTextCell({
            text: 'SOLICITADO POR:',
            widthTwips: w5,
            bold: true,
            fontSizeHalfPt: 16,
            shadingHex: 'F3F4F6',
          }),
          makeTextCell({
            text: upper(form.solicitadoPor),
            widthTwips: w6,
            bold: true,
            fontSizeHalfPt: 16,
          }),
        ],
      }),
      // Row 3: SERVICIO | [Full Service text] (colSpan 3) | LUGAR DONDE SE EJECUTÓ LA ACTIVIDAD: | [Lugar]
      new TableRow({
        children: [
          makeTextCell({
            text: 'SERVICIO:',
            widthTwips: w1,
            bold: true,
            fontSizeHalfPt: 16,
            shadingHex: 'F3F4F6',
          }),
          makeTextCell({
            text: upper(form.servicio),
            widthTwips: w2 + w3 + w4,
            colSpan: 3,
            bold: false,
            fontSizeHalfPt: 15,
          }),
          makeTextCell({
            text: 'LUGAR DONDE SE EJECUTÓ LA ACTIVIDAD:',
            widthTwips: w5,
            bold: true,
            fontSizeHalfPt: 15,
            shadingHex: 'F3F4F6',
          }),
          makeTextCell({
            text: upper(form.lugarActividad),
            widthTwips: w6,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
          }),
        ],
      }),
      // Row 4: RESUMEN DE LA ACTIVIDAD EJECUTADA | [Resumen en mayúsculas]
      new TableRow({
        children: [
          makeTextCell({
            text: 'RESUMEN DE LA ACTIVIDAD EJECUTADA:',
            widthTwips: w1,
            bold: true,
            fontSizeHalfPt: 15,
            shadingHex: 'F3F4F6',
          }),
          makeTextCell({
            text: upper(form.resumenActividad) || '—',
            widthTwips: w2 + w3 + w4 + w5 + w6,
            colSpan: 5,
            bold: false,
            fontSizeHalfPt: 16,
          }),
        ],
      }),
      // Row 5a: DESCRIPCION DE PARTIDA (rowSpan 2) | [Desc] (colSpan 4, rowSpan 2) | N° PARTIDA: (shaded)
      new TableRow({
        children: [
          makeTextCell({
            text: 'DESCRIPCION DE PARTIDA:',
            widthTwips: w1,
            rowSpan: 2,
            bold: true,
            fontSizeHalfPt: 16,
            shadingHex: 'F3F4F6',
          }),
          makeTextCell({
            text: upper(form.partidaDescripcion) || '—',
            widthTwips: w2 + w3 + w4 + w5,
            colSpan: 4,
            rowSpan: 2,
            bold: true,
            fontSizeHalfPt: 16,
          }),
          makeTextCell({
            text: 'N° PARTIDA:',
            widthTwips: w6,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            shadingHex: 'D9D9D9',
            marginTwips: { top: 30, bottom: 30, left: 60, right: 60 },
          }),
        ],
      }),
      // Row 5b: [Código de partida]
      new TableRow({
        children: [
          makeTextCell({
            text: upper(form.partidaCodigo) || '—',
            widthTwips: w6,
            bold: true,
            fontSizeHalfPt: 18,
            align: AlignmentType.CENTER,
            marginTwips: { top: 35, bottom: 35, left: 60, right: 60 },
          }),
        ],
      }),
    ],
  });

  // 3. Sección de Memoria Fotográfica
  const photoColW = Math.floor(contentWidthTwips / 3);
  const photoCol3W = contentWidthTwips - photoColW * 2;
  const photoCellPxW = Math.floor(contentWidthPx / 3) - 18;
  const photoRowHeightTwips = isLandscape ? 3300 : 3450; // ~220px
  const photoCellPxH = 204;

  const makePhotoCell = (
    slot: UploadedPhotoSlot | null,
    colW: number
  ): TableCell => {
    if (!slot) {
      return new TableCell({
        width: { size: colW, type: WidthType.DXA },
        verticalAlign: VerticalAlign.CENTER,
        borders: ALL_BLACK_BORDERS,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
            children: [
              new TextRun({
                text: 'SIN REGISTRO FOTOGRÁFICO',
                font: 'Arial',
                size: 16,
                color: '94A3B8',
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

    return new TableCell({
      width: { size: colW, type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      borders: ALL_BLACK_BORDERS,
      margins: { top: 60, bottom: 60, left: 60, right: 60 },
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
    });
  };

  const photoTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [photoColW, photoColW, photoCol3W],
    rows: [
      new TableRow({
        children: [
          makeTextCell({
            text: 'MEMORIA FOTOGRAFICA',
            widthTwips: contentWidthTwips,
            colSpan: 3,
            bold: true,
            fontSizeHalfPt: 18,
            align: AlignmentType.CENTER,
            shadingHex: 'D9D9D9',
            marginTwips: { top: 45, bottom: 45, left: 60, right: 60 },
          }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell({
            text: 'ANTES',
            widthTwips: photoColW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            shadingHex: 'E5E7EB',
            marginTwips: { top: 35, bottom: 35, left: 60, right: 60 },
          }),
          makeTextCell({
            text: 'DURANTE',
            widthTwips: photoColW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            shadingHex: 'E5E7EB',
            marginTwips: { top: 35, bottom: 35, left: 60, right: 60 },
          }),
          makeTextCell({
            text: 'DESPUES',
            widthTwips: photoCol3W,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            shadingHex: 'E5E7EB',
            marginTwips: { top: 35, bottom: 35, left: 60, right: 60 },
          }),
        ],
      }),
      new TableRow({
        height: { value: photoRowHeightTwips, rule: HeightRule.EXACT },
        cantSplit: true,
        children: [
          makePhotoCell(photos.antes, photoColW),
          makePhotoCell(photos.durante, photoColW),
          makePhotoCell(photos.despues, photoCol3W),
        ],
      }),
    ],
  });

  // 4. Signatures & Bottom Dates Block
  const sigTableWidth = Math.round(contentWidthTwips * 0.72);
  const sigHalfW = Math.round(sigTableWidth / 2);

  const signaturesTable = new Table({
    width: { size: sigTableWidth, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [sigHalfW, sigTableWidth - sigHalfW],
    rows: [
      new TableRow({
        children: [
          makeTextCell({
            text: `Por: ${upper(form.contratista)}`,
            widthTwips: sigHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            shadingHex: 'F3F4F6',
            marginTwips: { top: 35, bottom: 35, left: 60, right: 60 },
          }),
          makeTextCell({
            text: 'Por: PDVSA',
            widthTwips: sigTableWidth - sigHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            shadingHex: 'F3F4F6',
            marginTwips: { top: 35, bottom: 35, left: 60, right: 60 },
          }),
        ],
      }),
      new TableRow({
        height: { value: 825, rule: HeightRule.EXACT }, // ~55px blank signature space
        cantSplit: true,
        children: [
          makeTextCell({
            text: '',
            widthTwips: sigHalfW,
            align: AlignmentType.CENTER,
          }),
          makeTextCell({
            text: '',
            widthTwips: sigTableWidth - sigHalfW,
            align: AlignmentType.CENTER,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell({
            text: upper(form.representanteContratista),
            widthTwips: sigHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            marginTwips: { top: 35, bottom: 35, left: 60, right: 60 },
          }),
          makeTextCell({
            text: upper(form.solicitadoPor),
            widthTwips: sigTableWidth - sigHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            marginTwips: { top: 35, bottom: 35, left: 60, right: 60 },
          }),
        ],
      }),
    ],
  });

  const footerHalfW = Math.round(contentWidthTwips / 2);
  const footerDatesTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [footerHalfW, contentWidthTwips - footerHalfW],
    rows: [
      new TableRow({
        children: [
          makeTextCell({
            text: `FECHA ENTREGA: ${formatDateDdMmYyyy(form.fechaEntrega) || '____/____/________'}`,
            widthTwips: footerHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.LEFT,
            borders: ALL_NO_BORDERS,
            marginTwips: { top: 40, bottom: 0, left: 20, right: 20 },
          }),
          makeTextCell({
            text: `FECHA DE INSPECCION: ${formatDateDdMmYyyy(form.fechaInspeccion) || '____/____/________'}`,
            widthTwips: contentWidthTwips - footerHalfW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.RIGHT,
            borders: ALL_NO_BORDERS,
            marginTwips: { top: 40, bottom: 0, left: 20, right: 20 },
          }),
        ],
      }),
    ],
  });

  const spacer = (pts = 4) =>
    new Paragraph({
      spacing: { before: 0, after: pts * 15 },
      children: [],
    });

  const footerLeftW = Math.round(contentWidthTwips * 0.78);
  const footerRightW = contentWidthTwips - footerLeftW;
  const corporateDocxFooter = new Footer({
    children: [
      new Table({
        width: { size: contentWidthTwips, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [footerLeftW, footerRightW],
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: footerLeftW, type: WidthType.DXA },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  bottom: NO_BORDER,
                  left: NO_BORDER,
                  right: NO_BORDER,
                },
                margins: { top: 45, bottom: 0, left: 0, right: 60 },
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: `${upper(form.contratista) || 'INVERSORA LA EXPERTA B.G., C.A.'} · RIF ${upper(form.rifContratista) || 'J-410856882'} · Partida ${upper(form.partidaCodigo) || '—'} · Valuación N° ${upper(form.valuacionNumero) || '—'}`,
                        font: 'Arial',
                        size: 13,
                        color: '64748B',
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: footerRightW, type: WidthType.DXA },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  bottom: NO_BORDER,
                  left: NO_BORDER,
                  right: NO_BORDER,
                },
                margins: { top: 45, bottom: 0, left: 60, right: 0 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({ text: 'Página ', font: 'Arial', size: 13, color: '64748B' }),
                      new TextRun({ children: [PageNumber.CURRENT], font: 'Arial', size: 13, color: '64748B' }),
                      new TextRun({ text: ' de ', font: 'Arial', size: 13, color: '64748B' }),
                      new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Arial', size: 13, color: '64748B' }),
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

  const doc = new Document({
    creator: upper(form.contratista),
    title: `Testigo Fotográfico - Partida ${upper(form.partidaCodigo)} - Valuación ${upper(form.valuacionNumero)}`,
    description: `Memoria fotográfica Valuación ${upper(form.valuacionNumero)} Contrato ${upper(form.contratoNumero)}`,
    sections: [
      {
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
              top: 380,
              bottom: 460,
              left: marginSide,
              right: marginSide,
              footer: 180,
            },
          },
        },
        footers: {
          default: corporateDocxFooter,
        },
        children: [
          headerLayoutTable,
          spacer(5),
          generalDataTable,
          spacer(5),
          photoTable,
          spacer(7),
          signaturesTable,
          footerDatesTable,
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}
