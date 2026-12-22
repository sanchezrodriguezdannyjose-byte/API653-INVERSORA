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
  TankCalibrationRecord,
  computeAccessoryVolumeLiters,
  computeCapacityTable,
  computeOpticalRingSummaries,
  computeRingTotalHeight,
  computeStationHeightTotals,
} from '../data/calibracionTanquesData';
import {
  ControlledSignatureSlot,
  cleanControlledText,
  computeControlledHeaderGeometry,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { addOfficialLogoToExcelWorksheet } from './officialLogoAsset';
import { OFFICIAL_LOGO_ASPECT_RATIO, OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';
import { dataUrlToUint8Array } from './testigosValuacionData';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY?: number };
};

const PAGE_W_MM = 215.9;
const PAGE_H_MM = 279.4;
const MARGIN_X_MM = 14;
const USABLE_W_MM = PAGE_W_MM - MARGIN_X_MM * 2;
const HEAD_PRIMARY: [number, number, number] = [15, 55, 95];
const HEAD_DARK: [number, number, number] = [30, 41, 59];

function fmtNum(v: number | null | undefined, digits = 3): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return v.toLocaleString('es-VE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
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
// PDF EXPORT (ControlledDocHeader + ISO 7507 tables + signatures)
// =====================================================================
export function buildCalibracionTanquePdfBlob(
  record: TankCalibrationRecord,
  capacityStepM = 0.5
): Blob {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;

  const dateLabel = formatControlledDateSlash(record.calibrationDate);
  const headerOpts = {
    title: `CALIBRACIÓN DE TANQUES CILÍNDRICOS VERTICALES — ${record.tankId}`,
    subtitle: `Referencia Campo: ${record.sourceFormCode} Ed. ${record.sourceEdition} Rev. ${record.sourceRevision} (${record.calibratedBy}) · ISO 7507-1/2/3 · API 2A/2B/2C`,
    documentCode: record.docCode,
    revision: record.revision,
    issueDateLabel: dateLabel,
    marginX: MARGIN_X_MM,
  };

  const geom = computeControlledHeaderGeometry(doc, headerOpts);
  const topLimitY = geom.contentTopY;
  const bottomLimitY = PAGE_H_MM - 18;
  let y = topLimitY;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimitY) {
      doc.addPage();
      drawControlledDocHeader(doc, headerOpts);
      y = topLimitY;
    }
  };

  drawControlledDocHeader(doc, headerOpts);

  // 1. Carátula y Datos del Cliente
  y = drawControlledSectionHeading(
    doc,
    y,
    '1. DATOS GENERALES DEL CLIENTE, TERMINAL Y PARÁMETROS DE TABLA',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 18 },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold', fillColor: [241, 245, 249] },
      1: { cellWidth: 59 },
      2: { cellWidth: 34, fontStyle: 'bold', fillColor: [241, 245, 249] },
      3: { cellWidth: 'auto' },
    },
    body: [
      ['Cliente:', cleanControlledText(record.clientName), 'Tanque N°:', cleanControlledText(record.tankId)],
      ['Dirección:', cleanControlledText(record.clientAddress), 'Fecha Calibración:', dateLabel],
      ['Contacto:', cleanControlledText(record.contactName), 'Teléfono:', cleanControlledText(record.contactPhone)],
      ['Terminal:', cleanControlledText(record.terminalName), 'Ubicación:', cleanControlledText(record.tankLocation)],
      ['Calibrado por:', cleanControlledText(`${record.calibratedBy} (RIF ${record.calibratorRif})`), 'N° Copias:', cleanControlledText(record.copiesCount || '1')],
      ['Incremento Tabla:', cleanControlledText(record.tableIncrementLabel), 'Volumen Tabla:', cleanControlledText(record.tableVolumeUnit)],
      ['Idioma Tabla:', cleanControlledText(record.tableLanguage), 'Normas Base:', 'ISO 7507-1/2/3 · API 2A/2B/2C'],
    ],
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts);
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5;

  // 2. Información del Tanque
  ensureSpace(45);
  y = drawControlledSectionHeading(
    doc,
    y,
    '2. INFORMACIÓN TÉCNICA DEL TANQUE',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 18 },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 40, fontStyle: 'bold', fillColor: [241, 245, 249] },
      1: { cellWidth: 53 },
      2: { cellWidth: 40, fontStyle: 'bold', fillColor: [241, 245, 249] },
      3: { cellWidth: 'auto' },
    },
    body: [
      ['Año Construcción:', cleanControlledText(record.yearBuilt || '—'), 'Tipo de Techo:', cleanControlledText(record.roofType)],
      ['Diám. Medido Ext.:', `${fmtNum(record.measuredExtDiameterM, 3)} m`, 'Diám. Nominal Ext.:', `${fmtNum(record.nominalExtDiameterM, 3)} m`],
      ['Altura Medida:', `${fmtNum(record.measuredHeightM, 3)} m`, 'Altura Nominal:', `${fmtNum(record.nominalHeightM, 3)} m`],
      ['Altura Segura:', `${fmtNum(record.safeFillHeightM, 2)} m ${record.safeFillNoteM ? `(${record.safeFillNoteM})` : ''}`, 'Temp. Operacional:', cleanControlledText(record.operationalTempLabel)],
      ['Tanque Aislado:', record.isInsulated ? 'Sí' : 'No', 'Producto en Calib.:', cleanControlledText(record.productInCalibration)],
      ['Temp. Aire Calib.:', record.airTempCalibrationC !== null ? `${record.airTempCalibrationC} °C` : '—', 'Alt. Líq. Residual:', record.liquidHeightCm !== null ? `${record.liquidHeightCm} cm` : '—'],
      ['Peso Techo Flotante:', record.floatingRoofWeightKg ? `${record.floatingRoofWeightKg.toLocaleString('es-VE')} kg` : '—', 'Alt. Cubierta (A):', `${fmtNum(record.roofDeckHeightAM, 2)} m`],
      [
        { content: 'Producto a almacenar:', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: cleanControlledText(record.storedProducts), colSpan: 3 },
      ],
    ],
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts);
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5;

  // 3. Medidas del Tanque (Anillos)
  ensureSpace(45);
  y = drawControlledSectionHeading(
    doc,
    y,
    '3. MEDIDAS DEL TANQUE — ANILLOS, ESPESORES, ALTURAS Y SOLDADURAS',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  const sumRingH = computeRingTotalHeight(record);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 18 },
    theme: 'grid',
    headStyles: { fillColor: HEAD_PRIMARY, textColor: [255, 255, 255], fontSize: 7.4, halign: 'center' },
    styles: { fontSize: 7.4, cellPadding: 1.7, textColor: [15, 23, 42], halign: 'right' },
    columnStyles: {
      0: { halign: 'center', fontStyle: 'bold' },
      5: { halign: 'center' },
    },
    head: [['Anillo', 'Circ. 20% (m)', 'Circ. 80% (m)', 'Espesor (mm)', 'Altura (m)', 'N° Sold.', 'Ancho (cm)']],
    body: [
      ...record.rings.map((r) => [
        String(r.ring),
        fmtNum(r.circ20M, 4),
        fmtNum(r.circ80M, 4),
        fmtNum(r.thicknessMm, 4),
        fmtNum(r.heightM, 3),
        r.weldCount !== null ? String(r.weldCount) : '—',
        fmtNum(r.weldWidthCm, 1),
      ]),
      [
        { content: 'SUMA TOTAL ALTURA DE ANILLOS (A)', colSpan: 4, styles: { fontStyle: 'bold', halign: 'right', fillColor: [241, 245, 249] } },
        { content: `${fmtNum(sumRingH, 3)} m`, styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: `GH = ${fmtNum(record.referenceHeightGHM, 3)} m`, colSpan: 2, styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249] } },
      ],
    ],
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 3;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  doc.text(
    cleanControlledText(
      `Altura total (A): ${fmtNum(record.totalHeightAM, 3)} m  |  Alt. pto. aforo (B): ${fmtNum(record.gaugePointHeightBM, 3)} m  |  Alt. referencia (GH): ${fmtNum(record.referenceHeightGHM, 3)} m  |  Dist. horiz. pared (C): ${fmtNum(record.gaugeHorizDistCM, 3)} m  |  Inclinado: ${record.tankTilted ? 'Sí' : 'No'}`
    ),
    MARGIN_X_MM,
    y + 2
  );
  y += 7;

  // 4. Accesorios Internos y Externos
  ensureSpace(45);
  y = drawControlledSectionHeading(
    doc,
    y,
    '4. ACCESORIOS INTERNOS Y EXTERNOS (MEDIDAS EN CM)',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  const accRows = [
    ...record.internalAccessories.map((a) => [
      'Interno',
      String(a.qty),
      cleanControlledText(a.description),
      fmtNum(a.diameterCm, 2),
      fmtNum(a.lengthCm, 1),
      cleanControlledText(a.heightFromBottom),
      cleanControlledText(a.openClosed),
      `${fmtNum(computeAccessoryVolumeLiters(a), 1)} L`,
      cleanControlledText(a.thicknessOrNote || '—'),
    ]),
    ...record.externalAccessories.map((a) => [
      'Externo',
      String(a.qty),
      cleanControlledText(a.description),
      fmtNum(a.diameterCm, 2),
      fmtNum(a.lengthCm, 1),
      cleanControlledText(a.heightFromBottom),
      cleanControlledText(a.openClosed),
      `${fmtNum(computeAccessoryVolumeLiters(a), 1)} L`,
      cleanControlledText(a.thicknessOrNote || '—'),
    ]),
  ];
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 18 },
    theme: 'grid',
    headStyles: { fillColor: HEAD_DARK, textColor: [255, 255, 255], fontSize: 6.9, halign: 'center' },
    styles: { fontSize: 6.9, cellPadding: 1.5, textColor: [15, 23, 42] },
    columnStyles: {
      0: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      1: { halign: 'center', cellWidth: 10 },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'center' },
      6: { halign: 'center' },
      7: { halign: 'right' },
    },
    head: [['Tipo', 'Cant', 'Descripción', 'Ø (cm)', 'Long. (cm)', 'Alt. (cm)', 'Cond.', 'Vol. Est.', 'Observación']],
    body: accRows.length > 0 ? accRows : [['—', '—', 'Sin accesorios registrados', '—', '—', '—', '—', '—', '—']],
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5;

  // 5. Lecturas Ópticas (Estaciones 1–4)
  doc.addPage();
  drawControlledDocHeader(doc, headerOpts);
  y = topLimitY;
  y = drawControlledSectionHeading(
    doc,
    y,
    '5. LECTURAS ÓPTICAS — TRIANGULACIÓN (ESTACIONES 1 A 4)',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  const optRows: string[][] = [];
  for (const st of record.opticalStations) {
    for (const rd of st.readings) {
      if (rd.at20.radiusM === null && rd.at80.radiusM === null) continue;
      optRows.push([
        `Est. ${st.stationNumber}`,
        `A-${rd.ring}`,
        rd.at20.alphaDeg,
        fmtNum(rd.at20.radiusM, 4),
        fmtNum(rd.at20.diameterM, 4),
        fmtNum(rd.at20.perimeterM, 4),
        rd.at80.alphaDeg,
        fmtNum(rd.at80.radiusM, 4),
        fmtNum(rd.at80.diameterM, 4),
        fmtNum(rd.at80.perimeterM, 4),
      ]);
    }
  }
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 18 },
    theme: 'grid',
    headStyles: { fillColor: HEAD_PRIMARY, textColor: [255, 255, 255], fontSize: 6.4, halign: 'center' },
    styles: { fontSize: 6.3, cellPadding: 1.2, textColor: [15, 23, 42], halign: 'right' },
    columnStyles: {
      0: { halign: 'center', fontStyle: 'bold' },
      1: { halign: 'center', fontStyle: 'bold' },
      2: { halign: 'center' },
      6: { halign: 'center' },
    },
    head: [['Est.', 'Anillo', 'α 20%', 'R 20% (m)', 'D 20% (m)', 'P 20% (m)', 'α 80%', 'R 80% (m)', 'D 80% (m)', 'P 80% (m)']],
    body: optRows.length > 0 ? optRows : [['—', '—', '—', '—', '—', '—', '—', '—', '—', '—']],
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5;

  // Resumen Óptico + Alturas por Estación
  const optSums = computeOpticalRingSummaries(record);
  const stHeightTotals = computeStationHeightTotals(record);
  ensureSpace(46);
  y = drawControlledSectionHeading(
    doc,
    y,
    '6. RESUMEN ÓPTICO Y ALTURAS POR ESTACIÓN (PÁG. 6 DE 7)',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 18 },
    theme: 'grid',
    headStyles: { fillColor: HEAD_DARK, textColor: [255, 255, 255], fontSize: 6.8, halign: 'center' },
    styles: { fontSize: 6.8, cellPadding: 1.4, textColor: [15, 23, 42], halign: 'right' },
    columnStyles: { 0: { halign: 'center', fontStyle: 'bold' } },
    head: [['Anillo', 'R Prom. (m)', 'D Prom. (m)', 'P Prom. (m)', 'Oval. (mm)', 'H Est.1', 'H Est.2', 'H Est.3', 'H Est.4', 'H Prom.']],
    body: [
      ...record.stationHeights.map((sh, idx) => {
        const os = optSums.find((o) => o.ring === sh.ring);
        return [
          `A-${sh.ring}`,
          fmtNum(os?.avgRadiusM, 4),
          fmtNum(os?.avgDiameterM, 4),
          fmtNum(os?.avgPerimeterM, 4),
          fmtNum(os?.ovalityMm, 1),
          fmtNum(sh.stationHeightsM[0], 4),
          fmtNum(sh.stationHeightsM[1], 4),
          fmtNum(sh.stationHeightsM[2], 4),
          fmtNum(sh.stationHeightsM[3], 4),
          fmtNum(stHeightTotals.avgPerRing[idx], 3),
        ];
      }),
      [
        { content: 'TOTAL', styles: { fontStyle: 'bold', halign: 'center', fillColor: [241, 245, 249] } },
        { content: '—', colSpan: 4, styles: { halign: 'center', fillColor: [241, 245, 249] } },
        { content: fmtNum(stHeightTotals.stationTotals[0], 4), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: fmtNum(stHeightTotals.stationTotals[1], 4), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: fmtNum(stHeightTotals.stationTotals[2], 4), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: fmtNum(stHeightTotals.stationTotals[3], 4), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: fmtNum(stHeightTotals.grandAvgM, 3), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
      ],
    ],
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5;

  // 7. Tabla de Capacidad de Almacenamiento (ISO 7507-1)
  doc.addPage();
  drawControlledDocHeader(doc, headerOpts);
  y = topLimitY;
  y = drawControlledSectionHeading(
    doc,
    y,
    `7. TABLA PRELIMINAR DE AFORO Y CAPACIDAD (ISO 7507-1 · PASO ${capacityStepM} m)`,
    MARGIN_X_MM,
    USABLE_W_MM
  );
  const capRows = computeCapacityTable(record, capacityStepM);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 18 },
    theme: 'grid',
    headStyles: { fillColor: HEAD_PRIMARY, textColor: [255, 255, 255], fontSize: 7.0, halign: 'center' },
    styles: { fontSize: 6.9, cellPadding: 1.4, textColor: [15, 23, 42], halign: 'right' },
    columnStyles: {
      0: { halign: 'center', fontStyle: 'bold' },
      1: { halign: 'center' },
    },
    head: [['Altura (m)', 'Anillo', 'Ø Int. (m)', 'Vol. Bruto (L)', 'Vol. Bruto (Bbl)', 'Deducc. (L)', 'Vol. Neto (L)', 'Vol. Neto (m³)', 'Vol. Neto (Bbl)']],
    body: capRows.map((c) => [
      fmtNum(c.heightM, 2),
      `A-${c.ring}`,
      fmtNum(c.internalDiameterM, 4),
      fmtNum(c.grossLiters, 0),
      fmtNum(c.grossBbl, 2),
      fmtNum(c.deductionLiters, 0),
      fmtNum(c.netLiters, 0),
      fmtNum(c.netM3, 3),
      fmtNum(c.netBbl, 2),
    ]),
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5;

  // 8. Observaciones y Firmas
  ensureSpace(56);
  y = drawControlledSectionHeading(
    doc,
    y,
    '8. OBSERVACIONES Y CONTROL DE FIRMAS',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(30, 41, 59);
  const obsLines = doc.splitTextToSize(cleanControlledText(record.observations), USABLE_W_MM);
  doc.text(obsLines, MARGIN_X_MM, y + 2);
  y += Math.max(8, obsLines.length * 3.5 + 4);

  const sigSlots: ControlledSignatureSlot[] = record.signatures.map((s) => ({
    label: s.label,
    name: s.name,
    role: s.role,
    organization: s.organization,
    signatureDataUrl: s.signature?.dataUrl,
    signatureSignedAt: s.signature?.signedAt,
  }));
  ensureSpace(38);
  drawControlledSignatureStrip(doc, y, MARGIN_X_MM, USABLE_W_MM, sigSlots, { boxH: 34 });

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: record.docCode,
    revision: record.revision,
    dateLabel,
    extraNote: `Ref. ${record.sourceFormCode} (${record.calibratedBy})`,
  });

  return doc.output('blob');
}

export function exportCalibracionTanquePdf(
  record: TankCalibrationRecord,
  capacityStepM = 0.5
): void {
  const blob = buildCalibracionTanquePdfBlob(record, capacityStepM);
  triggerDownload(
    blob,
    `Calibracion_${record.tankId}_${record.sourceFormCode.replace(/[^A-Za-z0-9_-]/g, '')}_${record.calibrationDate}.pdf`
  );
}

// =====================================================================
// EXCEL EXPORT (.xlsx — 5 structured worksheets)
// =====================================================================
export async function exportCalibracionTanqueExcel(
  record: TankCalibrationRecord,
  capacityStepM = 0.1
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = INSTITUTIONAL_META.empresa;
  wb.created = new Date();

  const headerStyle = (row: ExcelJS.Row) => {
    row.eachCell((cell) => {
      cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F375F' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });
    row.height = 22;
  };

  // Sheet 1: Resumen
  const ws1 = wb.addWorksheet('Resumen');
  ws1.columns = [{ width: 28 }, { width: 46 }, { width: 26 }, { width: 32 }];
  ws1.getRow(1).height = 38;
  addOfficialLogoToExcelWorksheet(wb, ws1, { tlCol: 0, tlRow: 0, heightPx: 42 });
  ws1.mergeCells('B1:D1');
  ws1.getCell('B1').value = `CALIBRACIÓN TANQUE ${record.tankId} — ${record.docCode} (Ref. ${record.sourceFormCode} Rev. ${record.sourceRevision})`;
  ws1.getCell('B1').font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  ws1.getCell('B1').alignment = { vertical: 'middle' };

  const pairs: [string, string, string, string][] = [
    ['Cliente', record.clientName, 'Fecha Calibración', formatControlledDateSlash(record.calibrationDate)],
    ['Dirección', record.clientAddress, 'Contacto', `${record.contactName} (${record.contactPhone})`],
    ['Terminal', record.terminalName, 'Calibrado por', `${record.calibratedBy} · RIF ${record.calibratorRif}`],
    ['Incremento Tabla', record.tableIncrementLabel, 'Volumen Tabla', record.tableVolumeUnit],
    ['Año Construcción', record.yearBuilt, 'Tipo de Techo', record.roofType],
    ['Diámetro Medido Ext. (m)', String(record.measuredExtDiameterM ?? ''), 'Diámetro Nominal Ext. (m)', String(record.nominalExtDiameterM ?? '')],
    ['Altura Medida (m)', String(record.measuredHeightM ?? ''), 'Altura Nominal (m)', String(record.nominalHeightM ?? '')],
    ['Altura Segura (m)', `${record.safeFillHeightM ?? ''} ${record.safeFillNoteM}`, 'Peso Techo Flotante (kg)', String(record.floatingRoofWeightKg ?? '')],
    ['Altura Cubierta A (m)', String(record.roofDeckHeightAM ?? ''), 'Temp. Aire Calib. (°C)', String(record.airTempCalibrationC ?? '')],
    ['Altura Total A (m)', String(record.totalHeightAM ?? ''), 'Altura Pto. Aforo B (m)', String(record.gaugePointHeightBM ?? '')],
    ['Altura Referencia GH (m)', String(record.referenceHeightGHM ?? ''), 'Dist. Horiz. Pared C (m)', String(record.gaugeHorizDistCM ?? '')],
    ['Productos', record.storedProducts, 'Producto en Calibración', record.productInCalibration],
  ];
  let rIdx = 3;
  pairs.forEach((p) => {
    const r = ws1.getRow(rIdx++);
    r.values = p;
    r.getCell(1).font = { bold: true, size: 9.5 };
    r.getCell(3).font = { bold: true, size: 9.5 };
  });

  // Sheet 2: Anillos y Accesorios
  const ws2 = wb.addWorksheet('Anillos y Accesorios');
  ws2.columns = [
    { width: 10 }, { width: 15 }, { width: 15 }, { width: 14 },
    { width: 14 }, { width: 12 }, { width: 14 }, { width: 22 },
  ];
  const h2 = ws2.addRow(['Anillo', 'Circ. 20% (m)', 'Circ. 80% (m)', 'Espesor (mm)', 'Altura (m)', 'N° Sold.', 'Ancho (cm)', 'Profundidad (cm)']);
  headerStyle(h2);
  record.rings.forEach((rg) => {
    ws2.addRow([rg.ring, rg.circ20M, rg.circ80M, rg.thicknessMm, rg.heightM, rg.weldCount, rg.weldWidthCm, rg.weldDepthCm]);
  });
  ws2.addRow([]);
  const hAcc = ws2.addRow(['Tipo', 'Cant.', 'Descripción', 'Ø (cm)', 'Long. (cm)', 'Altura Fondo', 'Condición', 'Vol. Est. (L)']);
  headerStyle(hAcc);
  [...record.internalAccessories.map((a) => ({ ...a, tipo: 'Interno' })), ...record.externalAccessories.map((a) => ({ ...a, tipo: 'Externo' }))].forEach((a) => {
    ws2.addRow([a.tipo, a.qty, a.description, a.diameterCm, a.lengthCm, a.heightFromBottom, a.openClosed, Number(computeAccessoryVolumeLiters(a).toFixed(2))]);
  });

  // Sheet 3: Lecturas Ópticas
  const ws3 = wb.addWorksheet('Lecturas Ópticas');
  ws3.columns = Array.from({ length: 12 }, () => ({ width: 14 }));
  headerStyle(ws3.addRow(['Estación', 'Anillo', 'α 20%', 'αm 20%', 'R 20% (m)', 'D 20% (m)', 'P 20% (m)', 'α 80%', 'αm 80%', 'R 80% (m)', 'D 80% (m)', 'P 80% (m)']));
  for (const st of record.opticalStations) {
    for (const rd of st.readings) {
      if (rd.at20.radiusM === null && rd.at80.radiusM === null) continue;
      ws3.addRow([
        st.stationNumber, rd.ring,
        rd.at20.alphaDeg, rd.at20.alphaHalfDeg, rd.at20.radiusM, rd.at20.diameterM, rd.at20.perimeterM,
        rd.at80.alphaDeg, rd.at80.alphaHalfDeg, rd.at80.radiusM, rd.at80.diameterM, rd.at80.perimeterM,
      ]);
    }
  }

  // Sheet 4: Alturas
  const ws4 = wb.addWorksheet('Alturas');
  ws4.columns = [{ width: 10 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 16 }];
  headerStyle(ws4.addRow(['Anillo', 'Est. 1 (m)', 'Est. 2 (m)', 'Est. 3 (m)', 'Est. 4 (m)', 'Promedio (m)']));
  const stTotals = computeStationHeightTotals(record);
  record.stationHeights.forEach((sh, i) => {
    ws4.addRow([sh.ring, sh.stationHeightsM[0], sh.stationHeightsM[1], sh.stationHeightsM[2], sh.stationHeightsM[3], stTotals.avgPerRing[i] !== null ? Number(stTotals.avgPerRing[i]!.toFixed(4)) : null]);
  });
  const totR = ws4.addRow(['TOTAL', stTotals.stationTotals[0], stTotals.stationTotals[1], stTotals.stationTotals[2], stTotals.stationTotals[3], stTotals.grandAvgM !== null ? Number(stTotals.grandAvgM.toFixed(3)) : null]);
  totR.font = { bold: true };

  // Sheet 5: Tabla de Aforo
  const ws5 = wb.addWorksheet('Tabla de Aforo');
  ws5.columns = [
    { width: 12 }, { width: 9 }, { width: 13 }, { width: 15 },
    { width: 14 }, { width: 14 }, { width: 15 }, { width: 14 }, { width: 14 },
  ];
  headerStyle(ws5.addRow(['Altura (m)', 'Anillo', 'Ø Int. (m)', 'Vol. Bruto (L)', 'Vol. Bruto (m³)', 'Vol. Bruto (Bbl)', 'Deducc. (L)', 'Vol. Neto (L)', 'Vol. Neto (Bbl)']));
  computeCapacityTable(record, capacityStepM).forEach((c) => {
    const r = ws5.addRow([c.heightM, c.ring, Number(c.internalDiameterM.toFixed(4)), Number(c.grossLiters.toFixed(2)), Number(c.grossM3.toFixed(3)), Number(c.grossBbl.toFixed(2)), Number(c.deductionLiters.toFixed(2)), Number(c.netLiters.toFixed(2)), Number(c.netBbl.toFixed(2))]);
    r.getCell(4).numFmt = '#,##0.00';
    r.getCell(5).numFmt = '#,##0.000';
    r.getCell(6).numFmt = '#,##0.00';
    r.getCell(7).numFmt = '#,##0.00';
    r.getCell(8).numFmt = '#,##0.00';
    r.getCell(9).numFmt = '#,##0.00';
  });

  const buf = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Calibracion_${record.tankId}_Aforo_${record.calibrationDate}.xlsx`
  );
}

// =====================================================================
// WORD EXPORT (.docx — Controlled Header + tables + signatures)
// =====================================================================
const CELL_BORDER = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
const BORDERS_ALL = { top: CELL_BORDER, bottom: CELL_BORDER, left: CELL_BORDER, right: CELL_BORDER };

function wCell(text: string, opts?: { bold?: boolean; bg?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; color?: string; colSpan?: number }) {
  return new TableCell({
    columnSpan: opts?.colSpan,
    borders: BORDERS_ALL,
    verticalAlign: VerticalAlign.CENTER,
    shading: opts?.bg ? { type: ShadingType.CLEAR, fill: opts.bg } : undefined,
    margins: { top: 60, bottom: 60, left: 90, right: 90 },
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text,
            bold: opts?.bold,
            size: 16,
            font: 'Calibri',
            color: opts?.color ?? '0F172A',
          }),
        ],
      }),
    ],
  });
}

function wHeading(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 200, after: 80 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: '0F375F', space: 2 } },
    children: [new TextRun({ text, bold: true, size: 20, font: 'Calibri', color: '0F375F' })],
  });
}

export async function exportCalibracionTanqueDocx(
  record: TankCalibrationRecord,
  capacityStepM = 0.5
): Promise<void> {
  const dateLabel = formatControlledDateSlash(record.calibrationDate);
  const logoBytes = dataUrlToUint8Array(`data:image/png;base64,${OFFICIAL_LOGO_PNG_BASE64}`);
  const stTotals = computeStationHeightTotals(record);
  const capRows = computeCapacityTable(record, capacityStepM);

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders: BORDERS_ALL,
            verticalAlign: VerticalAlign.CENTER,
            width: { size: 18, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    type: 'png',
                    data: logoBytes,
                    transformation: { width: 88, height: Math.round(88 / OFFICIAL_LOGO_ASPECT_RATIO) },
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            borders: BORDERS_ALL,
            verticalAlign: VerticalAlign.CENTER,
            width: { size: 54, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 100, right: 100 },
            children: [
              new Paragraph({
                children: [new TextRun({ text: `${INSTITUTIONAL_META.empresa.toUpperCase()} | ${INSTITUTIONAL_META.rif}`, bold: true, size: 16, font: 'Calibri', color: 'B91C1C' })],
              }),
              new Paragraph({
                children: [new TextRun({ text: `CALIBRACIÓN DE TANQUES CILÍNDRICOS VERTICALES — ${record.tankId}`, bold: true, size: 22, font: 'Calibri', color: '0F172A' })],
              }),
              new Paragraph({
                children: [new TextRun({ text: `Ref.: ${record.sourceFormCode} Ed. ${record.sourceEdition} Rev. ${record.sourceRevision} · ${record.calibratedBy} · ISO 7507-1/2/3`, size: 15, font: 'Calibri', color: '475569' })],
              }),
            ],
          }),
          new TableCell({
            borders: BORDERS_ALL,
            width: { size: 28, type: WidthType.PERCENTAGE },
            margins: { top: 40, bottom: 40, left: 80, right: 80 },
            children: [
              new Paragraph({ children: [new TextRun({ text: `Código: ${record.docCode}`, bold: true, size: 15, font: 'Calibri' })] }),
              new Paragraph({ children: [new TextRun({ text: `Revisión: ${record.revision}`, size: 15, font: 'Calibri' })] }),
              new Paragraph({ children: [new TextRun({ text: `Emisión: ${dateLabel}`, size: 15, font: 'Calibri' })] }),
              new Paragraph({ children: [new TextRun({ text: 'Página: ', size: 15, font: 'Calibri' }), new TextRun({ children: [PageNumber.CURRENT], size: 15, font: 'Calibri' }), new TextRun({ text: ' de ', size: 15, font: 'Calibri' }), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 15, font: 'Calibri' })] }),
            ],
          }),
        ],
      }),
    ],
  });

  const sigCells = record.signatures.slice(0, 4).map((s) => {
    const imgChildren: Paragraph[] = [];
    if (s.signature?.dataUrl) {
      try {
        const bytes = dataUrlToUint8Array(s.signature.dataUrl);
        imgChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new ImageRun({ type: 'png', data: bytes, transformation: { width: 96, height: 42 } })],
          })
        );
      } catch {
        // skip invalid image
      }
    } else {
      imgChildren.push(new Paragraph({ text: '' }), new Paragraph({ text: '' }));
    }
    return new TableCell({
      borders: BORDERS_ALL,
      verticalAlign: VerticalAlign.BOTTOM,
      width: { size: 25, type: WidthType.PERCENTAGE },
      margins: { top: 80, bottom: 80, left: 70, right: 70 },
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: s.label, bold: true, size: 15, font: 'Calibri', color: '475569' })] }),
        ...imgChildren,
        new Paragraph({ alignment: AlignmentType.CENTER, border: { top: { style: BorderStyle.SINGLE, size: 4, color: '64748B', space: 2 } }, children: [new TextRun({ text: s.name, bold: true, size: 15, font: 'Calibri' })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: s.role, size: 14, font: 'Calibri', color: '475569' })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: s.organization, size: 13, font: 'Calibri', color: '64748B' })] }),
      ],
    });
  });

  const doc = new Document({
    sections: [
      {
        headers: { default: new Header({ children: [headerTable] }) },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ text: `${INSTITUTIONAL_META.empresa} · ${record.docCode} · ${record.tankId} · ${dateLabel}`, size: 14, font: 'Calibri', color: '64748B' })],
              }),
            ],
          }),
        },
        children: [
          wHeading('1. DATOS GENERALES DEL CLIENTE Y DEL TANQUE'),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({ children: [wCell('Cliente', { bold: true, bg: 'F1F5F9' }), wCell(record.clientName), wCell('Tanque', { bold: true, bg: 'F1F5F9' }), wCell(record.tankId)] }),
              new TableRow({ children: [wCell('Dirección', { bold: true, bg: 'F1F5F9' }), wCell(record.clientAddress), wCell('Contacto', { bold: true, bg: 'F1F5F9' }), wCell(`${record.contactName} · ${record.contactPhone}`)] }),
              new TableRow({ children: [wCell('Terminal', { bold: true, bg: 'F1F5F9' }), wCell(record.terminalName), wCell('Calibrado por', { bold: true, bg: 'F1F5F9' }), wCell(`${record.calibratedBy} (${record.calibratorRif})`)] }),
              new TableRow({ children: [wCell('Año / Techo', { bold: true, bg: 'F1F5F9' }), wCell(`${record.yearBuilt || '—'} · ${record.roofType}`), wCell('Peso Techo Flot.', { bold: true, bg: 'F1F5F9' }), wCell(record.floatingRoofWeightKg ? `${record.floatingRoofWeightKg.toLocaleString('es-VE')} kg` : '—')] }),
              new TableRow({ children: [wCell('Ø Medido / Nom.', { bold: true, bg: 'F1F5F9' }), wCell(`${fmtNum(record.measuredExtDiameterM, 3)} m / ${fmtNum(record.nominalExtDiameterM, 3)} m`), wCell('H Medida / Nom.', { bold: true, bg: 'F1F5F9' }), wCell(`${fmtNum(record.measuredHeightM, 3)} m / ${fmtNum(record.nominalHeightM, 3)} m`)] }),
              new TableRow({ children: [wCell('H Segura', { bold: true, bg: 'F1F5F9' }), wCell(`${fmtNum(record.safeFillHeightM, 2)} m ${record.safeFillNoteM ? `(${record.safeFillNoteM})` : ''}`), wCell('GH Referencia', { bold: true, bg: 'F1F5F9' }), wCell(`${fmtNum(record.referenceHeightGHM, 3)} m (A+B)`)] }),
            ],
          }),

          wHeading('2. MEDIDAS DE ANILLOS Y ALTURAS POR ESTACIÓN'),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  wCell('Anillo', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('Circ. 20% (m)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('Circ. 80% (m)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('Esp. (mm)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('Altura (m)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('H Prom. Est. (m)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                ],
              }),
              ...record.rings.map((rg, i) =>
                new TableRow({
                  children: [
                    wCell(`A-${rg.ring}`, { bold: true, align: AlignmentType.CENTER }),
                    wCell(fmtNum(rg.circ20M, 4), { align: AlignmentType.RIGHT }),
                    wCell(fmtNum(rg.circ80M, 4), { align: AlignmentType.RIGHT }),
                    wCell(fmtNum(rg.thicknessMm, 4), { align: AlignmentType.RIGHT }),
                    wCell(fmtNum(rg.heightM, 3), { align: AlignmentType.RIGHT }),
                    wCell(fmtNum(stTotals.avgPerRing[i], 3), { align: AlignmentType.RIGHT }),
                  ],
                })
              ),
              new TableRow({
                children: [
                  wCell('TOTAL', { bold: true, bg: 'F1F5F9', align: AlignmentType.RIGHT, colSpan: 4 }),
                  wCell(fmtNum(computeRingTotalHeight(record), 3), { bold: true, bg: 'F1F5F9', align: AlignmentType.RIGHT }),
                  wCell(fmtNum(stTotals.grandAvgM, 3), { bold: true, bg: 'F1F5F9', align: AlignmentType.RIGHT }),
                ],
              }),
            ],
          }),

          wHeading(`3. TABLA PRELIMINAR DE AFORO (ISO 7507-1 · PASO ${capacityStepM} m)`),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  wCell('Altura (m)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('Anillo', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('Ø Int. (m)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('Vol. Bruto (L)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('Vol. Neto (L)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                  wCell('Vol. Neto (Bbl)', { bold: true, bg: '0F375F', color: 'FFFFFF', align: AlignmentType.CENTER }),
                ],
              }),
              ...capRows.map((c) =>
                new TableRow({
                  children: [
                    wCell(fmtNum(c.heightM, 2), { align: AlignmentType.CENTER, bold: true }),
                    wCell(`A-${c.ring}`, { align: AlignmentType.CENTER }),
                    wCell(fmtNum(c.internalDiameterM, 4), { align: AlignmentType.RIGHT }),
                    wCell(fmtNum(c.grossLiters, 0), { align: AlignmentType.RIGHT }),
                    wCell(fmtNum(c.netLiters, 0), { align: AlignmentType.RIGHT }),
                    wCell(fmtNum(c.netBbl, 2), { align: AlignmentType.RIGHT }),
                  ],
                })
              ),
            ],
          }),

          wHeading('4. OBSERVACIONES Y FIRMAS DE CONFORMIDAD'),
          new Paragraph({ spacing: { after: 140 }, children: [new TextRun({ text: record.observations, size: 17, font: 'Calibri', color: '1E293B' })] }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ children: sigCells })] }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(
    blob,
    `Calibracion_${record.tankId}_${record.sourceFormCode.replace(/[^A-Za-z0-9_-]/g, '')}_${record.calibrationDate}.docx`
  );
}
