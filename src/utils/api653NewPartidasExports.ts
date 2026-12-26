import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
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
import { CONTRACT_META } from '../data/inicioApi653Data';
import {
  ADMISSIBILITY_META,
  EETT_DISCREPANCIES,
  EETT_DOCUMENT_SUMMARY,
  EETT_SCOPE_LIMITS,
  ProposedNewPartida,
} from '../data/api653EettScopeData';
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

const DOC_CODE = 'FMT-SGM-PN-653';
const DOC_REV = '00';

const MARGIN_X = 14;
const PAGE_W = 215.9;
const PAGE_H = 279.4;
const USABLE_W = PAGE_W - MARGIN_X * 2;
const HEAD_BG: [number, number, number] = [23, 23, 23];
const BORDER_RGB: [number, number, number] = [203, 213, 225];
const SOFT_RGB: [number, number, number] = [248, 250, 252];
const SLATE_800: [number, number, number] = [30, 41, 59];
const SLATE_900: [number, number, number] = [15, 23, 42];

const HEAD_HEX = '171717';
const SOFT_HEX = 'F8FAFC';
const MUTED_HEX = 'F1F5F9';
const BORDER_HEX = 'CBD5E1';
const AMBER_HEX = 'FFFBEB';
const USABLE_W_TWIPS = 10460;
const FONT_FAMILY = 'Calibri';

export interface ExportPartidaEntry extends ProposedNewPartida {
  qty: number;
  notes?: string;
}

export interface NewPartidasExportOptions {
  selectedPartidas: ExportPartidaEntry[];
  includeDiscrepancies?: boolean;
  includeScopeLimits?: boolean;
  proposalRefLabel?: string;
}

function getTodayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getCompanyName(): string {
  return CONTRACT_META.company || INSTITUTIONAL_META.empresa;
}

function getCompanyRif(): string {
  return CONTRACT_META.rif || INSTITUTIONAL_META.rif;
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const anyDoc = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return typeof anyDoc.lastAutoTable?.finalY === 'number' ? anyDoc.lastAutoTable.finalY : fallback;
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

function base64DataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function getSignatureSlots(): ControlledSignatureSlot[] {
  const company = getCompanyName();
  return [
    {
      label: 'ELABORÓ / PROPUESTA',
      name: 'Ing. Residente / API 653',
      role: 'Contratista Ejecutora',
      organization: company,
    },
    {
      label: 'REVISÓ QA/QC',
      name: 'Coordinador Calidad / NDT',
      role: 'Aseguramiento de Calidad',
      organization: company,
    },
    {
      label: 'EVALUACIÓN TÉCNICA',
      name: 'Inspector / Gerencia Técnica',
      role: 'Representante PDVSA',
      organization: 'PD Guatire · Miranda',
    },
    {
      label: 'APROBACIÓN SEC. 8',
      name: 'Comisión de Contratación',
      role: 'Autorización Escrita',
      organization: 'PDVSA Plantas y Poliductos',
    },
  ];
}

function formatQty(val: number): string {
  return Number.isInteger(val) ? val.toLocaleString('es-VE') : val.toLocaleString('es-VE', { maximumFractionDigits: 2 });
}

// ============================================================================
// PDF OFICIAL
// ============================================================================

export function exportNewPartidasProposalPdf(opts: NewPartidasExportOptions): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const dateYmd = getTodayYmd();
  const dateSlash = formatControlledDateSlash(dateYmd);
  const companyName = getCompanyName();
  const companyRif = getCompanyRif();
  const partidas = opts.selectedPartidas;

  const headerOpts = {
    title: 'PROPUESTA TÉCNICA DE PARTIDAS NUEVAS — EETT Y API 653',
    subtitle: `${EETT_DOCUMENT_SUMMARY.code} (${EETT_DOCUMENT_SUMMARY.revision}) · Tanque ${EETT_DOCUMENT_SUMMARY.tankTag} PD Guatire · ${partidas.length} partidas seleccionadas`,
    documentCode: DOC_CODE,
    revision: DOC_REV,
    issueDateLabel: dateSlash,
    companyName,
    companyRif,
  };
  const geom = drawControlledDocHeader(doc, headerOpts);
  let y = geom.contentTopY;

  y = drawControlledCalloutBox(
    doc,
    y,
    MARGIN_X,
    USABLE_W,
    'CLÁUSULA CONTRACTUAL (SECC. 8 — TRABAJOS ADICIONALES):',
    EETT_DOCUMENT_SUMMARY.sec8ClauseText,
    'amber'
  );
  y += 5;

  // 1. Metadata
  y = drawControlledSectionHeading(doc, y, '1. DATOS DEL DOCUMENTO BASE INTERPRETADO', MARGIN_X, USABLE_W);
  const countEnAlcance = partidas.filter((p) => p.admissibility === 'dentro_alcance').length;
  const countSec8 = partidas.filter((p) => p.admissibility === 'condicional_sec8').length;
  const countGg = partidas.filter((p) => p.admissibility === 'evaluar_gg').length;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    tableWidth: USABLE_W,
    theme: 'grid',
    styles: { fontSize: 7.3, cellPadding: 1.9, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold', fillColor: SOFT_RGB, textColor: SLATE_900 },
      1: { cellWidth: 57 },
      2: { cellWidth: 36, fontStyle: 'bold', fillColor: SOFT_RGB, textColor: SLATE_900 },
      3: { cellWidth: USABLE_W - 129 },
    },
    body: [
      ['EETT Base:', `${EETT_DOCUMENT_SUMMARY.code} ${EETT_DOCUMENT_SUMMARY.revision}`, 'Emisión / Sello:', `${EETT_DOCUMENT_SUMMARY.issueDate} · ${EETT_DOCUMENT_SUMMARY.commissionStamp}`],
      ['Tanque / Servicio:', `${EETT_DOCUMENT_SUMMARY.tankTag} · ${EETT_DOCUMENT_SUMMARY.product} (Techo ${EETT_DOCUMENT_SUMMARY.roofType})`, 'Geometría:', `Ø ${EETT_DOCUMENT_SUMMARY.diameterM} m × H ${EETT_DOCUMENT_SUMMARY.heightM} m`],
      ['Plazo / Garantía:', `${EETT_DOCUMENT_SUMMARY.durationMonths} meses / ${EETT_DOCUMENT_SUMMARY.warrantyMonths} meses`, 'Normativa:', 'API Std 653 · API 650 · ASME IX/V · PDVSA O-201'],
      ['Partidas Propuestas:', `${partidas.length} ítems (${countEnAlcance} en alcance · ${countSec8} Sec. 8 · ${countGg} GG)`, 'Referencia:', opts.proposalRefLabel || 'Mesa Técnica de Aclaratorias / Contrato'],
    ].map((row) => row.map((c) => cleanControlledText(c))),
  });
  y = getLastTableY(doc, y) + 5;

  // 2. Proposed Partidas Summary Table
  y = ensureSpace(doc, y, 36, headerOpts, geom);
  y = drawControlledSectionHeading(
    doc,
    y,
    `2. RESUMEN DE PARTIDAS NUEVAS PROPUESTAS (${partidas.length} ÍTEMS)`,
    MARGIN_X,
    USABLE_W
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 6.9, fontStyle: 'bold' },
    styles: { fontSize: 6.5, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 19, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 11, halign: 'center', fontStyle: 'bold' },
      2: { cellWidth: 50 },
      3: { cellWidth: 13, halign: 'center' },
      4: { cellWidth: 14, halign: 'right' },
      5: { cellWidth: 28 },
      6: { cellWidth: 26 },
      7: { cellWidth: USABLE_W - 161 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Código', 'Cap.', 'Descripción de la Partida', 'Und.', 'Cant.', 'Ref. EETT', 'Ref. API 653', 'Condición']],
    body: partidas.map((p) => [
      cleanControlledText(p.suggestedCode),
      cleanControlledText(p.chapterRef),
      cleanControlledText(`${p.title}${p.isCustom ? ' [Personalizada]' : ''}`),
      cleanControlledText(p.unit),
      cleanControlledText(formatQty(p.qty)),
      cleanControlledText(p.eettRef),
      cleanControlledText(p.api653Ref),
      cleanControlledText(ADMISSIBILITY_META[p.admissibility].shortLabel),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  // 3. Detailed Technical Justification & Payment Basis
  y = ensureSpace(doc, y, 36, headerOpts, geom);
  y = drawControlledSectionHeading(
    doc,
    y,
    '3. JUSTIFICACIÓN TÉCNICA, CRITERIO DE PAGO Y ENTREGABLES',
    MARGIN_X,
    USABLE_W
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 6.9, fontStyle: 'bold' },
    styles: { fontSize: 6.4, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 62 },
      2: { cellWidth: 50 },
      3: { cellWidth: USABLE_W - 134 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Código / Disc.', 'Alcance y Justificación Contractual', 'Medición / Forma de Pago', 'Entregables / Soportes']],
    body: partidas.map((p) => [
      cleanControlledText(`${p.suggestedCode}\n${p.discipline}`),
      cleanControlledMultiline(
        `${p.description}\nJustificación: ${p.technicalJustification}${p.notes ? `\nNota: ${p.notes}` : ''}`
      ),
      cleanControlledText(p.paymentBasis),
      cleanControlledText(p.deliverables),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  // 4. Discrepancies found in PDF
  if (opts.includeDiscrepancies !== false) {
    y = ensureSpace(doc, y, 36, headerOpts, geom);
    y = drawControlledSectionHeading(
      doc,
      y,
      '4. DISCREPANCIAS DOCUMENTALES DETECTADAS EN GTEC-IM-ET-2023-009 REV. 4',
      MARGIN_X,
      USABLE_W
    );
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
      tableWidth: USABLE_W,
      theme: 'grid',
      headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 6.9, fontStyle: 'bold' },
      styles: { fontSize: 6.4, cellPadding: 1.6, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 32, fontStyle: 'bold', textColor: SLATE_900 },
        1: { cellWidth: 26 },
        2: { cellWidth: 68 },
        3: { cellWidth: USABLE_W - 126 },
      },
      didDrawPage: (d) => {
        if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
      },
      head: [['Referencia', 'Ubicación PDF', 'Hallazgo / Discrepancia', 'Acción Recomendada']],
      body: EETT_DISCREPANCIES.map((d) => [
        cleanControlledText(`${d.ref} (${d.severity.toUpperCase()})`),
        cleanControlledText(d.locationInPdf),
        cleanControlledText(d.finding),
        cleanControlledText(d.recommendedAction),
      ]),
    });
    y = getLastTableY(doc, y) + 5;
  }

  // 5. Scope limits matrix
  if (opts.includeScopeLimits !== false) {
    y = ensureSpace(doc, y, 36, headerOpts, geom);
    y = drawControlledSectionHeading(
      doc,
      y,
      '5. MATRIZ DE LÍMITES: DENTRO VS. FUERA DE ALCANCE CONTRACTUAL',
      MARGIN_X,
      USABLE_W
    );
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
      tableWidth: USABLE_W,
      theme: 'grid',
      headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 6.9, fontStyle: 'bold' },
      styles: { fontSize: 6.4, cellPadding: 1.6, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 31, fontStyle: 'bold', textColor: SLATE_900 },
        1: { cellWidth: 65 },
        2: { cellWidth: 60 },
        3: { cellWidth: USABLE_W - 156 },
      },
      didDrawPage: (d) => {
        if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
      },
      head: [['Área / Disciplina', 'Dentro de Alcance (EETT / API 653)', 'Fuera de Alcance (Req. Adendum)', 'Cláusula']],
      body: EETT_SCOPE_LIMITS.map((l) => [
        cleanControlledText(l.area),
        cleanControlledText(l.dentroAlcance),
        cleanControlledText(l.fueraAlcance),
        cleanControlledText(l.clauseRef),
      ]),
    });
    y = getLastTableY(doc, y) + 6;
  }

  // 6. Signature strip
  y = ensureSpace(doc, y, 46, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '6. REVISIÓN, CONFORMIDAD Y APROBACIÓN (SECC. 8)', MARGIN_X, USABLE_W);
  drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, getSignatureSlots());

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: DOC_CODE,
    revision: DOC_REV,
    dateLabel: dateSlash,
    companyName,
    companyRif,
    extraNote: `Propuesta Partidas Nuevas · ${EETT_DOCUMENT_SUMMARY.code}`,
  });

  doc.save(`PROPUESTA_PARTIDAS_NUEVAS_T23-01_${DOC_CODE}_${dateYmd}.pdf`);
}

// ============================================================================
// WORD OFICIAL (.DOCX)
// ============================================================================

const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX };
const cellBorders = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };

function txtCell(
  text: string,
  opts?: {
    bold?: boolean;
    fill?: string;
    color?: string;
    size?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    width?: number;
  }
): TableCell {
  const lines = cleanControlledMultiline(text).split('\n');
  return new TableCell({
    width: opts?.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    borders: cellBorders,
    shading: opts?.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill } : undefined,
    margins: { top: 60, bottom: 60, left: 85, right: 85 },
    children: lines.map(
      (line) =>
        new Paragraph({
          alignment: opts?.align ?? AlignmentType.LEFT,
          spacing: { before: 0, after: 14 },
          children: [
            new TextRun({
              text: line,
              font: FONT_FAMILY,
              size: opts?.size ?? 14,
              bold: opts?.bold ?? false,
              color: opts?.color ?? '1E293B',
            }),
          ],
        })
    ),
  });
}

function buildWordHeader(title: string, subtitle: string, dateSlash: string): Table {
  const companyName = getCompanyName();
  const companyRif = getCompanyRif();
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

  const ctrlRow = (k: string, v: string | TextRun[]) =>
    new TableRow({
      children: [
        txtCell(k, { bold: true, fill: MUTED_HEX, size: 13, width: 960 }),
        typeof v === 'string'
          ? txtCell(v, { bold: k === 'Código:', size: 13, width: ctrlW - 960 })
          : new TableCell({
              width: { size: ctrlW - 960, type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: cellBorders,
              margins: { top: 60, bottom: 60, left: 85, right: 85 },
              children: [new Paragraph({ spacing: { before: 0, after: 0 }, children: v })],
            }),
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
            margins: { top: 55, bottom: 55, left: 55, right: 55 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: logoBytes
                  ? [
                      new ImageRun({
                        type: 'png',
                        data: logoBytes,
                        transformation: { width: 78, height: logoH },
                      }),
                    ]
                  : [new TextRun({ text: 'ILE', bold: true, size: 22, color: '0F375F' })],
              }),
            ],
          }),
          new TableCell({
            width: { size: midW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: cellBorders,
            margins: { top: 75, bottom: 75, left: 120, right: 120 },
            children: [
              new Paragraph({
                spacing: { after: 28 },
                children: [
                  new TextRun({
                    text: `${companyName.toUpperCase()} | ${companyRif}`,
                    font: FONT_FAMILY,
                    size: 14,
                    bold: true,
                    color: 'B91C1C',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 28 },
                children: [
                  new TextRun({
                    text: title.toUpperCase(),
                    font: FONT_FAMILY,
                    size: 18,
                    bold: true,
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({ text: subtitle, font: FONT_FAMILY, size: 13, color: '475569' }),
                ],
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
                  ctrlRow('Código:', DOC_CODE),
                  ctrlRow('Revisión:', DOC_REV),
                  ctrlRow('Emisión:', dateSlash),
                  ctrlRow('Página:', [
                    new TextRun({ children: [PageNumber.CURRENT], font: FONT_FAMILY, size: 13 }),
                    new TextRun({ text: ' de ', font: FONT_FAMILY, size: 13 }),
                    new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_FAMILY, size: 13 }),
                  ]),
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
    spacing: { before: 170, after: 75 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' } },
    children: [new TextRun({ text, font: FONT_FAMILY, size: 17, bold: true, color: '0F172A' })],
  });
}

function buildWordSignatureStrip(slots: ControlledSignatureSlot[]): Table {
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
        children: slots.map(
          (sig, i) =>
            new TableCell({
              width: { size: widths[i], type: WidthType.DXA },
              borders: cellBorders,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: SOFT_HEX },
              margins: { top: 75, bottom: 75, left: 65, right: 65 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 340 },
                  children: [
                    new TextRun({ text: sig.label, font: FONT_FAMILY, size: 12, bold: true, color: '475569' }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  border: { top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' } },
                  children: [
                    new TextRun({ text: sig.name, font: FONT_FAMILY, size: 14, bold: true, color: '0F172A' }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: sig.role, font: FONT_FAMILY, size: 12, color: '475569' })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: sig.organization, font: FONT_FAMILY, size: 11, color: '64748B' })],
                }),
              ],
            })
        ),
      }),
    ],
  });
}

export async function exportNewPartidasProposalDocx(opts: NewPartidasExportOptions): Promise<void> {
  const dateYmd = getTodayYmd();
  const dateSlash = formatControlledDateSlash(dateYmd);
  const companyName = getCompanyName();
  const companyRif = getCompanyRif();
  const partidas = opts.selectedPartidas;

  const countEnAlcance = partidas.filter((p) => p.admissibility === 'dentro_alcance').length;
  const countSec8 = partidas.filter((p) => p.admissibility === 'condicional_sec8').length;
  const countGg = partidas.filter((p) => p.admissibility === 'evaluar_gg').length;

  const children: (Paragraph | Table)[] = [
    buildWordHeader(
      'PROPUESTA TÉCNICA DE PARTIDAS NUEVAS — EETT Y API 653',
      `${EETT_DOCUMENT_SUMMARY.code} (${EETT_DOCUMENT_SUMMARY.revision}) · Tanque ${EETT_DOCUMENT_SUMMARY.tankTag} PD Guatire · ${partidas.length} partidas seleccionadas`,
      dateSlash
    ),
    new Paragraph({ spacing: { before: 100, after: 60 }, children: [] }),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [USABLE_W_TWIPS],
      rows: [
        new TableRow({
          children: [
            txtCell(
              `CLÁUSULA CONTRACTUAL (SECC. 8 — TRABAJOS ADICIONALES): ${EETT_DOCUMENT_SUMMARY.sec8ClauseText}`,
              { fill: AMBER_HEX, color: '451A03', size: 13, width: USABLE_W_TWIPS }
            ),
          ],
        }),
      ],
    }),
    sectionTitle('1. DATOS DEL DOCUMENTO BASE INTERPRETADO'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [1900, 3330, 1900, 3330],
      rows: [
        new TableRow({
          children: [
            txtCell('EETT Base:', { bold: true, fill: SOFT_HEX, size: 13, width: 1900 }),
            txtCell(`${EETT_DOCUMENT_SUMMARY.code} ${EETT_DOCUMENT_SUMMARY.revision}`, { size: 13, width: 3330 }),
            txtCell('Emisión / Sello:', { bold: true, fill: SOFT_HEX, size: 13, width: 1900 }),
            txtCell(`${EETT_DOCUMENT_SUMMARY.issueDate} · ${EETT_DOCUMENT_SUMMARY.commissionStamp}`, { size: 13, width: 3330 }),
          ],
        }),
        new TableRow({
          children: [
            txtCell('Tanque / Servicio:', { bold: true, fill: SOFT_HEX, size: 13, width: 1900 }),
            txtCell(`${EETT_DOCUMENT_SUMMARY.tankTag} · ${EETT_DOCUMENT_SUMMARY.product} (Techo ${EETT_DOCUMENT_SUMMARY.roofType})`, { size: 13, width: 3330 }),
            txtCell('Geometría:', { bold: true, fill: SOFT_HEX, size: 13, width: 1900 }),
            txtCell(`Ø ${EETT_DOCUMENT_SUMMARY.diameterM} m × H ${EETT_DOCUMENT_SUMMARY.heightM} m`, { size: 13, width: 3330 }),
          ],
        }),
        new TableRow({
          children: [
            txtCell('Plazo / Garantía:', { bold: true, fill: SOFT_HEX, size: 13, width: 1900 }),
            txtCell(`${EETT_DOCUMENT_SUMMARY.durationMonths} meses / ${EETT_DOCUMENT_SUMMARY.warrantyMonths} meses`, { size: 13, width: 3330 }),
            txtCell('Partidas Propuestas:', { bold: true, fill: SOFT_HEX, size: 13, width: 1900 }),
            txtCell(`${partidas.length} ítems (${countEnAlcance} alcance · ${countSec8} Sec. 8 · ${countGg} GG)`, { size: 13, width: 3330 }),
          ],
        }),
      ],
    }),
    sectionTitle(`2. RESUMEN DE PARTIDAS NUEVAS PROPUESTAS (${partidas.length} ÍTEMS)`),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [1080, 620, 2900, 740, 760, 1520, 1480, 1360],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Código', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1080 }),
            txtCell('Cap.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, align: AlignmentType.CENTER, width: 620 }),
            txtCell('Descripción de la Partida', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2900 }),
            txtCell('Und.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, align: AlignmentType.CENTER, width: 740 }),
            txtCell('Cant.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, align: AlignmentType.RIGHT, width: 760 }),
            txtCell('Ref. EETT', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1520 }),
            txtCell('Ref. API 653', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1480 }),
            txtCell('Condición', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1360 }),
          ],
        }),
        ...partidas.map(
          (p) =>
            new TableRow({
              children: [
                txtCell(p.suggestedCode, { bold: true, fill: SOFT_HEX, size: 12, width: 1080 }),
                txtCell(p.chapterRef, { bold: true, align: AlignmentType.CENTER, size: 12, width: 620 }),
                txtCell(`${p.title}${p.isCustom ? ' [Personalizada]' : ''}`, { size: 12, width: 2900 }),
                txtCell(p.unit, { align: AlignmentType.CENTER, size: 12, width: 740 }),
                txtCell(formatQty(p.qty), { align: AlignmentType.RIGHT, size: 12, width: 760 }),
                txtCell(p.eettRef, { size: 11, width: 1520 }),
                txtCell(p.api653Ref, { size: 11, width: 1480 }),
                txtCell(ADMISSIBILITY_META[p.admissibility].shortLabel, { size: 11, width: 1360 }),
              ],
            })
        ),
      ],
    }),
    sectionTitle('3. JUSTIFICACIÓN TÉCNICA, CRITERIO DE PAGO Y ENTREGABLES'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [1300, 3860, 2700, 2600],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Código / Disc.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1300 }),
            txtCell('Alcance y Justificación Contractual', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 3860 }),
            txtCell('Medición / Forma de Pago', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2700 }),
            txtCell('Entregables / Soportes', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2600 }),
          ],
        }),
        ...partidas.map(
          (p) =>
            new TableRow({
              children: [
                txtCell(`${p.suggestedCode}\n${p.discipline}`, { bold: true, fill: SOFT_HEX, size: 11, width: 1300 }),
                txtCell(
                  `${p.description}\nJustificación: ${p.technicalJustification}${p.notes ? `\nNota: ${p.notes}` : ''}`,
                  { size: 11, width: 3860 }
                ),
                txtCell(p.paymentBasis, { size: 11, width: 2700 }),
                txtCell(p.deliverables, { size: 11, width: 2600 }),
              ],
            })
        ),
      ],
    }),
  ];

  if (opts.includeDiscrepancies !== false) {
    children.push(
      sectionTitle('4. DISCREPANCIAS DOCUMENTALES DETECTADAS EN GTEC-IM-ET-2023-009 REV. 4'),
      new Table({
        width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [1850, 1550, 3960, 3100],
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              txtCell('Referencia', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1850 }),
              txtCell('Ubicación PDF', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1550 }),
              txtCell('Hallazgo / Discrepancia', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 3960 }),
              txtCell('Acción Recomendada', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 3100 }),
            ],
          }),
          ...EETT_DISCREPANCIES.map(
            (d) =>
              new TableRow({
                children: [
                  txtCell(`${d.ref} (${d.severity.toUpperCase()})`, { bold: true, fill: SOFT_HEX, size: 11, width: 1850 }),
                  txtCell(d.locationInPdf, { size: 11, width: 1550 }),
                  txtCell(d.finding, { size: 11, width: 3960 }),
                  txtCell(d.recommendedAction, { size: 11, width: 3100 }),
                ],
              })
          ),
        ],
      })
    );
  }

  if (opts.includeScopeLimits !== false) {
    children.push(
      sectionTitle('5. MATRIZ DE LÍMITES: DENTRO VS. FUERA DE ALCANCE CONTRACTUAL'),
      new Table({
        width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [1800, 3560, 3150, 1950],
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              txtCell('Área', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1800 }),
              txtCell('Dentro de Alcance (EETT / API 653)', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 3560 }),
              txtCell('Fuera de Alcance (Req. Adendum)', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 3150 }),
              txtCell('Cláusula', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1950 }),
            ],
          }),
          ...EETT_SCOPE_LIMITS.map(
            (l) =>
              new TableRow({
                children: [
                  txtCell(l.area, { bold: true, fill: SOFT_HEX, size: 11, width: 1800 }),
                  txtCell(l.dentroAlcance, { size: 11, width: 3560 }),
                  txtCell(l.fueraAlcance, { size: 11, width: 3150 }),
                  txtCell(l.clauseRef, { size: 11, width: 1950 }),
                ],
              })
          ),
        ],
      })
    );
  }

  children.push(
    sectionTitle('6. REVISIÓN, CONFORMIDAD Y APROBACIÓN (SECC. 8)'),
    buildWordSignatureStrip(getSignatureSlots())
  );

  const wordDoc = new Document({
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
                    text: `${companyName.toUpperCase()} · ${companyRif} · ${DOC_CODE} · Rev. ${DOC_REV} · ${dateSlash} · Página `,
                    font: FONT_FAMILY,
                    size: 12,
                    color: '64748B',
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_FAMILY, size: 12, bold: true, color: '334155' }),
                  new TextRun({ text: ' de ', font: FONT_FAMILY, size: 12, color: '64748B' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_FAMILY, size: 12, bold: true, color: '334155' }),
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
  triggerBlobDownload(blob, `PROPUESTA_PARTIDAS_NUEVAS_T23-01_${DOC_CODE}_${dateYmd}.docx`);
}
