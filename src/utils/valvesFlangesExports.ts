import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import {
  CatalogEquipmentItem,
  ConsolidatedBomLine,
} from '../data/valvesFlangesCatalogData';
import {
  FAMILY_PARTS_BREAKDOWN,
  PART_STATUS_LABELS,
  PartsRegistryStore,
} from '../data/equipmentPartsBreakdownData';
import {
  ControlledHeaderOptions,
  ControlledSignatureSlot,
  cleanControlledText,
  computeControlledHeaderGeometry,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { addOfficialLogoToExcelWorksheet } from './officialLogoAsset';

export interface RequisitionSelectionMap {
  [codigo: string]: { included: boolean; qty: number; nota?: string };
}

const DOC_CODE = 'FMT-SGM-PRO-653-VBD';
const DOC_REV = '00';
const TANK_REF = 'TK 23-01';
const EETT_REF = 'GTEC-IM-ET-2023-009 Rev. 4';
const NORMS_REF =
  'GTEC-IM-ET-2023-009 Rev. 4 · ASME B16.5 / B16.10 / B16.20 · API 600 / 607 / 650 / 526';

// Shared corporate ExcelJS borders & palette (matching procurementXlsxExport & eettVolumetriaExcelExport)
const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF1E293B' } },
  left: { style: 'thin', color: { argb: 'FF334155' } },
  bottom: { style: 'medium', color: { argb: 'FF0369A1' } },
  right: { style: 'thin', color: { argb: 'FF334155' } },
};

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
}

function estimateRowHeight(
  texts: Array<string | number | undefined>,
  widths: number[],
  baseHeight = 20,
  lineHeight = 12.2
): number {
  let maxLines = 1;
  texts.forEach((raw, idx) => {
    const txt = String(raw ?? '');
    if (!txt) return;
    const colChars = Math.max(8, Math.floor((widths[idx] ?? 18) * 1.02));
    const lines = txt
      .split(/\r?\n/)
      .reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / colChars)), 0);
    if (lines > maxLines) maxLines = lines;
  });
  return Math.min(220, Math.max(baseHeight, maxLines * lineHeight + 6));
}

function addInstitutionalExcelBanner(
  workbook: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  colCount: number,
  sheetTitle: string,
  generatedAtLabel: string,
  dateSlash: string
): void {
  const lastColLetter = ws.getColumn(colCount).letter;
  const bannerEndCol = colCount > 1 ? ws.getColumn(colCount - 1).letter : lastColLetter;

  // Row 1: Corporate Navy Banner
  ws.mergeCells(`A1:${bannerEndCol}1`);
  const r1 = ws.getCell('A1');
  r1.value = `${INSTITUTIONAL_META.empresa}  |  ${INSTITUTIONAL_META.rif}  |  SGM API 653 — PROCURA Y CATÁLOGO TÉCNICO`;
  r1.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  r1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 24;

  // Row 2: Sheet Title + Document Code
  ws.mergeCells(`A2:${bannerEndCol}2`);
  const r2 = ws.getCell('A2');
  r2.value = `${sheetTitle}   |   Código: ${DOC_CODE}   ·   Rev. ${DOC_REV}   ·   Emisión: ${dateSlash}`;
  r2.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  r2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;

  // Row 3: Normative Framework & Generation Timestamp
  ws.mergeCells(`A3:${bannerEndCol}3`);
  const r3 = ws.getCell('A3');
  r3.value = `Marco Normativo: ${NORMS_REF}   ·   Tanque: ${TANK_REF} (${INSTITUTIONAL_META.planta})   ·   Generado: ${generatedAtLabel}`;
  r3.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF334155' } };
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  r3.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(3).height = 18;

  // Right-side pure-white official logo cell spanning rows 1..3
  if (colCount > 1) {
    ws.mergeCells(`${lastColLetter}1:${lastColLetter}3`);
    const logoCell = ws.getCell(`${lastColLetter}1`);
    logoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
    logoCell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'medium', color: { argb: 'FF0369A1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
    addOfficialLogoToExcelWorksheet(workbook, ws, {
      tlCol: colCount - 1 + 0.14,
      tlRow: 0.12,
      heightPx: 66,
    });
  }

  // Row 4: Visual breathing spacer
  ws.getRow(4).height = 8;

  // Print & Page Setup (Landscape Letter, repeating table header row 5)
  ws.views = [{ state: 'frozen', ySplit: 5, showGridLines: true }];
  ws.pageSetup = {
    paperSize: 1 as ExcelJS.PaperSize,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: '5:5',
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.45,
      bottom: 0.5,
      header: 0.25,
      footer: 0.25,
    },
  };
  ws.headerFooter = {
    oddFooter: `&L${INSTITUTIONAL_META.empresa} · ${INSTITUTIONAL_META.rif} · ${DOC_CODE} (Rev. ${DOC_REV})&CBase: ${EETT_REF} · ${TANK_REF}&RPágina &P de &N`,
  };
}

function styleTableHeaderRow(row: ExcelJS.Row, colCount: number): void {
  row.height = 28;
  for (let c = 1; c <= colCount; c += 1) {
    const cell = row.getCell(c);
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = HEADER_BORDER;
  }
}

function styleDataRow(row: ExcelJS.Row, colCount: number, isEven: boolean): void {
  const bg = isEven ? 'FFF8FAFC' : 'FFFFFFFF';
  for (let c = 1; c <= colCount; c += 1) {
    const cell = row.getCell(c);
    cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.alignment = { vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function applySemanticCellTone(
  cell: ExcelJS.Cell,
  tone: 'danger' | 'warning' | 'success' | 'neutral'
): void {
  const palette: Record<typeof tone, { bg: string; fg: string }> = {
    danger: { bg: 'FFFEF2F2', fg: 'FF991B1B' },
    warning: { bg: 'FFFEF3C7', fg: 'FF92400E' },
    success: { bg: 'FFECFDF5', fg: 'FF065F46' },
    neutral: { bg: 'FFF8FAFC', fg: 'FF334155' },
  };
  const { bg, fg } = palette[tone];
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
  cell.font = {
    name: 'Calibri',
    size: 9,
    bold: tone !== 'neutral',
    color: { argb: fg },
  };
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
}

function addAttributionExcelFooter(
  ws: ExcelJS.Worksheet,
  colCount: number,
  lastDataRow: number
): void {
  const lastColLetter = ws.getColumn(colCount).letter;
  const footerRowNum = lastDataRow + 2;
  ws.mergeCells(`A${footerRowNum}:${lastColLetter}${footerRowNum}`);
  const cell = ws.getCell(`A${footerRowNum}`);
  cell.value = `Sistema diseñado por: Ing. Danny José Sánchez Rodríguez  ·  ${INSTITUTIONAL_META.documentoMaster}  ·  ${INSTITUTIONAL_META.normativaRectora}`;
  cell.font = { name: 'Calibri', size: 8.5, bold: true, italic: true, color: { argb: 'FF475569' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  cell.border = THIN_BORDER;
  ws.getRow(footerRowNum).height = 20;
}

function getSignatureSlots(): ControlledSignatureSlot[] {
  return [
    {
      label: 'ELABORÓ / PROCURA',
      name: INSTITUTIONAL_META.planificador,
      role: 'Planificación y Procura',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      label: 'REVISÓ TÉCNICO / API 653',
      name: INSTITUTIONAL_META.residente,
      role: 'Ingeniero Residente',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      label: 'CONFORMIDAD QA/QC',
      name: 'Inspector QA/QC',
      role: 'Aseguramiento de Calidad',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      label: 'APROBÓ CLIENTE / PDVSA',
      name: 'Supervisión Técnica',
      role: 'Inspección / Mantenimiento',
      organization: `PDVSA · ${INSTITUTIONAL_META.planta}`,
    },
  ];
}

function countFlaggedParts(
  items: CatalogEquipmentItem[],
  registry: PartsRegistryStore
): { flagged: number; registered: number } {
  let flagged = 0;
  let registered = 0;
  items.forEach((it) => {
    Object.values(registry[it.codigo] ?? {}).forEach((rec) => {
      if (rec.status !== 'pendiente' || rec.nota.trim().length > 0) registered += 1;
      if (rec.status === 'reparar' || rec.status === 'reemplazar') flagged += 1;
    });
  });
  return { flagged, registered };
}

export async function exportSolicitudComprasExcel(params: {
  items: CatalogEquipmentItem[];
  selectionMap: RequisitionSelectionMap;
  bomLines: ConsolidatedBomLine[];
  generalNote?: string;
  partsRegistry?: PartsRegistryStore;
}): Promise<string> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Ing. Danny José Sánchez Rodríguez — SGM API 653';
  wb.lastModifiedBy = INSTITUTIONAL_META.empresa;
  wb.company = INSTITUTIONAL_META.empresa;
  wb.subject = `Solicitud de Compras, BOM y Desglose de Partes — ${TANK_REF}`;
  wb.title = `${DOC_CODE} — Válvulas, Juntas Bridadas, Aislamiento Catódico y Disco de Ruptura`;
  wb.created = new Date();
  wb.modified = new Date();

  const dateIso = getTodayIso();
  const dateSlash = formatControlledDateSlash(dateIso);
  const generatedAtLabel = new Date().toLocaleString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const includedItems = params.items.filter((it) => {
    const sel = params.selectionMap[it.codigo];
    return sel ? sel.included && sel.qty > 0 : it.cantidadComputo > 0;
  });
  const registry = params.partsRegistry ?? {};

  // =========================================================================
  // SHEET 1: Solicitud_Partidas
  // =========================================================================
  const s1Widths = [11, 8, 36, 22, 13, 13, 9, 25, 34, 48, 32, 36];
  const s1Cols = s1Widths.length;
  const ws1 = wb.addWorksheet('Solicitud_Partidas');
  s1Widths.forEach((w, idx) => {
    ws1.getColumn(idx + 1).width = w;
  });

  addInstitutionalExcelBanner(
    wb,
    ws1,
    s1Cols,
    'SOLICITUD DE COMPRAS POR PARTIDA — VÁLVULAS, BRIDAS, AISLAMIENTO CATÓDICO Y DISCO (CAP. 6.3–6.7)',
    generatedAtLabel,
    dateSlash
  );

  const s1Header = ws1.getRow(5);
  s1Header.values = [
    'Código',
    'Cap.',
    'Equipo / Partida',
    'NPS / Clase',
    'Cant. Cómputo',
    'Cant. Solicitud',
    'Unidad',
    'Normas',
    'Medidas Principales',
    'Especificación de Compra (RFQ)',
    'Certificados',
    'Alerta / Observación',
  ];
  styleTableHeaderRow(s1Header, s1Cols);

  let s1RowIdx = 6;
  let totalQtyComputo = 0;
  let totalQtySolicitud = 0;

  includedItems.forEach((item, i) => {
    const sel = params.selectionMap[item.codigo];
    const qtyReq = sel ? sel.qty : item.cantidadComputo;
    totalQtyComputo += item.cantidadComputo;
    totalQtySolicitud += qtyReq;

    const medidas = item.dimensiones
      .slice(0, 3)
      .map((d) => `${d.label}: ${d.valorIn} (${d.valorMm})`)
      .join('\n');
    const alertaTxt = [
      item.alertaTecnica ? `[${item.alertaTecnica.nivel.toUpperCase()}] ${item.alertaTecnica.titulo}` : '',
      sel?.nota?.trim() ? `Nota comprador: ${sel.nota.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const values: Array<string | number> = [
      item.codigo,
      item.capitulo,
      item.nombre,
      `${item.nps} · ${item.clase}`,
      item.cantidadComputo,
      qtyReq,
      item.unidad,
      item.normas.join(', '),
      medidas,
      item.recomendacionCompra,
      item.certificados.join(' / '),
      alertaTxt || '—',
    ];

    const row = ws1.getRow(s1RowIdx);
    row.values = values;
    styleDataRow(row, s1Cols, i % 2 === 1);
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    row.getCell(1).font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F375F' } };
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(5).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(6).font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F375F' } };
    row.getCell(7).alignment = { vertical: 'middle', horizontal: 'center' };
    row.height = estimateRowHeight(values, s1Widths, 24);

    if (item.alertaTecnica?.nivel === 'alta') {
      row.getCell(12).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFEF3C7' },
      };
      row.getCell(12).font = {
        name: 'Calibri',
        size: 9,
        bold: true,
        color: { argb: 'FF92400E' },
      };
    }
    s1RowIdx += 1;
  });

  // Totals Summary Row
  const s1TotalRow = ws1.getRow(s1RowIdx);
  s1TotalRow.values = [
    'TOTAL',
    '',
    `${includedItems.length} partidas incluidas en la solicitud`,
    '',
    totalQtyComputo,
    totalQtySolicitud,
    '—',
    '',
    '',
    '',
    '',
    '',
  ];
  for (let c = 1; c <= s1Cols; c += 1) {
    const cell = s1TotalRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0F375F' } },
      bottom: { style: 'double', color: { argb: 'FF0F375F' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 5 || c === 6 ? 'right' : c === 1 || c === 7 ? 'center' : 'left',
    };
  }
  s1TotalRow.height = 24;

  if (params.generalNote?.trim()) {
    s1RowIdx += 2;
    ws1.mergeCells(`A${s1RowIdx}:L${s1RowIdx}`);
    const noteCell = ws1.getCell(`A${s1RowIdx}`);
    noteCell.value = `Nota general para el proveedor / Orden de Compra: ${params.generalNote.trim()}`;
    noteCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
    noteCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF78350F' } };
    noteCell.border = {
      top: { style: 'thin', color: { argb: 'FFD97706' } },
      left: { style: 'thin', color: { argb: 'FFD97706' } },
      bottom: { style: 'thin', color: { argb: 'FFD97706' } },
      right: { style: 'thin', color: { argb: 'FFD97706' } },
    };
    noteCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };
    ws1.getRow(s1RowIdx).height = 24;
  }

  ws1.autoFilter = 'A5:L5';
  addAttributionExcelFooter(ws1, s1Cols, s1RowIdx);

  // =========================================================================
  // SHEET 2: Despiece_BOM
  // =========================================================================
  const s2Widths = [22, 42, 40, 28, 13, 10, 28];
  const s2Cols = s2Widths.length;
  const ws2 = wb.addWorksheet('Despiece_BOM');
  s2Widths.forEach((w, idx) => {
    ws2.getColumn(idx + 1).width = w;
  });

  addInstitutionalExcelBanner(
    wb,
    ws2,
    s2Cols,
    'DESPIECE CONSOLIDADO DE SUBCOMPONENTES (BOM TOTAL PARA ÓRDENES DE COMPRA)',
    generatedAtLabel,
    dateSlash
  );

  const s2Header = ws2.getRow(5);
  s2Header.values = [
    'Categoría',
    'Subcomponente',
    'Especificación Técnica',
    'Material',
    'Cant. Total',
    'Unidad',
    'Partidas Origen',
  ];
  styleTableHeaderRow(s2Header, s2Cols);

  let s2RowIdx = 6;
  params.bomLines.forEach((line, i) => {
    const values: Array<string | number> = [
      line.categoria,
      line.nombre,
      line.especificacion,
      line.material,
      line.cantidadTotal,
      line.unidad,
      line.origenCodigos.join(', '),
    ];
    const row = ws2.getRow(s2RowIdx);
    row.values = values;
    styleDataRow(row, s2Cols, i % 2 === 1);
    row.getCell(5).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(5).font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F375F' } };
    row.getCell(6).alignment = { vertical: 'middle', horizontal: 'center' };
    row.height = estimateRowHeight(values, s2Widths, 20);
    s2RowIdx += 1;
  });

  const s2TotalRow = ws2.getRow(s2RowIdx);
  s2TotalRow.values = [
    'RESUMEN',
    `${params.bomLines.length} líneas consolidadas de subcomponentes`,
    '',
    '',
    params.bomLines.reduce((acc, l) => acc + l.cantidadTotal, 0),
    'pzas/und',
    '',
  ];
  for (let c = 1; c <= s2Cols; c += 1) {
    const cell = s2TotalRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0F375F' } },
      bottom: { style: 'double', color: { argb: 'FF0F375F' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 5 ? 'right' : c === 1 || c === 6 ? 'center' : 'left',
    };
  }
  s2TotalRow.height = 24;

  ws2.autoFilter = 'A5:G5';
  addAttributionExcelFooter(ws2, s2Cols, s2RowIdx);

  // =========================================================================
  // SHEET 3: Desglose_Partes_Registro
  // =========================================================================
  const s3Widths = [10, 34, 9, 34, 26, 36, 13, 19, 36];
  const s3Cols = s3Widths.length;
  const ws3 = wb.addWorksheet('Desglose_Partes_Registro');
  s3Widths.forEach((w, idx) => {
    ws3.getColumn(idx + 1).width = w;
  });

  addInstitutionalExcelBanner(
    wb,
    ws3,
    s3Cols,
    'DESGLOSE Y REGISTRO DE INSPECCIÓN DE PARTES (VÁLVULAS, BRIDAS, AISLAMIENTO Y DISCO)',
    generatedAtLabel,
    dateSlash
  );

  const s3Header = ws3.getRow(5);
  s3Header.values = [
    'Código',
    'Equipo / Partida',
    'Nº Parte',
    'Parte / Componente',
    'Material',
    'Función',
    'Cant./Equipo',
    'Estado',
    'Observación de Campo',
  ];
  styleTableHeaderRow(s3Header, s3Cols);

  let s3RowIdx = 6;
  let s3Seq = 0;
  includedItems.forEach((item) => {
    const breakdown = FAMILY_PARTS_BREAKDOWN[item.familia];
    const itemRecs = registry[item.codigo] ?? {};
    breakdown.partes.forEach((part) => {
      const rec = itemRecs[part.itemNum];
      const status = rec?.status ?? 'pendiente';
      const values: Array<string | number> = [
        item.codigo,
        item.nombre,
        part.itemNum,
        part.nombre,
        part.material,
        part.funcion,
        part.cantidadEquipo,
        PART_STATUS_LABELS[status],
        rec?.nota?.trim() || '',
      ];
      const row = ws3.getRow(s3RowIdx);
      row.values = values;
      styleDataRow(row, s3Cols, s3Seq % 2 === 1);
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(1).font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F375F' } };
      row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(3).font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F172A' } };
      row.getCell(7).alignment = { vertical: 'middle', horizontal: 'center' };
      row.height = estimateRowHeight(values, s3Widths, 20);

      if (status === 'reemplazar') {
        row.eachCell((cell) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
        });
        applySemanticCellTone(row.getCell(8), 'danger');
      } else if (status === 'reparar') {
        row.eachCell((cell) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        });
        applySemanticCellTone(row.getCell(8), 'warning');
      } else if (status === 'ok') {
        applySemanticCellTone(row.getCell(8), 'success');
      } else {
        applySemanticCellTone(row.getCell(8), 'neutral');
      }
      s3RowIdx += 1;
      s3Seq += 1;
    });
  });

  ws3.autoFilter = 'A5:I5';
  addAttributionExcelFooter(ws3, s3Cols, s3RowIdx - 1);

  const buffer = await wb.xlsx.writeBuffer();
  const filename = `Solicitud_Compras_Bridas_Valvulas_Disco_${dateIso}.xlsx`;
  downloadBlob(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename
  );
  return filename;
}

export function exportSolicitudComprasPdf(params: {
  items: CatalogEquipmentItem[];
  selectionMap: RequisitionSelectionMap;
  bomLines: ConsolidatedBomLine[];
  generalNote?: string;
  partsRegistry?: PartsRegistryStore;
}): string {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const dateIso = getTodayIso();
  const dateSlash = formatControlledDateSlash(dateIso);
  const includedItems = params.items.filter((it) => {
    const sel = params.selectionMap[it.codigo];
    return sel ? sel.included && sel.qty > 0 : it.cantidadComputo > 0;
  });
  const pdfRegistry = params.partsRegistry ?? {};
  const partsSummary = countFlaggedParts(params.items, pdfRegistry);
  const alertsCount = includedItems.filter((it) => Boolean(it.alertaTecnica)).length;

  const headerOpts: ControlledHeaderOptions = {
    title: 'Solicitud de Compras y Desglose Técnico — Válvulas, Bridas y Disco',
    subtitle: `Capítulos 6.3–6.7 · ${TANK_REF} · ${INSTITUTIONAL_META.planta} · ${EETT_REF}`,
    documentCode: DOC_CODE,
    revision: DOC_REV,
    issueDateLabel: dateSlash,
    marginX: 10,
    compact: true,
  };

  const geom = computeControlledHeaderGeometry(doc, headerOpts);
  const { marginX, usableW, pageH } = geom;

  const getFinalY = (fallback: number) =>
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? fallback;

  // Header on Page 1
  drawControlledDocHeader(doc, headerOpts, geom);

  // Page 1 metadata summary strip (clean single-elevation bordered bar)
  let y = geom.contentTopY;
  const metaH = 10.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(marginX, y, usableW, metaH, 'FD');

  const metaCols = [
    { label: 'TANQUE / INSTALACIÓN', val: `${TANK_REF} · ${INSTITUTIONAL_META.planta}` },
    { label: 'PARTIDAS INCLUIDAS', val: `${includedItems.length} de ${params.items.length}` },
    { label: 'LÍNEAS BOM', val: `${params.bomLines.length} consolidadas` },
    { label: 'PUNTOS A VERIFICAR', val: `${alertsCount} alertas técnicas` },
    { label: 'PARTES REGISTRADAS', val: `${partsSummary.registered} (${partsSummary.flagged} rep./reemp.)` },
  ];
  const metaColW = usableW / metaCols.length;
  metaCols.forEach((mc, idx) => {
    const cx = marginX + idx * metaColW;
    if (idx > 0) {
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.line(cx, y, cx, y + metaH);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(100, 116, 139);
    doc.text(cleanControlledText(mc.label), cx + 2.2, y + 3.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(15, 23, 42);
    doc.text(cleanControlledText(mc.val), cx + 2.2, y + 8.0, { maxWidth: metaColW - 4 });
  });

  y += metaH + 3.5;

  // Section 1: Solicitud por Partida
  y = drawControlledSectionHeading(
    doc,
    y,
    '1. SOLICITUD DE COMPRAS POR PARTIDA (CAPÍTULOS 6.3 A 6.7)',
    marginX,
    usableW,
    { compact: true }
  );

  autoTable(doc, {
    startY: y,
    head: [['Cód.', 'Equipo / Partida', 'NPS / Clase', 'Cant.', 'Unid.', 'Medidas clave', 'Alerta / Nota comprador']],
    body: includedItems.map((it) => {
      const sel = params.selectionMap[it.codigo];
      const qtyReq = sel ? sel.qty : it.cantidadComputo;
      const medidas = it.dimensiones
        .slice(0, 2)
        .map((d) => `${d.label}: ${d.valorIn}`)
        .join(' · ');
      const note = [it.alertaTecnica?.titulo ?? '', sel?.nota?.trim() ?? '']
        .filter(Boolean)
        .join(' | ');
      return [
        cleanControlledText(it.codigo),
        cleanControlledText(it.nombre),
        cleanControlledText(`${it.nps} · ${it.clase}`),
        String(qtyReq),
        cleanControlledText(it.unidad),
        cleanControlledText(medidas),
        cleanControlledText(note || '-'),
      ];
    }),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.9,
      cellPadding: 1.8,
      overflow: 'linebreak',
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: 255,
      fontStyle: 'bold',
      halign: 'center',
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 58 },
      2: { cellWidth: 36 },
      3: { cellWidth: 12, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 12, halign: 'center' },
      5: { cellWidth: 66 },
      6: { cellWidth: usableW - 198 },
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body') return;
      const item = includedItems[hookData.row.index];
      if (item?.alertaTecnica?.nivel === 'alta' && hookData.column.index === 6) {
        hookData.cell.styles.fillColor = [254, 243, 199];
        hookData.cell.styles.textColor = [146, 64, 14];
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
    margin: { top: geom.contentTopY, bottom: 16, left: marginX, right: marginX },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawControlledDocHeader(doc, headerOpts, geom);
      }
    },
  });

  if (params.generalNote?.trim()) {
    const afterTableY = getFinalY(geom.contentTopY) + 3.5;
    if (afterTableY + 18 <= pageH - 16) {
      drawControlledCalloutBox(
        doc,
        afterTableY,
        marginX,
        usableW,
        'NOTA GENERAL PARA PROVEEDOR / OC:',
        params.generalNote.trim(),
        'amber'
      );
    }
  }

  // Page 2+: Section 2 — Despiece Consolidado (BOM)
  doc.addPage('letter', 'landscape');
  drawControlledDocHeader(doc, headerOpts, geom);
  let y2 = drawControlledSectionHeading(
    doc,
    geom.contentTopY,
    '2. DESPIECE CONSOLIDADO DE SUBCOMPONENTES (BOM PARA COMPRAS)',
    marginX,
    usableW,
    { compact: true }
  );

  autoTable(doc, {
    startY: y2,
    head: [['Categoría', 'Subcomponente', 'Especificación técnica', 'Material', 'Total', 'Unid.', 'Partidas origen']],
    body: params.bomLines.map((l) => [
      cleanControlledText(l.categoria),
      cleanControlledText(l.nombre),
      cleanControlledText(l.especificacion),
      cleanControlledText(l.material),
      String(l.cantidadTotal),
      cleanControlledText(l.unidad),
      cleanControlledText(l.origenCodigos.join(', ')),
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.9,
      cellPadding: 1.8,
      overflow: 'linebreak',
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: 255,
      fontStyle: 'bold',
      halign: 'center',
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 34 },
      1: { cellWidth: 60 },
      2: { cellWidth: 60 },
      3: { cellWidth: 40 },
      4: { cellWidth: 14, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 14, halign: 'center' },
      6: { cellWidth: usableW - 222 },
    },
    margin: { top: geom.contentTopY, bottom: 16, left: marginX, right: marginX },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawControlledDocHeader(doc, headerOpts, geom);
      }
    },
  });

  // Page 3+: Section 3 — Desglose y Registro de Partes
  const recordedItems = includedItems.filter((it) => {
    const recs = Object.values(pdfRegistry[it.codigo] ?? {});
    return recs.some((r) => r.status !== 'pendiente' || r.nota.trim().length > 0);
  });
  const pdfPartItems =
    recordedItems.length > 0
      ? recordedItems
      : includedItems.filter((it) =>
          [
            'valvula_compuerta',
            'valvula_bola',
            'valvula_retencion',
            'valvula_alivio',
            'disco_ruptura',
            'aislamiento_catodico',
          ].includes(it.familia)
        );

  if (pdfPartItems.length > 0) {
    doc.addPage('letter', 'landscape');
    drawControlledDocHeader(doc, headerOpts, geom);
    let y3 = drawControlledSectionHeading(
      doc,
      geom.contentTopY,
      '3. DESGLOSE Y REGISTRO DE INSPECCIÓN DE PARTES (VÁLVULAS, BRIDAS Y DISCO)',
      marginX,
      usableW,
      { compact: true }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      cleanControlledText(
        recordedItems.length > 0
          ? `Incluye ${recordedItems.length} partida(s) con estado u observación registrada en campo.`
          : 'Listado base de componentes internos de válvulas, disco de ruptura y kits de aislamiento catódico.'
      ),
      marginX,
      y3 + 1.5
    );
    y3 += 4;

    const partRows: string[][] = [];
    pdfPartItems.forEach((it) => {
      const breakdown = FAMILY_PARTS_BREAKDOWN[it.familia];
      const itemRecs = pdfRegistry[it.codigo] ?? {};
      breakdown.partes.forEach((p) => {
        const rec = itemRecs[p.itemNum];
        const status = rec?.status ?? 'pendiente';
        partRows.push([
          cleanControlledText(it.codigo),
          String(p.itemNum),
          cleanControlledText(p.nombre),
          cleanControlledText(p.material),
          cleanControlledText(p.cantidadEquipo),
          cleanControlledText(PART_STATUS_LABELS[status]),
          cleanControlledText(rec?.nota?.trim() || '-'),
        ]);
      });
    });

    autoTable(doc, {
      startY: y3,
      head: [['Cód.', 'Nº', 'Parte / Componente', 'Material', 'Cant./Eq.', 'Estado', 'Observación de campo']],
      body: partRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 6.7,
        cellPadding: 1.6,
        overflow: 'linebreak',
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: 255,
        fontStyle: 'bold',
        halign: 'center',
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 15, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 58 },
        3: { cellWidth: 48 },
        4: { cellWidth: 20, halign: 'center' },
        5: { cellWidth: 30, halign: 'center' },
        6: { cellWidth: usableW - 181 },
      },
      didParseCell: (hookData) => {
        if (hookData.section !== 'body') return;
        const estado =
          hookData.row.raw && Array.isArray(hookData.row.raw) ? String(hookData.row.raw[5] ?? '') : '';
        if (estado === 'Reemplazar') {
          hookData.cell.styles.fillColor = [254, 242, 242];
          if (hookData.column.index === 5) {
            hookData.cell.styles.textColor = [153, 27, 27];
            hookData.cell.styles.fontStyle = 'bold';
          }
        } else if (estado === 'Reparar / lapidar') {
          hookData.cell.styles.fillColor = [254, 243, 199];
          if (hookData.column.index === 5) {
            hookData.cell.styles.textColor = [146, 64, 14];
            hookData.cell.styles.fontStyle = 'bold';
          }
        } else if (estado === 'Buen estado' && hookData.column.index === 5) {
          hookData.cell.styles.fillColor = [236, 253, 245];
          hookData.cell.styles.textColor = [6, 95, 70];
          hookData.cell.styles.fontStyle = 'bold';
        }
      },
      margin: { top: geom.contentTopY, bottom: 16, left: marginX, right: marginX },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) {
          drawControlledDocHeader(doc, headerOpts, geom);
        }
      },
    });
  }

  // Final Institutional Approval Signature Strip
  let sigY = getFinalY(geom.contentTopY) + 7;
  const sigBoxH = 29;
  if (sigY + sigBoxH > pageH - 15) {
    doc.addPage('letter', 'landscape');
    drawControlledDocHeader(doc, headerOpts, geom);
    sigY = geom.contentTopY + 4;
  }
  sigY = drawControlledSectionHeading(
    doc,
    sigY,
    'CONFORMIDAD Y APROBACIÓN DEL DOCUMENTO',
    marginX,
    usableW,
    { compact: true }
  );
  drawControlledSignatureStrip(doc, sigY, marginX, usableW, getSignatureSlots(), {
    boxH: sigBoxH,
  });

  // Stamp dynamic `p de total` inside every controlled header's Página cell + footer hairline
  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: DOC_CODE,
    revision: DOC_REV,
    dateLabel: dateSlash,
    extraNote: `${TANK_REF} · ${EETT_REF}`,
  });

  const filename = `Solicitud_Compras_Bridas_Valvulas_Disco_${dateIso}.pdf`;
  downloadBlob(doc.output('blob'), filename);
  return filename;
}

export function exportSolicitudComprasCsv(
  bomLines: ConsolidatedBomLine[]
): string {
  const dateIso = getTodayIso();
  const dateSlash = formatControlledDateSlash(dateIso);
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [
    [
      'Empresa',
      INSTITUTIONAL_META.empresa,
      'RIF',
      INSTITUTIONAL_META.rif,
      'Codigo',
      DOC_CODE,
      'Revision',
      DOC_REV,
    ]
      .map(esc)
      .join(','),
    ['Documento', 'Despiece Consolidado BOM — Válvulas, Bridas y Disco', 'Tanque', TANK_REF, 'Base', EETT_REF, 'Emision', dateSlash]
      .map(esc)
      .join(','),
    ['Categoria', 'Subcomponente', 'Especificacion', 'Material', 'Cantidad_Total', 'Unidad', 'Partidas_Origen']
      .map(esc)
      .join(','),
    ...bomLines.map((l) =>
      [l.categoria, l.nombre, l.especificacion, l.material, l.cantidadTotal, l.unidad, l.origenCodigos.join(' / ')]
        .map(esc)
        .join(',')
    ),
  ];
  const filename = `BOM_Bridas_Valvulas_Disco_${dateIso}.csv`;
  downloadBlob(new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' }), filename);
  return filename;
}
