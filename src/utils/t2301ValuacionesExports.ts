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
        : r.item.codigo;
      const hitoTxt =
        r.milestonePctThisPeriod !== null
          ? `Hitos: ${r.milestonePctThisPeriod}%`
          : '100% único';
      const sopTxt = `${r.checkedSoportes.filter((s) => r.eett.soportesExigidos.includes(s)).length}/${r.eett.soportesExigidos.length} sop.`;
      const warnTxt = r.missingAdditionalAuth ? ' · SIN AUT. ADIC.' : '';
      return [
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
// EXCEL EXPORT (.xlsx — 6 structured worksheets)
// =====================================================================
export async function exportValuacionT2301Excel(
  summary: ValuationPeriodSummary
): Promise<void> {
  const { period } = summary;
  const wb = new ExcelJS.Workbook();
  wb.creator = INSTITUTIONAL_META.empresa;
  wb.created = new Date();

  const headerFill = {
    type: 'pattern' as const,
    pattern: 'solid' as const,
    fgColor: { argb: 'FF0F375F' },
  };
  const subFill = {
    type: 'pattern' as const,
    pattern: 'solid' as const,
    fgColor: { argb: 'FFE2E8F0' },
  };
  const thinBorder = {
    top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  };

  // Sheet 1: Resumen Financiero
  const ws1 = wb.addWorksheet('Resumen Financiero');
  ws1.columns = [
    { width: 32 },
    { width: 22 },
    { width: 30 },
    { width: 22 },
  ];
  await addOfficialLogoToExcelWorksheet(wb, ws1, { tlCol: 0, tlRow: 0, heightPx: 42 });
  ws1.mergeCells('B1:D1');
  ws1.getCell('B1').value = `${INSTITUTIONAL_META.empresa} — VALUACIÓN N° ${String(period.numero).padStart(2, '0')} TK 23-01`;
  ws1.getCell('B1').font = { bold: true, size: 13, color: { argb: 'FF0F375F' } };
  ws1.mergeCells('B2:D2');
  ws1.getCell('B2').value = `Base Contractual: ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} · Sello Comisión: ${T2301_EETT_DOC_META.fechaSelloComision}`;
  ws1.getCell('B2').font = { size: 9, color: { argb: 'FF475569' } };

  ws1.addRow([]);
  ws1.addRow(['Concepto', 'Valor', 'Indicador / Control', 'Valor']);
  ws1.getRow(4).eachCell((c) => {
    c.fill = headerFill;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.border = thinBorder;
  });

  const kpiPairs: [string, string | number, string, string | number][] = [
    ['Código Valuación', period.codigoDocumento, 'Fecha de Corte', period.fechaCorte],
    ['Período Desde', period.periodoDesde, 'Período Hasta', period.periodoHasta],
    ['Estado', period.estado, 'Moneda', period.moneda],
    ['Monto Contratado', summary.totalContractual, '% Financiero Acumulado', `${summary.pctFinancialAccumulated.toFixed(2)}%`],
    ['Acumulado Anterior', summary.totalPrevious, '% Físico Acumulado', `${summary.pctPhysicalAccumulated.toFixed(2)}%`],
    ['Subtotal Esta Valuación', summary.subtotalThisPeriod, 'Partidas Activas', `${summary.partidasActivasPeriodo} / ${summary.totalPartidas}`],
    [`Amortización Anticipo (${period.amortizacionAnticipoPct}%)`, summary.amortizacionAnticipoAmt, 'Saldo por Ejecutar', summary.totalBalance],
    [`IVA (${period.ivaPct}%)`, summary.ivaAmt, 'Total Facturado con IVA', summary.totalFacturadoConIva],
    [`Retención Fiel Cumpl. (${period.retencionFielCumplimientoPct}%)`, summary.retencionFielCumplimientoAmt, 'Informe 2 días antes', period.informeEjecucionEntregado2Dias ? 'SÍ' : 'NO'],
    [`Retención Laboral (${period.retencionLaboralPct}%)`, summary.retencionLaboralAmt, 'Evaluación Actuación', period.evaluacionActuacionAdjunta ? 'SÍ' : 'NO'],
    ['NETO A PAGAR', summary.netoAPagar, 'Alertas Exceso sin Autorización', summary.exceedAlertsCount],
  ];
  kpiPairs.forEach((rowVals, idx) => {
    const r = ws1.addRow(rowVals);
    r.eachCell((c) => {
      c.border = thinBorder;
      if (idx === kpiPairs.length - 1) {
        c.fill = subFill;
        c.font = { bold: true };
      }
    });
    if (typeof rowVals[1] === 'number') r.getCell(2).numFmt = '#,##0.00';
    if (typeof rowVals[3] === 'number') r.getCell(4).numFmt = '#,##0.00';
  });

  // Chapter breakdown on Sheet 1
  ws1.addRow([]);
  const chHead = ws1.addRow(['Cap.', 'Capítulo', 'Contratado', 'Esta Valuación', 'Acumulado', '% Fin.', '% Fís.']);
  chHead.eachCell((c) => {
    c.fill = headerFill;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.border = thinBorder;
  });
  summary.chapters.forEach((ch) => {
    const r = ws1.addRow([
      ch.codigo,
      ch.titulo,
      ch.amtContractual,
      ch.amtThisPeriod,
      ch.amtAccumulated,
      ch.pctFinancial / 100,
      ch.pctPhysical / 100,
    ]);
    r.getCell(3).numFmt = '#,##0.00';
    r.getCell(4).numFmt = '#,##0.00';
    r.getCell(5).numFmt = '#,##0.00';
    r.getCell(6).numFmt = '0.00%';
    r.getCell(7).numFmt = '0.00%';
    r.eachCell((c) => {
      c.border = thinBorder;
    });
  });

  // Sheet 2: Detalle Valuación (109 partidas)
  const ws2 = wb.addWorksheet('Detalle Valuación');
  ws2.columns = [
    { width: 12 },
    { width: 13 },
    { width: 52 },
    { width: 10 },
    { width: 13 },
    { width: 15 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 11 },
    { width: 16 },
    { width: 16 },
    { width: 14 },
    { width: 28 },
  ];
  const h2 = ws2.addRow([
    'Partida',
    'Ref. PDF',
    'Descripción',
    'Und.',
    'Cant. Cont.',
    `P.U. (${period.moneda})`,
    'Cant. Ant.',
    'Esta Val.',
    'Acum.',
    'Saldo',
    '% Acum.',
    'Monto Esta Val.',
    'Monto Acum.',
    'Soportes',
    'Alerta / Autoriz. Adic.',
  ]);
  h2.eachCell((c) => {
    c.fill = headerFill;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.border = thinBorder;
  });
  summary.rows.forEach((r) => {
    const validSop = r.checkedSoportes.filter((s) => r.eett.soportesExigidos.includes(s)).length;
    const row = ws2.addRow([
      r.item.codigo,
      r.item.codigoTablaPdf ?? r.eett.codigoDocumentoAlcance,
      r.item.descripcion,
      r.item.unidad,
      r.qtyContractual,
      r.unitPrice,
      r.qtyPrevious,
      r.qtyThisPeriod,
      r.qtyAccumulated,
      r.qtyBalance,
      r.pctAccumulated / 100,
      r.amtThisPeriod,
      r.amtAccumulated,
      `${validSop}/${r.eett.soportesExigidos.length}`,
      r.missingAdditionalAuth
        ? 'EXCESO SIN AUTORIZACIÓN'
        : r.autorizacionAdicionalRef || (r.eett.alertaNota ? 'Ver Discrepancias' : 'OK'),
    ]);
    row.getCell(6).numFmt = '#,##0.00';
    row.getCell(11).numFmt = '0.00%';
    row.getCell(12).numFmt = '#,##0.00';
    row.getCell(13).numFmt = '#,##0.00';
    row.eachCell((c) => {
      c.border = thinBorder;
    });
  });

  // Sheet 3: Hitos de Pago Multi-Etapa
  const ws3 = wb.addWorksheet('Cronograma Hitos');
  ws3.columns = [{ width: 12 }, { width: 42 }, { width: 52 }, { width: 10 }, { width: 14 }];
  const h3 = ws3.addRow(['Partida', 'Descripción', 'Hito Contractual', '% Hito', 'Estado']);
  h3.eachCell((c) => {
    c.fill = headerFill;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.border = thinBorder;
  });
  summary.rows
    .filter((r) => r.eett.hitosPago.length > 1)
    .forEach((r) => {
      r.eett.hitosPago.forEach((h) => {
        const row = ws3.addRow([
          r.item.codigo,
          r.item.descripcion,
          h.label,
          h.pct / 100,
          r.checkedMilestones.includes(h.id) ? 'MARCADO' : 'PENDIENTE',
        ]);
        row.getCell(4).numFmt = '0%';
        row.eachCell((c) => {
          c.border = thinBorder;
        });
      });
    });

  // Sheet 4: Alcance y Soportes EETT
  const ws4 = wb.addWorksheet('Alcance y Soportes EETT');
  ws4.columns = [
    { width: 12 },
    { width: 22 },
    { width: 54 },
    { width: 34 },
    { width: 38 },
    { width: 42 },
  ];
  const h4 = ws4.addRow([
    'Partida',
    'Ref. Págs.',
    'Alcance Completo',
    'Medición',
    'Forma de Pago',
    'Soportes Exigidos / BOM',
  ]);
  h4.eachCell((c) => {
    c.fill = headerFill;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.border = thinBorder;
  });
  summary.rows.forEach((r) => {
    const sopBom = [
      ...r.eett.soportesExigidos.map((s) => `• ${s}`),
      ...(r.eett.bomAccesorios ? ['BOM:', ...r.eett.bomAccesorios.map((b) => `- ${b}`)] : []),
    ].join('\n');
    const row = ws4.addRow([
      r.item.codigo,
      r.eett.paginaAlcanceRef,
      r.eett.alcanceCompleto,
      r.eett.medicion,
      r.eett.formaPago,
      sopBom,
    ]);
    row.eachCell((c) => {
      c.alignment = { wrapText: true, vertical: 'top' };
      c.border = thinBorder;
    });
  });

  // Sheet 5: Discrepancias
  const ws5 = wb.addWorksheet('Discrepancias');
  ws5.columns = [{ width: 11 }, { width: 32 }, { width: 36 }, { width: 42 }, { width: 42 }];
  const h5 = ws5.addRow(['Severidad', 'Referencia', 'Hallazgo', 'Impacto en Valuación', 'Acción Recomendada']);
  h5.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.border = thinBorder;
  });
  T2301_DISCREPANCIAS_CONTRACTUALES.forEach((d) => {
    const row = ws5.addRow([d.severidad, d.referencia, d.titulo, d.impactoValuacion, d.accionRecomendada]);
    row.eachCell((c) => {
      c.alignment = { wrapText: true, vertical: 'top' };
      c.border = thinBorder;
    });
  });

  // Sheet 6: Base EETT 21 Secciones
  const ws6 = wb.addWorksheet('Base EETT 21 Secc');
  ws6.columns = [{ width: 11 }, { width: 36 }, { width: 58 }, { width: 44 }];
  const h6 = ws6.addRow(['Secc.', 'Título', 'Resumen Técnico', 'Impacto en Valuación']);
  h6.eachCell((c) => {
    c.fill = headerFill;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.border = thinBorder;
  });
  EETT_SECCIONES_RESUMEN.forEach((s) => {
    const row = ws6.addRow([s.num, s.titulo, s.resumen, s.impactoValuacion]);
    row.eachCell((c) => {
      c.alignment = { wrapText: true, vertical: 'top' };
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
                ? activeRows.map(
                    (r) =>
                      new TableRow({
                        children: [
                          makeDocxCell(r.item.codigo, { bold: true, size: 15 }),
                          makeDocxCell(r.item.descripcion, { size: 14 }),
                          makeDocxCell(r.item.unidad, { align: AlignmentType.CENTER, size: 14 }),
                          makeDocxCell(fmtQty(r.qtyThisPeriod), { align: AlignmentType.RIGHT, size: 15 }),
                          makeDocxCell(fmtQty(r.qtyAccumulated), { align: AlignmentType.RIGHT, size: 15 }),
                          makeDocxCell(fmtMoney(r.amtThisPeriod, period.moneda), { bold: true, align: AlignmentType.RIGHT, size: 15 }),
                        ],
                      })
                  )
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
