import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import {
  API651_SECTIONS,
  API651_SYSTEM_COMPARISON,
  API653_C2_CHECKLIST_SECTIONS,
  API653_TABLE_4_1,
  API653_TABLE_4_2_WELDED_E,
  API653_TABLE_4_4_BOTTOM_MRT,
  API653_TABLE_6_1_SAFEGUARDS,
  LIGHTNING_ESE_DISTANCE_D_M,
  LIGHTNING_MESH_SIZE_M,
  LIGHTNING_PROTECTION_ANGLE_TABLE,
  LIGHTNING_ROLLING_SPHERE_M,
  LightningLevel,
} from '../data/api651And653SuiteData';
import { addOfficialLogoToExcelWorksheet, drawOfficialLogoInPdf } from './officialLogoAsset';

export type ChecklistC2Status = 'OK' | 'DEF' | 'N.A.' | 'PEND';

export interface ChecklistC2Entry {
  status: ChecklistC2Status;
  obs: string;
}

export interface PcReadingEntry {
  id: string;
  point: string;
  onMv: string;
  offMv: string;
  nativeMv: string;
  obs: string;
}

export interface ExportApi651Payload {
  tankId: string;
  diameterM: number;
  elevatedTemp: boolean;
  areaFt2: number;
  currentMinA: number;
  currentMaxA: number;
  recommendedSystem: string;
  readings: PcReadingEntry[];
  lightningLevel: LightningLevel;
  lightningHeightM: number;
  lightningAngleDeg: number | null;
  lightningConeRadiusM: number | null;
  lightningSphereM: number;
  lightningMeshM: number;
  lightningEseD: number;
  lightningEseDeltaT: number;
  lightningEseTotalR: number;
  downConductorsRequired: number;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function styleHeaderBanner(
  workbook: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  lastCol: string,
  title: string,
  subtitle: string
): void {
  ws.mergeCells(`A1:${lastCol}1`);
  const r1 = ws.getCell('A1');
  r1.value = `${INSTITUTIONAL_META.empresa}  |  ${INSTITUTIONAL_META.rif}  |  SGM API 651 / 653`;
  r1.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
  r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  r1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 24;

  ws.mergeCells(`A2:${lastCol}2`);
  const r2 = ws.getCell('A2');
  r2.value = title;
  r2.font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  r2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 22;

  ws.mergeCells(`A3:${lastCol}3`);
  const r3 = ws.getCell('A3');
  r3.value = subtitle;
  r3.font = { size: 9, italic: true, color: { argb: 'FF475569' } };
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  r3.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(3).height = 18;

  addOfficialLogoToExcelWorksheet(workbook, ws, {
    tlCol: Math.max(2, lastCol.charCodeAt(0) - 65),
    tlRow: 0,
    heightPx: 44,
  });
}

function fillTableHeaderRow(row: ExcelJS.Row, colCount: number): void {
  row.height = 20;
  for (let i = 1; i <= colCount; i += 1) {
    const cell = row.getCell(i);
    cell.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF0F172A' } },
      bottom: { style: 'thin', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FF0F172A' } },
      right: { style: 'thin', color: { argb: 'FF0F172A' } },
    };
  }
}

export function evaluateCsePotential(onMv: string, offMv: string, nativeMv: string) {
  const onVal = Number(onMv);
  const offVal = Number(offMv);
  const natVal = Number(nativeMv);

  const hasOn = onMv.trim() !== '' && Number.isFinite(onVal);
  const hasOff = offMv.trim() !== '' && Number.isFinite(offVal);
  const hasNat = nativeMv.trim() !== '' && Number.isFinite(natVal);

  // Negative sign convention: -850 mV or more negative passes
  const passOn850 = hasOn ? onVal <= -850 : null;
  const passOff850 = hasOff ? offVal <= -850 : null;
  const polarizationMv = hasOff && hasNat ? natVal - offVal : hasOn && hasNat ? natVal - onVal : null;
  const passPol100 = polarizationMv !== null ? polarizationMv >= 100 : null;
  const cumpleGlobal = passOn850 === true || passPol100 === true;

  return { hasOn, hasOff, hasNat, passOn850, passOff850, polarizationMv, passPol100, cumpleGlobal };
}

export async function exportChecklistC2Excel(opts: {
  tankId: string;
  inspector: string;
  revision: string;
  date: string;
  roofType: 'ambos' | 'fijo' | 'flotante';
  entries: Record<string, ChecklistC2Entry>;
}): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.company = INSTITUTIONAL_META.empresa;
  wb.created = new Date();
  const ws = wb.addWorksheet('Checklist C.2');

  ws.columns = [
    { width: 12 },
    { width: 10 },
    { width: 72 },
    { width: 12 },
    { width: 14 },
    { width: 34 },
  ];

  styleHeaderBanner(
    wb,
    ws,
    'F',
    `LISTA DE CHEQUEO API 653 ANEXO C.2 — TANQUE FUERA DE SERVICIO (${opts.tankId})`,
    `Rev.: ${opts.revision}  ·  Fecha: ${opts.date}  ·  Inspector: ${opts.inspector || 'N/D'}  ·  Techo: ${opts.roofType.toUpperCase()}`
  );

  ws.addRow([]);
  const hdr = ws.addRow(['Sección', 'Ítem', 'Descripción de Inspección', 'Aplica', 'Verificado', 'Observaciones']);
  fillTableHeaderRow(hdr, 6);

  for (const sec of API653_C2_CHECKLIST_SECTIONS) {
    const secRow = ws.addRow([`${sec.code}  —  ${sec.title} (${sec.pdfPages})`]);
    ws.mergeCells(`A${secRow.number}:F${secRow.number}`);
    const sc = secRow.getCell(1);
    sc.font = { bold: true, size: 9.5, color: { argb: 'FF0F172A' } };
    sc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
    sc.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    secRow.height = 19;

    for (const item of sec.items) {
      if (opts.roofType !== 'ambos' && item.appliesTo !== 'ambos' && item.appliesTo !== opts.roofType) {
        continue;
      }
      const entry = opts.entries[item.id] ?? { status: item.defaultStatus ?? 'PEND', obs: '' };
      const r = ws.addRow([
        item.sectionCode,
        item.itemCode,
        item.text,
        item.appliesTo === 'ambos' ? 'Ambos' : item.appliesTo === 'fijo' ? 'Fijo' : 'Flotante',
        entry.status,
        entry.obs,
      ]);
      r.alignment = { vertical: 'middle', wrapText: true };
      r.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
      r.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
      r.getCell(4).alignment = { vertical: 'middle', horizontal: 'center' };
      r.getCell(5).alignment = { vertical: 'middle', horizontal: 'center' };
      r.getCell(5).font = { bold: true, size: 9 };

      if (entry.status === 'OK') {
        r.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
      } else if (entry.status === 'DEF') {
        r.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      } else if (entry.status === 'N.A.') {
        r.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      } else {
        r.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      }

      for (let i = 1; i <= 6; i += 1) {
        r.getCell(i).border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      }
    }
  }

  ws.addRow([]);
  const noteRow = ws.addRow([
    'NOTA Pág. 14 PDF: MFL final report Project No. 057-08-31-1199 by Rosen Inspection Technologies B.V. (October 11, 2003).',
  ]);
  ws.mergeCells(`A${noteRow.number}:F${noteRow.number}`);
  noteRow.getCell(1).font = { italic: true, size: 8.5, color: { argb: 'FF475569' } };

  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Checklist_API653_C2_${opts.tankId}_${opts.date}.xlsx`
  );
}

export function exportChecklistC2Pdf(opts: {
  tankId: string;
  inspector: string;
  revision: string;
  date: string;
  roofType: 'ambos' | 'fijo' | 'flotante';
  entries: Record<string, ChecklistC2Entry>;
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pw = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pw, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('LISTA DE CHEQUEO — INSPECCIÓN API 653 TANQUE FUERA DE SERVICIO', 12, 9);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Tanque: ${opts.tankId}  ·  Rev.: ${opts.revision}  ·  Fecha: ${opts.date}  ·  Inspector: ${opts.inspector || 'N/D'}`,
    12,
    15
  );
  drawOfficialLogoInPdf(doc, pw - 32, 4, 20, 14);

  const body: Array<Array<string | { content: string; colSpan: number; styles: Record<string, unknown> }>> = [];
  for (const sec of API653_C2_CHECKLIST_SECTIONS) {
    const visible = sec.items.filter(
      (i) => opts.roofType === 'ambos' || i.appliesTo === 'ambos' || i.appliesTo === opts.roofType
    );
    if (visible.length === 0) continue;
    body.push([
      {
        content: `${sec.code} — ${sec.title} (${sec.pdfPages})`,
        colSpan: 4,
        styles: { fillColor: [219, 234, 254], textColor: [15, 23, 42], fontStyle: 'bold' },
      },
    ]);
    for (const item of visible) {
      const entry = opts.entries[item.id] ?? { status: item.defaultStatus ?? 'PEND', obs: '' };
      body.push([`${item.sectionCode}.${item.itemCode}`, item.text, entry.status, entry.obs || '']);
    }
  }

  autoTable(doc, {
    startY: 26,
    head: [['Ítem', 'Descripción', 'Estado', 'Observaciones']],
    body,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [30, 58, 95], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 20, halign: 'center' },
      1: { cellWidth: 108 },
      2: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 'auto' },
    },
    margin: { left: 10, right: 10, bottom: 16 },
  });

  doc.save(`Checklist_API653_C2_${opts.tankId}_${opts.date}.pdf`);
}

export async function exportApi651AndLightningExcel(payload: ExportApi651Payload): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.company = INSTITUTIONAL_META.empresa;
  wb.created = new Date();

  const ws1 = wb.addWorksheet('Protección Catódica API 651');
  ws1.columns = [{ width: 22 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 32 }];
  styleHeaderBanner(
    wb,
    ws1,
    'G',
    `ESTUDIO Y MEDICIONES DE PROTECCIÓN CATÓDICA API 651 — ${payload.tankId}`,
    `Diámetro: ${payload.diameterM} m  ·  Área fondo: ${payload.areaFt2.toFixed(0)} ft²  ·  Sistema sugerido: ${payload.recommendedSystem}`
  );
  ws1.addRow([]);
  const sumHdr = ws1.addRow(['Parámetro', 'Valor', 'Unidad', 'Referencia API 651']);
  fillTableHeaderRow(sumHdr, 4);
  ws1.addRow(['Diámetro tanque', payload.diameterM, 'm', 'Secc. 7 (<20 m galvánico / ≥20 m ICCP)']);
  ws1.addRow(['Área de fondo', Number(payload.areaFt2.toFixed(1)), 'ft²', 'π·D²/4']);
  ws1.addRow(['Régimen térmico', payload.elevatedTemp ? 'Elevada' : 'Ambiente', '—', 'Secc. 7 (1–2 ó 2–8 mA/ft²)']);
  ws1.addRow(['Corriente mínima', Number(payload.currentMinA.toFixed(2)), 'A', payload.elevatedTemp ? '2 mA/ft²' : '1 mA/ft²']);
  ws1.addRow(['Corriente máxima', Number(payload.currentMaxA.toFixed(2)), 'A', payload.elevatedTemp ? '8 mA/ft²' : '2 mA/ft²']);

  ws1.addRow([]);
  const rHdr = ws1.addRow(['Punto', 'ON (mV CSE)', 'OFF (mV CSE)', 'Nativo (mV)', 'Polariz. (mV)', 'Estado', 'Observaciones']);
  fillTableHeaderRow(rHdr, 7);
  for (const r of payload.readings) {
    const ev = evaluateCsePotential(r.onMv, r.offMv, r.nativeMv);
    const row = ws1.addRow([
      r.point,
      r.onMv || '—',
      r.offMv || '—',
      r.nativeMv || '—',
      ev.polarizationMv !== null ? ev.polarizationMv.toFixed(0) : '—',
      ev.cumpleGlobal ? 'CUMPLE' : 'REVISAR',
      r.obs,
    ]);
    row.getCell(6).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: ev.cumpleGlobal ? 'FFD1FAE5' : 'FFFEF3C7' },
    };
  }

  const ws2 = wb.addWorksheet('Pararrayos Franklin');
  ws2.columns = [{ width: 32 }, { width: 18 }, { width: 18 }, { width: 34 }];
  styleHeaderBanner(
    wb,
    ws2,
    'D',
    `DISEÑO DE PARARRAYOS / PUNTAS FRANKLIN — ${payload.tankId}`,
    `Nivel de protección: ${payload.lightningLevel}  ·  Altura punta h: ${payload.lightningHeightM} m  ·  Bajadas mín.: ${payload.downConductorsRequired}`
  );
  ws2.addRow([]);
  const lHdr = ws2.addRow(['Método / Parámetro', 'Valor', 'Unidad', 'Observación']);
  fillTableHeaderRow(lHdr, 4);
  ws2.addRow(['Ángulo de protección α', payload.lightningAngleDeg ?? 'N/A (*)', 'grados', 'Tabla oficial API 651/Franklin pág. 29']);
  ws2.addRow(['Radio de cono protegido r', payload.lightningConeRadiusM !== null ? Number(payload.lightningConeRadiusM.toFixed(2)) : 'N/A', 'm', 'r = h · tan(α)']);
  ws2.addRow(['Radio esfera rodante R', payload.lightningSphereM, 'm', 'Pág. 31']);
  ws2.addRow(['Dimensión retícula/malla', payload.lightningMeshM, 'm', 'Pág. 32']);
  ws2.addRow(['Cebado ESE — D', payload.lightningEseD, 'm', 'Pág. 34']);
  ws2.addRow(['Cebado ESE — Δt / ΔL', Math.min(payload.lightningEseDeltaT, 60), 'm', 'ΔL(m) = Δt(µs), máx. 60 m']);
  ws2.addRow(['Cebado ESE — Radio total R', Number(payload.lightningEseTotalR.toFixed(2)), 'm', 'R = D + ΔL']);
  ws2.addRow(['Conductores de bajada mín.', payload.downConductorsRequired, 'bajadas', '2 si h > 20 m o proy. H > V; equipotencial c/20 m']);

  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `API651_PC_Pararrayos_${payload.tankId}.xlsx`
  );
}

export function exportApi651AndLightningPdf(payload: ExportApi651Payload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pw = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pw, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`REPORTE TÉCNICO API 651 & PARARRAYOS FRANKLIN — ${payload.tankId}`, 12, 9);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${INSTITUTIONAL_META.empresa}  ·  ${new Date().toLocaleDateString('es-VE')}`, 12, 15);
  drawOfficialLogoInPdf(doc, pw - 32, 4, 20, 14);

  autoTable(doc, {
    startY: 28,
    head: [['Parámetro Protección Catódica', 'Valor']],
    body: [
      ['Diámetro evaluado', `${payload.diameterM} m`],
      ['Área de fondo', `${payload.areaFt2.toFixed(1)} ft²`],
      ['Régimen térmico', payload.elevatedTemp ? 'Temperatura elevada (2–8 mA/ft²)' : 'Ambiente (1–2 mA/ft²)'],
      ['Corriente estimada', `${payload.currentMinA.toFixed(2)} – ${payload.currentMaxA.toFixed(2)} A`],
      ['Sistema recomendado', payload.recommendedSystem],
    ],
    headStyles: { fillColor: [30, 58, 95] },
    styles: { fontSize: 8.5 },
    margin: { left: 12, right: 12 },
  });

  const yAfterSum = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 72) + 8;
  autoTable(doc, {
    startY: yAfterSum,
    head: [['Punto', 'ON (mV)', 'OFF (mV)', 'Nativo (mV)', 'ΔPol (mV)', 'Estado', 'Obs.']],
    body: payload.readings.map((r) => {
      const ev = evaluateCsePotential(r.onMv, r.offMv, r.nativeMv);
      return [
        r.point,
        r.onMv || '—',
        r.offMv || '—',
        r.nativeMv || '—',
        ev.polarizationMv !== null ? ev.polarizationMv.toFixed(0) : '—',
        ev.cumpleGlobal ? 'CUMPLE' : 'REVISAR',
        r.obs || '',
      ];
    }),
    headStyles: { fillColor: [15, 118, 110] },
    styles: { fontSize: 8 },
    margin: { left: 12, right: 12 },
  });

  const yAfterReadings = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 130) + 8;
  autoTable(doc, {
    startY: yAfterReadings,
    head: [['Parámetro Pararrayos / Franklin', 'Valor']],
    body: [
      ['Nivel de protección', `Nivel ${payload.lightningLevel}`],
      ['Altura de punta (h)', `${payload.lightningHeightM} m`],
      ['Ángulo de protección (α)', payload.lightningAngleDeg !== null ? `${payload.lightningAngleDeg}°` : 'No aplicable (*)'],
      ['Radio de cono protegido (r)', payload.lightningConeRadiusM !== null ? `${payload.lightningConeRadiusM.toFixed(2)} m` : '—'],
      ['Esfera rodante (R)', `${payload.lightningSphereM} m`],
      ['Retícula / mallado', `${payload.lightningMeshM} m`],
      ['Cebado ESE (R = D + ΔL)', `${payload.lightningEseTotalR.toFixed(2)} m (D=${payload.lightningEseD} m, ΔL=${Math.min(payload.lightningEseDeltaT, 60)} m)`],
      ['Conductores de bajada mín.', `${payload.downConductorsRequired} (equipotencial c/20 m)`],
    ],
    headStyles: { fillColor: [67, 56, 202] },
    styles: { fontSize: 8.5 },
    margin: { left: 12, right: 12 },
  });

  doc.save(`API651_PC_Pararrayos_${payload.tankId}.pdf`);
}

export async function exportCombinedSuiteExcel(opts: {
  tankId: string;
  entries: Record<string, ChecklistC2Entry>;
  readings: PcReadingEntry[];
}): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.company = INSTITUTIONAL_META.empresa;
  wb.created = new Date();

  // Sheet 1: Resumen Ejecutivo
  const wsSum = wb.addWorksheet('Resumen Suite');
  wsSum.columns = [{ width: 32 }, { width: 52 }, { width: 20 }];
  styleHeaderBanner(
    wb,
    wsSum,
    'C',
    `COMPENDIO TECNOLÓGICO API 651 / PARARRAYOS / API 653 — ${opts.tankId}`,
    `Generado: ${new Date().toLocaleString('es-VE')}  ·  Incluye 3 documentos oficiales completos`
  );
  wsSum.addRow([]);
  fillTableHeaderRow(wsSum.addRow(['Componente', 'Contenido', 'Referencia']), 3);
  wsSum.addRow(['API 651 Protección Catódica', `${API651_SECTIONS.length} bloques normativos (Secc. 1–11) + criterios CSE + ${opts.readings.length} lecturas`, '36 págs. PDF']);
  wsSum.addRow(['Pararrayos / Puntas Franklin', '4 métodos (Ángulo, Esfera rodante, Mallado, Cebado ESE) + derivadores', 'Págs. 27–35 PDF']);
  wsSum.addRow(['Checklist API 653 Anexo C.2', `${API653_C2_CHECKLIST_SECTIONS.length} secciones C.2.1–C.2.12 (Rev. 0, 02/01/2018)`, '14 págs. PDF']);
  wsSum.addRow(['Resumen API 653 (4ª Ed.)', `Tabla 4.1 (${API653_TABLE_4_1.length} aceros), Tablas 4.2–11.1, Fig. 5.1, Hot Taps 9.14`, '15 págs. PDF']);

  // Sheet 2: API 651 Comparativa & Lecturas
  const wsPc = wb.addWorksheet('API 651 PC');
  wsPc.columns = [{ width: 28 }, { width: 32 }, { width: 34 }];
  styleHeaderBanner(wb, wsPc, 'C', 'API 651 — COMPARATIVA GALVÁNICO vs. ICCP Y LECTURAS CSE', `Tanque: ${opts.tankId}`);
  wsPc.addRow([]);
  fillTableHeaderRow(wsPc.addRow(['Criterio', 'Galvánico', 'Corriente Impresa (ICCP)']), 3);
  API651_SYSTEM_COMPARISON.forEach((c) => wsPc.addRow([c.criterio, c.galvanico, c.impresa]));
  wsPc.addRow([]);
  fillTableHeaderRow(wsPc.addRow(['Punto CSE', 'ON / OFF / Nativo (mV)', 'Evaluación']), 3);
  opts.readings.forEach((r) => {
    const ev = evaluateCsePotential(r.onMv, r.offMv, r.nativeMv);
    wsPc.addRow([r.point, `${r.onMv || '—'} / ${r.offMv || '—'} / ${r.nativeMv || '—'}`, ev.cumpleGlobal ? 'CUMPLE' : 'REVISAR']);
  });

  // Sheet 3: Pararrayos Tablas
  const wsL = wb.addWorksheet('Pararrayos Franklin');
  wsL.columns = [{ width: 16 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 14 }];
  styleHeaderBanner(wb, wsL, 'H', 'PARARRAYOS / PUNTAS FRANKLIN — TABLAS OFICIALES', 'Niveles de protección 1 a 4');
  wsL.addRow([]);
  fillTableHeaderRow(wsL.addRow(['Nivel', 'α h=20m', 'α h=30m', 'α h=45m', 'α h=60m', 'Esfera R (m)', 'Malla (m)', 'ESE D (m)']), 8);
  ([1, 2, 3, 4] as LightningLevel[]).forEach((lvl) => {
    const t = LIGHTNING_PROTECTION_ANGLE_TABLE[lvl];
    wsL.addRow([
      `Nivel ${lvl}`,
      t[20] !== null ? `${t[20]}°` : '*',
      t[30] !== null ? `${t[30]}°` : '*',
      t[45] !== null ? `${t[45]}°` : '*',
      t[60] !== null ? `${t[60]}°` : '*',
      LIGHTNING_ROLLING_SPHERE_M[lvl],
      LIGHTNING_MESH_SIZE_M[lvl],
      LIGHTNING_ESE_DISTANCE_D_M[lvl],
    ]);
  });

  // Sheet 4: Checklist C.2
  const wsC2 = wb.addWorksheet('Checklist C.2');
  wsC2.columns = [{ width: 12 }, { width: 10 }, { width: 68 }, { width: 14 }, { width: 30 }];
  styleHeaderBanner(wb, wsC2, 'E', `CHECKLIST API 653 ANEXO C.2 — ${opts.tankId}`, 'Rev. 0 (02/01/2018)');
  wsC2.addRow([]);
  fillTableHeaderRow(wsC2.addRow(['Sección', 'Ítem', 'Descripción', 'Estado', 'Observaciones']), 5);
  for (const sec of API653_C2_CHECKLIST_SECTIONS) {
    for (const item of sec.items) {
      const e = opts.entries[item.id] ?? { status: item.defaultStatus ?? 'PEND', obs: '' };
      wsC2.addRow([item.sectionCode, item.itemCode, item.text, e.status, e.obs]);
    }
  }

  // Sheet 5: API 653 Tablas 4.1 - 6.1
  const ws653 = wb.addWorksheet('Tablas API 653');
  ws653.columns = [{ width: 22 }, { width: 12 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }];
  styleHeaderBanner(wb, ws653, 'G', 'API 653 — TABLAS 4.1, 4.2, 4.4 Y 6.1', '4ª Ed. Abr 2009 + Add. Nov 2013');
  ws653.addRow([]);
  fillTableHeaderRow(ws653.addRow(['Material (Tabla 4.1)', 'Y (psi)', 'T (psi)', 'S Inf (psi)', 'S Sup (psi)', 'St Inf (psi)', 'St Sup (psi)']), 7);
  API653_TABLE_4_1.forEach((m) =>
    ws653.addRow([m.material, m.yPsi ?? 'N/A', m.tPsi ?? 'N/A', m.sLowerPsi, m.sUpperPsi, m.stLowerPsi, m.stUpperPsi])
  );
  ws653.addRow([]);
  fillTableHeaderRow(ws653.addRow(['Norma (Tabla 4.2)', 'Edición', 'Junta', 'E', 'Notas']), 5);
  API653_TABLE_4_2_WELDED_E.forEach((r) => ws653.addRow([r.standard, r.edition, r.type, r.e, r.notes]));
  ws653.addRow([]);
  fillTableHeaderRow(ws653.addRow(['MRT Fondo (Tabla 4.4)', 'Diseño']), 2);
  API653_TABLE_4_4_BOTTOM_MRT.forEach((r) => ws653.addRow([`${r.minIn.toFixed(2)}"`, r.design]));
  ws653.addRow([]);
  fillTableHeaderRow(ws653.addRow(['Salvaguarda (Tabla 6.1)', 'Años adicionales']), 2);
  API653_TABLE_6_1_SAFEGUARDS.forEach((r) => ws653.addRow([r.safeguard, r.bonusYears]));

  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `Suite_Tecnologica_API651_653_${opts.tankId}.xlsx`
  );
}
