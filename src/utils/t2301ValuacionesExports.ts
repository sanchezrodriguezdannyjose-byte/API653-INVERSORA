import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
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
  EETT_EQUIPOS_SIHO,
  EETT_PERSONAL_CLAVE,
  EETT_SECCIONES_RESUMEN,
  T2301_DISCREPANCIAS_CONTRACTUALES,
  T2301_EETT_DOC_META,
  T2301_PRECONDICIONES_VALUACION,
  ValuationPeriodSummary,
  detectLiveValuationDiscrepancies,
} from '../data/t2301EettValuacionesData';
import {
  cleanControlledText,
  computeControlledHeaderGeometry,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { addOfficialLogoToExcelWorksheet } from './officialLogoAsset';
import { OFFICIAL_LOGO_ASPECT_RATIO, OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';
import { dataUrlToUint8Array } from './testigosValuacionData';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY?: number };
};

const PAGE_W_MM = 279.4; // Landscape letter for wide valuation columns
const PAGE_H_MM = 215.9;
const MARGIN_X_MM = 11;
const USABLE_W_MM = PAGE_W_MM - MARGIN_X_MM * 2;
const HEAD_PRIMARY: [number, number, number] = [15, 55, 95];
const HEAD_DARK: [number, number, number] = [30, 41, 59];

function fmtMoney(val: number, moneda: string): string {
  const prefix = moneda === 'VES' ? 'Bs. ' : '$ ';
  return `${prefix}${val.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtQty(val: number): string {
  return val.toLocaleString('es-VE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

function fmtPct(val: number): string {
  return `${val.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1800);
}

// =====================================================================
// PDF EXPORT (Landscape Letter — Carátula, Detalle, Capítulos, Discrepancias & Firmas)
// =====================================================================
export function buildValuacionT2301PdfBlob(
  summary: ValuationPeriodSummary,
  onlyActiveRows = false
): Blob {
  const { period } = summary;
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;

  const dateLabel = formatControlledDateSlash(period.fechaCorte);
  const headerOpts = {
    title: `VALUACIÓN N° ${String(period.numero).padStart(2, '0')} — MANTENIMIENTO PREVENTIVO TANQUE TK 23-01`,
    subtitle: `PD Guatire · Base Contractual: ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} (${T2301_EETT_DOC_META.fechaEmision}) · Estado: ${period.estado} · Moneda: ${period.moneda}`,
    documentCode: period.codigoDocumento,
    revision: period.revision,
    issueDateLabel: dateLabel,
    marginX: MARGIN_X_MM,
  };

  const geom = computeControlledHeaderGeometry(doc, headerOpts);
  const topLimitY = geom.contentTopY;
  const bottomLimitY = PAGE_H_MM - 16;
  let y = topLimitY;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimitY) {
      doc.addPage();
      drawControlledDocHeader(doc, headerOpts);
      y = topLimitY;
    }
  };

  drawControlledDocHeader(doc, headerOpts);

  // 1. Resumen Financiero y Control
  y = drawControlledSectionHeading(
    doc,
    y,
    '1. CARÁTULA Y RESUMEN FINANCIERO DE VALUACIÓN',
    MARGIN_X_MM,
    USABLE_W_MM
  );

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 16 },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
    headStyles: { fillColor: HEAD_PRIMARY, textColor: 255, fontStyle: 'bold' },
    body: [
      [
        'Período Valuado:',
        `${formatControlledDateSlash(period.periodoDesde)} al ${formatControlledDateSlash(period.periodoHasta)}`,
        'Monto Total Contratado:',
        fmtMoney(summary.totalContractual, period.moneda),
        'Avance Físico Acum.:',
        fmtPct(summary.pctPhysicalAccumulated),
      ],
      [
        'Plazo Contractual:',
        `${T2301_EETT_DOC_META.duracionMeses} meses (Prórroga ≥ ${T2301_EETT_DOC_META.prorrogaAnticipacionDias} d)`,
        'Acumulado Anterior:',
        fmtMoney(summary.totalPrevious, period.moneda),
        'Avance Financ. Acum.:',
        fmtPct(summary.pctFinancialAccumulated),
      ],
      [
        'Garantía Buena Ejec.:',
        `${T2301_EETT_DOC_META.garantiaMeses} meses (Art. 1637 C.C.)`,
        'SUBTOTAL ESTA VALUACIÓN:',
        fmtMoney(summary.subtotalThisPeriod, period.moneda),
        'Partidas Activas:',
        `${summary.partidasActivasPeriodo} / ${summary.totalPartidas}`,
      ],
      [
        `Amortiz. Anticipo (${period.amortizacionAnticipoPct}%):`,
        fmtMoney(summary.amortizacionAnticipoAmt, period.moneda),
        `IVA (${period.ivaPct}% s/ base imponible):`,
        fmtMoney(summary.ivaAmt, period.moneda),
        'Saldo por Ejecutar:',
        fmtMoney(summary.totalBalance, period.moneda),
      ],
      [
        `Ret. Fiel Cump. (${period.retencionFielCumplimientoPct}%):`,
        fmtMoney(summary.retencionFielCumplimientoAmt, period.moneda),
        `Retención Laboral (${period.retencionLaboralPct}%):`,
        fmtMoney(summary.retencionLaboralAmt, period.moneda),
        'NETO A PAGAR:',
        fmtMoney(summary.netoAPagar, period.moneda),
      ],
    ],
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 42 },
      1: { cellWidth: 46 },
      2: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 48 },
      3: { halign: 'right', fontStyle: 'bold', cellWidth: 44 },
      4: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 40 },
      5: { halign: 'right', fontStyle: 'bold', cellWidth: USABLE_W_MM - 220 },
    },
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 36) + 5;

  // Prerrequisitos check bar
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 16 },
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.8, textColor: [15, 23, 42] },
    head: [['Verificación de Prerrequisitos Contractuales (Secc. 8 / Secc. 14)', 'Estado', 'Alertas de Auditoría', 'Detalle']],
    headStyles: { fillColor: HEAD_DARK, textColor: 255, fontStyle: 'bold' },
    body: [
      [
        'Informe de Ejecución entregado ≥ 2 días antes',
        period.informeEjecucionEntregado2Dias ? 'CUMPLIDO' : 'PENDIENTE',
        'Excesos sin Autorización Escrita:',
        `${summary.exceedAlertsCount} partida(s)`,
      ],
      [
        'Evaluación de Actuación adjunta al expediente',
        period.evaluacionActuacionAdjunta ? 'CUMPLIDO' : 'PENDIENTE',
        'Soportes / Testigos Pendientes:',
        `${summary.soportesIncompleteActiveCount} partida(s) activa(s)`,
      ],
    ],
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 18) + 6;

  // 2. Resumen por Capítulo
  ensureSpace(40);
  y = drawControlledSectionHeading(
    doc,
    y,
    '2. RESUMEN POR CAPÍTULO (6.1 A 6.20)',
    MARGIN_X_MM,
    USABLE_W_MM
  );

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 16 },
    theme: 'grid',
    styles: { fontSize: 6.7, cellPadding: 1.4, textColor: [15, 23, 42] },
    headStyles: { fillColor: HEAD_PRIMARY, textColor: 255, fontStyle: 'bold' },
    head: [
      [
        'Cap.',
        'Descripción del Capítulo',
        'Part.',
        'Contratado',
        'Anterior',
        'Esta Valuación',
        'Acumulado',
        'Saldo',
        '% Fin.',
        '% Fís.',
      ],
    ],
    body: summary.chapters.map((ch) => [
      ch.codigo,
      cleanControlledText(ch.titulo),
      String(ch.partidasCount),
      fmtMoney(ch.amtContractual, period.moneda),
      fmtMoney(ch.amtPrevious, period.moneda),
      fmtMoney(ch.amtThisPeriod, period.moneda),
      fmtMoney(ch.amtAccumulated, period.moneda),
      fmtMoney(ch.amtBalance, period.moneda),
      fmtPct(ch.pctFinancial),
      fmtPct(ch.pctPhysical),
    ]),
    columnStyles: {
      0: { cellWidth: 12, fontStyle: 'bold', halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 11, halign: 'center' },
      3: { cellWidth: 28, halign: 'right' },
      4: { cellWidth: 26, halign: 'right' },
      5: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 28, halign: 'right' },
      7: { cellWidth: 28, halign: 'right' },
      8: { cellWidth: 16, halign: 'right' },
      9: { cellWidth: 16, halign: 'right' },
    },
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });

  // 3. Detalle por Partida
  doc.addPage();
  drawControlledDocHeader(doc, headerOpts);
  y = topLimitY;
  const rowsToPrint = onlyActiveRows
    ? summary.rows.filter((r) => r.qtyThisPeriod > 0 || r.qtyPrevious > 0)
    : summary.rows;

  y = drawControlledSectionHeading(
    doc,
    y,
    `3. DETALLE DE PARTIDAS VALUADAS (${rowsToPrint.length} DE ${summary.totalPartidas})`,
    MARGIN_X_MM,
    USABLE_W_MM
  );

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 16 },
    theme: 'grid',
    styles: { fontSize: 6.1, cellPadding: 1.2, valign: 'middle', textColor: [15, 23, 42] },
    headStyles: { fillColor: HEAD_DARK, textColor: 255, fontStyle: 'bold', fontSize: 6.1 },
    head: [
      [
        'Partida',
        'Descripción',
        'Und.',
        'Cant. Cont.',
        'P.U.',
        'Cant. Ant.',
        'Esta Val.',
        'Acum.',
        'Saldo',
        '% Acum.',
        'Monto Val.',
        'Hito / Soportes',
      ],
    ],
    body: rowsToPrint.map((r) => {
      const codeLabel = r.item.codigoTablaPdf
        ? `${r.item.codigo}\n(PDF ${r.item.codigoTablaPdf})`
        : r.isNewPartida
          ? `${r.item.codigo}\n[NUEVA]`
          : r.item.codigo;
      const hitoTxt =
        r.milestonePctThisPeriod !== null
          ? `Hitos: ${r.milestonePctThisPeriod}%`
          : '100% único';
      const sopTxt = `${r.checkedSoportes.filter((s) => r.eett.soportesExigidos.includes(s)).length}/${r.eett.soportesExigidos.length} sop.`;
      const warnTxt = r.missingAdditionalAuth ? ' · SIN AUT. ADIC.' : '';
      const rawRow = [
        codeLabel,
        cleanControlledText(r.item.descripcion),
        r.item.unidad,
        fmtQty(r.qtyContractual),
        fmtMoney(r.unitPrice, period.moneda),
        fmtQty(r.qtyPrevious),
        fmtQty(r.qtyThisPeriod),
        fmtQty(r.qtyAccumulated),
        fmtQty(r.qtyBalance),
        fmtPct(r.pctAccumulated),
        fmtMoney(r.amtThisPeriod, period.moneda),
        `${hitoTxt}\n${sopTxt}${warnTxt}`,
      ];
      if (!r.isNewPartida) return rawRow;
      return rawRow.map((content) => ({
        content,
        styles: { fillColor: [254, 240, 138] as [number, number, number], textColor: [113, 63, 18] as [number, number, number] },
      }));
    }),
    columnStyles: {
      0: { cellWidth: 16, fontStyle: 'bold' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 13, halign: 'center' },
      3: { cellWidth: 16, halign: 'right' },
      4: { cellWidth: 21, halign: 'right' },
      5: { cellWidth: 15, halign: 'right' },
      6: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
      7: { cellWidth: 16, halign: 'right' },
      8: { cellWidth: 15, halign: 'right' },
      9: { cellWidth: 15, halign: 'right' },
      10: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
      11: { cellWidth: 25, halign: 'center' },
    },
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });

  // 4. Anexo de Discrepancias & Firmas Digitales
  doc.addPage();
  drawControlledDocHeader(doc, headerOpts);
  y = topLimitY;
  y = drawControlledSectionHeading(
    doc,
    y,
    '4. ALERTAS Y DISCREPANCIAS CONTRACTUALES DETECTADAS (GTEC-IM-ET-2023-009 REV. 4)',
    MARGIN_X_MM,
    USABLE_W_MM
  );

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 16 },
    theme: 'grid',
    styles: { fontSize: 6.8, cellPadding: 1.6, textColor: [15, 23, 42] },
    headStyles: { fillColor: [153, 27, 27], textColor: 255, fontStyle: 'bold' },
    head: [['Sev.', 'Referencia', 'Hallazgo', 'Impacto en Valuación', 'Acción Recomendada']],
    body: T2301_DISCREPANCIAS_CONTRACTUALES.map((d) => [
      d.severidad,
      cleanControlledText(d.referencia),
      cleanControlledText(d.titulo),
      cleanControlledText(d.impactoValuacion),
      cleanControlledText(d.accionRecomendada),
    ]),
    columnStyles: {
      0: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 44 },
      2: { cellWidth: 55, fontStyle: 'bold' },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 66 },
    },
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 60) + 6;
  ensureSpace(48);

  if (period.observaciones.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Observaciones de la Valuación:', MARGIN_X_MM, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const lines = doc.splitTextToSize(cleanControlledText(period.observaciones), USABLE_W_MM);
    doc.text(lines, MARGIN_X_MM, y);
    y += lines.length * 3.5 + 5;
  }

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: period.codigoDocumento,
    revision: period.revision,
    dateLabel,
    extraNote: `${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}`,
  });

  return doc.output('blob');
}

export function exportValuacionT2301Pdf(
  summary: ValuationPeriodSummary,
  onlyActiveRows = false
): void {
  const blob = buildValuacionT2301PdfBlob(summary, onlyActiveRows);
  triggerDownload(
    blob,
    `${summary.period.codigoDocumento}_TK23-01_${summary.period.fechaCorte}.pdf`
  );
}

// =====================================================================
// EXCEL EXPORT (.xlsx — Corporate Styling & Live Formulas, 6 Worksheets)
// =====================================================================
function estimateExcelRowHeight(texts: string[], widths: number[], baseHeight = 16, lineHeight = 12.5): number {
  let maxLines = 1;
  texts.forEach((txt, idx) => {
    if (!txt) return;
    const colChars = Math.max(10, Math.floor((widths[idx] ?? 20) * 1.05));
    const lines = String(txt)
      .split(/\r?\n/)
      .reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / colChars)), 0);
    if (lines > maxLines) maxLines = lines;
  });
  return Math.min(220, Math.max(baseHeight, maxLines * lineHeight + 6));
}

function colLetter(index1Based: number): string {
  let n = index1Based;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export async function exportValuacionT2301Excel(
  summary: ValuationPeriodSummary
): Promise<void> {
  const { period } = summary;
  const wb = new ExcelJS.Workbook();
  wb.creator = INSTITUTIONAL_META.empresa;
  wb.lastModifiedBy = INSTITUTIONAL_META.empresa;
  wb.company = INSTITUTIONAL_META.empresa;
  wb.subject = `Valuación N° ${String(period.numero).padStart(2, '0')} — Tanque TK 23-01`;
  wb.title = `${period.codigoDocumento} — Valuación Automatizada TK 23-01`;
  wb.created = new Date();
  wb.modified = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // Corporate Color Palette
  const C_NAVY = 'FF0F375F';
  const C_DARK = 'FF1E293B';
  const C_SKY_DARK = 'FF0369A1';
  const C_SKY_SOFT = 'FFE0F2FE';
  const C_SKY_TINT = 'FFF0F9FF';
  const C_ZEBRA = 'FFF8FAFC';
  const C_SUB = 'FFE2E8F0';
  const C_INPUT = 'FFFFFBEB';
  const C_BORDER = 'FFCBD5E1';
  const C_RED_HEAD = 'FF991B1B';
  const C_RED_SOFT = 'FFFEF2F2';
  const C_RED_TEXT = 'FF991B1B';
  const C_AMBER_SOFT = 'FFFFFBEB';
  const C_AMBER_TEXT = 'FF92400E';
  const C_GREEN_SOFT = 'FFECFDF5';
  const C_GREEN_TEXT = 'FF065F46';
  const C_MUTED = 'FF475569';
  const C_TEXT = 'FF0F172A';

  const fillSolid = (argb: string): ExcelJS.Fill => ({
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
  });

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: C_BORDER } },
    left: { style: 'thin', color: { argb: C_BORDER } },
    bottom: { style: 'thin', color: { argb: C_BORDER } },
    right: { style: 'thin', color: { argb: C_BORDER } },
  };

  const totalBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'medium', color: { argb: C_NAVY } },
    left: { style: 'thin', color: { argb: C_BORDER } },
    bottom: { style: 'medium', color: { argb: C_NAVY } },
    right: { style: 'thin', color: { argb: C_BORDER } },
  };

  const accountingDoubleBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'medium', color: { argb: C_SKY_DARK } },
    left: { style: 'thin', color: { argb: C_BORDER } },
    bottom: { style: 'double', color: { argb: C_NAVY } },
    right: { style: 'thin', color: { argb: C_BORDER } },
  };

  const moneyFmt = period.moneda === 'VES' ? '"Bs. "#,##0.00' : '"$ "#,##0.00';
  const qtyFmt = '#,##0.###';
  const pctFmt = '0.00%';
  const dateSlash = formatControlledDateSlash(period.fechaCorte);

  const applyPageSetup = (ws: ExcelJS.Worksheet, fitHeight = 0) => {
    ws.views = [{ showGridLines: true }];
    ws.pageSetup = {
      paperSize: 1 as ExcelJS.PaperSize, // Letter (OOXML)
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: fitHeight,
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
      oddFooter: `&L${INSTITUTIONAL_META.empresa} · ${period.codigoDocumento} (${period.revision})&CBase: ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}&RPágina &P de &N`,
    };
  };

  const drawCorporateBanner = async (
    ws: ExcelJS.Worksheet,
    totalCols: number,
    sheetTitle: string,
    sheetSubtitle: string,
    accentArgb = C_NAVY
  ) => {
    const lastCol = colLetter(totalCols);
    const metaStartCol = Math.max(3, totalCols - 1);
    const metaStartLetter = colLetter(metaStartCol);
    const titleEndLetter = colLetter(metaStartCol - 1);

    ws.getRow(1).height = 20;
    ws.getRow(2).height = 17;
    ws.getRow(3).height = 16;

    // White header frame with navy bottom accent
    for (let r = 1; r <= 3; r++) {
      for (let c = 1; c <= totalCols; c++) {
        const cell = ws.getCell(r, c);
        cell.fill = fillSolid('FFFFFFFF');
        cell.border = {
          top: r === 1 ? { style: 'medium', color: { argb: accentArgb } } : undefined,
          bottom: r === 3 ? { style: 'medium', color: { argb: accentArgb } } : undefined,
          left: c === 1 || c === metaStartCol ? { style: 'thin', color: { argb: C_BORDER } } : undefined,
          right: c === totalCols ? { style: 'thin', color: { argb: C_BORDER } } : undefined,
        };
      }
    }

    ws.mergeCells('A1:A3');
    await addOfficialLogoToExcelWorksheet(wb, ws, { tlCol: 0, tlRow: 0, heightPx: 44 });

    ws.mergeCells(`B1:${titleEndLetter}1`);
    const titleCell = ws.getCell('B1');
    titleCell.value = sheetTitle;
    titleCell.font = { name: 'Calibri', size: 12.5, bold: true, color: { argb: accentArgb } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells(`B2:${titleEndLetter}2`);
    const subCell = ws.getCell('B2');
    subCell.value = sheetSubtitle;
    subCell.font = { name: 'Calibri', size: 9, color: { argb: C_MUTED } };
    subCell.alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells(`B3:${titleEndLetter}3`);
    const orgCell = ws.getCell('B3');
    orgCell.value = `${INSTITUTIONAL_META.empresa} · Tanque ${T2301_EETT_DOC_META.tanque} (Ø ${T2301_EETT_DOC_META.diametroM} m × H ${T2301_EETT_DOC_META.alturaM} m) · ${T2301_EETT_DOC_META.ubicacion}`;
    orgCell.font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: C_MUTED } };
    orgCell.alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells(`${metaStartLetter}1:${lastCol}1`);
    const m1 = ws.getCell(`${metaStartLetter}1`);
    m1.value = `CÓDIGO: ${period.codigoDocumento}`;
    m1.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_NAVY } };
    m1.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

    ws.mergeCells(`${metaStartLetter}2:${lastCol}2`);
    const m2 = ws.getCell(`${metaStartLetter}2`);
    m2.value = `REV.: ${period.revision}  |  CORTE: ${dateSlash}`;
    m2.font = { name: 'Calibri', size: 8.5, color: { argb: C_TEXT } };
    m2.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

    ws.mergeCells(`${metaStartLetter}3:${lastCol}3`);
    const m3 = ws.getCell(`${metaStartLetter}3`);
    m3.value = `ESTADO: ${period.estado}  |  MONEDA: ${period.moneda}`;
    m3.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_SKY_DARK } };
    m3.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  };

  const drawSectionBanner = (
    ws: ExcelJS.Worksheet,
    rowIdx: number,
    totalCols: number,
    label: string,
    bgArgb = C_DARK
  ) => {
    ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
    const cell = ws.getCell(rowIdx, 1);
    cell.value = label;
    cell.fill = fillSolid(bgArgb);
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(rowIdx).height = 20;
    for (let c = 1; c <= totalCols; c++) {
      ws.getCell(rowIdx, c).border = thinBorder;
    }
  };

  // Precompute Detail sheet row bounds (Header = Row 5, Data = 6..dataEndRow, Total = totalRowIdx)
  const detailHeaderRow = 5;
  const detailStartRow = 6;
  const detailEndRow = detailStartRow + summary.rows.length - 1;
  const detailTotalRow = detailEndRow + 1;
  const liveIssues = detectLiveValuationDiscrepancies(summary);
  const resolvedSet = new Set(period.resolvedDiscrepancies ?? []);

  // =====================================================================
  // SHEET 1: Resumen Financiero (Carátula, Parámetros, Liquidación & Capítulos con Fórmulas)
  // =====================================================================
  const ws1 = wb.addWorksheet('Resumen Financiero', {
    properties: { tabColor: { argb: C_NAVY } },
  });
  ws1.columns = [
    { width: 15 }, // A: Cap. / Código
    { width: 34 }, // B: Concepto / Descripción
    { width: 18 }, // C: Monto / Partidas
    { width: 18 }, // D: Base / Contratado
    { width: 22 }, // E: Indicador / Anterior
    { width: 17 }, // F: Valor / Esta Val.
    { width: 18 }, // G: Estado / Acumulado
    { width: 14 }, // H: Detalle / % Fin.
  ];
  applyPageSetup(ws1, 2);

  await drawCorporateBanner(
    ws1,
    8,
    `VALUACIÓN N° ${String(period.numero).padStart(2, '0')} — MANTENIMIENTO PREVENTIVO TANQUE TK 23-01`,
    `Base Contractual: ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} (${T2301_EETT_DOC_META.fechaEmision}) · Sello Comisión: ${T2301_EETT_DOC_META.fechaSelloComision}`
  );
  ws1.getRow(4).height = 8;

  // Section 1: Parámetros Generales y Fiscales
  drawSectionBanner(ws1, 5, 8, '1. DATOS GENERALES Y PARÁMETROS FISCALES DE LA VALUACIÓN', C_NAVY);
  const pHead = ws1.getRow(6);
  pHead.values = [
    'Campo',
    'Valor Contractual',
    'Período',
    'Fecha / Dato',
    'Parámetro Fiscal (%)',
    'Tasa Editable',
    'Base de Cálculo',
    'Referencia',
  ];
  pHead.height = 19;
  pHead.eachCell((c) => {
    c.fill = fillSolid(C_SUB);
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_TEXT } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  const paramRows: Array<[string, string, string, string, string, number, string, string]> = [
    [
      'Código Val.',
      period.codigoDocumento,
      'Período Desde',
      period.periodoDesde,
      'Amortiz. Anticipo',
      Math.max(0, period.amortizacionAnticipoPct) / 100,
      'Subtotal valuado',
      'Contrato',
    ],
    [
      'Base EETT',
      `${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}`,
      'Período Hasta',
      period.periodoHasta,
      'IVA Aplicable',
      Math.max(0, period.ivaPct) / 100,
      'Base imponible',
      'SENIAT',
    ],
    [
      'Producto / Cap.',
      T2301_EETT_DOC_META.producto,
      'Plazo Obra',
      `${T2301_EETT_DOC_META.duracionMeses} meses`,
      'Ret. Fiel Cumpl.',
      Math.max(0, period.retencionFielCumplimientoPct) / 100,
      'Subtotal valuado',
      'Garantía',
    ],
    [
      'Garantía',
      `${T2301_EETT_DOC_META.garantiaMeses} meses (Art. 1637 C.C.)`,
      'Fecha de Corte',
      dateSlash,
      'Retención Laboral',
      Math.max(0, period.retencionLaboralPct) / 100,
      'Subtotal valuado',
      'LOTTT',
    ],
  ];
  paramRows.forEach((vals, idx) => {
    const r = ws1.getRow(7 + idx);
    r.values = vals;
    r.height = 17;
    r.eachCell((c, col) => {
      c.font = { name: 'Calibri', size: 8.5, bold: col === 1 || col === 3 || col === 5 || col === 6, color: { argb: C_TEXT } };
      c.border = thinBorder;
      c.fill = fillSolid(col === 6 ? C_INPUT : idx % 2 === 1 ? C_ZEBRA : 'FFFFFFFF');
      c.alignment = {
        horizontal: col === 6 || col === 4 ? 'center' : 'left',
        vertical: 'middle',
      };
    });
    r.getCell(6).numFmt = pctFmt;
  });

  ws1.getRow(11).height = 9;

  // Section 2: Liquidación Financiera (100% live formulas!)
  drawSectionBanner(ws1, 12, 8, '2. LIQUIDACIÓN FINANCIERA Y CONTROL DE EJECUCIÓN (FÓRMULAS EN VIVO)', C_NAVY);
  const liqHead = ws1.getRow(13);
  liqHead.values = [
    'Línea',
    'Concepto Financiero',
    `Monto (${period.moneda})`,
    'Fórmula / Base',
    'Indicador de Control',
    'Valor',
    'Estado / Nota',
    'Ref.',
  ];
  liqHead.height = 20;
  liqHead.eachCell((c) => {
    c.fill = fillSolid(C_DARK);
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  interface LiqDef {
    line: string;
    label: string;
    value: ExcelJS.CellValue;
    numFmt: string;
    base: string;
    indLabel: string;
    indVal: ExcelJS.CellValue;
    indFmt?: string;
    status: ExcelJS.CellValue;
    ref: string;
    highlight?: 'sub' | 'neto' | 'sky';
    statusTone?: 'ok' | 'warn';
  }

  const dRef = `'Detalle Valuación'`;
  const liqDefs: LiqDef[] = [
    {
      line: 'A',
      label: 'Monto Total Contratado',
      value: { formula: `${dRef}!H${detailTotalRow}`, result: summary.totalContractual },
      numFmt: moneyFmt,
      base: `Suma Col. H (${summary.totalPartidas} part.)`,
      indLabel: '% Financiero Acumulado',
      indVal: { formula: 'IF(C14>0,C17/C14,0)', result: summary.pctFinancialAccumulated / 100 },
      indFmt: pctFmt,
      status: 'Avance contractual',
      ref: 'BOQ',
    },
    {
      line: 'B',
      label: 'Acumulado Anterior',
      value: { formula: `${dRef}!N${detailTotalRow}`, result: summary.totalPrevious },
      numFmt: moneyFmt,
      base: 'Suma Col. N',
      indLabel: '% Financiero del Período',
      indVal: { formula: 'IF(C14>0,C16/C14,0)', result: summary.pctFinancialThisPeriod / 100 },
      indFmt: pctFmt,
      status: 'Corte actual',
      ref: 'Hist.',
    },
    {
      line: 'C',
      label: 'SUBTOTAL ESTA VALUACIÓN',
      value: { formula: `${dRef}!O${detailTotalRow}`, result: summary.subtotalThisPeriod },
      numFmt: moneyFmt,
      base: 'Suma Col. O',
      indLabel: '% Físico Acum. (tope 100%)',
      indVal: summary.pctPhysicalAccumulated / 100,
      indFmt: pctFmt,
      status: 'Promedio 109 part.',
      ref: 'Físico',
      highlight: 'sky',
    },
    {
      line: 'D',
      label: 'Total Acumulado (Ant. + Actual)',
      value: { formula: 'C15+C16', result: summary.totalAccumulated },
      numFmt: moneyFmt,
      base: 'B + C',
      indLabel: 'Partidas Activas en Período',
      indVal: { formula: `COUNTIF(${dRef}!J${detailStartRow}:J${detailEndRow},">0")`, result: summary.partidasActivasPeriodo },
      indFmt: '#,##0',
      status: { formula: `COUNTA(${dRef}!B${detailStartRow}:B${detailEndRow})`, result: summary.totalPartidas },
      ref: 'Total part.',
      highlight: 'sub',
    },
    {
      line: 'E',
      label: '(-) Amortización de Anticipo',
      value: { formula: 'C16*F7', result: summary.amortizacionAnticipoAmt },
      numFmt: moneyFmt,
      base: 'C × Tasa Anticipo (F7)',
      indLabel: 'Saldo por Ejecutar',
      indVal: { formula: `${dRef}!Q${detailTotalRow}`, result: summary.totalBalance },
      indFmt: moneyFmt,
      status: { formula: 'IF(C14>0,F18/C14,0)', result: summary.totalContractual > 0 ? summary.totalBalance / summary.totalContractual : 0 },
      ref: '% pend.',
    },
    {
      line: 'F',
      label: 'Base Imponible IVA',
      value: { formula: 'MAX(0,C16-C18)', result: summary.baseImponibleIva },
      numFmt: moneyFmt,
      base: 'MAX(0, C − E)',
      indLabel: 'Partidas con Precio (>0)',
      indVal: { formula: `COUNTIF(${dRef}!G${detailStartRow}:G${detailEndRow},">0")`, result: summary.partidasConPrecio },
      indFmt: '#,##0',
      status: { formula: 'IF(F19>0,"CARGADOS","SIN P.U.")', result: summary.partidasConPrecio > 0 ? 'CARGADOS' : 'SIN P.U.' },
      ref: 'Catálogo',
      statusTone: summary.partidasConPrecio > 0 ? 'ok' : 'warn',
    },
    {
      line: 'G',
      label: '(+) IVA',
      value: { formula: 'C19*F8', result: summary.ivaAmt },
      numFmt: moneyFmt,
      base: 'F × Tasa IVA (F8)',
      indLabel: 'Informe Ejec. ≥ 2 días',
      indVal: period.informeEjecucionEntregado2Dias ? 'CUMPLIDO' : 'PENDIENTE',
      status: period.informeEjecucionEntregado2Dias ? 'OK' : 'Requerido',
      ref: 'Secc. 14',
      statusTone: period.informeEjecucionEntregado2Dias ? 'ok' : 'warn',
    },
    {
      line: 'H',
      label: 'Total Facturado con IVA',
      value: { formula: 'C19+C20', result: summary.totalFacturadoConIva },
      numFmt: moneyFmt,
      base: 'F + G',
      indLabel: 'Evaluación de Actuación',
      indVal: period.evaluacionActuacionAdjunta ? 'CUMPLIDO' : 'PENDIENTE',
      status: period.evaluacionActuacionAdjunta ? 'OK' : 'Requerido',
      ref: 'Secc. 14',
      highlight: 'sub',
      statusTone: period.evaluacionActuacionAdjunta ? 'ok' : 'warn',
    },
    {
      line: 'I',
      label: '(-) Retención Fiel Cumplimiento',
      value: { formula: 'C16*F9', result: summary.retencionFielCumplimientoAmt },
      numFmt: moneyFmt,
      base: 'C × Tasa Fiel Cump. (F9)',
      indLabel: 'Excesos sin Autoriz.',
      indVal: {
        formula: `COUNTIF(${dRef}!S${detailStartRow}:S${detailEndRow},"EXCESO SIN AUTORIZACIÓN")`,
        result: summary.exceedAlertsCount,
      },
      indFmt: '#,##0',
      status: {
        formula: 'IF(F22=0,"SIN EXCESOS","BLOQUEO")',
        result: summary.exceedAlertsCount === 0 ? 'SIN EXCESOS' : 'BLOQUEO',
      },
      ref: 'Secc. 8',
      statusTone: summary.exceedAlertsCount === 0 ? 'ok' : 'warn',
    },
    {
      line: 'J',
      label: '(-) Retención Laboral',
      value: { formula: 'C16*F10', result: summary.retencionLaboralAmt },
      numFmt: moneyFmt,
      base: 'C × Tasa Laboral (F10)',
      indLabel: 'Discrepancias en Vivo',
      indVal: liveIssues.length,
      indFmt: '#,##0',
      status: {
        formula: 'IF(F23=0,"AL DÍA","REVISAR")',
        result: liveIssues.length === 0 ? 'AL DÍA' : 'REVISAR',
      },
      ref: 'Hoja 5',
      statusTone: liveIssues.length === 0 ? 'ok' : 'warn',
    },
    {
      line: 'NETO',
      label: 'NETO A PAGAR AL CONTRATISTA',
      value: { formula: 'C21-C22-C23', result: summary.netoAPagar },
      numFmt: moneyFmt,
      base: 'H − I − J',
      indLabel: 'Condición para Trámite',
      indVal: summary.readyForSubmission ? 'APTA PARA ENVÍO' : 'POR SUBSANAR',
      status: summary.readyForSubmission ? 'LISTA' : 'VER HOJA 5',
      ref: 'Control',
      highlight: 'neto',
      statusTone: summary.readyForSubmission ? 'ok' : 'warn',
    },
  ];

  liqDefs.forEach((def, idx) => {
    const rIdx = 14 + idx;
    const r = ws1.getRow(rIdx);
    r.values = [
      def.line,
      def.label,
      def.value,
      def.base,
      def.indLabel,
      def.indVal,
      def.status,
      def.ref,
    ];
    r.height = def.highlight === 'neto' ? 23 : 17.5;
    r.eachCell((c, col) => {
      c.border = def.highlight === 'neto' ? accountingDoubleBorder : thinBorder;
      c.font = {
        name: 'Calibri',
        size: def.highlight === 'neto' ? 9.5 : 8.5,
        bold:
          def.highlight === 'neto' ||
          def.highlight === 'sky' ||
          def.highlight === 'sub' ||
          col === 1 ||
          col === 3 ||
          col === 6,
        color: { argb: def.highlight === 'neto' ? C_NAVY : C_TEXT },
      };
      if (def.highlight === 'neto') {
        c.fill = fillSolid(C_SKY_SOFT);
      } else if (def.highlight === 'sky') {
        c.fill = fillSolid(C_SKY_TINT);
      } else if (def.highlight === 'sub') {
        c.fill = fillSolid(C_SUB);
      } else {
        c.fill = fillSolid(idx % 2 === 1 ? C_ZEBRA : 'FFFFFFFF');
      }
      if (def.statusTone && (col === 7 || (col === 6 && typeof def.indVal === 'string'))) {
        c.fill = fillSolid(def.statusTone === 'ok' ? C_GREEN_SOFT : C_AMBER_SOFT);
        c.font = {
          name: 'Calibri',
          size: 8.5,
          bold: true,
          color: { argb: def.statusTone === 'ok' ? C_GREEN_TEXT : C_AMBER_TEXT },
        };
      }
      c.alignment = {
        horizontal:
          col === 1 || col === 7 || col === 8
            ? 'center'
            : col === 3 || col === 6
              ? 'right'
              : 'left',
        vertical: 'middle',
      };
    });
    r.getCell(3).numFmt = def.numFmt;
    if (def.indFmt) r.getCell(6).numFmt = def.indFmt;
    if (rIdx === 18) r.getCell(7).numFmt = pctFmt;
  });

  ws1.getRow(25).height = 10;

  // Section 3: Resumen por Capítulo con SUMIF y COUNTIF
  drawSectionBanner(ws1, 26, 8, '3. RESUMEN POR CAPÍTULO (6.1 A 6.20 — CONSOLIDADO CON FÓRMULAS SUMIF)', C_NAVY);
  const chHead = ws1.getRow(27);
  chHead.values = [
    'Cap.',
    'Descripción del Capítulo',
    'Part.',
    `Contratado (${period.moneda})`,
    `Anterior (${period.moneda})`,
    `Esta Valuación (${period.moneda})`,
    `Acumulado (${period.moneda})`,
    '% Fin. Acum.',
  ];
  chHead.height = 22;
  chHead.eachCell((c) => {
    c.fill = fillSolid(C_DARK);
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  const chStartRow = 28;
  summary.chapters.forEach((ch, idx) => {
    const rIdx = chStartRow + idx;
    const r = ws1.getRow(rIdx);
    r.values = [
      ch.codigo,
      ch.titulo,
      { formula: `COUNTIF(${dRef}!$A$${detailStartRow}:$A$${detailEndRow},A${rIdx})`, result: ch.partidasCount },
      { formula: `SUMIF(${dRef}!$A$${detailStartRow}:$A$${detailEndRow},A${rIdx},${dRef}!$H$${detailStartRow}:$H$${detailEndRow})`, result: ch.amtContractual },
      { formula: `SUMIF(${dRef}!$A$${detailStartRow}:$A$${detailEndRow},A${rIdx},${dRef}!$N$${detailStartRow}:$N$${detailEndRow})`, result: ch.amtPrevious },
      { formula: `SUMIF(${dRef}!$A$${detailStartRow}:$A$${detailEndRow},A${rIdx},${dRef}!$O$${detailStartRow}:$O$${detailEndRow})`, result: ch.amtThisPeriod },
      { formula: `SUMIF(${dRef}!$A$${detailStartRow}:$A$${detailEndRow},A${rIdx},${dRef}!$P$${detailStartRow}:$P$${detailEndRow})`, result: ch.amtAccumulated },
      { formula: `IF(D${rIdx}>0,G${rIdx}/D${rIdx},0)`, result: ch.pctFinancial / 100 },
    ];
    r.height = estimateExcelRowHeight([ch.titulo], [34], 16, 11.5);
    const bg = ch.amtThisPeriod > 0 ? C_SKY_TINT : idx % 2 === 1 ? C_ZEBRA : 'FFFFFFFF';
    r.eachCell((c, col) => {
      c.fill = fillSolid(bg);
      c.border = thinBorder;
      c.font = {
        name: 'Calibri',
        size: 8.5,
        bold: col === 1 || col === 6,
        color: { argb: C_TEXT },
      };
      c.alignment = {
        horizontal: col === 1 || col === 3 ? 'center' : col >= 4 ? 'right' : 'left',
        vertical: 'middle',
        wrapText: col === 2,
      };
    });
    r.getCell(3).numFmt = '#,##0';
    r.getCell(4).numFmt = moneyFmt;
    r.getCell(5).numFmt = moneyFmt;
    r.getCell(6).numFmt = moneyFmt;
    r.getCell(7).numFmt = moneyFmt;
    r.getCell(8).numFmt = pctFmt;
  });

  const chEndRow = chStartRow + summary.chapters.length - 1;
  const chTotalRow = chEndRow + 1;
  const totCh = ws1.getRow(chTotalRow);
  totCh.values = [
    'TOTAL',
    'CONSOLIDADO GENERAL DE CAPÍTULOS',
    { formula: `SUM(C${chStartRow}:C${chEndRow})`, result: summary.totalPartidas },
    { formula: `SUM(D${chStartRow}:D${chEndRow})`, result: summary.totalContractual },
    { formula: `SUM(E${chStartRow}:E${chEndRow})`, result: summary.totalPrevious },
    { formula: `SUM(F${chStartRow}:F${chEndRow})`, result: summary.subtotalThisPeriod },
    { formula: `SUM(G${chStartRow}:G${chEndRow})`, result: summary.totalAccumulated },
    { formula: `IF(D${chTotalRow}>0,G${chTotalRow}/D${chTotalRow},0)`, result: summary.pctFinancialAccumulated / 100 },
  ];
  totCh.height = 21;
  totCh.eachCell((c, col) => {
    c.fill = fillSolid(C_SUB);
    c.border = totalBorder;
    c.font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_NAVY } };
    c.alignment = {
      horizontal: col === 1 || col === 3 ? 'center' : col >= 4 ? 'right' : 'left',
      vertical: 'middle',
    };
  });
  totCh.getCell(3).numFmt = '#,##0';
  totCh.getCell(4).numFmt = moneyFmt;
  totCh.getCell(5).numFmt = moneyFmt;
  totCh.getCell(6).numFmt = moneyFmt;
  totCh.getCell(7).numFmt = moneyFmt;
  totCh.getCell(8).numFmt = pctFmt;

  // Observations & Signatures Block
  let sigTop = chTotalRow + 2;
  if (period.observaciones.trim()) {
    drawSectionBanner(ws1, sigTop, 8, '4. OBSERVACIONES DE LA VALUACIÓN', C_DARK);
    ws1.mergeCells(sigTop + 1, 1, sigTop + 1, 8);
    const obsCell = ws1.getCell(sigTop + 1, 1);
    obsCell.value = period.observaciones.trim();
    obsCell.font = { name: 'Calibri', size: 8.5, color: { argb: C_TEXT } };
    obsCell.alignment = { horizontal: 'left', vertical: 'top', wrapText: true };
    obsCell.fill = fillSolid(C_ZEBRA);
    for (let c = 1; c <= 8; c++) ws1.getCell(sigTop + 1, c).border = thinBorder;
    ws1.getRow(sigTop + 1).height = estimateExcelRowHeight([period.observaciones.trim()], [145], 28, 12.5);
    sigTop += 3;
  }

  const sigLabels = [
    ['A', 'B', 'ELABORADO POR (RESIDENTE)'],
    ['C', 'D', 'REVISADO QA/QC'],
    ['E', 'F', 'APROBADO PDVSA / INSPECCIÓN'],
    ['G', 'H', 'RECIBIDO CONTRATISTA'],
  ];
  sigLabels.forEach(([c1, c2, title]) => {
    ws1.mergeCells(`${c1}${sigTop}:${c2}${sigTop}`);
    const hc = ws1.getCell(`${c1}${sigTop}`);
    hc.value = title;
    hc.fill = fillSolid(C_SUB);
    hc.font = { name: 'Calibri', size: 8, bold: true, color: { argb: C_NAVY } };
    hc.alignment = { horizontal: 'center', vertical: 'middle' };
    ws1.getCell(`${c1}${sigTop}`).border = thinBorder;
    ws1.getCell(`${c2}${sigTop}`).border = thinBorder;

    ws1.mergeCells(`${c1}${sigTop + 1}:${c2}${sigTop + 1}`);
    const bc = ws1.getCell(`${c1}${sigTop + 1}`);
    bc.value = '\n___________________________\nFirma / Fecha: ___/___/20___';
    bc.font = { name: 'Calibri', size: 8, color: { argb: C_MUTED } };
    bc.alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
    ws1.getCell(`${c1}${sigTop + 1}`).border = thinBorder;
    ws1.getCell(`${c2}${sigTop + 1}`).border = thinBorder;
  });
  ws1.getRow(sigTop).height = 17;
  ws1.getRow(sigTop + 1).height = 40;

  // =====================================================================
  // SHEET 2: Detalle Valuación (109 partidas con fórmulas por fila + TOTAL)
  // =====================================================================
  const ws2 = wb.addWorksheet('Detalle Valuación', {
    properties: { tabColor: { argb: C_SKY_DARK } },
  });
  const dWidths = [8, 11, 12, 48, 9, 12, 14, 15.5, 11.5, 12, 12, 12, 11, 15, 15.5, 15.5, 15, 11, 26];
  ws2.columns = dWidths.map((width) => ({ width }));
  applyPageSetup(ws2, 0);
  ws2.views = [{ state: 'frozen', ySplit: detailHeaderRow, xSplit: 2, showGridLines: true }];

  await drawCorporateBanner(
    ws2,
    19,
    `DETALLE DE PARTIDAS VALUADAS (${summary.totalPartidas} PARTIDAS — FÓRMULAS AUTOMÁTICAS)`,
    `Valuación N° ${String(period.numero).padStart(2, '0')} · Celdas en marfil (Col. G "P.U." y Col. J "Esta Val.") son editables y recalculan montos, acumulados, saldos y Resumen Financiero.`,
    C_SKY_DARK
  );

  ws2.mergeCells(4, 1, 4, 19);
  const legCell = ws2.getCell(4, 1);
  legCell.value = `Nota: H = F×G (Contratado) · K = I+J (Acumulado) · L = F−K (Saldo Cant.) · M = K/F (% Acum.) · N = I×G (Ant.) · O = J×G (Esta Val.) · P = K×G (Acum.) · Q = H−P (Saldo Monto). Moneda: ${period.moneda}.`;
  legCell.font = { name: 'Calibri', size: 8, italic: true, color: { argb: C_MUTED } };
  legCell.fill = fillSolid(C_ZEBRA);
  legCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  ws2.getRow(4).height = 16;

  const h2 = ws2.getRow(detailHeaderRow);
  h2.values = [
    'Cap.',
    'Partida',
    'Ref. PDF',
    'Descripción',
    'Und.',
    'Cant. Cont.',
    `P.U. (${period.moneda})`,
    'Monto Cont.',
    'Cant. Ant.',
    'Esta Val.',
    'Cant. Acum.',
    'Saldo Cant.',
    '% Acum.',
    'Monto Ant.',
    'Monto Esta Val.',
    'Monto Acum.',
    'Saldo Monto',
    'Soportes',
    'Alerta / Autoriz. Adic.',
  ];
  h2.height = 28;
  h2.eachCell((c) => {
    c.fill = fillSolid(C_NAVY);
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  summary.rows.forEach((r, idx) => {
    const rIdx = detailStartRow + idx;
    const validSop = r.checkedSoportes.filter((s) => r.eett.soportesExigidos.includes(s)).length;
    const statusText = r.missingAdditionalAuth
      ? 'EXCESO SIN AUTORIZACIÓN'
      : r.autorizacionAdicionalRef || (r.eett.alertaNota ? 'Ver Discrepancias' : 'OK');

    const row = ws2.getRow(rIdx);
    row.values = [
      r.item.capituloCodigo,
      r.isNewPartida ? `${r.item.codigo} [NUEVA]` : r.item.codigo,
      r.isNewPartida ? (r.refEvaluacion ?? 'NUEVA EETT') : r.item.codigoTablaPdf ?? r.eett.codigoDocumentoAlcance,
      r.item.descripcion,
      r.item.unidad,
      r.qtyContractual,
      r.unitPrice,
      { formula: `F${rIdx}*G${rIdx}`, result: r.amtContractual },
      r.qtyPrevious,
      r.qtyThisPeriod,
      { formula: `I${rIdx}+J${rIdx}`, result: r.qtyAccumulated },
      { formula: `F${rIdx}-K${rIdx}`, result: r.qtyBalance },
      { formula: `IF(F${rIdx}>0,K${rIdx}/F${rIdx},0)`, result: r.pctAccumulated / 100 },
      { formula: `I${rIdx}*G${rIdx}`, result: r.amtPrevious },
      { formula: `J${rIdx}*G${rIdx}`, result: r.amtThisPeriod },
      { formula: `K${rIdx}*G${rIdx}`, result: r.amtAccumulated },
      { formula: `H${rIdx}-P${rIdx}`, result: r.amtBalance },
      `${validSop}/${r.eett.soportesExigidos.length}`,
      r.isNewPartida && statusText === 'OK' ? 'NUEVA EETT' : statusText,
    ];
    row.height = estimateExcelRowHeight([r.item.descripcion], [48], 16, 11.2);
    const baseBg = r.isNewPartida
      ? 'FFFEF08A'
      : r.qtyThisPeriod > 0
        ? C_SKY_TINT
        : idx % 2 === 1
          ? C_ZEBRA
          : 'FFFFFFFF';

    row.eachCell((c, col) => {
      c.border = thinBorder;
      c.font = {
        name: 'Calibri',
        size: 8.5,
        bold: col === 2 || col === 15,
        color: { argb: r.isNewPartida && (col === 2 || col === 3) ? 'FF713F12' : C_TEXT },
      };
      c.fill = fillSolid(r.isNewPartida ? baseBg : col === 7 || col === 10 ? C_INPUT : baseBg);
      c.alignment = {
        horizontal:
          col === 1 || col === 2 || col === 3 || col === 5 || col === 18
            ? 'center'
            : col >= 6 && col <= 17
              ? 'right'
              : 'left',
        vertical: 'middle',
        wrapText: col === 4 || col === 19,
      };
    });

    if (r.missingAdditionalAuth) {
      row.getCell(19).fill = fillSolid(C_RED_SOFT);
      row.getCell(19).font = { name: 'Calibri', size: 8, bold: true, color: { argb: C_RED_TEXT } };
    } else if (statusText === 'Ver Discrepancias') {
      row.getCell(19).fill = fillSolid(C_AMBER_SOFT);
      row.getCell(19).font = { name: 'Calibri', size: 8, bold: true, color: { argb: C_AMBER_TEXT } };
    } else if (statusText === 'OK') {
      row.getCell(19).fill = fillSolid(C_GREEN_SOFT);
      row.getCell(19).font = { name: 'Calibri', size: 8, color: { argb: C_GREEN_TEXT } };
    }

    row.getCell(6).numFmt = qtyFmt;
    row.getCell(7).numFmt = moneyFmt;
    row.getCell(8).numFmt = moneyFmt;
    row.getCell(9).numFmt = qtyFmt;
    row.getCell(10).numFmt = qtyFmt;
    row.getCell(11).numFmt = qtyFmt;
    row.getCell(12).numFmt = qtyFmt;
    row.getCell(13).numFmt = pctFmt;
    row.getCell(14).numFmt = moneyFmt;
    row.getCell(15).numFmt = moneyFmt;
    row.getCell(16).numFmt = moneyFmt;
    row.getCell(17).numFmt = moneyFmt;
  });

  // Autofilter only on data rows (so TOTAL row stays anchored)
  ws2.autoFilter = {
    from: { row: detailHeaderRow, column: 1 },
    to: { row: detailEndRow, column: 19 },
  };

  // TOTAL Row with live SUM formulas
  const tot2 = ws2.getRow(detailTotalRow);
  tot2.values = [
    '',
    'TOTAL',
    { formula: `COUNTA(B${detailStartRow}:B${detailEndRow})`, result: summary.totalPartidas },
    'TOTAL GENERAL DE PARTIDAS VALUADAS (FÓRMULAS SUM)',
    '',
    '',
    '',
    { formula: `SUM(H${detailStartRow}:H${detailEndRow})`, result: summary.totalContractual },
    '',
    '',
    '',
    '',
    { formula: `IF(H${detailTotalRow}>0,P${detailTotalRow}/H${detailTotalRow},0)`, result: summary.pctFinancialAccumulated / 100 },
    { formula: `SUM(N${detailStartRow}:N${detailEndRow})`, result: summary.totalPrevious },
    { formula: `SUM(O${detailStartRow}:O${detailEndRow})`, result: summary.subtotalThisPeriod },
    { formula: `SUM(P${detailStartRow}:P${detailEndRow})`, result: summary.totalAccumulated },
    { formula: `SUM(Q${detailStartRow}:Q${detailEndRow})`, result: summary.totalBalance },
    '',
    {
      formula: `COUNTIF(S${detailStartRow}:S${detailEndRow},"EXCESO SIN AUTORIZACIÓN")&" exceso(s)"`,
      result: `${summary.exceedAlertsCount} exceso(s)`,
    },
  ];
  tot2.height = 23;
  tot2.eachCell((c, col) => {
    c.fill = fillSolid(C_SUB);
    c.border = totalBorder;
    c.font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_NAVY } };
    c.alignment = {
      horizontal:
        col === 2 || col === 3 || col === 19 ? 'center' : col >= 8 && col <= 17 ? 'right' : 'left',
      vertical: 'middle',
    };
  });
  tot2.getCell(3).numFmt = '#,##0" part."';
  tot2.getCell(8).numFmt = moneyFmt;
  tot2.getCell(13).numFmt = pctFmt;
  tot2.getCell(14).numFmt = moneyFmt;
  tot2.getCell(15).numFmt = moneyFmt;
  tot2.getCell(16).numFmt = moneyFmt;
  tot2.getCell(17).numFmt = moneyFmt;

  // =====================================================================
  // SHEET 3: Cronograma Hitos (Multi-Etapa con fórmulas SUMIF de monto por hito)
  // =====================================================================
  const ws3 = wb.addWorksheet('Cronograma Hitos', {
    properties: { tabColor: { argb: 'FF0D9488' } },
  });
  const hWidths = [12, 42, 48, 10, 14, 18];
  ws3.columns = hWidths.map((width) => ({ width }));
  applyPageSetup(ws3, 0);
  ws3.views = [{ state: 'frozen', ySplit: 5, showGridLines: true }];

  await drawCorporateBanner(
    ws3,
    6,
    'CRONOGRAMA DE HITOS DE PAGO MULTI-ETAPA (EETT REV. 4)',
    `Partidas con pago fraccionado por hitos · Montos enlazados con 'Detalle Valuación' mediante fórmulas SUMIF.`,
    'FF0D9488'
  );
  ws3.getRow(4).height = 8;

  const h3 = ws3.getRow(5);
  h3.values = ['Partida', 'Descripción', 'Hito Contractual', '% Hito', 'Estado', `Monto Hito (${period.moneda})`];
  h3.height = 24;
  h3.eachCell((c) => {
    c.fill = fillSolid(C_NAVY);
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  const hStart = 6;
  let hRowIdx = hStart;
  let totalHitosMarcadosAmt = 0;
  let totalHitosAmt = 0;
  let totalHitosMarcados = 0;
  summary.rows
    .filter((r) => r.eett.hitosPago.length > 1)
    .forEach((r) => {
      r.eett.hitosPago.forEach((h) => {
        const checked = r.checkedMilestones.includes(h.id);
        const estAmt = (r.amtContractual * h.pct) / 100;
        totalHitosAmt += estAmt;
        if (checked) {
          totalHitosMarcadosAmt += estAmt;
          totalHitosMarcados += 1;
        }
        const row = ws3.getRow(hRowIdx);
        row.values = [
          r.item.codigo,
          r.item.descripcion,
          h.label,
          h.pct / 100,
          checked ? 'MARCADO' : 'PENDIENTE',
          {
            formula: `SUMIF(${dRef}!$B$${detailStartRow}:$B$${detailEndRow},A${hRowIdx},${dRef}!$H$${detailStartRow}:$H$${detailEndRow})*D${hRowIdx}`,
            result: estAmt,
          },
        ];
        row.height = estimateExcelRowHeight([r.item.descripcion, h.label], [42, 48], 16, 11.5);
        row.eachCell((c, col) => {
          c.border = thinBorder;
          c.fill = fillSolid((hRowIdx - hStart) % 2 === 1 ? C_ZEBRA : 'FFFFFFFF');
          c.font = { name: 'Calibri', size: 8.5, bold: col === 1, color: { argb: C_TEXT } };
          c.alignment = {
            horizontal: col === 1 || col === 4 || col === 5 ? 'center' : col === 6 ? 'right' : 'left',
            vertical: 'middle',
            wrapText: col === 2 || col === 3,
          };
        });
        row.getCell(4).numFmt = '0%';
        row.getCell(6).numFmt = moneyFmt;
        row.getCell(5).fill = fillSolid(checked ? C_GREEN_SOFT : C_AMBER_SOFT);
        row.getCell(5).font = {
          name: 'Calibri',
          size: 8,
          bold: true,
          color: { argb: checked ? C_GREEN_TEXT : C_AMBER_TEXT },
        };
        hRowIdx += 1;
      });
    });

  const hEnd = hRowIdx - 1;
  if (hEnd >= hStart) {
    ws3.autoFilter = {
      from: { row: 5, column: 1 },
      to: { row: hEnd, column: 6 },
    };
    const tot3 = ws3.getRow(hRowIdx);
    tot3.values = [
      'TOTAL',
      { formula: `COUNTA(A${hStart}:A${hEnd})&" hitos contractuales"`, result: `${hEnd - hStart + 1} hitos contractuales` },
      { formula: `"Marcados: "&COUNTIF(E${hStart}:E${hEnd},"MARCADO")&"  |  Pendientes: "&COUNTIF(E${hStart}:E${hEnd},"PENDIENTE")`, result: `Marcados: ${totalHitosMarcados}  |  Pendientes: ${hEnd - hStart + 1 - totalHitosMarcados}` },
      '',
      { formula: `IF(COUNTA(A${hStart}:A${hEnd})>0,COUNTIF(E${hStart}:E${hEnd},"MARCADO")/COUNTA(A${hStart}:A${hEnd}),0)`, result: totalHitosMarcados / (hEnd - hStart + 1) },
      { formula: `SUM(F${hStart}:F${hEnd})`, result: totalHitosAmt },
    ];
    tot3.height = 22;
    tot3.eachCell((c, col) => {
      c.fill = fillSolid(C_SUB);
      c.border = totalBorder;
      c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_NAVY } };
      c.alignment = { horizontal: col === 1 || col === 5 ? 'center' : col === 6 ? 'right' : 'left', vertical: 'middle' };
    });
    tot3.getCell(5).numFmt = pctFmt;
    tot3.getCell(6).numFmt = moneyFmt;

    const tot3Marked = ws3.getRow(hRowIdx + 1);
    tot3Marked.values = [
      '',
      'MONTO EN HITOS MARCADOS (SUMIF)',
      '',
      '',
      '',
      { formula: `SUMIF(E${hStart}:E${hEnd},"MARCADO",F${hStart}:F${hEnd})`, result: totalHitosMarcadosAmt },
    ];
    tot3Marked.height = 20;
    tot3Marked.eachCell((c, col) => {
      c.fill = fillSolid(C_GREEN_SOFT);
      c.border = thinBorder;
      c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_GREEN_TEXT } };
      c.alignment = { horizontal: col === 6 ? 'right' : 'left', vertical: 'middle' };
    });
    tot3Marked.getCell(6).numFmt = moneyFmt;
  }

  // =====================================================================
  // SHEET 4: Alcance y Soportes EETT
  // =====================================================================
  const ws4 = wb.addWorksheet('Alcance y Soportes EETT', {
    properties: { tabColor: { argb: 'FF475569' } },
  });
  const s4Widths = [11, 20, 52, 32, 36, 40];
  ws4.columns = s4Widths.map((width) => ({ width }));
  applyPageSetup(ws4, 0);
  ws4.views = [{ state: 'frozen', ySplit: 5, showGridLines: true }];

  await drawCorporateBanner(
    ws4,
    6,
    'ALCANCE TÉCNICO, MEDICIÓN, FORMA DE PAGO Y SOPORTES EXIGIDOS',
    `Referencia: ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} · Lista de verificación documental y BOMs por partida.`,
    'FF475569'
  );
  ws4.getRow(4).height = 8;

  const h4 = ws4.getRow(5);
  h4.values = ['Partida', 'Ref. Págs.', 'Alcance Completo', 'Medición', 'Forma de Pago', 'Soportes Exigidos / BOM'];
  h4.height = 24;
  h4.eachCell((c) => {
    c.fill = fillSolid(C_NAVY);
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  summary.rows.forEach((r, idx) => {
    const sopBom = [
      ...r.eett.soportesExigidos.map((s) => `• ${s}`),
      ...(r.eett.bomAccesorios ? ['BOM:', ...r.eett.bomAccesorios.map((b) => `- ${b}`)] : []),
    ].join('\n');
    const row = ws4.getRow(6 + idx);
    row.values = [
      r.item.codigo,
      r.eett.paginaAlcanceRef,
      r.eett.alcanceCompleto,
      r.eett.medicion,
      r.eett.formaPago,
      sopBom,
    ];
    row.height = estimateExcelRowHeight(
      [r.eett.alcanceCompleto, r.eett.medicion, r.eett.formaPago, sopBom],
      [52, 32, 36, 40],
      20,
      11.5
    );
    row.eachCell((c, col) => {
      c.fill = fillSolid(idx % 2 === 1 ? C_ZEBRA : 'FFFFFFFF');
      c.alignment = { horizontal: col === 1 ? 'center' : 'left', vertical: 'top', wrapText: true };
      c.font = { name: 'Calibri', size: 8.2, bold: col === 1, color: { argb: C_TEXT } };
      c.border = thinBorder;
    });
  });
  ws4.autoFilter = {
    from: { row: 5, column: 1 },
    to: { row: 5 + summary.rows.length, column: 6 },
  };

  // =====================================================================
  // SHEET 5: Discrepancias (En Vivo + Contractuales EETT con explicación sencilla)
  // =====================================================================
  const ws5 = wb.addWorksheet('Discrepancias', {
    properties: { tabColor: { argb: C_RED_HEAD } },
  });
  const s5Widths = [12, 13, 24, 34, 44, 42, 38];
  ws5.columns = s5Widths.map((width) => ({ width }));
  applyPageSetup(ws5, 0);

  await drawCorporateBanner(
    ws5,
    7,
    'AUDITORÍA DE DISCREPANCIAS Y ALERTAS DE VALUACIÓN',
    'Incluye hallazgos detectados en vivo sobre la valuación actual y las 7 discrepancias contractuales de las EETT con explicación sencilla.',
    C_RED_HEAD
  );
  ws5.getRow(4).height = 8;

  // Section A: Live Discrepancies
  drawSectionBanner(ws5, 5, 7, 'A. DISCREPANCIAS DETECTADAS EN VIVO EN ESTA VALUACIÓN', C_RED_HEAD);
  const h5a = ws5.getRow(6);
  h5a.values = ['Severidad', 'Estado', 'Partida / Tipo', 'Hallazgo', '¿Qué significa? (Explicación Sencilla)', 'Detalle Técnico', 'Acción de Corrección'];
  h5a.height = 24;
  h5a.eachCell((c) => {
    c.fill = fillSolid(C_DARK);
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  let cur5 = 7;
  if (liveIssues.length === 0) {
    ws5.mergeCells(cur5, 1, cur5, 7);
    const okRow = ws5.getCell(cur5, 1);
    okRow.value = 'Sin discrepancias activas en vivo. Las cantidades, hitos, soportes y precios unitarios no presentan alertas pendientes.';
    okRow.fill = fillSolid(C_GREEN_SOFT);
    okRow.font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_GREEN_TEXT } };
    okRow.alignment = { horizontal: 'center', vertical: 'middle' };
    ws5.getRow(cur5).height = 22;
    for (let c = 1; c <= 7; c++) ws5.getCell(cur5, c).border = thinBorder;
    cur5 += 1;
  } else {
    liveIssues.forEach((issue, idx) => {
      const r = ws5.getRow(cur5);
      r.values = [
        issue.severidad,
        'PENDIENTE',
        issue.codigoPartida ?? 'Global',
        issue.titulo,
        issue.explicacionSencilla,
        issue.detalleTecnico,
        issue.autoFixLabel,
      ];
      r.height = estimateExcelRowHeight(
        [issue.titulo, issue.explicacionSencilla, issue.detalleTecnico, issue.autoFixLabel],
        [34, 44, 42, 38],
        22,
        11.8
      );
      r.eachCell((c, col) => {
        c.fill = fillSolid(idx % 2 === 1 ? C_ZEBRA : 'FFFFFFFF');
        c.alignment = { horizontal: col <= 3 ? 'center' : 'left', vertical: 'top', wrapText: true };
        c.font = { name: 'Calibri', size: 8.3, bold: col === 1 || col === 4, color: { argb: C_TEXT } };
        c.border = thinBorder;
      });
      r.getCell(1).fill = fillSolid(issue.severidad === 'ALTA' ? C_RED_SOFT : C_AMBER_SOFT);
      r.getCell(1).font = {
        name: 'Calibri',
        size: 8.2,
        bold: true,
        color: { argb: issue.severidad === 'ALTA' ? C_RED_TEXT : C_AMBER_TEXT },
      };
      cur5 += 1;
    });
  }

  cur5 += 1;
  // Section B: Contractual Discrepancies
  drawSectionBanner(ws5, cur5, 7, 'B. DISCREPANCIAS CONTRACTUALES DE LAS EETT (GTEC-IM-ET-2023-009 REV. 4)', C_NAVY);
  cur5 += 1;
  const h5b = ws5.getRow(cur5);
  h5b.values = ['Severidad', 'Estado', 'Referencia', 'Hallazgo', '¿Qué significa? (Explicación Sencilla)', 'Impacto en Valuación', 'Acción Recomendada'];
  h5b.height = 24;
  h5b.eachCell((c) => {
    c.fill = fillSolid(C_DARK);
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });
  cur5 += 1;

  const discBStart = cur5;
  T2301_DISCREPANCIAS_CONTRACTUALES.forEach((d, idx) => {
    const isResolved = resolvedSet.has(d.id);
    const row = ws5.getRow(cur5);
    row.values = [
      d.severidad,
      isResolved ? 'CORREGIDA' : 'PENDIENTE',
      d.referencia,
      d.titulo,
      d.explicacionSencilla,
      d.impactoValuacion,
      d.accionRecomendada,
    ];
    row.height = estimateExcelRowHeight(
      [d.titulo, d.explicacionSencilla, d.impactoValuacion, d.accionRecomendada],
      [34, 44, 42, 38],
      24,
      11.8
    );
    row.eachCell((c, col) => {
      c.fill = fillSolid(idx % 2 === 1 ? C_ZEBRA : 'FFFFFFFF');
      c.alignment = { horizontal: col <= 2 ? 'center' : 'left', vertical: 'top', wrapText: true };
      c.font = { name: 'Calibri', size: 8.3, bold: col === 1 || col === 2 || col === 4, color: { argb: C_TEXT } };
      c.border = thinBorder;
    });
    row.getCell(2).fill = fillSolid(isResolved ? C_GREEN_SOFT : C_AMBER_SOFT);
    row.getCell(2).font = {
      name: 'Calibri',
      size: 8.2,
      bold: true,
      color: { argb: isResolved ? C_GREEN_TEXT : C_AMBER_TEXT },
    };
    cur5 += 1;
  });
  const discBEnd = cur5 - 1;
  const sumDiscRow = ws5.getRow(cur5);
  const resolvedCount = T2301_DISCREPANCIAS_CONTRACTUALES.filter((d) => resolvedSet.has(d.id)).length;
  sumDiscRow.values = [
    'RESUMEN',
    { formula: `COUNTA(B${discBStart}:B${discBEnd})`, result: T2301_DISCREPANCIAS_CONTRACTUALES.length },
    { formula: `"Pendientes: "&COUNTIF(B${discBStart}:B${discBEnd},"PENDIENTE")`, result: `Pendientes: ${T2301_DISCREPANCIAS_CONTRACTUALES.length - resolvedCount}` },
    { formula: `"Corregidas: "&COUNTIF(B${discBStart}:B${discBEnd},"CORREGIDA")`, result: `Corregidas: ${resolvedCount}` },
    `En vivo detectadas: ${liveIssues.length}`,
    '',
    '',
  ];
  sumDiscRow.height = 21;
  sumDiscRow.eachCell((c, col) => {
    c.fill = fillSolid(C_SUB);
    c.border = totalBorder;
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_NAVY } };
    c.alignment = { horizontal: col <= 2 ? 'center' : 'left', vertical: 'middle' };
  });
  sumDiscRow.getCell(2).numFmt = '#,##0" EETT"';

  // =====================================================================
  // SHEET 6: Base EETT 21 Secciones
  // =====================================================================
  const ws6 = wb.addWorksheet('Base EETT 21 Secc', {
    properties: { tabColor: { argb: 'FF4338CA' } },
  });
  const s6Widths = [10, 36, 58, 44];
  ws6.columns = s6Widths.map((width) => ({ width }));
  applyPageSetup(ws6, 0);
  ws6.views = [{ state: 'frozen', ySplit: 5, showGridLines: true }];

  await drawCorporateBanner(
    ws6,
    4,
    'BASE CONTRACTUAL — 21 SECCIONES DE LAS EETT REV. 4',
    `Resumen ejecutivo de ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} y su incidencia sobre mediciones, soportes y pagos.`,
    'FF4338CA'
  );
  ws6.getRow(4).height = 8;

  const h6 = ws6.getRow(5);
  h6.values = ['Secc.', 'Título', 'Resumen Técnico', 'Impacto en Valuación'];
  h6.height = 24;
  h6.eachCell((c) => {
    c.fill = fillSolid(C_NAVY);
    c.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });
  EETT_SECCIONES_RESUMEN.forEach((s, idx) => {
    const row = ws6.getRow(6 + idx);
    row.values = [s.num, s.titulo, s.resumen, s.impactoValuacion];
    row.height = estimateExcelRowHeight([s.titulo, s.resumen, s.impactoValuacion], [36, 58, 44], 18, 11.8);
    row.eachCell((c, col) => {
      c.fill = fillSolid(idx % 2 === 1 ? C_ZEBRA : 'FFFFFFFF');
      c.alignment = { horizontal: col === 1 ? 'center' : 'left', vertical: 'top', wrapText: true };
      c.font = { name: 'Calibri', size: 8.3, bold: col === 1 || col === 2, color: { argb: C_TEXT } };
      c.border = thinBorder;
    });
  });

  const buf = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buf], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `${period.codigoDocumento}_TK23-01_${period.fechaCorte}.xlsx`
  );
}

// =====================================================================
// WORD (.docx) EXPORT — Informe Ejecutivo de Valuación + Análisis EETT
// =====================================================================
function makeDocxCell(
  text: string,
  opts: { bold?: boolean; bg?: string; color?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; size?: number } = {}
): TableCell {
  return new TableCell({
    verticalAlign: VerticalAlign.CENTER,
    shading: opts.bg ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.bg } : undefined,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    children: [
      new Paragraph({
        alignment: opts.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text: cleanControlledText(text),
            bold: opts.bold,
            color: opts.color ?? '0F172A',
            size: opts.size ?? 17,
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });
}

export async function exportValuacionT2301Docx(
  summary: ValuationPeriodSummary
): Promise<void> {
  const { period } = summary;
  const logoBytes = dataUrlToUint8Array(`data:image/png;base64,${OFFICIAL_LOGO_PNG_BASE64}`);
  const activeRows = summary.rows.filter((r) => r.qtyThisPeriod > 0 || r.qtyPrevious > 0);
  const borderThin = {
    top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  };

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 900, bottom: 900, left: 720, right: 720 } } },
        headers: {
          default: new Header({
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                layout: TableLayoutType.FIXED,
                borders: borderThin,
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({
                        width: { size: 18, type: WidthType.PERCENTAGE },
                        verticalAlign: VerticalAlign.CENTER,
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new ImageRun({
                                type: 'png',
                                data: logoBytes,
                                transformation: {
                                  width: 72,
                                  height: Math.round(72 / OFFICIAL_LOGO_ASPECT_RATIO),
                                },
                              }),
                            ],
                          }),
                        ],
                      }),
                      new TableCell({
                        width: { size: 54, type: WidthType.PERCENTAGE },
                        verticalAlign: VerticalAlign.CENTER,
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new TextRun({
                                text: `VALUACIÓN N° ${String(period.numero).padStart(2, '0')} — TANQUE TK 23-01`,
                                bold: true,
                                size: 22,
                                color: '0F375F',
                                font: 'Calibri',
                              }),
                            ],
                          }),
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new TextRun({
                                text: `${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} · PD Guatire, Edo. Miranda`,
                                size: 16,
                                color: '475569',
                                font: 'Calibri',
                              }),
                            ],
                          }),
                        ],
                      }),
                      new TableCell({
                        width: { size: 28, type: WidthType.PERCENTAGE },
                        verticalAlign: VerticalAlign.CENTER,
                        children: [
                          new Paragraph({
                            children: [
                              new TextRun({ text: `Código: ${period.codigoDocumento}`, bold: true, size: 16, font: 'Calibri' }),
                            ],
                          }),
                          new Paragraph({
                            children: [
                              new TextRun({ text: `Rev.: ${period.revision} | Corte: ${formatControlledDateSlash(period.fechaCorte)}`, size: 15, font: 'Calibri' }),
                            ],
                          }),
                          new Paragraph({
                            children: [
                              new TextRun({ text: `Estado: ${period.estado}`, size: 15, font: 'Calibri' }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${INSTITUTIONAL_META.empresa} · ${period.codigoDocumento} · Página `,
                    size: 16,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B', font: 'Calibri' }),
                  new TextRun({ text: ' de ', size: 16, color: '64748B', font: 'Calibri' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '64748B', font: 'Calibri' }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({
            spacing: { before: 120, after: 80 },
            children: [
              new TextRun({
                text: '1. RESUMEN FINANCIERO Y ESTADO CONTRACTUAL',
                bold: true,
                size: 21,
                color: '0F375F',
                font: 'Calibri',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: borderThin,
            rows: [
              new TableRow({
                children: [
                  makeDocxCell('Concepto', { bold: true, bg: '0F375F', color: 'FFFFFF' }),
                  makeDocxCell('Monto / Valor', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.RIGHT }),
                  makeDocxCell('Indicador', { bold: true, bg: '0F375F', color: 'FFFFFF' }),
                  makeDocxCell('Valor', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.RIGHT }),
                ],
              }),
              new TableRow({
                children: [
                  makeDocxCell('Total Contratado', { bold: true }),
                  makeDocxCell(fmtMoney(summary.totalContractual, period.moneda), { align: AlignmentType.RIGHT }),
                  makeDocxCell('% Financiero Acumulado', { bold: true }),
                  makeDocxCell(fmtPct(summary.pctFinancialAccumulated), { align: AlignmentType.RIGHT }),
                ],
              }),
              new TableRow({
                children: [
                  makeDocxCell('Acumulado Anterior', { bold: true }),
                  makeDocxCell(fmtMoney(summary.totalPrevious, period.moneda), { align: AlignmentType.RIGHT }),
                  makeDocxCell('% Físico Acumulado', { bold: true }),
                  makeDocxCell(fmtPct(summary.pctPhysicalAccumulated), { align: AlignmentType.RIGHT }),
                ],
              }),
              new TableRow({
                children: [
                  makeDocxCell('Subtotal Esta Valuación', { bold: true, bg: 'F1F5F9' }),
                  makeDocxCell(fmtMoney(summary.subtotalThisPeriod, period.moneda), { bold: true, bg: 'F1F5F9', align: AlignmentType.RIGHT }),
                  makeDocxCell('Amortización Anticipo', { bold: true }),
                  makeDocxCell(fmtMoney(summary.amortizacionAnticipoAmt, period.moneda), { align: AlignmentType.RIGHT }),
                ],
              }),
              new TableRow({
                children: [
                  makeDocxCell(`IVA (${period.ivaPct}%)`, { bold: true }),
                  makeDocxCell(fmtMoney(summary.ivaAmt, period.moneda), { align: AlignmentType.RIGHT }),
                  makeDocxCell(`Retenciones (${period.retencionFielCumplimientoPct}% + ${period.retencionLaboralPct}%)`, { bold: true }),
                  makeDocxCell(fmtMoney(summary.retencionFielCumplimientoAmt + summary.retencionLaboralAmt, period.moneda), { align: AlignmentType.RIGHT }),
                ],
              }),
              new TableRow({
                children: [
                  makeDocxCell('NETO A PAGAR', { bold: true, bg: 'E0F2FE' }),
                  makeDocxCell(fmtMoney(summary.netoAPagar, period.moneda), { bold: true, bg: 'E0F2FE', align: AlignmentType.RIGHT }),
                  makeDocxCell('Saldo por Ejecutar', { bold: true, bg: 'E0F2FE' }),
                  makeDocxCell(fmtMoney(summary.totalBalance, period.moneda), { bold: true, bg: 'E0F2FE', align: AlignmentType.RIGHT }),
                ],
              }),
            ],
          }),

          new Paragraph({
            spacing: { before: 180, after: 80 },
            children: [
              new TextRun({
                text: `2. PARTIDAS CON EJECUCIÓN (${activeRows.length} ACTIVAS / ACUMULADAS)`,
                bold: true,
                size: 21,
                color: '0F375F',
                font: 'Calibri',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: borderThin,
            rows: [
              new TableRow({
                children: [
                  makeDocxCell('Partida', { bold: true, bg: '1E293B', color: 'FFFFFF', size: 15 }),
                  makeDocxCell('Descripción', { bold: true, bg: '1E293B', color: 'FFFFFF', size: 15 }),
                  makeDocxCell('Und.', { bold: true, bg: '1E293B', color: 'FFFFFF', size: 15 }),
                  makeDocxCell('Esta Val.', { bold: true, bg: '1E293B', color: 'FFFFFF', align: AlignmentType.RIGHT, size: 15 }),
                  makeDocxCell('Acum.', { bold: true, bg: '1E293B', color: 'FFFFFF', align: AlignmentType.RIGHT, size: 15 }),
                  makeDocxCell('Monto Val.', { bold: true, bg: '1E293B', color: 'FFFFFF', align: AlignmentType.RIGHT, size: 15 }),
                ],
              }),
              ...(activeRows.length > 0
                ? activeRows.map((r) => {
                    const bg = r.isNewPartida ? 'FEF08A' : undefined;
                    const color = r.isNewPartida ? '713F12' : undefined;
                    return new TableRow({
                      children: [
                        makeDocxCell(r.isNewPartida ? `${r.item.codigo} [NUEVA]` : r.item.codigo, { bold: true, size: 15, bg, color }),
                        makeDocxCell(r.item.descripcion, { size: 14, bg, color }),
                        makeDocxCell(r.item.unidad, { align: AlignmentType.CENTER, size: 14, bg, color }),
                        makeDocxCell(fmtQty(r.qtyThisPeriod), { align: AlignmentType.RIGHT, size: 15, bg, color }),
                        makeDocxCell(fmtQty(r.qtyAccumulated), { align: AlignmentType.RIGHT, size: 15, bg, color }),
                        makeDocxCell(fmtMoney(r.amtThisPeriod, period.moneda), { bold: true, align: AlignmentType.RIGHT, size: 15, bg, color }),
                      ],
                    });
                  })
                : [
                    new TableRow({
                      children: [
                        makeDocxCell('—', { size: 15 }),
                        makeDocxCell('Sin cantidades cargadas en este período todavía.', { size: 15 }),
                        makeDocxCell('—', { size: 15 }),
                        makeDocxCell('0', { align: AlignmentType.RIGHT, size: 15 }),
                        makeDocxCell('0', { align: AlignmentType.RIGHT, size: 15 }),
                        makeDocxCell(fmtMoney(0, period.moneda), { align: AlignmentType.RIGHT, size: 15 }),
                      ],
                    }),
                  ]),
            ],
          }),

          new Paragraph({
            spacing: { before: 180, after: 80 },
            children: [
              new TextRun({
                text: '3. PRECONDICIONES, PERSONAL CLAVE Y EQUIPOS CRÍTICOS (EETT REV. 4)',
                bold: true,
                size: 21,
                color: '0F375F',
                font: 'Calibri',
              }),
            ],
          }),
          ...T2301_PRECONDICIONES_VALUACION.map(
            (p) =>
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({ text: `• ${p.titulo} (${p.referencia}): `, bold: true, size: 16, font: 'Calibri' }),
                  new TextRun({ text: p.detalle, size: 16, font: 'Calibri' }),
                ],
              })
          ),
          new Paragraph({
            spacing: { before: 120, after: 40 },
            children: [
              new TextRun({
                text: `Personal clave exigido (Secc. 7): ${EETT_PERSONAL_CLAVE.map((p) => `${p.cargo} (${p.clasificacion})`).join(' · ')}.`,
                size: 16,
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: `Equipos críticos SI-HO / END: ${EETT_EQUIPOS_SIHO.slice(0, 6).map((e) => e.item).join(' · ')}.`,
                size: 16,
                font: 'Calibri',
              }),
            ],
          }),

          new Paragraph({
            spacing: { before: 140, after: 60 },
            children: [
              new TextRun({
                text: '4. DISCREPANCIAS CONTRACTUALES DETECTADAS',
                bold: true,
                size: 21,
                color: '991B1B',
                font: 'Calibri',
              }),
            ],
          }),
          ...T2301_DISCREPANCIAS_CONTRACTUALES.map(
            (d) =>
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({ text: `[${d.severidad}] ${d.titulo} (${d.referencia}): `, bold: true, size: 15, color: '7F1D1D', font: 'Calibri' }),
                  new TextRun({ text: `${d.detalle} Acción: ${d.accionRecomendada}`, size: 15, font: 'Calibri' }),
                ],
              })
          ),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${period.codigoDocumento}_TK23-01_${period.fechaCorte}.docx`);
}
