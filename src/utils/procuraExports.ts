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
  ProcuraCategory,
  ProcuraDepartment,
  ProcuraMasterItem,
  ProcuraPriority,
  ProcuraProcessStatus,
  ProcuraPurchaseOrderDoc,
  ProcuraRequisitionDoc,
  ProcuraSupplierRecord,
  computeMasterBestTotalUsd,
  computeProcuraMasterKpis,
  computePurchaseOrderTotals,
  computeRequisitionLineBestUnitUsd,
  computeRequisitionTotals,
  computeResponseDays,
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

/* ============================================================================
 * 1. PDF EXPORTS (LETTER / OFICIO CLEAN CORPORATE LAYOUTS)
 * ============================================================================ */

export function exportProcuraMasterPdf(
  items: ProcuraMasterItem[],
  paperFormat: 'letter' | 'legal' = 'letter'
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: paperFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const kpis = computeProcuraMasterKpis(items);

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
  const totals = computeRequisitionTotals(req);

  // Header Box
  doc.setFillColor(15, 23, 42);
  doc.rect(10, 8, pageW - 20, 20, 'F');
  drawOfficialLogoInPdf(doc, 12, 9.5, 32, 17, true);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('SOLICITUD DE REQUERIMIENTOS Y ANÁLISIS DE PROCURA', 48, 15);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${PROCURA_CORPORATE_META.empresa}  |  RIF: ${PROCURA_CORPORATE_META.rif}  |  ${PROCURA_CORPORATE_META.departamento}`,
    48,
    20
  );
  doc.setFontSize(7.5);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `Proyecto: ${PROCURA_CORPORATE_META.proyecto} · Contrato ${PROCURA_CORPORATE_META.contrato}`,
    48,
    25
  );

  // Requisition Badge Right
  doc.setFillColor(3, 105, 161);
  doc.roundedRect(pageW - 62, 10, 50, 16, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('N° DE REQUISICIÓN', pageW - 37, 15.2, { align: 'center' });
  doc.setFontSize(10);
  doc.text(req.code, pageW - 37, 22, { align: 'center' });

  // Metadata strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(10, 30, pageW - 20, 11, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Ubicación: `, 13, 34.5);
  doc.setFont('helvetica', 'normal');
  doc.text(PROCURA_CORPORATE_META.ubicacion, 28, 34.5);

  doc.setFont('helvetica', 'bold');
  doc.text(`Fecha Emisión: `, 115, 34.5);
  doc.setFont('helvetica', 'normal');
  doc.text(req.issueDateYmd, 137, 34.5);

  doc.setFont('helvetica', 'bold');
  doc.text(`Semana: `, 165, 34.5);
  doc.setFont('helvetica', 'normal');
  doc.text(req.executionWeek, 178, 34.5);

  doc.setFont('helvetica', 'bold');
  doc.text(`Área Solicitante: `, 13, 39);
  doc.setFont('helvetica', 'normal');
  doc.text(req.requestingArea, 37, 39);

  doc.setFont('helvetica', 'bold');
  doc.text(`Prioridad: `, 115, 39);
  doc.setFont('helvetica', 'normal');
  doc.text(req.priority, 130, 39);

  doc.setFont('helvetica', 'bold');
  doc.text(`Moneda: `, 165, 39);
  doc.setFont('helvetica', 'normal');
  doc.text(req.currency, 178, 39);

  autoTable(doc, {
    startY: 43,
    margin: { left: 10, right: 10, bottom: 12 },
    head: [[
      'Ítem',
      'N° Req.',
      'Descripción Técnica y Equivalencias',
      'Categoría',
      'Cant.',
      'Und.',
      'Prov. Cotiz. 1',
      'C1 Unit ($)',
      'Prov. Cotiz. 2',
      'C2 Unit ($)',
      'Prov. Cotiz. 3',
      'C3 Unit ($)',
      'Mejor Unit.',
      'Total Est.',
      'Proveedor Adjudicado',
      'Estatus',
    ]],
    body: req.lines.map((l) => {
      const best = computeRequisitionLineBestUnitUsd(l);
      const rowTotal = Math.round(best * l.quantity * 100) / 100;
      return [
        l.itemNumber,
        l.requisitionRef,
        l.description,
        l.category,
        l.quantity,
        l.unit,
        l.supplier1 || '—',
        l.quote1UnitUsd > 0 ? fmtUsd(l.quote1UnitUsd) : '—',
        l.supplier2 || '—',
        l.quote2UnitUsd > 0 ? fmtUsd(l.quote2UnitUsd) : '—',
        l.supplier3 || '—',
        l.quote3UnitUsd > 0 ? fmtUsd(l.quote3UnitUsd) : '—',
        best > 0 ? fmtUsd(best) : '—',
        rowTotal > 0 ? fmtUsd(rowTotal) : '—',
        l.awardedSupplier || 'Por Definir',
        l.status,
      ];
    }),
    styles: { fontSize: 6.2, cellPadding: 1.3, textColor: [15, 23, 42], overflow: 'linebreak' },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold', fontSize: 6.3 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { cellWidth: 15 },
      2: { cellWidth: 42 },
      3: { cellWidth: 16 },
      4: { halign: 'right', cellWidth: 9 },
      5: { halign: 'center', cellWidth: 9 },
      6: { cellWidth: 20 },
      7: { halign: 'right', cellWidth: 13 },
      8: { cellWidth: 20 },
      9: { halign: 'right', cellWidth: 13 },
      10: { cellWidth: 18 },
      11: { halign: 'right', cellWidth: 13 },
      12: { halign: 'right', cellWidth: 14, fontStyle: 'bold' },
      13: { halign: 'right', cellWidth: 15, fontStyle: 'bold' },
      14: { cellWidth: 22 },
      15: { cellWidth: 16, halign: 'center' },
    },
  });

  // Footer Summary + Totals + Signatures (ensure enough space)
  let finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;
  if (finalY + 56 > pageH - 10) {
    doc.addPage();
    finalY = 14;
  } else {
    finalY += 4;
  }

  // Left: Item Counts Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(10, finalY, 85, 20, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('RESUMEN DE REQUERIMIENTO', 13, finalY + 5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Total Ítems Requeridos: ${totals.totalItems}`, 13, finalY + 10);
  doc.text(`Ítems Cotizados / Adjudicados: ${totals.quotedOrAwardedCount}`, 13, finalY + 14);
  doc.text(`Ítems Pendientes por Cotizar: ${totals.pendingCount}`, 13, finalY + 18);

  // Center: Observations Box
  doc.rect(98, finalY, pageW - 180, 20, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.text('OBSERVACIONES TÉCNICAS Y JUSTIFICACIÓN DE ADJUDICACIÓN', 101, finalY + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  const obsLines = doc.splitTextToSize(req.technicalNotes, pageW - 186);
  doc.text(obsLines.slice(0, 4), 101, finalY + 9.5);

  // Right: Financial Totals
  const totX = pageW - 79;
  doc.setFillColor(241, 245, 249);
  doc.rect(totX, finalY, 69, 20, 'FD');
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('SUBTOTAL ESTIMADO:', totX + 3, finalY + 5.5);
  doc.text(fmtUsd(totals.subtotalUsd), pageW - 13, finalY + 5.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.text('IVA (16%) — SI APLICA:', totX + 3, finalY + 11);
  doc.text(fmtUsd(totals.ivaUsd), pageW - 13, finalY + 11, { align: 'right' });

  doc.setFillColor(15, 23, 42);
  doc.rect(totX, finalY + 13.5, 69, 6.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL GENERAL ESTIMADO:', totX + 3, finalY + 18);
  doc.text(fmtUsd(totals.totalUsd), pageW - 13, finalY + 18, { align: 'right' });

  // 4 Signature Blocks
  const sigY = finalY + 25;
  const sigW = (pageW - 20 - 9) / 4;
  const sigs = [
    { role: 'SOLICITADO POR', name: req.signatories.solicitadoNombre, title: req.signatories.solicitadoCargo },
    { role: 'ELABORADO / REVISADO POR', name: req.signatories.elaboradoNombre, title: req.signatories.elaboradoCargo },
    { role: 'VERIFICADO POR ING. RESIDENTE', name: req.signatories.verificadoNombre, title: req.signatories.verificadoCargo },
    { role: 'APROBADO POR', name: req.signatories.aprobadoNombre, title: req.signatories.aprobadoCargo },
  ];

  sigs.forEach((s, idx) => {
    const x = 10 + idx * (sigW + 3);
    doc.setDrawColor(148, 163, 184);
    doc.rect(x, sigY, sigW, 22);
    doc.setFillColor(241, 245, 249);
    doc.rect(x, sigY, sigW, 5.5, 'F');
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(s.role, x + sigW / 2, sigY + 3.8, { align: 'center' });

    doc.line(x + 6, sigY + 14.5, x + sigW - 6, sigY + 14.5);
    doc.setFontSize(7.5);
    doc.text(s.name, x + sigW / 2, sigY + 17.8, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text(s.title, x + sigW / 2, sigY + 21, { align: 'center' });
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
  const totals = computePurchaseOrderTotals(oc);

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(12, 10, pageW - 24, 22, 'F');
  drawOfficialLogoInPdf(doc, 14, 12, 32, 18, true);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('ORDEN DE COMPRA / SERVICIO', 50, 17);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`${PROCURA_CORPORATE_META.empresa} · RIF: ${PROCURA_CORPORATE_META.rif}`, 50, 22);
  doc.setFontSize(7);
  doc.setTextColor(203, 213, 225);
  doc.text(`Contrato: ${PROCURA_CORPORATE_META.contrato} · Tanques PD Guatire`, 50, 27);

  doc.setFillColor(3, 105, 161);
  doc.roundedRect(pageW - 56, 12, 42, 18, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('N° ORDEN DE COMPRA', pageW - 35, 17, { align: 'center' });
  doc.setFontSize(10);
  doc.text(oc.ocNumber, pageW - 35, 23.5, { align: 'center' });
  doc.setFontSize(6.5);
  doc.text(`Estatus: ${oc.status.toUpperCase()}`, pageW - 35, 27.8, { align: 'center' });

  // 2-Column Supplier & Bank Grid
  const colW = (pageW - 26) / 2;
  const gridY = 35;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(12, gridY, colW, 44, 'FD');
  doc.rect(14 + colW, gridY, colW, 44, 'FD');

  doc.setFillColor(226, 232, 240);
  doc.rect(12, gridY, colW, 6, 'F');
  doc.rect(14 + colW, gridY, colW, 6, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('DATOS DEL PROVEEDOR ADJUDICADO Y ENTREGA', 14.5, gridY + 4.2);
  doc.text('EMISIÓN Y DATOS BANCARIOS DE PAGO', 16.5 + colW, gridY + 4.2);

  doc.setFontSize(7);
  const drawKv = (x: number, y: number, k: string, v: string, maxW: number) => {
    doc.setFont('helvetica', 'bold');
    doc.text(k, x, y);
    const kW = doc.getTextWidth(k) + 1;
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(v || '—', maxW - kW);
    doc.text(lines.slice(0, 2), x + kW, y);
  };

  drawKv(14.5, gridY + 10.5, 'Razón Social: ', oc.supplierName, colW - 5);
  drawKv(14.5, gridY + 16.5, 'RIF / ID Fiscal: ', oc.supplierRif, colW - 5);
  drawKv(14.5, gridY + 21, 'Dirección Fiscal: ', oc.supplierFiscalAddress, colW - 5);
  drawKv(14.5, gridY + 27, 'Contacto / Telf.: ', `${oc.supplierContact} · ${oc.supplierPhoneEmail}`, colW - 5);
  drawKv(14.5, gridY + 32, 'Cond. de Pago: ', oc.paymentCondition, colW - 5);
  drawKv(14.5, gridY + 37, 'Lugar Entrega: ', oc.deliveryAddress, colW - 5);
  drawKv(14.5, gridY + 42.5, 'Recibe: ', oc.companyReceiver, colW - 5);

  drawKv(16.5 + colW, gridY + 10.5, 'Fecha Emisión: ', oc.issueDateYmd, colW - 5);
  drawKv(16.5 + colW, gridY + 15.5, 'Req. Origen: ', oc.requisitionCode || 'Directa', colW - 5);
  drawKv(16.5 + colW, gridY + 20.5, 'Cuenta Transferir: ', oc.bankAccountToTransfer, colW - 5);
  drawKv(16.5 + colW, gridY + 26.5, 'Titular / Pago Móvil: ', oc.bankHolderOrMobilePay, colW - 5);
  drawKv(16.5 + colW, gridY + 32.5, 'N° Cotiz. Prov.: ', oc.supplierQuoteRef, colW - 5);
  drawKv(16.5 + colW, gridY + 37.5, 'Moneda / Tasa BCV: ', `${oc.currency} · ${oc.bcvRateVes.toFixed(2)} Bs/$`, colW - 5);
  drawKv(16.5 + colW, gridY + 42.5, 'Plazo Entrega: ', oc.deliveryDeadline, colW - 5);

  autoTable(doc, {
    startY: 82,
    margin: { left: 12, right: 12, bottom: 14 },
    head: [[
      'Ítem',
      'N° de Parte',
      'Descripción Técnica y Especificaciones',
      'Equipo / Aplicación',
      'Cant.',
      'Und.',
      'Precio Unit.',
      'Desc.%',
      'Subtotal Neto',
    ]],
    body: oc.lines.map((l) => {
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
    }),
    styles: { fontSize: 7.2, cellPadding: 2, textColor: [15, 23, 42], overflow: 'linebreak' },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold', fontSize: 7.2 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 21 },
      2: { cellWidth: 54 },
      3: { cellWidth: 36 },
      4: { halign: 'right', cellWidth: 11 },
      5: { halign: 'center', cellWidth: 11 },
      6: { halign: 'right', cellWidth: 19 },
      7: { halign: 'right', cellWidth: 12 },
      8: { halign: 'right', cellWidth: 19, fontStyle: 'bold' },
    },
  });

  let finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 160;
  if (finalY + 72 > pageH - 12) {
    doc.addPage();
    finalY = 14;
  } else {
    finalY += 5;
  }

  // Left: Clauses
  const clauseW = pageW - 24 - 72;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(12, finalY, clauseW, 38, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('CLÁUSULAS DE FACTURACIÓN Y GARANTÍA', 15, finalY + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  const c1 = doc.splitTextToSize(`• Facturación: ${oc.billingClause}`, clauseW - 6);
  const c2 = doc.splitTextToSize(`• Garantía y Calidad: ${oc.warrantyClause}`, clauseW - 6);
  doc.text(c1.slice(0, 3), 15, finalY + 10.5);
  doc.text(c2.slice(0, 3), 15, finalY + 24);

  // Right: Totals Block
  const totX = 12 + clauseW + 4;
  const totW = 68;
  doc.setFillColor(248, 250, 252);
  doc.rect(totX, finalY, totW, 38, 'FD');
  const tRows: Array<[string, string, boolean?]> = [
    ['SUBTOTAL BRUTO:', fmtUsd(totals.grossSubtotalUsd)],
    ['DESCUENTO COMERCIAL (-):', fmtUsd(totals.totalDiscountUsd)],
    ['BASE IMPONIBLE / NETO:', fmtUsd(totals.netTaxableUsd)],
    ['FLETE / TRANSPORTE (+):', fmtUsd(totals.freightUsd)],
    ['IVA (16%) — SENIAT:', fmtUsd(totals.ivaUsd)],
    ['TOTAL ORDEN DE COMPRA:', fmtUsd(totals.totalUsd), true],
    [`EQUIV. REF. (${oc.bcvRateVes.toFixed(2)} Bs):`, fmtVes(totals.equivalentVes)],
  ];
  tRows.forEach(([lbl, val, highlight], idx) => {
    const ry = finalY + 5 + idx * 4.8;
    if (highlight) {
      doc.setFillColor(15, 23, 42);
      doc.rect(totX, ry - 3.4, totW, 4.8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
    } else {
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', idx === 2 ? 'bold' : 'normal');
    }
    doc.setFontSize(6.8);
    doc.text(lbl, totX + 2.5, ry);
    doc.text(val, totX + totW - 2.5, ry, { align: 'right' });
  });

  // Signatures
  const sigY = finalY + 44;
  const sigW = (pageW - 24 - 9) / 4;
  const sigs = [
    { role: 'ELABORADO POR', name: PROCURA_CORPORATE_META.firmas.elaboradoPor.nombre, cargo: PROCURA_CORPORATE_META.firmas.elaboradoPor.cargo },
    { role: 'VERIFICADO RESIDENTE', name: PROCURA_CORPORATE_META.firmas.verificadoPor.nombre, cargo: PROCURA_CORPORATE_META.firmas.verificadoPor.cargo },
    { role: 'APROBADO POR', name: PROCURA_CORPORATE_META.firmas.aprobadoPor.nombre, cargo: PROCURA_CORPORATE_META.firmas.aprobadoPor.cargo },
    { role: 'RECIBIDO PROVEEDOR', name: oc.supplierContact || 'Proveedor', cargo: oc.supplierRif },
  ];
  sigs.forEach((s, idx) => {
    const x = 12 + idx * (sigW + 3);
    doc.setDrawColor(148, 163, 184);
    doc.rect(x, sigY, sigW, 20);
    doc.setFillColor(241, 245, 249);
    doc.rect(x, sigY, sigW, 5, 'F');
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.text(s.role, x + sigW / 2, sigY + 3.5, { align: 'center' });
    doc.line(x + 5, sigY + 13, x + sigW - 5, sigY + 13);
    doc.setFontSize(7);
    doc.text(s.name, x + sigW / 2, sigY + 16.2, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.text(s.cargo, x + sigW / 2, sigY + 19, { align: 'center' });
  });

  doc.save(`${oc.ocNumber}.pdf`);
}

/* ============================================================================
 * 2. WORD (.docx) EXPORTS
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
  }
): TableCell {
  return new TableCell({
    columnSpan: opts?.colSpan,
    shading: opts?.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    },
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        spacing: { before: 40, after: 40 },
        children: [
          new TextRun({
            text,
            bold: opts?.bold,
            color: opts?.color ?? '0F172A',
            size: (opts?.sizePt ?? 8) * 2,
          }),
        ],
      }),
    ],
  });
}

export async function exportProcuraRequisitionDocx(req: ProcuraRequisitionDoc): Promise<void> {
  const totals = computeRequisitionTotals(req);
  const logoBytes = base64ToUint8Array(getOfficialLogoBase64());

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    data: logoBytes,
                    type: 'png',
                    transformation: { width: 110, height: 55 },
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 58, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F172A' },
            children: [
              new Paragraph({
                spacing: { before: 60, after: 30 },
                children: [
                  new TextRun({
                    text: 'SOLICITUD DE REQUERIMIENTOS Y ANÁLISIS DE PROCURA',
                    bold: true,
                    color: 'FFFFFF',
                    size: 22,
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `${PROCURA_CORPORATE_META.empresa} · RIF: ${PROCURA_CORPORATE_META.rif} · ${PROCURA_CORPORATE_META.departamento}`,
                    color: 'E2E8F0',
                    size: 16,
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `Proyecto: ${PROCURA_CORPORATE_META.proyecto} · Contrato ${PROCURA_CORPORATE_META.contrato}`,
                    color: 'CBD5E1',
                    size: 14,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 22, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0369A1' },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 60, after: 20 },
                children: [new TextRun({ text: 'N° DE REQUISICIÓN', bold: true, color: 'FFFFFF', size: 15 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: req.code, bold: true, color: 'FFFFFF', size: 20 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: `${req.issueDateYmd} · ${req.priority}`, color: 'E0F2FE', size: 14 })],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          docxCell(`Ubicación: ${PROCURA_CORPORATE_META.ubicacion}`, { fill: 'F8FAFC', sizePt: 8 }),
          docxCell(`Semana: ${req.executionWeek}`, { fill: 'F8FAFC', sizePt: 8 }),
          docxCell(`Área: ${req.requestingArea}`, { fill: 'F8FAFC', sizePt: 8 }),
          docxCell(`Moneda: ${req.currency}`, { fill: 'F8FAFC', sizePt: 8 }),
        ],
      }),
    ],
  });

  const itemsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          'Ítem',
          'N° Req.',
          'Descripción Técnica',
          'Categoría',
          'Cant.',
          'Und.',
          'Prov. 1 / C1',
          'Prov. 2 / C2',
          'Prov. 3 / C3',
          'Mejor Unit.',
          'Total Est.',
          'Adjudicado / Estatus',
        ].map((h) => docxCell(h, { bold: true, fill: '1E293B', color: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 7.5 })),
      }),
      ...req.lines.map((l, idx) => {
        const fill = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
        const best = computeRequisitionLineBestUnitUsd(l);
        const total = Math.round(best * l.quantity * 100) / 100;
        return new TableRow({
          children: [
            docxCell(String(l.itemNumber), { fill, align: AlignmentType.CENTER, sizePt: 7.5 }),
            docxCell(l.requisitionRef, { fill, sizePt: 7.5 }),
            docxCell(l.description, { fill, sizePt: 7.5 }),
            docxCell(l.category, { fill, sizePt: 7.5 }),
            docxCell(String(l.quantity), { fill, align: AlignmentType.RIGHT, sizePt: 7.5 }),
            docxCell(l.unit, { fill, align: AlignmentType.CENTER, sizePt: 7.5 }),
            docxCell(`${l.supplier1 || '—'}\n${l.quote1UnitUsd > 0 ? fmtUsd(l.quote1UnitUsd) : '—'}`, { fill, sizePt: 7 }),
            docxCell(`${l.supplier2 || '—'}\n${l.quote2UnitUsd > 0 ? fmtUsd(l.quote2UnitUsd) : '—'}`, { fill, sizePt: 7 }),
            docxCell(`${l.supplier3 || '—'}\n${l.quote3UnitUsd > 0 ? fmtUsd(l.quote3UnitUsd) : '—'}`, { fill, sizePt: 7 }),
            docxCell(best > 0 ? fmtUsd(best) : '—', { fill, bold: true, align: AlignmentType.RIGHT, sizePt: 7.5 }),
            docxCell(total > 0 ? fmtUsd(total) : '—', { fill, bold: true, align: AlignmentType.RIGHT, sizePt: 7.5 }),
            docxCell(`${l.awardedSupplier}\n(${l.status})`, { fill, sizePt: 7 }),
          ],
        });
      }),
    ],
  });

  const totalsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          docxCell(
            `Total Ítems: ${totals.totalItems} | Cotizados/Adj.: ${totals.quotedOrAwardedCount} | Pendientes: ${totals.pendingCount}\nObservaciones: ${req.technicalNotes}`,
            { fill: 'F8FAFC', sizePt: 8 }
          ),
          docxCell(
            `SUBTOTAL ESTIMADO: ${fmtUsd(totals.subtotalUsd)}\nIVA (16%) — SI APLICA: ${fmtUsd(totals.ivaUsd)}\nTOTAL GENERAL ESTIMADO: ${fmtUsd(totals.totalUsd)}`,
            { fill: 'EFF6FF', bold: true, align: AlignmentType.RIGHT, sizePt: 8.5 }
          ),
        ],
      }),
    ],
  });

  const sigTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          docxCell(`SOLICITADO POR\n\n${req.signatories.solicitadoNombre}\n${req.signatories.solicitadoCargo}`, { align: AlignmentType.CENTER, fill: 'F8FAFC', sizePt: 8 }),
          docxCell(`ELABORADO / REVISADO POR\n\n${req.signatories.elaboradoNombre}\n${req.signatories.elaboradoCargo}`, { align: AlignmentType.CENTER, fill: 'F8FAFC', sizePt: 8 }),
          docxCell(`VERIFICADO POR ING. RESIDENTE\n\n${req.signatories.verificadoNombre}\n${req.signatories.verificadoCargo}`, { align: AlignmentType.CENTER, fill: 'F8FAFC', sizePt: 8 }),
          docxCell(`APROBADO POR\n\n${req.signatories.aprobadoNombre}\n${req.signatories.aprobadoCargo}`, { align: AlignmentType.CENTER, fill: 'F8FAFC', sizePt: 8 }),
        ],
      }),
    ],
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
            margin: { top: 600, bottom: 600, left: 600, right: 600 },
          },
        },
        children: [
          headerTable,
          new Paragraph({ text: '' }),
          metaTable,
          new Paragraph({ text: '' }),
          itemsTable,
          new Paragraph({ text: '' }),
          totalsTable,
          new Paragraph({ text: '' }),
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

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 22, type: WidthType.PERCENTAGE },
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
            width: { size: 52, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0F172A' },
            children: [
              new Paragraph({
                spacing: { before: 40, after: 20 },
                children: [new TextRun({ text: 'ORDEN DE COMPRA / SERVICIO', bold: true, color: 'FFFFFF', size: 24 })],
              }),
              new Paragraph({
                children: [new TextRun({ text: `${PROCURA_CORPORATE_META.empresa} · RIF: ${PROCURA_CORPORATE_META.rif}`, color: 'E2E8F0', size: 16 })],
              }),
              new Paragraph({
                children: [new TextRun({ text: `Contrato: ${PROCURA_CORPORATE_META.contrato} · Tanques PD Guatire`, color: 'CBD5E1', size: 14 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 26, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: '0369A1' },
            children: [
              new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'N° ORDEN DE COMPRA', bold: true, color: 'FFFFFF', size: 14 })] }),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: oc.ocNumber, bold: true, color: 'FFFFFF', size: 20 })] }),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Estatus: ${oc.status}`, color: 'E0F2FE', size: 14 })] }),
            ],
          }),
        ],
      }),
    ],
  });

  const infoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          docxCell('PROVEEDOR ADJUDICADO Y ENTREGA', { bold: true, fill: 'E2E8F0', sizePt: 8.5 }),
          docxCell('EMISIÓN Y DATOS BANCARIOS DE PAGO', { bold: true, fill: 'E2E8F0', sizePt: 8.5 }),
        ],
      }),
      new TableRow({
        children: [
          docxCell(
            `Razón Social: ${oc.supplierName}\nRIF/ID Fiscal: ${oc.supplierRif}\nDirección Fiscal: ${oc.supplierFiscalAddress}\nContacto: ${oc.supplierContact} (${oc.supplierPhoneEmail})\nCondición de Pago: ${oc.paymentCondition}\nLugar de Entrega: ${oc.deliveryAddress}\nRecibe: ${oc.companyReceiver}`,
            { fill: 'F8FAFC', sizePt: 8 }
          ),
          docxCell(
            `Fecha de Emisión: ${oc.issueDateYmd}\nRequisición Origen: ${oc.requisitionCode || 'Directa'}\nCuenta a Transferir: ${oc.bankAccountToTransfer}\nTitular / Pago Móvil: ${oc.bankHolderOrMobilePay}\nN° Cotización Prov.: ${oc.supplierQuoteRef}\nMoneda / Tasa BCV: ${oc.currency} (${oc.bcvRateVes.toFixed(2)} Bs/$)\nPlazo de Entrega: ${oc.deliveryDeadline}`,
            { fill: 'F8FAFC', sizePt: 8 }
          ),
        ],
      }),
    ],
  });

  const itemsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          'Ítem',
          'N° de Parte',
          'Descripción Técnica y Especificaciones',
          'Equipo / Aplicación',
          'Cant.',
          'Und.',
          'Precio Unit.',
          'Desc.%',
          'Subtotal Neto',
        ].map((h) => docxCell(h, { bold: true, fill: '1E293B', color: 'FFFFFF', align: AlignmentType.CENTER, sizePt: 8 })),
      }),
      ...oc.lines.map((l, idx) => {
        const fill = idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
        const net = l.quantity * l.unitPriceUsd * (1 - l.discountPct / 100);
        return new TableRow({
          children: [
            docxCell(String(l.itemNumber), { fill, align: AlignmentType.CENTER, sizePt: 8 }),
            docxCell(l.partNumber || '—', { fill, sizePt: 8 }),
            docxCell(l.description, { fill, sizePt: 8 }),
            docxCell(l.equipmentApplication, { fill, sizePt: 8 }),
            docxCell(String(l.quantity), { fill, align: AlignmentType.RIGHT, sizePt: 8 }),
            docxCell(l.unit, { fill, align: AlignmentType.CENTER, sizePt: 8 }),
            docxCell(fmtUsd(l.unitPriceUsd), { fill, align: AlignmentType.RIGHT, sizePt: 8 }),
            docxCell(`${l.discountPct.toFixed(1)}%`, { fill, align: AlignmentType.RIGHT, sizePt: 8 }),
            docxCell(fmtUsd(net), { fill, bold: true, align: AlignmentType.RIGHT, sizePt: 8 }),
          ],
        });
      }),
    ],
  });

  const footerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          docxCell(
            `CLÁUSULAS:\n• Facturación: ${oc.billingClause}\n• Garantía y Calidad: ${oc.warrantyClause}`,
            { fill: 'F8FAFC', sizePt: 8 }
          ),
          docxCell(
            `SUBTOTAL BRUTO: ${fmtUsd(totals.grossSubtotalUsd)}\nDESCUENTO COMERCIAL (-): ${fmtUsd(totals.totalDiscountUsd)}\nBASE IMPONIBLE / NETO: ${fmtUsd(totals.netTaxableUsd)}\nFLETE / TRANSPORTE (+): ${fmtUsd(totals.freightUsd)}\nIVA (16%) — SENIAT: ${fmtUsd(totals.ivaUsd)}\nTOTAL ORDEN DE COMPRA: ${fmtUsd(totals.totalUsd)}\nEQUIV. REFERENCIAL (VES): ${fmtVes(totals.equivalentVes)}`,
            { fill: 'EFF6FF', bold: true, align: AlignmentType.RIGHT, sizePt: 8.5 }
          ),
        ],
      }),
    ],
  });

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children: [
          headerTable,
          new Paragraph({ text: '' }),
          infoTable,
          new Paragraph({ text: '' }),
          itemsTable,
          new Paragraph({ text: '' }),
          footerTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  triggerFileBlobDownload(blob, `${oc.ocNumber}.docx`);
}

export async function exportProcuraMasterDocx(items: ProcuraMasterItem[]): Promise<void> {
  const kpis = computeProcuraMasterKpis(items);
  const logoBytes = base64ToUint8Array(getOfficialLogoBase64());

  const header = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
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

  const dataTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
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
        children: [header, new Paragraph({ text: '' }), kpiRow, new Paragraph({ text: '' }), dataTable],
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  triggerFileBlobDownload(blob, `Control_Indicadores_Procura_Master_2026.docx`);
}

/* ============================================================================
 * 3. EXCEL (.xlsx) FULL WORKBOOK EXPORT & IMPORT
 * ============================================================================ */

export async function exportProcuraSuiteXlsx(params: {
  masterItems: ProcuraMasterItem[];
  requisitions: ProcuraRequisitionDoc[];
  purchaseOrders: ProcuraPurchaseOrderDoc[];
  suppliers: ProcuraSupplierRecord[];
}): Promise<void> {
  const { masterItems, requisitions, purchaseOrders, suppliers } = params;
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

  // Sheet 2: Requisiciones
  const ws2 = wb.addWorksheet('Requisiciones', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws2.columns = [
    { width: 20 },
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
  ];
  ws2.getRow(1).values = [`REQUISICIONES Y ANÁLISIS DE PROCURA · ${PROCURA_CORPORATE_META.empresa}`];
  ws2.getRow(2).values = [
    'N° Requisición Doc.',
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
  ];
  ws2.getRow(2).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  let r2Idx = 3;
  requisitions.forEach((req) => {
    req.lines.forEach((l) => {
      const best = computeRequisitionLineBestUnitUsd(l);
      ws2.getRow(r2Idx).values = [
        req.code,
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
        Math.round(best * l.quantity * 100) / 100,
        l.awardedSupplier,
        l.status,
      ];
      r2Idx += 1;
    });
  });

  // Sheet 3: Ordenes_Compra
  const ws3 = wb.addWorksheet('Ordenes_Compra', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws3.columns = [
    { width: 18 },
    { width: 14 },
    { width: 32 },
    { width: 15 },
    { width: 18 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 18 },
  ];
  ws3.getRow(1).values = [`CONTROL MAESTRO DE ÓRDENES DE COMPRA · ${PROCURA_CORPORATE_META.empresa}`];
  ws3.getRow(2).values = [
    'N° OC',
    'Fecha Emisión',
    'Proveedor Adjudicado',
    'RIF',
    'Requisición Origen',
    'Subtotal Neto ($)',
    'IVA 16% ($)',
    'Flete ($)',
    'Total OC ($)',
    'Estatus',
  ];
  ws3.getRow(2).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  purchaseOrders.forEach((oc, idx) => {
    const t = computePurchaseOrderTotals(oc);
    ws3.getRow(3 + idx).values = [
      oc.ocNumber,
      oc.issueDateYmd,
      oc.supplierName,
      oc.supplierRif,
      oc.requisitionCode,
      t.netTaxableUsd,
      t.ivaUsd,
      t.freightUsd,
      t.totalUsd,
      oc.status,
    ];
  });

  // Sheet 4: Proveedores
  const ws4 = wb.addWorksheet('Proveedores', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws4.columns = [
    { width: 12 },
    { width: 36 },
    { width: 15 },
    { width: 26 },
    { width: 22 },
    { width: 20 },
    { width: 26 },
    { width: 32 },
  ];
  ws4.getRow(1).values = [`DIRECTORIO DE PROVEEDORES AUTORIZADOS · ${PROCURA_CORPORATE_META.empresa}`];
  ws4.getRow(2).values = [
    'Código',
    'Razón Social',
    'RIF',
    'Categoría',
    'Contacto',
    'Teléfono',
    'Banco',
    'Cuenta Bancaria',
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
      s.bankName,
      s.bankAccount,
    ];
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

export async function importMasterItemsFromXlsxFile(file: File): Promise<ProcuraMasterItem[]> {
  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet('Control_Maestro') ?? wb.worksheets[0];
  if (!ws) throw new Error('El archivo Excel no contiene hojas válidas.');

  const imported: ProcuraMasterItem[] = [];
  let headerRowIdx = 1;
  ws.eachRow((row, rowNumber) => {
    const firstVal = String(row.getCell(1).value ?? '').trim().toLowerCase();
    const secondVal = String(row.getCell(2).value ?? '').trim().toLowerCase();
    if (firstVal.includes('ítem') || firstVal.includes('item') || secondVal.includes('requisición')) {
      headerRowIdx = rowNumber;
    }
  });

  ws.eachRow((row, rowNumber) => {
    if (rowNumber <= headerRowIdx) return;
    const reqNum = String(row.getCell(2).value ?? '').trim();
    const desc = String(row.getCell(5).value ?? '').trim();
    if (!reqNum && !desc) return;

    const itemNum = Number(row.getCell(1).value) || imported.length + 1;
    const qty = Number(row.getCell(10).value) || 1;
    const q1 = Number(row.getCell(12).value) || 0;
    const q2 = Number(row.getCell(13).value) || 0;
    const q3 = Number(row.getCell(14).value) || 0;
    const totalCell = Number(row.getCell(15).value) || 0;

    imported.push({
      id: `imp-${Date.now()}-${rowNumber}`,
      itemNumber: itemNum,
      requisitionNumber: reqNum || `ILE-00${300 + imported.length}`,
      department: (String(row.getCell(3).value ?? 'Operaciones').trim() as ProcuraDepartment) || 'Operaciones',
      category: (String(row.getCell(4).value ?? 'Materiales Industriales').trim() as ProcuraCategory) || 'Materiales Industriales',
      description: desc || 'Ítem importado',
      priority: (String(row.getCell(6).value ?? 'Normal').trim() as ProcuraPriority) || 'Normal',
      requestDateYmd: String(row.getCell(7).value ?? new Date().toISOString().slice(0, 10)).slice(0, 10),
      responseDateYmd: String(row.getCell(8).value ?? '').slice(0, 10),
      quantity: qty,
      unit: String(row.getCell(11).value ?? 'Pza').trim() || 'Pza',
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
      status: (String(row.getCell(16).value ?? 'Pendiente').trim() as ProcuraProcessStatus) || 'Pendiente',
      selectedSupplier: String(row.getCell(17).value ?? '').trim(),
      observations: String(row.getCell(18).value ?? '').trim(),
    });
  });

  if (imported.length === 0) {
    throw new Error('No se encontraron filas de ítems válidas en la hoja seleccionada.');
  }
  return imported;
}
