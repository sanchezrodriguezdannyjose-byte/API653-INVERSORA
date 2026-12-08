import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  addOfficialLogoToExcelWorksheet,
  drawOfficialLogoInPdf,
  getOfficialLogoBase64,
} from './officialLogoAsset';
import {
  PROCURA_CORPORATE_META,
  ProcuraBreakdownRow,
  ProcuraCatalogConfig,
  ProcuraCategory,
  ProcuraDepartment,
  ProcuraMasterItem,
  ProcuraPriority,
  ProcuraProcessStatus,
  ProcuraPurchaseOrderDoc,
  ProcuraPurchaseOrderLine,
  ProcuraRequisitionDoc,
  ProcuraRequisitionLine,
  ProcuraSupplierRecord,
  PurchaseOrderStatus,
  buildDefaultCatalogs,
  computeMasterBestTotalUsd,
  computeMasterBreakdowns,
  computeProcuraMasterKpis,
  computePurchaseOrderTotals,
  computeRequisitionLineBestUnitUsd,
  computeRequisitionTotals,
  computeResponseDays,
  recalculateMasterItem,
} from './procuraMasterStorage';

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:image\/\w+;base64,/, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function triggerFileBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function fmtUsd(val: number): string {
  return `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtVes(val: number): string {
  return `Bs. ${Number(val || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtPct(val: number): string {
  return `${Number(val || 0).toFixed(1)}%`;
}

function fmtDateDdMmYyyy(val: string): string {
  const trimmed = (val || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return trimmed || '—';
}

const NAVY_RGB: [number, number, number] = [27, 54, 93];
const SLATE_NAVY_RGB: [number, number, number] = [43, 76, 126];
const BORDER_RGB: [number, number, number] = [203, 213, 225];
const LABEL_BG_RGB: [number, number, number] = [241, 245, 249];
const SUBTLE_BG_RGB: [number, number, number] = [248, 250, 252];
const WIN_GREEN_BG_RGB: [number, number, number] = [220, 252, 231];
const WIN_GREEN_TEXT_RGB: [number, number, number] = [22, 101, 52];
const TEXT_DARK_RGB: [number, number, number] = [15, 23, 42];
const CRIMSON_RGB: [number, number, number] = [185, 28, 28];
const ACCENT_BLUE_RGB: [number, number, number] = [3, 105, 161];

/* ============================================================================
 * 1. PDF EXPORTS (LETTER / OFICIO CLEAN CORPORATE LAYOUTS)
 * ============================================================================ */

export function exportProcuraMasterPdf(
  items: ProcuraMasterItem[],
  paperFormat: 'letter' | 'legal' = 'letter',
  catalogs?: Partial<ProcuraCatalogConfig>
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: paperFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const kpis = computeProcuraMasterKpis(items);
  const breakdowns = computeMasterBreakdowns(items, catalogs);

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(10, 8, pageW - 20, 22, 'F');
  drawOfficialLogoInPdf(doc, 12, 10, 34, 18, true);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('CONTROL MAESTRO E INDICADORES DE PROCURA Y LOGÍSTICA (KPIs)', 50, 15.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `${PROCURA_CORPORATE_META.empresa}  |  RIF: ${PROCURA_CORPORATE_META.rif}  |  Contrato: ${PROCURA_CORPORATE_META.contrato}`,
    50,
    20.5
  );
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Proyecto: ${PROCURA_CORPORATE_META.proyecto} · ${PROCURA_CORPORATE_META.ubicacion}`,
    50,
    25.5
  );

  // KPI Strip
  const kpiBoxes = [
    { label: 'Total Ítems Solicitados', val: String(kpis.totalItems) },
    { label: 'Requisiciones Únicas', val: String(kpis.uniqueRequisitions) },
    { label: 'En Gestión Cotiz./Análisis', val: String(kpis.inManagementCount) },
    { label: 'Con Respuesta / Entregados', val: String(kpis.respondedOrDeliveredCount) },
    { label: 'Tiempo Resp. Promedio', val: `${kpis.avgResponseDays.toFixed(2)} días` },
    { label: 'Monto Total Estimado', val: fmtUsd(kpis.totalEstimatedUsd) },
  ];

  const stripY = 33;
  const boxW = (pageW - 20 - 10) / 6;
  kpiBoxes.forEach((box, idx) => {
    const x = 10 + idx * (boxW + 2);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, stripY, boxW, 13, 1.5, 1.5, 'FD');
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(box.label.toUpperCase(), x + 2.5, stripY + 4.8);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    doc.text(box.val, x + 2.5, stripY + 10.5);
  });

  autoTable(doc, {
    startY: 49,
    margin: { left: 10, right: 10, bottom: 14 },
    rowPageBreak: 'avoid',
    head: [[
      'Ítem',
      'N° Req.',
      'Departamento',
      'Categoría',
      'Descripción Técnica y Equivalencias',
      'Prioridad',
      'F. Solicitud',
      'F. Respuesta',
      'Días',
      'Cant.',
      'Und.',
      'Cotiz. 1',
      'Cotiz. 2',
      'Cotiz. 3',
      'Total Est. ($)',
      'Estatus',
      'Proveedor Sel.',
    ]],
    body: items.map((it) => {
      const days = computeResponseDays(it.requestDateYmd, it.responseDateYmd);
      return [
        it.itemNumber,
        it.requisitionNumber,
        it.department,
        it.category,
        it.description,
        it.priority,
        it.requestDateYmd,
        it.responseDateYmd || '—',
        days !== null ? days : '—',
        it.quantity,
        it.unit,
        it.quote1Usd > 0 ? fmtUsd(it.quote1Usd) : '—',
        it.quote2Usd > 0 ? fmtUsd(it.quote2Usd) : '—',
        it.quote3Usd > 0 ? fmtUsd(it.quote3Usd) : '—',
        fmtUsd(it.totalEstimatedUsd),
        it.status,
        it.selectedSupplier || 'Por Adjudicar',
      ];
    }),
    styles: { fontSize: 6.2, cellPadding: 1.4, textColor: [15, 23, 42], overflow: 'linebreak' },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold', fontSize: 6.4 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { cellWidth: 16 },
      2: { cellWidth: 19 },
      3: { cellWidth: 18 },
      4: { cellWidth: 44 },
      5: { cellWidth: 16 },
      6: { cellWidth: 15, halign: 'center' },
      7: { cellWidth: 15, halign: 'center' },
      8: { cellWidth: 8, halign: 'center' },
      9: { cellWidth: 9, halign: 'right' },
      10: { cellWidth: 9, halign: 'center' },
      11: { cellWidth: 13, halign: 'right' },
      12: { cellWidth: 13, halign: 'right' },
      13: { cellWidth: 13, halign: 'right' },
      14: { cellWidth: 15, halign: 'right', fontStyle: 'bold' },
      15: { cellWidth: 18 },
      16: { cellWidth: 20 },
    },
    didDrawPage: (data) => {
      const h = doc.internal.pageSize.getHeight();
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `${PROCURA_CORPORATE_META.empresa} · Control_Indicadores_Procura_Master_2026 · Pág. ${data.pageNumber}`,
        10,
        h - 6
      );
    },
  });

  // Dedicated Breakdown Summary Page (4 Sub-tables with counts, % and USD)
  doc.addPage();
  const pageH = doc.internal.pageSize.getHeight();
  doc.setFillColor(15, 23, 42);
  doc.rect(10, 8, pageW - 20, 14, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('RESUMEN EJECUTIVO DE DESGLOSES E INDICADORES KPIs (CANTIDADES, % Y MONTOS)', 14, 16.8);

  const halfW = (pageW - 26) / 2;
  const drawBreakdownTable = (
    title: string,
    rows: ProcuraBreakdownRow[],
    startX: number,
    startY: number,
    tableW: number
  ): number => {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(title, startX, startY);

    autoTable(doc, {
      startY: startY + 2,
      margin: { left: startX, right: pageW - startX - tableW, bottom: 14 },
      tableWidth: tableW,
      rowPageBreak: 'avoid',
      head: [['Clasificación', 'Ítems', '%', 'Monto Est. (USD)']],
      body: rows.map((r) => [r.label, r.count, fmtPct(r.pct), fmtUsd(r.totalUsd)]),
      styles: { fontSize: 6.8, cellPadding: 1.4, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold', fontSize: 6.8 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: tableW * 0.5 },
        1: { halign: 'right', cellWidth: tableW * 0.14, fontStyle: 'bold' },
        2: { halign: 'right', cellWidth: tableW * 0.14 },
        3: { halign: 'right', cellWidth: tableW * 0.22, fontStyle: 'bold' },
      },
    });
    return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 35;
  };

  const statusEndY = drawBreakdownTable(
    '1) RESUMEN POR ETAPA / ESTATUS DEL PROCESO',
    breakdowns.byStatus,
    10,
    28,
    halfW
  );
  const deptEndY = drawBreakdownTable(
    '2) RESUMEN POR DEPARTAMENTO SOLICITANTE',
    breakdowns.byDepartment,
    16 + halfW,
    28,
    halfW
  );
  drawBreakdownTable(
    '3) RESUMEN POR NIVEL DE PRIORIDAD',
    breakdowns.byPriority,
    16 + halfW,
    deptEndY + 7,
    halfW
  );
  drawBreakdownTable(
    '4) RESUMEN POR CATEGORÍA TÉCNICA / RUBRO',
    breakdowns.byCategory,
    10,
    Math.max(statusEndY + 7, 100),
    halfW
  );

  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${PROCURA_CORPORATE_META.empresa} · Control_Indicadores_Procura_Master_2026 · Resumen KPIs`,
    10,
    pageH - 6
  );

  doc.save(`Control_Indicadores_Procura_Master_2026_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportProcuraRequisitionPdf(
  req: ProcuraRequisitionDoc,
  paperFormat: 'letter' | 'legal' = 'letter'
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: paperFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 8;
  const usableW = pageW - marginX * 2;
  const totals = computeRequisitionTotals(req);

  // 1. 3-Column Framed Corporate Header Box
  const hdrY = 8;
  const hdrH = 18;
  const logoColW = usableW * 0.115;
  const rightColW = usableW * 0.16;
  const centerColW = usableW - logoColW - rightColW;
  const topBandH = 11;
  const botBandH = hdrH - topBandH;

  doc.setDrawColor(...BORDER_RGB);
  doc.setLineWidth(0.25);

  // Left logo cell
  doc.setFillColor(255, 255, 255);
  doc.rect(marginX, hdrY, logoColW, hdrH, 'FD');
  drawOfficialLogoInPdf(doc, marginX + 2.2, hdrY + 1.5, logoColW - 4.4, hdrH - 3, false);

  // Center top navy band
  const centerX = marginX + logoColW;
  doc.setFillColor(...NAVY_RGB);
  doc.rect(centerX, hdrY, centerColW, topBandH, 'FD');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('SOLICITUD DE REQUERIMIENTOS Y ANÁLISIS DE PROCURA', centerX + centerColW / 2, hdrY + 6.8, {
    align: 'center',
  });

  // Center bottom white sub-band
  doc.setFillColor(255, 255, 255);
  doc.rect(centerX, hdrY + topBandH, centerColW, botBandH, 'FD');
  doc.setTextColor(...TEXT_DARK_RGB);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(
    `${PROCURA_CORPORATE_META.empresa}  |  RIF: ${PROCURA_CORPORATE_META.rif}  |  ${PROCURA_CORPORATE_META.departamento}`,
    centerX + centerColW / 2,
    hdrY + topBandH + 4.7,
    { align: 'center' }
  );

  // Right top navy band
  const rightX = centerX + centerColW;
  doc.setFillColor(...NAVY_RGB);
  doc.rect(rightX, hdrY, rightColW, topBandH, 'FD');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('N° DE REQUISICIÓN', rightX + rightColW / 2, hdrY + 6.6, { align: 'center' });

  // Right bottom white band
  doc.setFillColor(255, 255, 255);
  doc.rect(rightX, hdrY + topBandH, rightColW, botBandH, 'FD');
  doc.setTextColor(...NAVY_RGB);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(req.code, rightX + rightColW / 2, hdrY + topBandH + 4.8, { align: 'center' });

  // 2. 3-Row Structured Metadata Grid
  const metaY = hdrY + hdrH + 2;
  autoTable(doc, {
    startY: metaY,
    margin: { left: marginX, right: marginX },
    tableWidth: usableW,
    theme: 'grid',
    styles: {
      fontSize: 6.6,
      cellPadding: { top: 1.3, bottom: 1.3, left: 2, right: 2 },
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
      textColor: TEXT_DARK_RGB,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: usableW * 0.115, fillColor: LABEL_BG_RGB, fontStyle: 'bold' },
      1: { cellWidth: usableW * 0.305, fillColor: [255, 255, 255] },
      2: { cellWidth: usableW * 0.12, fillColor: LABEL_BG_RGB, fontStyle: 'bold' },
      3: { cellWidth: usableW * 0.155, fillColor: [255, 255, 255] },
      4: { cellWidth: usableW * 0.145, fillColor: LABEL_BG_RGB, fontStyle: 'bold' },
      5: { cellWidth: usableW * 0.16, fillColor: [255, 255, 255], halign: 'center' },
    },
    body: [
      [
        'PROYECTO / OBRA:',
        { content: PROCURA_CORPORATE_META.proyecto, colSpan: 3, styles: { fontStyle: 'normal' } },
        'N° CONTRATO / PEDIDO:',
        { content: PROCURA_CORPORATE_META.contrato, styles: { fontStyle: 'bold', halign: 'center' } },
      ],
      [
        'UBICACIÓN / FRENTE:',
        PROCURA_CORPORATE_META.ubicacion,
        'FECHA EMISIÓN:',
        { content: fmtDateDdMmYyyy(req.issueDateYmd), styles: { halign: 'center' } },
        'SEMANA DE EJECUCIÓN:',
        req.executionWeek,
      ],
      [
        'ÁREA SOLICITANTE:',
        req.requestingArea,
        'PRIORIDAD:',
        { content: req.priority, styles: { halign: 'center', fontStyle: 'bold' } },
        'MONEDA / TASA REF.:',
        req.currency,
      ],
    ],
  });

  const afterMetaY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? metaY + 18;

  // 3. 2-Tier Grouped Header Table (16 Columns)
  const lineMeta = req.lines.map((l) => {
    const best = computeRequisitionLineBestUnitUsd(l);
    const rowTotal = l.status === 'Cancelado' ? 0 : Math.round(best * l.quantity * 100) / 100;
    return { line: l, best, rowTotal };
  });

  autoTable(doc, {
    startY: afterMetaY + 2,
    margin: { left: marginX, right: marginX, bottom: 10 },
    tableWidth: usableW,
    theme: 'grid',
    rowPageBreak: 'avoid',
    head: [
      [
        {
          content: 'DATOS DEL REQUERIMIENTO TÉCNICO',
          colSpan: 6,
          styles: { fillColor: NAVY_RGB, textColor: 255, halign: 'center', fontStyle: 'bold', fontSize: 6.5 },
        },
        {
          content: 'COTIZACIÓN 1',
          colSpan: 2,
          styles: { fillColor: SLATE_NAVY_RGB, textColor: 255, halign: 'center', fontStyle: 'bold', fontSize: 6.5 },
        },
        {
          content: 'COTIZACIÓN 2',
          colSpan: 2,
          styles: { fillColor: SLATE_NAVY_RGB, textColor: 255, halign: 'center', fontStyle: 'bold', fontSize: 6.5 },
        },
        {
          content: 'COTIZACIÓN 3',
          colSpan: 2,
          styles: { fillColor: SLATE_NAVY_RGB, textColor: 255, halign: 'center', fontStyle: 'bold', fontSize: 6.5 },
        },
        {
          content: 'ADJUDICACIÓN Y CONTROL DE PROCURA',
          colSpan: 4,
          styles: { fillColor: NAVY_RGB, textColor: 255, halign: 'center', fontStyle: 'bold', fontSize: 6.5 },
        },
      ],
      [
        'Ítem',
        'N° de Requisición',
        'Descripción Técnica y Equivalencias',
        'Categoría',
        'Cant.',
        'Und.',
        'Proveedor Cotiz. 1',
        'Cotiz. 1 (Unit. $)',
        'Proveedor Cotiz. 2',
        'Cotiz. 2 (Unit. $)',
        'Proveedor Cotiz. 3',
        'Cotiz. 3 (Unit. $)',
        'Mejor Precio Unit. ($)',
        'Total Estimado ($)',
        'Proveedor Adjudicado',
        'Estatus',
      ],
    ],
    body: lineMeta.map(({ line: l, best, rowTotal }) => [
      l.itemNumber,
      l.requisitionRef,
      l.description,
      l.category,
      l.quantity,
      l.unit,
      l.supplier1 || '',
      l.quote1UnitUsd > 0 ? fmtUsd(l.quote1UnitUsd) : '',
      l.supplier2 || '',
      l.quote2UnitUsd > 0 ? fmtUsd(l.quote2UnitUsd) : '',
      l.supplier3 || '',
      l.quote3UnitUsd > 0 ? fmtUsd(l.quote3UnitUsd) : '',
      best > 0 ? fmtUsd(best) : l.status === 'Adjudicado' || l.status === 'Cotizado' ? '$0.00' : '',
      rowTotal > 0 ? fmtUsd(rowTotal) : l.status === 'Adjudicado' || l.status === 'Cotizado' ? '$0.00' : '',
      l.awardedSupplier || 'Por Definir',
      l.status,
    ]),
    styles: {
      fontSize: 6,
      cellPadding: { top: 1.2, bottom: 1.2, left: 1.3, right: 1.3 },
      textColor: TEXT_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.18,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: NAVY_RGB,
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 6,
      halign: 'center',
      valign: 'middle',
    },
    alternateRowStyles: { fillColor: SUBTLE_BG_RGB },
    columnStyles: {
      0: { halign: 'center', cellWidth: usableW * 0.028 },
      1: { halign: 'center', cellWidth: usableW * 0.056 },
      2: { cellWidth: usableW * 0.186 },
      3: { halign: 'center', cellWidth: usableW * 0.058 },
      4: { halign: 'center', cellWidth: usableW * 0.032 },
      5: { halign: 'center', cellWidth: usableW * 0.034 },
      6: { cellWidth: usableW * 0.078 },
      7: { halign: 'right', cellWidth: usableW * 0.048 },
      8: { cellWidth: usableW * 0.078 },
      9: { halign: 'right', cellWidth: usableW * 0.048 },
      10: { cellWidth: usableW * 0.068 },
      11: { halign: 'right', cellWidth: usableW * 0.048 },
      12: { halign: 'right', cellWidth: usableW * 0.052, fontStyle: 'bold' },
      13: { halign: 'right', cellWidth: usableW * 0.054, fontStyle: 'bold' },
      14: { cellWidth: usableW * 0.076, fontStyle: 'bold' },
      15: { halign: 'center', cellWidth: usableW * 0.056 },
    },
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const meta = lineMeta[data.row.index];
      if (!meta || meta.best <= 0) return;
      const qVal =
        data.column.index === 7
          ? meta.line.quote1UnitUsd
          : data.column.index === 9
          ? meta.line.quote2UnitUsd
          : data.column.index === 11
          ? meta.line.quote3UnitUsd
          : 0;
      if (qVal > 0 && Math.abs(qVal - meta.best) < 0.005) {
        data.cell.styles.fillColor = WIN_GREEN_BG_RGB;
        data.cell.styles.textColor = WIN_GREEN_TEXT_RGB;
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  // 4. Summary + Financial Totals + Observations + 4-Signature Block
  let finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 145;
  if (finalY + 62 > pageH - 8) {
    doc.addPage();
    finalY = 12;
  } else {
    finalY += 1.5;
  }

  const cancelTxt = totals.cancelledCount > 0 ? `   |   Cancelados: ${totals.cancelledCount}` : '';
  autoTable(doc, {
    startY: finalY,
    margin: { left: marginX, right: marginX },
    tableWidth: usableW,
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 6.8,
      cellPadding: { top: 1.4, bottom: 1.4, left: 2.2, right: 2.2 },
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
      textColor: TEXT_DARK_RGB,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: usableW * 0.71, fillColor: [255, 255, 255], fontStyle: 'bold' },
      1: { cellWidth: usableW * 0.18, fillColor: LABEL_BG_RGB, fontStyle: 'bold', halign: 'right' },
      2: { cellWidth: usableW * 0.11, fillColor: [255, 255, 255], fontStyle: 'bold', halign: 'right' },
    },
    body: [
      [
        `Total Ítems Requeridos: ${totals.totalItems}`,
        'SUBTOTAL ESTIMADO (USD)',
        fmtUsd(totals.subtotalUsd),
      ],
      [
        `Ítems Cotizados / Adjudicados: ${totals.quotedOrAwardedCount}`,
        'IVA (16%) — SI APLICA',
        fmtUsd(totals.ivaUsd),
      ],
      [
        `Ítems Pendientes por Cotizar: ${totals.pendingCount}${cancelTxt}`,
        {
          content: 'TOTAL GENERAL ESTIMADO (USD)',
          styles: { fillColor: NAVY_RGB, textColor: 255, fontStyle: 'bold' },
        },
        {
          content: fmtUsd(totals.totalUsd),
          styles: { fillColor: NAVY_RGB, textColor: 255, fontStyle: 'bold', fontSize: 7.4 },
        },
      ],
    ],
  });

  const afterTotY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? finalY + 18;

  // Observations Block
  autoTable(doc, {
    startY: afterTotY + 2,
    margin: { left: marginX, right: marginX },
    tableWidth: usableW,
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 6.4,
      cellPadding: { top: 1.5, bottom: 1.5, left: 2.2, right: 2.2 },
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
      textColor: TEXT_DARK_RGB,
    },
    body: [
      [
        {
          content: 'OBSERVACIONES TÉCNICAS Y CONDICIONES DE COMPRA',
          styles: { fillColor: NAVY_RGB, textColor: 255, fontStyle: 'bold', fontSize: 6.8 },
        },
      ],
      [
        {
          content: req.technicalNotes || '—',
          styles: { fillColor: [255, 255, 255] },
        },
      ],
    ],
  });

  const afterObsY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? afterTotY + 18;

  // 4-Column Signature Table
  const sigColW = usableW / 4;
  autoTable(doc, {
    startY: afterObsY + 2,
    margin: { left: marginX, right: marginX },
    tableWidth: usableW,
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 6.6,
      cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 },
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
      textColor: TEXT_DARK_RGB,
      halign: 'center',
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: sigColW },
      1: { cellWidth: sigColW },
      2: { cellWidth: sigColW },
      3: { cellWidth: sigColW },
    },
    body: [
      [
        { content: 'SOLICITADO POR:', styles: { fillColor: LABEL_BG_RGB, fontStyle: 'bold' } },
        { content: 'ELABORADO / REVISADO POR:', styles: { fillColor: LABEL_BG_RGB, fontStyle: 'bold' } },
        { content: 'VERIFICADO POR ING. RESIDENTE:', styles: { fillColor: LABEL_BG_RGB, fontStyle: 'bold' } },
        { content: 'APROBADO POR:', styles: { fillColor: LABEL_BG_RGB, fontStyle: 'bold' } },
      ],
      [
        { content: '', styles: { minCellHeight: 9.5, fillColor: [255, 255, 255] } },
        { content: '', styles: { minCellHeight: 9.5, fillColor: [255, 255, 255] } },
        { content: '', styles: { minCellHeight: 9.5, fillColor: [255, 255, 255] } },
        { content: '', styles: { minCellHeight: 9.5, fillColor: [255, 255, 255] } },
      ],
      [
        { content: req.signatories.solicitadoNombre, styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } },
        { content: req.signatories.elaboradoNombre, styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } },
        { content: req.signatories.verificadoNombre, styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } },
        { content: req.signatories.aprobadoNombre, styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } },
      ],
      [
        {
          content: `Cargo / Dpto.: ${req.signatories.solicitadoCargo}  |  Fecha: ____/____/2026`,
          styles: { fontSize: 6, textColor: [71, 85, 105], fillColor: [255, 255, 255] },
        },
        {
          content: `Cargo / Dpto.: ${req.signatories.elaboradoCargo}  |  Fecha: ____/____/2026`,
          styles: { fontSize: 6, textColor: [71, 85, 105], fillColor: [255, 255, 255] },
        },
        {
          content: `Cargo / ${req.signatories.verificadoCargo}  |  Fecha: ____/____/2026`,
          styles: { fontSize: 6, textColor: [71, 85, 105], fillColor: [255, 255, 255] },
        },
        {
          content: `Cargo / ${req.signatories.aprobadoCargo}  |  Fecha: ____/____/2026`,
          styles: { fontSize: 6, textColor: [71, 85, 105], fillColor: [255, 255, 255] },
        },
      ],
    ],
  });

  doc.save(`Requisicion_${req.code}.pdf`);
}

export function exportProcuraPurchaseOrderPdf(
  oc: ProcuraPurchaseOrderDoc,
  paperFormat: 'letter' | 'legal' = 'letter'
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const usableW = pageW - marginX * 2;
  const totals = computePurchaseOrderTotals(oc);
  const hasBcv = oc.bcvRateVes > 0;

  // 1. 3-Column Framed Corporate Header Box
  const hdrY = 10;
  const hdrH = 19;
  const logoColW = 34;
  const rightColW = 38;
  const centerColW = usableW - logoColW - rightColW;
  const topBandH = 10;
  const botBandH = hdrH - topBandH;

  doc.setDrawColor(...BORDER_RGB);
  doc.setLineWidth(0.25);

  // Left logo cell
  doc.setFillColor(255, 255, 255);
  doc.rect(marginX, hdrY, logoColW, hdrH, 'FD');
  drawOfficialLogoInPdf(doc, marginX + 2, hdrY + 1.5, logoColW - 4, hdrH - 3, false);

  // Center top navy band
  const centerX = marginX + logoColW;
  doc.setFillColor(...NAVY_RGB);
  doc.rect(centerX, hdrY, centerColW, topBandH, 'FD');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('ORDEN DE COMPRA / SERVICIO', centerX + centerColW / 2, hdrY + 6.4, { align: 'center' });

  // Center bottom white sub-band
  doc.setFillColor(255, 255, 255);
  doc.rect(centerX, hdrY + topBandH, centerColW, botBandH, 'FD');
  doc.setTextColor(...TEXT_DARK_RGB);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(
    `${PROCURA_CORPORATE_META.empresa}  |  RIF: ${PROCURA_CORPORATE_META.rif}`,
    centerX + centerColW / 2,
    hdrY + topBandH + 3.8,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(
    'Dirección Fiscal: Guatire, Edo. Miranda, Venezuela  |  Dpto. de Procura y Logística',
    centerX + centerColW / 2,
    hdrY + topBandH + 7.2,
    { align: 'center' }
  );

  // Right top navy band
  const rightX = centerX + centerColW;
  doc.setFillColor(...NAVY_RGB);
  doc.rect(rightX, hdrY, rightColW, topBandH, 'FD');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('N° ORDEN DE COMPRA', rightX + rightColW / 2, hdrY + 6.2, { align: 'center' });

  // Right bottom white band with crimson OC code
  doc.setFillColor(255, 255, 255);
  doc.rect(rightX, hdrY + topBandH, rightColW, botBandH, 'FD');
  doc.setTextColor(...CRIMSON_RGB);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(oc.ocNumber, rightX + rightColW / 2, hdrY + topBandH + 5.8, { align: 'center' });

  // 2. 2-Column Formal Metadata Grid
  const metaY = hdrY + hdrH + 3;
  autoTable(doc, {
    startY: metaY,
    margin: { left: marginX, right: marginX },
    tableWidth: usableW,
    theme: 'grid',
    styles: {
      fontSize: 6.7,
      cellPadding: { top: 1.3, bottom: 1.3, left: 2, right: 2 },
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
      textColor: TEXT_DARK_RGB,
      valign: 'middle',
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: usableW * 0.16, fillColor: LABEL_BG_RGB, fontStyle: 'bold' },
      1: { cellWidth: usableW * 0.335, fillColor: [255, 255, 255] },
      2: {
        cellWidth: usableW * 0.015,
        fillColor: [255, 255, 255],
        lineWidth: 0,
      },
      3: { cellWidth: usableW * 0.165, fillColor: LABEL_BG_RGB, fontStyle: 'bold' },
      4: { cellWidth: usableW * 0.325, fillColor: [255, 255, 255], halign: 'center' },
    },
    body: [
      [
        {
          content: 'DATOS DEL PROVEEDOR ADJUDICADO',
          colSpan: 2,
          styles: { fillColor: NAVY_RGB, textColor: 255, fontStyle: 'bold', halign: 'left' },
        },
        { content: '', styles: { fillColor: [255, 255, 255], lineWidth: 0 } },
        {
          content: 'CONTROL DE EMISIÓN, DATOS BANCARIOS Y MONEDA',
          colSpan: 2,
          styles: { fillColor: NAVY_RGB, textColor: 255, fontStyle: 'bold', halign: 'left' },
        },
      ],
      [
        'Razón Social:',
        { content: oc.supplierName, styles: { fontStyle: 'bold' } },
        { content: '', styles: { lineWidth: 0 } },
        'Fecha de Emisión:',
        fmtDateDdMmYyyy(oc.issueDateYmd),
      ],
      [
        'RIF / ID Fiscal:',
        oc.supplierRif,
        { content: '', styles: { lineWidth: 0 } },
        'Cuenta a Transferir:',
        { content: oc.bankAccountToTransfer, styles: { fontStyle: 'bold', halign: 'center' } },
      ],
      [
        'Dirección Fiscal:',
        oc.supplierFiscalAddress,
        { content: '', styles: { lineWidth: 0 } },
        'Titular / Pago Móvil:',
        oc.bankHolderOrMobilePay || '—',
      ],
      [
        'Persona Contacto:',
        oc.supplierContact,
        { content: '', styles: { lineWidth: 0 } },
        'N° Cotización Prov.:',
        {
          content: oc.supplierQuoteRef || '—',
          styles: { textColor: ACCENT_BLUE_RGB, fontStyle: 'bold', halign: 'center' },
        },
      ],
      [
        'Teléfono / Email:',
        oc.supplierPhoneEmail,
        { content: '', styles: { lineWidth: 0 } },
        'Moneda / Tasa Ref.:',
        `${oc.currency}   |   Tasa Ref.: ${
          hasBcv
            ? `${oc.bcvRateVes.toFixed(2)} Bs/$ (BCV ${fmtDateDdMmYyyy(oc.bcvRateDateYmd || oc.issueDateYmd)})`
            : '—'
        }`,
      ],
      [
        'Condición de Pago:',
        oc.paymentCondition,
        { content: '', styles: { lineWidth: 0 } },
        'Estatus de la Orden:',
        {
          content: oc.status,
          styles: { textColor: ACCENT_BLUE_RGB, fontStyle: 'bold', halign: 'center' },
        },
      ],
      [
        'Lugar de Entrega:',
        { content: oc.deliveryAddress, colSpan: 4, styles: { halign: 'left' } },
      ],
      [
        'Recibe por la Empresa :',
        oc.companyReceiver,
        { content: '', styles: { lineWidth: 0 } },
        'Plazo de Entrega:',
        { content: oc.deliveryDeadline, styles: { fontStyle: 'bold', halign: 'center' } },
      ],
    ],
  });

  const afterMetaY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 85;

  // 3. 9-Column Line Items Table (padded to min 10 numbered rows when shorter)
  const itemRows: Array<Array<string | number>> = oc.lines.map((l) => {
    const gross = l.quantity * l.unitPriceUsd;
    const net = gross * (1 - Math.min(100, Math.max(0, l.discountPct)) / 100);
    return [
      l.itemNumber,
      l.partNumber || '—',
      l.description,
      l.equipmentApplication,
      l.quantity,
      l.unit,
      fmtUsd(l.unitPriceUsd),
      `${l.discountPct.toFixed(1)}%`,
      fmtUsd(net),
    ];
  });

  const minRows = 10;
  for (let i = itemRows.length; i < minRows; i += 1) {
    itemRows.push([i + 1, '', '', '', '', '', '', '', '']);
  }

  autoTable(doc, {
    startY: afterMetaY + 3,
    margin: { left: marginX, right: marginX, bottom: 14 },
    tableWidth: usableW,
    theme: 'grid',
    rowPageBreak: 'avoid',
    head: [
      [
        'Ítem',
        'N° de Parte',
        'Descripción Técnica y Especificaciones',
        'Equipo / Aplicación',
        'Cant.',
        'Unidad',
        'Precio Unit. ($)',
        'Desc. (%)',
        'Subtotal Neto ($)',
      ],
    ],
    body: itemRows,
    styles: {
      fontSize: 6.8,
      cellPadding: { top: 1.5, bottom: 1.5, left: 1.6, right: 1.6 },
      textColor: TEXT_DARK_RGB,
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: NAVY_RGB,
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 6.9,
      halign: 'center',
      valign: 'middle',
    },
    alternateRowStyles: { fillColor: SUBTLE_BG_RGB },
    columnStyles: {
      0: { halign: 'center', cellWidth: usableW * 0.045 },
      1: { halign: 'center', cellWidth: usableW * 0.105, fontStyle: 'bold' },
      2: { cellWidth: usableW * 0.335 },
      3: { halign: 'center', cellWidth: usableW * 0.145 },
      4: { halign: 'center', cellWidth: usableW * 0.055 },
      5: { halign: 'center', cellWidth: usableW * 0.065 },
      6: { halign: 'right', cellWidth: usableW * 0.085 },
      7: { halign: 'center', cellWidth: usableW * 0.065 },
      8: { halign: 'right', cellWidth: usableW * 0.1, fontStyle: 'bold' },
    },
  });

  // 4. Bottom Split Block (Clauses Left ~61% + Totals Right ~37%)
  let finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 175;
  if (finalY + 46 > pageH - 12) {
    doc.addPage();
    finalY = 14;
  } else {
    finalY += 2.5;
  }

  const clausesBody = `1. FACTURACIÓN Y PAGO: ${oc.billingClause}\n2. GARANTÍA Y CALIDAD: ${oc.warrantyClause}`;
  const equivVesDisplay = hasBcv ? fmtVes(totals.equivalentVes) : 'Bs. 0.00';

  autoTable(doc, {
    startY: finalY,
    margin: { left: marginX, right: marginX, bottom: 12 },
    tableWidth: usableW,
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 6.7,
      cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 },
      lineColor: BORDER_RGB,
      lineWidth: 0.2,
      textColor: TEXT_DARK_RGB,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: usableW * 0.61 },
      1: { cellWidth: usableW * 0.02, fillColor: [255, 255, 255], lineWidth: 0 },
      2: { cellWidth: usableW * 0.23, halign: 'right', fillColor: [255, 255, 255] },
      3: { cellWidth: usableW * 0.14, halign: 'right', fillColor: [255, 255, 255], fontStyle: 'bold' },
    },
    body: [
      [
        {
          content: 'CLÁUSULAS Y CONDICIONES GENERALES DE LA ORDEN DE COMPRA',
          styles: { fillColor: NAVY_RGB, textColor: 255, fontStyle: 'bold', halign: 'left' },
        },
        { content: '', styles: { lineWidth: 0 } },
        { content: 'SUBTOTAL BRUTO (USD)', styles: { fontStyle: 'bold' } },
        fmtUsd(totals.grossSubtotalUsd),
      ],
      [
        {
          content: clausesBody,
          rowSpan: 6,
          styles: { fillColor: [255, 255, 255], fontSize: 6.4, valign: 'middle', halign: 'left' },
        },
        { content: '', rowSpan: 6, styles: { lineWidth: 0 } },
        'DESCUENTO COMERCIAL (-)',
        fmtUsd(totals.totalDiscountUsd),
      ],
      [
        { content: 'BASE IMPONIBLE / NETO (USD)', styles: { fillColor: LABEL_BG_RGB, fontStyle: 'bold' } },
        { content: fmtUsd(totals.netTaxableUsd), styles: { fillColor: LABEL_BG_RGB, fontStyle: 'bold' } },
      ],
      ['FLETE / TRANSPORTE (+)', fmtUsd(totals.freightUsd)],
      ['IVA (16%) — SENIAT', fmtUsd(totals.ivaUsd)],
      [
        {
          content: 'TOTAL ORDEN DE COMPRA (USD)',
          styles: { fillColor: NAVY_RGB, textColor: 255, fontStyle: 'bold' },
        },
        {
          content: fmtUsd(totals.totalUsd),
          styles: { fillColor: NAVY_RGB, textColor: 255, fontStyle: 'bold', fontSize: 7.4 },
        },
      ],
      [
        { content: 'EQUIVALENTE REFERENCIAL (VES)', styles: { fillColor: SUBTLE_BG_RGB, fontStyle: 'bold' } },
        { content: equivVesDisplay, styles: { fillColor: SUBTLE_BG_RGB, fontStyle: 'bold' } },
      ],
    ],
  });

  // 5. Subtle Centered Footer Matching Corporate Template
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Orden de Compra', pageW / 2, pageH - 8, { align: 'center' });

  doc.save(`${oc.ocNumber}.pdf`);
}

/* ============================================================================
 * 2. WORD (.docx) EXPORTS (WITH cantSplit ROWS, BREAKDOWNS & 4-SIGNATURES)
 * ============================================================================ */

function docxCell(
  text: string,
  opts?: {
    bold?: boolean;
    fill?: string;
    color?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    sizePt?: number;
    colSpan?: number;
    rowSpan?: number;
    noBorders?: boolean;
    vAlign?: 'center' | 'top' | 'bottom';
  }
): TableCell {
  const borderSpec = opts?.noBorders
    ? { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
    : { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };

  const lines = (text ?? '').split('\n');
  const paragraphs = lines.map(
    (line) =>
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        spacing: { before: 25, after: 25 },
        children: [
          new TextRun({
            text: line,
            bold: opts?.bold,
            color: opts?.color ?? '0F172A',
            size: (opts?.sizePt ?? 8) * 2,
          }),
        ],
      })
  );

  return new TableCell({
    columnSpan: opts?.colSpan,
    rowSpan: opts?.rowSpan,
    verticalAlign: opts?.vAlign ?? 'center',
    shading: opts?.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    margins: { top: 45, bottom: 45, left: 65, right: 65 },
    borders: {
      top: borderSpec,
      bottom: borderSpec,
      left: borderSpec,
      right: borderSpec,
    },
    children: paragraphs,
  });
}

function buildDocxBreakdownTable(title: string, rows: ProcuraBreakdownRow[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        cantSplit: true,
        tableHeader: true,
        children: [
          docxCell(title, { bold: true, fill: '0F172A', color: 'FFFFFF', sizePt: 8 }),
          docxCell('Ítems', { bold: true, fill: '0F172A', color: 'FFFFFF', align: AlignmentType.RIGHT, sizePt: 8 }),
          docxCell('%', { bold: true, fill: '0F172A', color: 'FFFFFF', align: AlignmentType.RIGHT, sizePt: 8 }),
          docxCell('Monto Est. (USD)', { bold: true, fill: '0F172A', color: 'FFFFFF', align: AlignmentType.RIGHT, sizePt: 8 }),
        ],
      }),
      ...rows.map((r, idx) => {
        const fill = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
        return new TableRow({
          cantSplit: true,
          children: [
            docxCell(r.label, { fill, sizePt: 7.5 }),
            docxCell(String(r.count), { fill, bold: true, align: AlignmentType.RIGHT, sizePt: 7.5 }),
            docxCell(fmtPct(r.pct), { fill, align: AlignmentType.RIGHT, sizePt: 7.5 }),
            docxCell(fmtUsd(r.totalUsd), { fill, bold: true, align: AlignmentType.RIGHT, sizePt: 7.5 }),
          ],
        });
      }),
    ],
  });
}

export async function exportProcuraRequisitionDocx(req: ProcuraRequisitionDoc): Promise<void> {
  const totals = computeRequisitionTotals(req);
  const logoBytes = base64ToUint8Array(getOfficialLogoBase64());
  const borderStyle = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' } as const;
  const stdBorders = { top: borderStyle, bottom: borderStyle, left: borderStyle, right: borderStyle };

  // Total printable width in Landscape Letter (15840 - 1000 = 14840 dxa)
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [1700, 10760, 2380],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            rowSpan: 2,
            verticalAlign: 'center',
            borders: stdBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    data: logoBytes,
                    type: 'png',
                    transformation: { width: 92, height: 46 },
                  }),
                ],
              }),
            ],
          }),
          docxCell('SOLICITUD DE REQUERIMIENTOS Y ANÁLISIS DE PROCURA', {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 11,
          }),
          docxCell('N° DE REQUISICIÓN', {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 7.5,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(
            `${PROCURA_CORPORATE_META.empresa}  |  RIF: ${PROCURA_CORPORATE_META.rif}  |  ${PROCURA_CORPORATE_META.departamento}`,
            {
              bold: true,
              fill: 'FFFFFF',
              color: '0F172A',
              align: AlignmentType.CENTER,
              sizePt: 7.5,
            }
          ),
          docxCell(req.code, {
            bold: true,
            fill: 'FFFFFF',
            color: '1B365D',
            align: AlignmentType.CENTER,
            sizePt: 9.5,
          }),
        ],
      }),
    ],
  });

  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [1700, 4520, 1780, 2300, 2160, 2380],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('PROYECTO / OBRA:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(PROCURA_CORPORATE_META.proyecto, { colSpan: 3, fill: 'FFFFFF', sizePt: 7 }),
          docxCell('N° CONTRATO / PEDIDO:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(PROCURA_CORPORATE_META.contrato, {
            bold: true,
            fill: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 7.5,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('UBICACIÓN / FRENTE:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(PROCURA_CORPORATE_META.ubicacion, { fill: 'FFFFFF', sizePt: 7 }),
          docxCell('FECHA EMISIÓN:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(fmtDateDdMmYyyy(req.issueDateYmd), { fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
          docxCell('SEMANA DE EJECUCIÓN:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(req.executionWeek, { fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('ÁREA SOLICITANTE:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(req.requestingArea, { fill: 'FFFFFF', sizePt: 7 }),
          docxCell('PRIORIDAD:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(req.priority, { bold: true, fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
          docxCell('MONEDA / TASA REF.:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(req.currency, { fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
        ],
      }),
    ],
  });

  // 16-Column table with exact 2-tier grouped headers
  const itemColWidths = [
    415, 830, 2760, 860, 475, 505, 1155, 715, 1155, 715, 1010, 715, 770, 800, 1130, 830,
  ];
  const itemsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: itemColWidths,
    rows: [
      new TableRow({
        cantSplit: true,
        tableHeader: true,
        children: [
          docxCell('DATOS DEL REQUERIMIENTO TÉCNICO', {
            colSpan: 6,
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 6.8,
          }),
          docxCell('COTIZACIÓN 1', {
            colSpan: 2,
            bold: true,
            fill: '2B4C7E',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 6.8,
          }),
          docxCell('COTIZACIÓN 2', {
            colSpan: 2,
            bold: true,
            fill: '2B4C7E',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 6.8,
          }),
          docxCell('COTIZACIÓN 3', {
            colSpan: 2,
            bold: true,
            fill: '2B4C7E',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 6.8,
          }),
          docxCell('ADJUDICACIÓN Y CONTROL DE PROCURA', {
            colSpan: 4,
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 6.8,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        tableHeader: true,
        children: [
          'Ítem',
          'N° de Requisición',
          'Descripción Técnica y Equivalencias',
          'Categoría',
          'Cant.',
          'Und.',
          'Proveedor Cotiz. 1',
          'Cotiz. 1 (Unit. $)',
          'Proveedor Cotiz. 2',
          'Cotiz. 2 (Unit. $)',
          'Proveedor Cotiz. 3',
          'Cotiz. 3 (Unit. $)',
          'Mejor Precio Unit. ($)',
          'Total Estimado ($)',
          'Proveedor Adjudicado',
          'Estatus',
        ].map((h) =>
          docxCell(h, {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 6.3,
          })
        ),
      }),
      ...req.lines.map((l, idx) => {
        const rowFill = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
        const best = computeRequisitionLineBestUnitUsd(l);
        const rowTotal = l.status === 'Cancelado' ? 0 : Math.round(best * l.quantity * 100) / 100;
        const isWin = (q: number) => q > 0 && best > 0 && Math.abs(q - best) < 0.005;
        return new TableRow({
          cantSplit: true,
          children: [
            docxCell(String(l.itemNumber), { fill: rowFill, align: AlignmentType.CENTER, sizePt: 6.5 }),
            docxCell(l.requisitionRef, { fill: rowFill, align: AlignmentType.CENTER, sizePt: 6.5 }),
            docxCell(l.description, { fill: rowFill, sizePt: 6.4 }),
            docxCell(l.category, { fill: rowFill, align: AlignmentType.CENTER, sizePt: 6.3 }),
            docxCell(String(l.quantity), { fill: rowFill, align: AlignmentType.CENTER, sizePt: 6.5 }),
            docxCell(l.unit, { fill: rowFill, align: AlignmentType.CENTER, sizePt: 6.5 }),
            docxCell(l.supplier1 || '', { fill: rowFill, sizePt: 6.2 }),
            docxCell(l.quote1UnitUsd > 0 ? fmtUsd(l.quote1UnitUsd) : '', {
              fill: isWin(l.quote1UnitUsd) ? 'DCFCE7' : rowFill,
              color: isWin(l.quote1UnitUsd) ? '166534' : '0F172A',
              bold: isWin(l.quote1UnitUsd),
              align: AlignmentType.RIGHT,
              sizePt: 6.5,
            }),
            docxCell(l.supplier2 || '', { fill: rowFill, sizePt: 6.2 }),
            docxCell(l.quote2UnitUsd > 0 ? fmtUsd(l.quote2UnitUsd) : '', {
              fill: isWin(l.quote2UnitUsd) ? 'DCFCE7' : rowFill,
              color: isWin(l.quote2UnitUsd) ? '166534' : '0F172A',
              bold: isWin(l.quote2UnitUsd),
              align: AlignmentType.RIGHT,
              sizePt: 6.5,
            }),
            docxCell(l.supplier3 || '', { fill: rowFill, sizePt: 6.2 }),
            docxCell(l.quote3UnitUsd > 0 ? fmtUsd(l.quote3UnitUsd) : '', {
              fill: isWin(l.quote3UnitUsd) ? 'DCFCE7' : rowFill,
              color: isWin(l.quote3UnitUsd) ? '166534' : '0F172A',
              bold: isWin(l.quote3UnitUsd),
              align: AlignmentType.RIGHT,
              sizePt: 6.5,
            }),
            docxCell(best > 0 ? fmtUsd(best) : l.status === 'Adjudicado' || l.status === 'Cotizado' ? '$0.00' : '', {
              fill: rowFill,
              bold: true,
              align: AlignmentType.RIGHT,
              sizePt: 6.5,
            }),
            docxCell(
              rowTotal > 0 ? fmtUsd(rowTotal) : l.status === 'Adjudicado' || l.status === 'Cotizado' ? '$0.00' : '',
              { fill: rowFill, bold: true, align: AlignmentType.RIGHT, sizePt: 6.5 }
            ),
            docxCell(l.awardedSupplier || 'Por Definir', { fill: rowFill, bold: true, sizePt: 6.3 }),
            docxCell(l.status, { fill: rowFill, align: AlignmentType.CENTER, sizePt: 6.2 }),
          ],
        });
      }),
    ],
  });

  const cancelTxt = totals.cancelledCount > 0 ? `   |   Cancelados: ${totals.cancelledCount}` : '';
  const summaryTotalsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [10540, 2670, 1630],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(`Total Ítems Requeridos: ${totals.totalItems}`, { bold: true, fill: 'FFFFFF', sizePt: 7.2 }),
          docxCell('SUBTOTAL ESTIMADO (USD)', {
            bold: true,
            fill: 'F1F5F9',
            align: AlignmentType.RIGHT,
            sizePt: 7.2,
          }),
          docxCell(fmtUsd(totals.subtotalUsd), {
            bold: true,
            fill: 'FFFFFF',
            align: AlignmentType.RIGHT,
            sizePt: 7.2,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(`Ítems Cotizados / Adjudicados: ${totals.quotedOrAwardedCount}`, {
            bold: true,
            fill: 'FFFFFF',
            sizePt: 7.2,
          }),
          docxCell('IVA (16%) — SI APLICA', {
            bold: true,
            fill: 'F1F5F9',
            align: AlignmentType.RIGHT,
            sizePt: 7.2,
          }),
          docxCell(fmtUsd(totals.ivaUsd), {
            bold: true,
            fill: 'FFFFFF',
            align: AlignmentType.RIGHT,
            sizePt: 7.2,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(`Ítems Pendientes por Cotizar: ${totals.pendingCount}${cancelTxt}`, {
            bold: true,
            fill: 'FFFFFF',
            sizePt: 7.2,
          }),
          docxCell('TOTAL GENERAL ESTIMADO (USD)', {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.RIGHT,
            sizePt: 7.5,
          }),
          docxCell(fmtUsd(totals.totalUsd), {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.RIGHT,
            sizePt: 8,
          }),
        ],
      }),
    ],
  });

  const obsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [14840],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('OBSERVACIONES TÉCNICAS Y CONDICIONES DE COMPRA', {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            sizePt: 7.2,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [docxCell(req.technicalNotes || '—', { fill: 'FFFFFF', sizePt: 6.8 })],
      }),
    ],
  });

  const sigTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [3710, 3710, 3710, 3710],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('SOLICITADO POR:', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER, sizePt: 7 }),
          docxCell('ELABORADO / REVISADO POR:', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER, sizePt: 7 }),
          docxCell('VERIFICADO POR ING. RESIDENTE:', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER, sizePt: 7 }),
          docxCell('APROBADO POR:', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER, sizePt: 7 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('\n ', { fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
          docxCell('\n ', { fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
          docxCell('\n ', { fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
          docxCell('\n ', { fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(req.signatories.solicitadoNombre, { bold: true, fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7.2 }),
          docxCell(req.signatories.elaboradoNombre, { bold: true, fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7.2 }),
          docxCell(req.signatories.verificadoNombre, { bold: true, fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7.2 }),
          docxCell(req.signatories.aprobadoNombre, { bold: true, fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7.2 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(`Cargo / Dpto.: ${req.signatories.solicitadoCargo}  |  Fecha: ____/____/2026`, {
            fill: 'FFFFFF',
            color: '475569',
            align: AlignmentType.CENTER,
            sizePt: 6.5,
          }),
          docxCell(`Cargo / Dpto.: ${req.signatories.elaboradoCargo}  |  Fecha: ____/____/2026`, {
            fill: 'FFFFFF',
            color: '475569',
            align: AlignmentType.CENTER,
            sizePt: 6.5,
          }),
          docxCell(`Cargo / ${req.signatories.verificadoCargo}  |  Fecha: ____/____/2026`, {
            fill: 'FFFFFF',
            color: '475569',
            align: AlignmentType.CENTER,
            sizePt: 6.5,
          }),
          docxCell(`Cargo / ${req.signatories.aprobadoCargo}  |  Fecha: ____/____/2026`, {
            fill: 'FFFFFF',
            color: '475569',
            align: AlignmentType.CENTER,
            sizePt: 6.5,
          }),
        ],
      }),
    ],
  });

  const spacer = () =>
    new Paragraph({
      spacing: { before: 40, after: 40 },
      children: [],
    });

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.LANDSCAPE,
              width: 12240,
              height: 15840,
            },
            margin: { top: 500, bottom: 500, left: 500, right: 500 },
          },
        },
        children: [
          headerTable,
          spacer(),
          metaTable,
          spacer(),
          itemsTable,
          spacer(),
          summaryTotalsTable,
          spacer(),
          obsTable,
          spacer(),
          sigTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  triggerFileBlobDownload(blob, `Requisicion_${req.code}.docx`);
}

export async function exportProcuraPurchaseOrderDocx(oc: ProcuraPurchaseOrderDoc): Promise<void> {
  const totals = computePurchaseOrderTotals(oc);
  const logoBytes = base64ToUint8Array(getOfficialLogoBase64());
  const hasBcv = oc.bcvRateVes > 0;
  const borderStyle = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' } as const;
  const stdBorders = { top: borderStyle, bottom: borderStyle, left: borderStyle, right: borderStyle };

  // Portrait Letter printable width (12240 - 1440 = 10800 dxa)
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [1900, 6800, 2100],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            rowSpan: 2,
            verticalAlign: 'center',
            borders: stdBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    data: logoBytes,
                    type: 'png',
                    transformation: { width: 92, height: 46 },
                  }),
                ],
              }),
            ],
          }),
          docxCell('ORDEN DE COMPRA / SERVICIO', {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 11.5,
          }),
          docxCell('N° ORDEN DE COMPRA', {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 7,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(
            `${PROCURA_CORPORATE_META.empresa}  |  RIF: ${PROCURA_CORPORATE_META.rif}\nDirección Fiscal: Guatire, Edo. Miranda, Venezuela  |  Dpto. de Procura y Logística`,
            {
              bold: true,
              fill: 'FFFFFF',
              color: '0F172A',
              align: AlignmentType.CENTER,
              sizePt: 7,
            }
          ),
          docxCell(oc.ocNumber, {
            bold: true,
            fill: 'FFFFFF',
            color: 'B91C1C',
            align: AlignmentType.CENTER,
            sizePt: 10.5,
          }),
        ],
      }),
    ],
  });

  const infoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [1730, 3620, 160, 1780, 3510],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('DATOS DEL PROVEEDOR ADJUDICADO', {
            colSpan: 2,
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            sizePt: 7.2,
          }),
          docxCell('', { noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('CONTROL DE EMISIÓN, DATOS BANCARIOS Y MONEDA', {
            colSpan: 2,
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            sizePt: 7.2,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('Razón Social:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.supplierName, { bold: true, fill: 'FFFFFF', sizePt: 7 }),
          docxCell('', { noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('Fecha de Emisión:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(fmtDateDdMmYyyy(oc.issueDateYmd), { fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('RIF / ID Fiscal:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.supplierRif, { fill: 'FFFFFF', sizePt: 7 }),
          docxCell('', { noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('Cuenta a Transferir:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.bankAccountToTransfer, { bold: true, fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('Dirección Fiscal:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.supplierFiscalAddress, { fill: 'FFFFFF', sizePt: 7 }),
          docxCell('', { noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('Titular / Pago Móvil:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.bankHolderOrMobilePay || '—', { fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('Persona Contacto:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.supplierContact, { fill: 'FFFFFF', sizePt: 7 }),
          docxCell('', { noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('N° Cotización Prov.:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.supplierQuoteRef || '—', {
            bold: true,
            color: '0369A1',
            fill: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 7,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('Teléfono / Email:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.supplierPhoneEmail, { fill: 'FFFFFF', sizePt: 7 }),
          docxCell('', { noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('Moneda / Tasa Ref.:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(
            `${oc.currency}  |  Tasa Ref.: ${
              hasBcv
                ? `${oc.bcvRateVes.toFixed(2)} Bs/$ (BCV ${fmtDateDdMmYyyy(oc.bcvRateDateYmd || oc.issueDateYmd)})`
                : '—'
            }`,
            {
              fill: 'FFFFFF',
              align: AlignmentType.CENTER,
              sizePt: 7,
            }
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('Condición de Pago:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.paymentCondition, { fill: 'FFFFFF', sizePt: 7 }),
          docxCell('', { noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('Estatus de la Orden:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.status, {
            bold: true,
            color: '0369A1',
            fill: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 7,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('Lugar de Entrega:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.deliveryAddress, { colSpan: 4, fill: 'FFFFFF', sizePt: 7 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('Recibe por la Empresa :', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.companyReceiver, { fill: 'FFFFFF', sizePt: 7 }),
          docxCell('', { noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('Plazo de Entrega:', { bold: true, fill: 'F1F5F9', sizePt: 7 }),
          docxCell(oc.deliveryDeadline, { bold: true, fill: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7 }),
        ],
      }),
    ],
  });

  const minRows = 10;
  const paddedRows: TableRow[] = oc.lines.map((l, idx) => {
    const fill = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    const net = l.quantity * l.unitPriceUsd * (1 - Math.min(100, Math.max(0, l.discountPct)) / 100);
    return new TableRow({
      cantSplit: true,
      children: [
        docxCell(String(l.itemNumber), { fill, align: AlignmentType.CENTER, sizePt: 7.2 }),
        docxCell(l.partNumber || '—', { fill, bold: true, align: AlignmentType.CENTER, sizePt: 7.2 }),
        docxCell(l.description, { fill, sizePt: 7 }),
        docxCell(l.equipmentApplication, { fill, align: AlignmentType.CENTER, sizePt: 7 }),
        docxCell(String(l.quantity), { fill, align: AlignmentType.CENTER, sizePt: 7.2 }),
        docxCell(l.unit, { fill, align: AlignmentType.CENTER, sizePt: 7.2 }),
        docxCell(fmtUsd(l.unitPriceUsd), { fill, align: AlignmentType.RIGHT, sizePt: 7.2 }),
        docxCell(`${l.discountPct.toFixed(1)}%`, { fill, align: AlignmentType.CENTER, sizePt: 7.2 }),
        docxCell(fmtUsd(net), { fill, bold: true, align: AlignmentType.RIGHT, sizePt: 7.2 }),
      ],
    });
  });

  for (let i = paddedRows.length; i < minRows; i += 1) {
    const fill = i % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
    paddedRows.push(
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(String(i + 1), { fill, align: AlignmentType.CENTER, sizePt: 7.2 }),
          docxCell('', { fill, sizePt: 7.2 }),
          docxCell('', { fill, sizePt: 7.2 }),
          docxCell('', { fill, sizePt: 7.2 }),
          docxCell('', { fill, sizePt: 7.2 }),
          docxCell('', { fill, sizePt: 7.2 }),
          docxCell('', { fill, sizePt: 7.2 }),
          docxCell('', { fill, sizePt: 7.2 }),
          docxCell('', { fill, sizePt: 7.2 }),
        ],
      })
    );
  }

  const itemsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [485, 1135, 3620, 1565, 595, 700, 920, 700, 1080],
    rows: [
      new TableRow({
        cantSplit: true,
        tableHeader: true,
        children: [
          'Ítem',
          'N° de Parte',
          'Descripción Técnica y Especificaciones',
          'Equipo / Aplicación',
          'Cant.',
          'Unidad',
          'Precio Unit. ($)',
          'Desc. (%)',
          'Subtotal Neto ($)',
        ].map((h) =>
          docxCell(h, {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.CENTER,
            sizePt: 7.2,
          })
        ),
      }),
      ...paddedRows,
    ],
  });

  const equivVesDisplay = hasBcv ? fmtVes(totals.equivalentVes) : 'Bs. 0.00';
  const clausesBody = `1. FACTURACIÓN Y PAGO: ${oc.billingClause}\n2. GARANTÍA Y CALIDAD: ${oc.warrantyClause}`;

  const bottomSplitTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [6590, 210, 2480, 1520],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('CLÁUSULAS Y CONDICIONES GENERALES DE LA ORDEN DE COMPRA', {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            sizePt: 7,
          }),
          docxCell('', { noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('SUBTOTAL BRUTO (USD)', { bold: true, fill: 'FFFFFF', align: AlignmentType.RIGHT, sizePt: 7 }),
          docxCell(fmtUsd(totals.grossSubtotalUsd), {
            bold: true,
            fill: 'FFFFFF',
            align: AlignmentType.RIGHT,
            sizePt: 7,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(clausesBody, { rowSpan: 6, fill: 'FFFFFF', sizePt: 6.7 }),
          docxCell('', { rowSpan: 6, noBorders: true, fill: 'FFFFFF', sizePt: 6 }),
          docxCell('DESCUENTO COMERCIAL (-)', { fill: 'FFFFFF', align: AlignmentType.RIGHT, sizePt: 7 }),
          docxCell(fmtUsd(totals.totalDiscountUsd), {
            bold: true,
            fill: 'FFFFFF',
            align: AlignmentType.RIGHT,
            sizePt: 7,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('BASE IMPONIBLE / NETO (USD)', { bold: true, fill: 'F1F5F9', align: AlignmentType.RIGHT, sizePt: 7 }),
          docxCell(fmtUsd(totals.netTaxableUsd), {
            bold: true,
            fill: 'F1F5F9',
            align: AlignmentType.RIGHT,
            sizePt: 7,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('FLETE / TRANSPORTE (+)', { fill: 'FFFFFF', align: AlignmentType.RIGHT, sizePt: 7 }),
          docxCell(fmtUsd(totals.freightUsd), { bold: true, fill: 'FFFFFF', align: AlignmentType.RIGHT, sizePt: 7 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('IVA (16%) — SENIAT', { fill: 'FFFFFF', align: AlignmentType.RIGHT, sizePt: 7 }),
          docxCell(fmtUsd(totals.ivaUsd), { bold: true, fill: 'FFFFFF', align: AlignmentType.RIGHT, sizePt: 7 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('TOTAL ORDEN DE COMPRA (USD)', {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.RIGHT,
            sizePt: 7.2,
          }),
          docxCell(fmtUsd(totals.totalUsd), {
            bold: true,
            fill: '1B365D',
            color: 'FFFFFF',
            align: AlignmentType.RIGHT,
            sizePt: 7.8,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          docxCell('EQUIVALENTE REFERENCIAL (VES)', { bold: true, fill: 'F8FAFC', align: AlignmentType.RIGHT, sizePt: 7 }),
          docxCell(equivVesDisplay, { bold: true, fill: 'F8FAFC', align: AlignmentType.RIGHT, sizePt: 7 }),
        ],
      }),
    ],
  });

  const spacer = () =>
    new Paragraph({
      spacing: { before: 55, after: 55 },
      children: [],
    });

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: { top: 640, bottom: 640, left: 720, right: 720 },
          },
        },
        children: [
          headerTable,
          spacer(),
          infoTable,
          spacer(),
          itemsTable,
          spacer(),
          bottomSplitTable,
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 280, after: 0 },
            children: [
              new TextRun({
                text: 'Orden de Compra',
                color: '475569',
                size: 16,
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  triggerFileBlobDownload(blob, `${oc.ocNumber}.docx`);
}

export async function exportProcuraMasterDocx(
  items: ProcuraMasterItem[],
  catalogs?: Partial<ProcuraCatalogConfig>
): Promise<void> {
  const kpis = computeProcuraMasterKpis(items);
  const breakdowns = computeMasterBreakdowns(items, catalogs);
  const logoBytes = base64ToUint8Array(getOfficialLogoBase64());

  const header = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 18, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    data: logoBytes,
                    type: 'png',
                    transformation: { width: 105, height: 52 },
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 82, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F172A' },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: 'CONTROL MAESTRO E INDICADORES DE PROCURA Y LOGÍSTICA (2026)',
                    bold: true,
                    color: 'FFFFFF',
                    size: 22,
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `${PROCURA_CORPORATE_META.empresa} · RIF: ${PROCURA_CORPORATE_META.rif} · Contrato: ${PROCURA_CORPORATE_META.contrato}`,
                    color: 'CBD5E1',
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const kpiRow = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          docxCell(`Total Ítems:\n${kpis.totalItems}`, { bold: true, fill: 'F8FAFC', align: AlignmentType.CENTER }),
          docxCell(`Requisiciones Únicas:\n${kpis.uniqueRequisitions}`, { bold: true, fill: 'F8FAFC', align: AlignmentType.CENTER }),
          docxCell(`En Gestión Cotiz./Análisis:\n${kpis.inManagementCount}`, { bold: true, fill: 'F8FAFC', align: AlignmentType.CENTER }),
          docxCell(`Con Resp./Entregados:\n${kpis.respondedOrDeliveredCount}`, { bold: true, fill: 'F8FAFC', align: AlignmentType.CENTER }),
          docxCell(`Tiempo Resp. Prom.:\n${kpis.avgResponseDays.toFixed(2)} días`, { bold: true, fill: 'F8FAFC', align: AlignmentType.CENTER }),
          docxCell(`Monto Total Estimado:\n${fmtUsd(kpis.totalEstimatedUsd)}`, { bold: true, fill: 'EFF6FF', align: AlignmentType.CENTER }),
        ],
      }),
    ],
  });

  const statusTable = buildDocxBreakdownTable('1) Etapa / Estatus del Proceso', breakdowns.byStatus);
  const deptTable = buildDocxBreakdownTable('2) Departamento Solicitante', breakdowns.byDepartment);
  const prioTable = buildDocxBreakdownTable('3) Nivel de Prioridad', breakdowns.byPriority);
  const catTable = buildDocxBreakdownTable('4) Categoría Técnica / Rubro', breakdowns.byCategory);

  const dataTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        cantSplit: true,
        tableHeader: true,
        children: [
          'Ítem',
          'N° Req.',
          'Depto.',
          'Categoría',
          'Descripción Técnica',
          'Prioridad',
          'F. Solicitud',
          'F. Respuesta',
          'Días',
          'Cant./Und.',
          'Total Est.',
          'Estatus',
          'Proveedor',
        ].map((h) => docxCell(h, { bold: true, fill: '1E293B', color: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7.5 })),
      }),
      ...items.map((it, idx) => {
        const fill = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
        const d = computeResponseDays(it.requestDateYmd, it.responseDateYmd);
        return new TableRow({
          cantSplit: true,
          children: [
            docxCell(String(it.itemNumber), { fill, align: AlignmentType.CENTER, sizePt: 7.5 }),
            docxCell(it.requisitionNumber, { fill, sizePt: 7.5 }),
            docxCell(it.department, { fill, sizePt: 7.5 }),
            docxCell(it.category, { fill, sizePt: 7.5 }),
            docxCell(it.description, { fill, sizePt: 7.5 }),
            docxCell(it.priority, { fill, sizePt: 7.5 }),
            docxCell(it.requestDateYmd, { fill, align: AlignmentType.CENTER, sizePt: 7.5 }),
            docxCell(it.responseDateYmd || '—', { fill, align: AlignmentType.CENTER, sizePt: 7.5 }),
            docxCell(d !== null ? String(d) : '—', { fill, align: AlignmentType.CENTER, sizePt: 7.5 }),
            docxCell(`${it.quantity} ${it.unit}`, { fill, align: AlignmentType.RIGHT, sizePt: 7.5 }),
            docxCell(fmtUsd(it.totalEstimatedUsd), { fill, bold: true, align: AlignmentType.RIGHT, sizePt: 7.5 }),
            docxCell(it.status, { fill, sizePt: 7.5 }),
            docxCell(it.selectedSupplier || 'Por Adjudicar', { fill, sizePt: 7.5 }),
          ],
        });
      }),
    ],
  });

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { orientation: PageOrientation.LANDSCAPE, width: 12240, height: 15840 },
            margin: { top: 600, bottom: 600, left: 600, right: 600 },
          },
        },
        children: [
          header,
          new Paragraph({ text: '' }),
          kpiRow,
          new Paragraph({ text: '' }),
          new Paragraph({
            keepNext: true,
            children: [new TextRun({ text: 'DESGLOSES DE INDICADORES (CANTIDADES, PORCENTAJES Y MONTOS)', bold: true, size: 18 })],
          }),
          statusTable,
          new Paragraph({ text: '' }),
          deptTable,
          new Paragraph({ text: '' }),
          prioTable,
          new Paragraph({ text: '' }),
          catTable,
          new Paragraph({ text: '' }),
          new Paragraph({
            keepNext: true,
            children: [new TextRun({ text: 'BASE CONSOLIDADA DE REQUERIMIENTOS', bold: true, size: 18 })],
          }),
          dataTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  triggerFileBlobDownload(blob, `Control_Indicadores_Procura_Master_2026.docx`);
}

/* ============================================================================
 * 3. EXCEL (.xlsx) FULL 7-SHEET WORKBOOK EXPORT & MULTI-SHEET IMPORT
 * ============================================================================ */

export async function exportProcuraSuiteXlsx(params: {
  masterItems: ProcuraMasterItem[];
  requisitions: ProcuraRequisitionDoc[];
  purchaseOrders: ProcuraPurchaseOrderDoc[];
  suppliers: ProcuraSupplierRecord[];
  catalogs?: ProcuraCatalogConfig;
}): Promise<void> {
  const { masterItems, requisitions, purchaseOrders, suppliers } = params;
  const catalogs = params.catalogs ?? buildDefaultCatalogs();
  const kpis = computeProcuraMasterKpis(masterItems);
  const breakdowns = computeMasterBreakdowns(masterItems, catalogs);

  const wb = new ExcelJS.Workbook();
  wb.creator = PROCURA_CORPORATE_META.empresa;
  wb.created = new Date();

  // Sheet 1: Control_Maestro
  const ws1 = wb.addWorksheet('Control_Maestro', { views: [{ state: 'frozen', ySplit: 4 }] });
  ws1.columns = [
    { width: 8 },
    { width: 14 },
    { width: 20 },
    { width: 22 },
    { width: 46 },
    { width: 16 },
    { width: 14 },
    { width: 15 },
    { width: 12 },
    { width: 10 },
    { width: 10 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 20 },
    { width: 28 },
    { width: 32 },
  ];
  ws1.mergeCells('A1:Q1');
  ws1.getCell('A1').value = `${PROCURA_CORPORATE_META.empresa} | RIF: ${PROCURA_CORPORATE_META.rif} | Contrato: ${PROCURA_CORPORATE_META.contrato}`;
  ws1.getCell('A1').font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
  ws1.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  ws1.getRow(1).height = 24;

  ws1.mergeCells('A2:Q2');
  ws1.getCell('A2').value = `CONTROL_INDICADORES_PROCURA_MASTER_2026 · ${PROCURA_CORPORATE_META.proyecto}`;
  ws1.getCell('A2').font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
  ws1.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  ws1.getRow(2).height = 20;

  addOfficialLogoToExcelWorksheet(wb, ws1, { tlCol: 17.1, tlRow: 0.1, heightPx: 42 });

  const h1 = ws1.getRow(4);
  h1.values = [
    'Ítem',
    'N° Requisición',
    'Departamento Solicitante',
    'Categoría',
    'Descripción Técnica y Equivalencias',
    'Prioridad',
    'Fecha Solicitud',
    'Fecha Resp./Cotización',
    'Tiempo Resp. (Días)',
    'Cant.',
    'Und.',
    'Cotiz. 1 ($)',
    'Cotiz. 2 ($)',
    'Cotiz. 3 ($)',
    'Total Estimado ($)',
    'Estatus del Proceso',
    'Proveedor Seleccionado',
    'Observaciones',
  ];
  h1.height = 26;
  h1.eachCell((cell) => {
    cell.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });

  masterItems.forEach((it, idx) => {
    const r = ws1.getRow(5 + idx);
    const d = computeResponseDays(it.requestDateYmd, it.responseDateYmd);
    r.values = [
      it.itemNumber,
      it.requisitionNumber,
      it.department,
      it.category,
      it.description,
      it.priority,
      it.requestDateYmd,
      it.responseDateYmd || '',
      d ?? '',
      it.quantity,
      it.unit,
      it.quote1Usd,
      it.quote2Usd,
      it.quote3Usd,
      it.totalEstimatedUsd,
      it.status,
      it.selectedSupplier,
      it.observations,
    ];
    [12, 13, 14, 15].forEach((c) => {
      r.getCell(c).numFmt = '"$"#,##0.00';
    });
  });

  // Sheet 2: Resumen_KPIs
  const wsKpi = wb.addWorksheet('Resumen_KPIs');
  wsKpi.columns = [{ width: 32 }, { width: 16 }, { width: 12 }, { width: 20 }];
  wsKpi.getRow(1).values = [`INDICADORES Y DESGLOSES DE PROCURA · ${PROCURA_CORPORATE_META.empresa}`];
  wsKpi.getRow(1).font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
  wsKpi.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  wsKpi.mergeCells('A1:D1');

  wsKpi.getRow(3).values = ['Indicador Ejecutivo', 'Valor'];
  wsKpi.getRow(3).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  const kpiRows: Array<[string, string | number]> = [
    ['Total Ítems Solicitados', kpis.totalItems],
    ['Requisiciones Únicas', kpis.uniqueRequisitions],
    ['En Gestión Cotiz./Análisis', kpis.inManagementCount],
    ['Con Respuesta / Entregados', kpis.respondedOrDeliveredCount],
    ['Tiempo Resp. Promedio (Días)', kpis.avgResponseDays],
    ['Monto Total Estimado (USD)', kpis.totalEstimatedUsd],
  ];
  kpiRows.forEach(([label, val], idx) => {
    const r = wsKpi.getRow(4 + idx);
    r.values = [label, val];
    if (label.includes('USD')) r.getCell(2).numFmt = '"$"#,##0.00';
  });

  let kRow = 12;
  const writeBreakdownSheetBlock = (title: string, rows: ProcuraBreakdownRow[]) => {
    wsKpi.getRow(kRow).values = [title, 'Ítems', '%', 'Monto Est. (USD)'];
    wsKpi.getRow(kRow).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
    });
    kRow += 1;
    rows.forEach((row) => {
      const r = wsKpi.getRow(kRow);
      r.values = [row.label, row.count, row.pct / 100, row.totalUsd];
      r.getCell(3).numFmt = '0.0%';
      r.getCell(4).numFmt = '"$"#,##0.00';
      kRow += 1;
    });
    kRow += 1;
  };
  writeBreakdownSheetBlock('1) Etapa / Estatus del Proceso', breakdowns.byStatus);
  writeBreakdownSheetBlock('2) Departamento Solicitante', breakdowns.byDepartment);
  writeBreakdownSheetBlock('3) Nivel de Prioridad', breakdowns.byPriority);
  writeBreakdownSheetBlock('4) Categoría Técnica / Rubro', breakdowns.byCategory);

  // Sheet 3: Requisiciones (full header metadata + lines for lossless roundtrip)
  const ws2 = wb.addWorksheet('Requisiciones', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws2.columns = [
    { width: 20 },
    { width: 13 },
    { width: 22 },
    { width: 18 },
    { width: 16 },
    { width: 12 },
    { width: 10 },
    { width: 8 },
    { width: 14 },
    { width: 42 },
    { width: 18 },
    { width: 10 },
    { width: 10 },
    { width: 24 },
    { width: 14 },
    { width: 24 },
    { width: 14 },
    { width: 24 },
    { width: 14 },
    { width: 16 },
    { width: 16 },
    { width: 26 },
    { width: 18 },
    { width: 42 },
  ];
  ws2.getRow(1).values = [`REQUISICIONES Y ANÁLISIS DE PROCURA · ${PROCURA_CORPORATE_META.empresa}`];
  ws2.getRow(2).values = [
    'N° Requisición Doc.',
    'Fecha Emisión',
    'Semana Ejecución',
    'Área Solicitante',
    'Prioridad Doc.',
    'Moneda',
    'Aplica IVA',
    'Ítem',
    'N° ILE Ref.',
    'Descripción Técnica',
    'Categoría',
    'Cant.',
    'Und.',
    'Proveedor 1',
    'Cotiz. 1 ($)',
    'Proveedor 2',
    'Cotiz. 2 ($)',
    'Proveedor 3',
    'Cotiz. 3 ($)',
    'Mejor Precio Unit.',
    'Total Estimado ($)',
    'Proveedor Adjudicado',
    'Estatus',
    'Notas Técnicas Doc.',
  ];
  ws2.getRow(2).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  let r2Idx = 3;
  requisitions.forEach((req) => {
    req.lines.forEach((l) => {
      const best = computeRequisitionLineBestUnitUsd(l);
      const rowTotal = l.status === 'Cancelado' ? 0 : Math.round(best * l.quantity * 100) / 100;
      const r = ws2.getRow(r2Idx);
      r.values = [
        req.code,
        req.issueDateYmd,
        req.executionWeek,
        req.requestingArea,
        req.priority,
        req.currency,
        req.applyIva ? 'SI' : 'NO',
        l.itemNumber,
        l.requisitionRef,
        l.description,
        l.category,
        l.quantity,
        l.unit,
        l.supplier1,
        l.quote1UnitUsd,
        l.supplier2,
        l.quote2UnitUsd,
        l.supplier3,
        l.quote3UnitUsd,
        best,
        rowTotal,
        l.awardedSupplier,
        l.status,
        req.technicalNotes,
      ];
      [15, 17, 19, 20, 21].forEach((c) => {
        r.getCell(c).numFmt = '"$"#,##0.00';
      });
      r2Idx += 1;
    });
  });

  // Sheet 4: Ordenes_Compra (full headers & clauses)
  const ws3 = wb.addWorksheet('Ordenes_Compra', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws3.columns = [
    { width: 16 },
    { width: 13 },
    { width: 20 },
    { width: 30 },
    { width: 15 },
    { width: 32 },
    { width: 20 },
    { width: 24 },
    { width: 22 },
    { width: 32 },
    { width: 24 },
    { width: 26 },
    { width: 24 },
    { width: 18 },
    { width: 12 },
    { width: 12 },
    { width: 16 },
    { width: 20 },
    { width: 10 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 18 },
    { width: 42 },
    { width: 42 },
  ];
  ws3.getRow(1).values = [`CONTROL MAESTRO DE ÓRDENES DE COMPRA · ${PROCURA_CORPORATE_META.empresa}`];
  ws3.getRow(2).values = [
    'N° OC',
    'Fecha Emisión',
    'Req. Origen',
    'Proveedor Adjudicado',
    'RIF',
    'Dirección Fiscal',
    'Contacto',
    'Teléfono / Email',
    'Condición Pago',
    'Lugar Entrega',
    'Receptor Empresa',
    'Cuenta Bancaria',
    'Titular / Pago Móvil',
    'Cotización Prov.',
    'Moneda',
    'Tasa BCV',
    'Estatus',
    'Plazo Entrega',
    'Aplica IVA',
    'Flete ($)',
    'Base Neto ($)',
    'IVA 16% ($)',
    'Total OC ($)',
    'Equiv. VES',
    'Cláusula Facturación',
    'Cláusula Garantía',
  ];
  ws3.getRow(2).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  purchaseOrders.forEach((oc, idx) => {
    const t = computePurchaseOrderTotals(oc);
    const r = ws3.getRow(3 + idx);
    r.values = [
      oc.ocNumber,
      oc.issueDateYmd,
      oc.requisitionCode,
      oc.supplierName,
      oc.supplierRif,
      oc.supplierFiscalAddress,
      oc.supplierContact,
      oc.supplierPhoneEmail,
      oc.paymentCondition,
      oc.deliveryAddress,
      oc.companyReceiver,
      oc.bankAccountToTransfer,
      oc.bankHolderOrMobilePay,
      oc.supplierQuoteRef,
      oc.currency,
      oc.bcvRateVes,
      oc.status,
      oc.deliveryDeadline,
      oc.applyIva ? 'SI' : 'NO',
      t.freightUsd,
      t.netTaxableUsd,
      t.ivaUsd,
      t.totalUsd,
      t.equivalentVes,
      oc.billingClause,
      oc.warrantyClause,
    ];
    [20, 21, 22, 23].forEach((c) => {
      r.getCell(c).numFmt = '"$"#,##0.00';
    });
  });

  // Sheet 5: Ordenes_Compra_Detalle
  const ws3Det = wb.addWorksheet('Ordenes_Compra_Detalle', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws3Det.columns = [
    { width: 16 },
    { width: 8 },
    { width: 18 },
    { width: 44 },
    { width: 28 },
    { width: 10 },
    { width: 10 },
    { width: 15 },
    { width: 12 },
    { width: 16 },
  ];
  ws3Det.getRow(1).values = [`RENGLONES DE ÓRDENES DE COMPRA · ${PROCURA_CORPORATE_META.empresa}`];
  ws3Det.getRow(2).values = [
    'N° OC',
    'Ítem',
    'N° de Parte',
    'Descripción Técnica y Especificaciones',
    'Equipo / Aplicación',
    'Cant.',
    'Unidad',
    'Precio Unit. ($)',
    'Desc. (%)',
    'Subtotal Neto ($)',
  ];
  ws3Det.getRow(2).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  let ocLineRow = 3;
  purchaseOrders.forEach((oc) => {
    oc.lines.forEach((l) => {
      const net = l.quantity * l.unitPriceUsd * (1 - Math.min(100, Math.max(0, l.discountPct)) / 100);
      const r = ws3Det.getRow(ocLineRow);
      r.values = [
        oc.ocNumber,
        l.itemNumber,
        l.partNumber,
        l.description,
        l.equipmentApplication,
        l.quantity,
        l.unit,
        l.unitPriceUsd,
        l.discountPct,
        Math.round(net * 100) / 100,
      ];
      r.getCell(8).numFmt = '"$"#,##0.00';
      r.getCell(10).numFmt = '"$"#,##0.00';
      ocLineRow += 1;
    });
  });

  // Sheet 6: Proveedores (full 14 fields)
  const ws4 = wb.addWorksheet('Proveedores', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws4.columns = [
    { width: 12 },
    { width: 34 },
    { width: 15 },
    { width: 26 },
    { width: 22 },
    { width: 20 },
    { width: 26 },
    { width: 34 },
    { width: 22 },
    { width: 26 },
    { width: 28 },
    { width: 22 },
    { width: 12 },
    { width: 36 },
  ];
  ws4.getRow(1).values = [`DIRECTORIO DE PROVEEDORES AUTORIZADOS · ${PROCURA_CORPORATE_META.empresa}`];
  ws4.getRow(2).values = [
    'Código',
    'Razón Social',
    'RIF',
    'Categoría',
    'Contacto',
    'Teléfono',
    'Email',
    'Dirección Fiscal',
    'Banco',
    'Cuenta Bancaria',
    'Pago Móvil',
    'Condición Pago',
    'Autorizado',
    'Notas',
  ];
  ws4.getRow(2).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  suppliers.forEach((s, idx) => {
    ws4.getRow(3 + idx).values = [
      s.code,
      s.businessName,
      s.rif,
      s.category,
      s.contactName,
      s.phone,
      s.email,
      s.fiscalAddress,
      s.bankName,
      s.bankAccount,
      s.mobilePayInfo,
      s.paymentTerms,
      s.approved ? 'SI' : 'NO',
      s.notes,
    ];
  });

  // Sheet 7: Catalogos
  const ws5 = wb.addWorksheet('Catalogos', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws5.columns = [{ width: 24 }, { width: 42 }];
  ws5.getRow(1).values = [`CATÁLOGOS Y PARÁMETROS CORPORATIVOS · ${PROCURA_CORPORATE_META.empresa}`];
  ws5.getRow(2).values = ['Tipo', 'Valor'];
  ws5.getRow(2).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  const catRows: Array<[string, string]> = [
    ...catalogs.departments.map((v): [string, string] => ['Departamento', v]),
    ...catalogs.categories.map((v): [string, string] => ['Categoría', v]),
    ...catalogs.priorities.map((v): [string, string] => ['Prioridad', v]),
    ...catalogs.units.map((v): [string, string] => ['Unidad', v]),
    ['Parametro_BcvRateVes', String(catalogs.defaultBcvRateVes)],
    ['Parametro_PaymentTerms', catalogs.defaultPaymentTerms],
    ['Parametro_DeliveryDeadline', catalogs.defaultDeliveryDeadline],
  ];
  catRows.forEach(([t, v], idx) => {
    ws5.getRow(3 + idx).values = [t, v];
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerFileBlobDownload(
    blob,
    `Control_Indicadores_Procura_Master_2026_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

/* ============================================================================
 * MULTI-SHEET EXCEL CELL UNWRAPPING & IMPORT ENGINE
 * ============================================================================ */

function unwrapExcelCellValue(raw: ExcelJS.CellValue): unknown {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) return raw;
  if (typeof raw === 'object') {
    if ('result' in raw && raw.result !== undefined) {
      return unwrapExcelCellValue(raw.result as ExcelJS.CellValue);
    }
    if ('richText' in raw && Array.isArray(raw.richText)) {
      return raw.richText.map((part) => part.text ?? '').join('');
    }
    if ('text' in raw && typeof raw.text === 'string') {
      return raw.text;
    }
    if ('hyperlink' in raw) {
      return (raw as { text?: string; hyperlink: string }).text ?? raw.hyperlink;
    }
  }
  return raw;
}

function cellStr(row: ExcelJS.Row, col: number, fallback = ''): string {
  const val = unwrapExcelCellValue(row.getCell(col).value);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const s = String(val ?? '').trim();
  return s || fallback;
}

function cellNum(row: ExcelJS.Row, col: number, fallback = 0): number {
  const val = unwrapExcelCellValue(row.getCell(col).value);
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val ?? '').replace(/[$,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function cellDateYmd(row: ExcelJS.Row, col: number, fallback = ''): string {
  const val = unwrapExcelCellValue(row.getCell(col).value);
  if (val instanceof Date && Number.isFinite(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const s = String(val ?? '').trim();
  if (!s) return fallback;
  return s.slice(0, 10);
}

export interface ImportedProcuraWorkbookResult {
  masterItems?: ProcuraMasterItem[];
  requisitions?: ProcuraRequisitionDoc[];
  purchaseOrders?: ProcuraPurchaseOrderDoc[];
  suppliers?: ProcuraSupplierRecord[];
  catalogs?: ProcuraCatalogConfig;
  importedSheets: string[];
}

export async function importProcuraWorkbookFromXlsx(
  file: File
): Promise<ImportedProcuraWorkbookResult> {
  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  if (wb.worksheets.length === 0) {
    throw new Error('El archivo Excel no contiene hojas válidas.');
  }

  const result: ImportedProcuraWorkbookResult = { importedSheets: [] };

  // 1. Control_Maestro (or fallback sheet 0 if workbook doesn't use our named sheets)
  const wsMaster =
    wb.getWorksheet('Control_Maestro') ??
    (!wb.getWorksheet('Requisiciones') &&
    !wb.getWorksheet('Ordenes_Compra') &&
    !wb.getWorksheet('Proveedores')
      ? wb.worksheets[0]
      : undefined);

  if (wsMaster) {
    const imported: ProcuraMasterItem[] = [];
    let headerRowIdx = 1;
    wsMaster.eachRow((row, rowNumber) => {
      const firstVal = cellStr(row, 1).toLowerCase();
      const secondVal = cellStr(row, 2).toLowerCase();
      if (firstVal.includes('ítem') || firstVal.includes('item') || secondVal.includes('requisición')) {
        headerRowIdx = rowNumber;
      }
    });

    wsMaster.eachRow((row, rowNumber) => {
      if (rowNumber <= headerRowIdx) return;
      const reqNum = cellStr(row, 2);
      const desc = cellStr(row, 5);
      if (!reqNum && !desc) return;

      const itemNum = cellNum(row, 1, imported.length + 1);
      const qty = cellNum(row, 10, 1);
      const q1 = cellNum(row, 12, 0);
      const q2 = cellNum(row, 13, 0);
      const q3 = cellNum(row, 14, 0);
      const totalCell = cellNum(row, 15, 0);
      const status = (cellStr(row, 16, 'Pendiente') as ProcuraProcessStatus) || 'Pendiente';

      imported.push(
        recalculateMasterItem({
          id: `imp-${Date.now()}-${rowNumber}`,
          itemNumber: itemNum,
          requisitionNumber: reqNum || `ILE-00${300 + imported.length}`,
          department: (cellStr(row, 3, 'Operaciones') as ProcuraDepartment) || 'Operaciones',
          category: (cellStr(row, 4, 'Materiales Industriales') as ProcuraCategory) || 'Materiales Industriales',
          description: desc || 'Ítem importado',
          priority: (cellStr(row, 6, 'Normal') as ProcuraPriority) || 'Normal',
          requestDateYmd: cellDateYmd(row, 7, new Date().toISOString().slice(0, 10)),
          responseDateYmd: cellDateYmd(row, 8, ''),
          quantity: qty,
          unit: cellStr(row, 11, 'Pza'),
          quote1Usd: q1,
          quote2Usd: q2,
          quote3Usd: q3,
          totalEstimatedUsd: computeMasterBestTotalUsd({
            quantity: qty,
            quote1Usd: q1,
            quote2Usd: q2,
            quote3Usd: q3,
            totalEstimatedUsd: totalCell,
          }),
          status,
          selectedSupplier: cellStr(row, 17, 'Por Adjudicar'),
          observations: cellStr(row, 18, ''),
        })
      );
    });

    if (imported.length > 0) {
      result.masterItems = imported;
      result.importedSheets.push(wsMaster.name);
    }
  }

  // 2. Requisiciones
  const wsReq = wb.getWorksheet('Requisiciones');
  if (wsReq) {
    let headerIdx = 2;
    wsReq.eachRow((row, rowNumber) => {
      const c1 = cellStr(row, 1).toLowerCase();
      if (c1.includes('requisición') || c1.includes('requisicion')) {
        headerIdx = rowNumber;
      }
    });
    const isExtendedSchema = cellStr(wsReq.getRow(headerIdx), 2).toLowerCase().includes('fecha');
    const grouped = new Map<string, ProcuraRequisitionDoc>();

    wsReq.eachRow((row, rowNumber) => {
      if (rowNumber <= headerIdx) return;
      const code = cellStr(row, 1);
      if (!code) return;

      if (!grouped.has(code)) {
        grouped.set(code, {
          id: `req-imp-${Date.now()}-${grouped.size + 1}`,
          code,
          issueDateYmd: isExtendedSchema
            ? cellDateYmd(row, 2, new Date().toISOString().slice(0, 10))
            : new Date().toISOString().slice(0, 10),
          executionWeek: isExtendedSchema ? cellStr(row, 3, 'Semana Activa — 2026') : 'Semana Activa — 2026',
          requestingArea: (isExtendedSchema
            ? cellStr(row, 4, 'Operaciones')
            : 'Operaciones') as ProcuraDepartment,
          priority: (isExtendedSchema ? cellStr(row, 5, 'Alta') : 'Alta') as ProcuraPriority,
          currency: isExtendedSchema ? cellStr(row, 6, 'USD ($)') : 'USD ($)',
          applyIva: isExtendedSchema ? cellStr(row, 7, 'SI').toUpperCase() !== 'NO' : true,
          technicalNotes: isExtendedSchema
            ? cellStr(row, 24, '')
            : 'Importado desde hoja Excel Requisiciones.',
          lines: [],
          signatories: {
            solicitadoNombre: PROCURA_CORPORATE_META.firmas.solicitadoPor.nombre,
            solicitadoCargo: PROCURA_CORPORATE_META.firmas.solicitadoPor.cargo,
            elaboradoNombre: PROCURA_CORPORATE_META.firmas.elaboradoPor.nombre,
            elaboradoCargo: PROCURA_CORPORATE_META.firmas.elaboradoPor.cargo,
            verificadoNombre: PROCURA_CORPORATE_META.firmas.verificadoPor.nombre,
            verificadoCargo: PROCURA_CORPORATE_META.firmas.verificadoPor.cargo,
            aprobadoNombre: PROCURA_CORPORATE_META.firmas.aprobadoPor.nombre,
            aprobadoCargo: PROCURA_CORPORATE_META.firmas.aprobadoPor.cargo,
          },
        });
      }

      const off = isExtendedSchema ? 6 : 0;
      const docRef = grouped.get(code)!;
      const line: ProcuraRequisitionLine = {
        id: `rl-imp-${Date.now()}-${rowNumber}`,
        itemNumber: cellNum(row, 2 + off, docRef.lines.length + 1),
        requisitionRef: cellStr(row, 3 + off, ''),
        description: cellStr(row, 4 + off, 'Ítem importado'),
        category: (cellStr(row, 5 + off, 'Materiales Industriales') as ProcuraCategory) || 'Materiales Industriales',
        quantity: cellNum(row, 6 + off, 1),
        unit: cellStr(row, 7 + off, 'Pza'),
        supplier1: cellStr(row, 8 + off, ''),
        quote1UnitUsd: cellNum(row, 9 + off, 0),
        supplier2: cellStr(row, 10 + off, ''),
        quote2UnitUsd: cellNum(row, 11 + off, 0),
        supplier3: cellStr(row, 12 + off, ''),
        quote3UnitUsd: cellNum(row, 13 + off, 0),
        awardedSupplier: cellStr(row, 16 + off, 'Por Definir'),
        status: (cellStr(row, 17 + off, 'Pendiente por Cotizar') as ProcuraRequisitionLine['status']) || 'Pendiente por Cotizar',
      };
      docRef.lines.push(line);
    });

    if (grouped.size > 0) {
      result.requisitions = Array.from(grouped.values());
      result.importedSheets.push(wsReq.name);
    }
  }

  // 3. Ordenes_Compra + Ordenes_Compra_Detalle
  const wsOc = wb.getWorksheet('Ordenes_Compra');
  if (wsOc) {
    let headerIdx = 2;
    wsOc.eachRow((row, rowNumber) => {
      if (cellStr(row, 1).toLowerCase().includes('oc')) headerIdx = rowNumber;
    });
    const isExtendedOc = cellStr(wsOc.getRow(headerIdx), 6).toLowerCase().includes('dirección');
    const linesByOc = new Map<string, ProcuraPurchaseOrderLine[]>();

    const wsOcDet = wb.getWorksheet('Ordenes_Compra_Detalle');
    if (wsOcDet) {
      let detHeader = 2;
      wsOcDet.eachRow((row, rowNumber) => {
        if (cellStr(row, 1).toLowerCase().includes('oc')) detHeader = rowNumber;
      });
      wsOcDet.eachRow((row, rowNumber) => {
        if (rowNumber <= detHeader) return;
        const ocNumber = cellStr(row, 1);
        if (!ocNumber) return;
        const arr = linesByOc.get(ocNumber) ?? [];
        arr.push({
          id: `ocl-imp-${Date.now()}-${rowNumber}`,
          itemNumber: cellNum(row, 2, arr.length + 1),
          partNumber: cellStr(row, 3, ''),
          description: cellStr(row, 4, 'Ítem importado'),
          equipmentApplication: cellStr(row, 5, 'Tanques PD Guatire'),
          quantity: cellNum(row, 6, 1),
          unit: cellStr(row, 7, 'Pza'),
          unitPriceUsd: cellNum(row, 8, 0),
          discountPct: cellNum(row, 9, 0),
        });
        linesByOc.set(ocNumber, arr);
      });
    }

    const ocs: ProcuraPurchaseOrderDoc[] = [];
    wsOc.eachRow((row, rowNumber) => {
      if (rowNumber <= headerIdx) return;
      const ocNumber = cellStr(row, 1);
      if (!ocNumber) return;
      const attachedLines = linesByOc.get(ocNumber) ?? [];
      if (isExtendedOc) {
        ocs.push({
          id: `oc-imp-${Date.now()}-${rowNumber}`,
          ocNumber,
          issueDateYmd: cellDateYmd(row, 2, new Date().toISOString().slice(0, 10)),
          requisitionCode: cellStr(row, 3, ''),
          supplierId: '',
          supplierName: cellStr(row, 4, 'Proveedor por Definir'),
          supplierRif: cellStr(row, 5, ''),
          supplierFiscalAddress: cellStr(row, 6, ''),
          supplierContact: cellStr(row, 7, ''),
          supplierPhoneEmail: cellStr(row, 8, ''),
          paymentCondition: cellStr(row, 9, 'Contado / Transferencia'),
          deliveryAddress: cellStr(row, 10, PROCURA_CORPORATE_META.lugarEntrega),
          companyReceiver: cellStr(row, 11, PROCURA_CORPORATE_META.receptorEmpresa),
          bankAccountToTransfer: cellStr(row, 12, ''),
          bankHolderOrMobilePay: cellStr(row, 13, ''),
          supplierQuoteRef: cellStr(row, 14, ''),
          currency: cellStr(row, 15, 'USD ($)'),
          bcvRateVes: cellNum(row, 16, 0),
          status: (cellStr(row, 17, 'Emitida') as PurchaseOrderStatus) || 'Emitida',
          deliveryDeadline: cellStr(row, 18, '48 horas en Terrinca'),
          applyIva: cellStr(row, 19, 'SI').toUpperCase() !== 'NO',
          freightUsd: cellNum(row, 20, 0),
          billingClause: cellStr(row, 25, ''),
          warrantyClause: cellStr(row, 26, ''),
          lines: attachedLines,
        });
      } else {
        ocs.push({
          id: `oc-imp-${Date.now()}-${rowNumber}`,
          ocNumber,
          issueDateYmd: cellDateYmd(row, 2, new Date().toISOString().slice(0, 10)),
          requisitionCode: cellStr(row, 5, ''),
          supplierId: '',
          supplierName: cellStr(row, 3, 'Proveedor por Definir'),
          supplierRif: cellStr(row, 4, ''),
          supplierFiscalAddress: '',
          supplierContact: '',
          supplierPhoneEmail: '',
          paymentCondition: 'Contado / Transferencia',
          deliveryAddress: PROCURA_CORPORATE_META.lugarEntrega,
          companyReceiver: PROCURA_CORPORATE_META.receptorEmpresa,
          bankAccountToTransfer: '',
          bankHolderOrMobilePay: '',
          supplierQuoteRef: '',
          currency: 'USD ($)',
          bcvRateVes: 0,
          status: (cellStr(row, 10, 'Emitida') as PurchaseOrderStatus) || 'Emitida',
          deliveryDeadline: '48 horas en Terrinca',
          applyIva: cellNum(row, 7, 0) > 0,
          freightUsd: cellNum(row, 8, 0),
          billingClause: '',
          warrantyClause: '',
          lines: attachedLines,
        });
      }
    });

    if (ocs.length > 0) {
      result.purchaseOrders = ocs;
      result.importedSheets.push(wsOc.name);
      if (wsOcDet) result.importedSheets.push(wsOcDet.name);
    }
  }

  // 4. Proveedores
  const wsSup = wb.getWorksheet('Proveedores');
  if (wsSup) {
    let headerIdx = 2;
    wsSup.eachRow((row, rowNumber) => {
      if (cellStr(row, 1).toLowerCase().includes('código') || cellStr(row, 1).toLowerCase().includes('codigo')) {
        headerIdx = rowNumber;
      }
    });
    const isExtendedSup = cellStr(wsSup.getRow(headerIdx), 7).toLowerCase().includes('email');
    const sups: ProcuraSupplierRecord[] = [];
    wsSup.eachRow((row, rowNumber) => {
      if (rowNumber <= headerIdx) return;
      const businessName = cellStr(row, 2);
      if (!businessName) return;
      if (isExtendedSup) {
        sups.push({
          id: `sup-imp-${Date.now()}-${rowNumber}`,
          code: cellStr(row, 1, `PROV-${String(sups.length + 1).padStart(3, '0')}`),
          businessName,
          rif: cellStr(row, 3, ''),
          category: cellStr(row, 4, ''),
          contactName: cellStr(row, 5, ''),
          phone: cellStr(row, 6, ''),
          email: cellStr(row, 7, ''),
          fiscalAddress: cellStr(row, 8, ''),
          bankName: cellStr(row, 9, ''),
          bankAccount: cellStr(row, 10, ''),
          mobilePayInfo: cellStr(row, 11, ''),
          paymentTerms: cellStr(row, 12, 'Contado / Transferencia'),
          approved: cellStr(row, 13, 'SI').toUpperCase() !== 'NO',
          notes: cellStr(row, 14, ''),
        });
      } else {
        sups.push({
          id: `sup-imp-${Date.now()}-${rowNumber}`,
          code: cellStr(row, 1, `PROV-${String(sups.length + 1).padStart(3, '0')}`),
          businessName,
          rif: cellStr(row, 3, ''),
          category: cellStr(row, 4, ''),
          contactName: cellStr(row, 5, ''),
          phone: cellStr(row, 6, ''),
          email: '',
          fiscalAddress: '',
          bankName: cellStr(row, 7, ''),
          bankAccount: cellStr(row, 8, ''),
          mobilePayInfo: '',
          paymentTerms: 'Contado / Transferencia',
          approved: true,
          notes: '',
        });
      }
    });
    if (sups.length > 0) {
      result.suppliers = sups;
      result.importedSheets.push(wsSup.name);
    }
  }

  // 5. Catalogos
  const wsCat = wb.getWorksheet('Catalogos');
  if (wsCat) {
    const defCat = buildDefaultCatalogs();
    const depts: string[] = [];
    const cats: string[] = [];
    const prios: string[] = [];
    const units: string[] = [];
    let bcv = defCat.defaultBcvRateVes;
    let terms = defCat.defaultPaymentTerms;
    let deadline = defCat.defaultDeliveryDeadline;

    wsCat.eachRow((row, rowNumber) => {
      if (rowNumber <= 2) return;
      const t = cellStr(row, 1);
      const v = cellStr(row, 2);
      if (!t || !v) return;
      if (t === 'Departamento') depts.push(v);
      else if (t === 'Categoría') cats.push(v);
      else if (t === 'Prioridad') prios.push(v);
      else if (t === 'Unidad') units.push(v);
      else if (t === 'Parametro_BcvRateVes') {
        const n = Number(v);
        if (Number.isFinite(n) && n >= 0) bcv = n;
      } else if (t === 'Parametro_PaymentTerms') terms = v;
      else if (t === 'Parametro_DeliveryDeadline') deadline = v;
    });

    result.catalogs = {
      departments: depts.length > 0 ? depts : defCat.departments,
      categories: cats.length > 0 ? cats : defCat.categories,
      priorities: prios.length > 0 ? prios : defCat.priorities,
      units: units.length > 0 ? units : defCat.units,
      defaultBcvRateVes: bcv,
      defaultPaymentTerms: terms,
      defaultDeliveryDeadline: deadline,
    };
    result.importedSheets.push(wsCat.name);
  }

  if (result.importedSheets.length === 0) {
    throw new Error('No se encontraron hojas o registros válidos de Procura en el archivo Excel.');
  }

  return result;
}

export async function importMasterItemsFromXlsxFile(file: File): Promise<ProcuraMasterItem[]> {
  const res = await importProcuraWorkbookFromXlsx(file);
  if (!res.masterItems || res.masterItems.length === 0) {
    throw new Error('No se encontraron filas de ítems válidas en Control_Maestro.');
  }
  return res.masterItems;
}
