import ExcelJS from 'exceljs';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import {
  EvaluatedConsumableStatus,
  ReplenishmentOrderRecord,
  evaluateConsumablesInventory,
} from './consumablesInventory';
import {
  NormativeProcurementItem,
  PROCUREMENT_PACKAGES,
  PROCUREMENT_STAGES,
  SystemProcurementAudit,
} from './procurementNormativeEngine';
import { addOfficialLogoToExcelWorksheet } from './officialLogoAsset';

export interface ConsolidatedSupplierExcelRow {
  supplierName: string;
  items: NormativeProcurementItem[];
  totalUsd: number;
  ocCount: number;
  releasedCount: number;
  qaPctAvg: number;
  nearestTargetDate: string;
}

export interface ConsolidatedProcurementXlsxParams {
  items: NormativeProcurementItem[];
  audit: SystemProcurementAudit;
  inventoryEval: ReturnType<typeof evaluateConsumablesInventory>;
  supplierRows: ConsolidatedSupplierExcelRow[];
  replenishmentOrders: ReplenishmentOrderRecord[];
  generatedBy?: string;
}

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

function addInstitutionalBanner(
  workbook: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  colCount: number,
  sheetTitle: string,
  normRef: string,
  generatedAtLabel: string
): void {
  const lastColLetter = ws.getColumn(colCount).letter;
  const bannerEndCol = colCount > 1 ? ws.getColumn(colCount - 1).letter : lastColLetter;

  // Row 1: Corporate Banner
  ws.mergeCells(`A1:${bannerEndCol}1`);
  const r1 = ws.getCell('A1');
  r1.value = `${INSTITUTIONAL_META.empresa}  |  ${INSTITUTIONAL_META.rif}  |  SGM API 653 — PROCURA NORMATIVA`;
  r1.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  r1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 24;

  // Row 2: Sheet Specific Subtitle
  ws.mergeCells(`A2:${bannerEndCol}2`);
  const r2 = ws.getCell('A2');
  r2.value = sheetTitle;
  r2.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  r2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;

  // Row 3: Normative Framework & Generation Timestamp
  ws.mergeCells(`A3:${bannerEndCol}3`);
  const r3 = ws.getCell('A3');
  r3.value = `Marco Normativo: ${normRef}   ·   Tanques: ${INSTITUTIONAL_META.tanques.join(', ')}   ·   Generado: ${generatedAtLabel}`;
  r3.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF334155' } };
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  r3.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(3).height = 18;

  // Right-side Pure-White Brand Logo Block spanning rows 1..3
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
      tlCol: colCount - 1 + 0.18,
      tlRow: 0.12,
      heightPx: 66,
    });
  }

  ws.getRow(4).height = 8;

  ws.pageSetup = {
    paperSize: 9, // A4 / Letter compatible
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.45,
      bottom: 0.45,
      header: 0.25,
      footer: 0.25,
    },
  };
}

function styleTableHeaderRow(row: ExcelJS.Row, colCount: number): void {
  row.height = 28;
  for (let c = 1; c <= colCount; c += 1) {
    const cell = row.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = HEADER_BORDER;
  }
}

function styleDataRow(row: ExcelJS.Row, colCount: number, isEven: boolean): void {
  row.height = 22;
  const bg = isEven ? 'FFF8FAFC' : 'FFFFFFFF';
  for (let c = 1; c <= colCount; c += 1) {
    const cell = row.getCell(c);
    cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.alignment = { vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function applySemanticBadge(
  cell: ExcelJS.Cell,
  tone: 'danger' | 'warning' | 'success' | 'info' | 'neutral'
): void {
  const palette: Record<typeof tone, { bg: string; fg: string }> = {
    danger: { bg: 'FFFEE2E2', fg: 'FF991B1B' },
    warning: { bg: 'FFFEF3C7', fg: 'FF92400E' },
    success: { bg: 'FFDCFCE7', fg: 'FF166534' },
    info: { bg: 'FFE0F2FE', fg: 'FF075985' },
    neutral: { bg: 'FFF1F5F9', fg: 'FF334155' },
  };
  const { bg, fg } = palette[tone];
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
  cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: fg } };
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
}

function addAttributionFooter(ws: ExcelJS.Worksheet, colCount: number, startRow: number): void {
  const lastColLetter = ws.getColumn(colCount).letter;
  const footerRowNum = startRow + 1;
  ws.mergeCells(`A${footerRowNum}:${lastColLetter}${footerRowNum}`);
  const cell = ws.getCell(`A${footerRowNum}`);
  cell.value = `Sistema diseñado por: Ing. Danny José Sánchez Rodríguez  ·  ${INSTITUTIONAL_META.documentoMaster}  ·  ${INSTITUTIONAL_META.normativaRectora}`;
  cell.font = { name: 'Calibri', size: 9, bold: true, italic: true, color: { argb: 'FF475569' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  cell.border = THIN_BORDER;
  ws.getRow(footerRowNum).height = 20;
}

function getConsumableStatusLabel(item: EvaluatedConsumableStatus): {
  label: string;
  tone: 'danger' | 'warning' | 'success' | 'info';
} {
  if (!item.stockInitialized) {
    return { label: 'POR INGRESAR (EN CERO)', tone: 'info' };
  }
  if (item.isBelowReorderPoint) {
    return { label: 'BAJO PUNTO PEDIDO (CRÍTICO)', tone: 'danger' };
  }
  if (item.isNearReorderPoint) {
    return { label: 'PRÓXIMO A PUNTO PEDIDO', tone: 'warning' };
  }
  if (item.isAboveMaxStock) {
    return { label: 'EXCESO STOCK MÁXIMO', tone: 'info' };
  }
  return { label: 'ÓPTIMO EN RANGO', tone: 'success' };
}

export async function buildProcurementConsolidatedXlsxBlob(
  params: ConsolidatedProcurementXlsxParams
): Promise<Blob> {
  const {
    items,
    audit,
    inventoryEval,
    supplierRows,
    replenishmentOrders,
    generatedBy = 'Módulo Gestión de Procura SGM API 653',
  } = params;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Ing. Danny José Sánchez Rodríguez — SGM API 653';
  workbook.company = INSTITUTIONAL_META.empresa;
  workbook.created = new Date();
  workbook.modified = new Date();

  const generatedAtLabel = new Date().toLocaleString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const stageMap = new Map(PROCUREMENT_STAGES.map((s) => [s.id, s.label]));
  const pkgMap = new Map(PROCUREMENT_PACKAGES.map((p) => [p.id, p]));

  /* ============================================================================
   * HOJA 1: RESUMEN EJECUTIVO CONSOLIDADO
   * ============================================================================ */
  const wsExec = workbook.addWorksheet('Resumen_Ejecutivo', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsExec.columns = [
    { width: 38 },
    { width: 22 },
    { width: 36 },
    { width: 28 },
  ];
  addInstitutionalBanner(
    workbook,
    wsExec,
    4,
    'RESUMEN CONSOLIDADO DE PROCURA, CONSUMIBLES, PROVEEDORES Y ALERTAS DE REPOSICIÓN',
    'ISO 9001:2015/2026 Cl. 8.4 · API Std 653 / 650 · ASME V & IX · PDVSA O-201 / IR-S',
    generatedAtLabel
  );

  const execHeader = wsExec.getRow(5);
  execHeader.values = [
    'Indicador Normativo / Operativo',
    'Valor Consolidado',
    'Referencia Normativa Aplicable',
    'Estado / Observación',
  ];
  styleTableHeaderRow(execHeader, 4);

  const homologatedSuppliers = supplierRows.filter(
    (s) => !s.supplierName.toLowerCase().includes('por adjudicar') && s.qaPctAvg >= 85
  ).length;
  const openReplenishmentCount = replenishmentOrders.filter((o) => o.status === 'Emitida').length;

  const execKpis: Array<{
    label: string;
    value: string | number;
    numFmt?: string;
    ref: string;
    status: string;
    tone: 'danger' | 'warning' | 'success' | 'info' | 'neutral';
  }> = [
    {
      label: 'Empresa / Proyecto Activo',
      value: INSTITUTIONAL_META.empresa,
      ref: INSTITUTIONAL_META.documentoMaster,
      status: 'Vigente',
      tone: 'info',
    },
    {
      label: 'Responsable de Emisión',
      value: generatedBy,
      ref: 'SGM API 653',
      status: 'Auditado',
      tone: 'neutral',
    },
    {
      label: 'Total Partidas / Variables de Procura',
      value: audit.totalItems,
      numFmt: '#,##0',
      ref: 'ISO 9001 Cl. 8.4.2 (SOLPED)',
      status: audit.totalItems > 0 ? 'Matriz Activa' : 'En Cero',
      tone: audit.totalItems > 0 ? 'success' : 'warning',
    },
    {
      label: 'Partidas Liberadas a Frente de Obra (FME)',
      value: audit.releasedCount,
      numFmt: '#,##0',
      ref: 'ISO 9001 Cl. 8.5.4 / FME',
      status: `${audit.releasedPct}% Liberación`,
      tone: audit.releasedPct >= 75 ? 'success' : 'info',
    },
    {
      label: 'Cumplimiento Requisitos QA/QC y MTR 3.1',
      value: audit.compliancePct / 100,
      numFmt: '0.0%',
      ref: 'API 653 Sec. 7 / EN 10204 3.1',
      status: audit.compliancePct >= 85 ? 'Conforme' : 'En Seguimiento',
      tone: audit.compliancePct >= 85 ? 'success' : 'warning',
    },
    {
      label: 'Presupuesto Total Estimado de Procura (USD)',
      value: audit.totalBudgetUsd,
      numFmt: '"$"#,##0.00',
      ref: 'Control Presupuestario EDT',
      status: 'Consolidado',
      tone: 'neutral',
    },
    {
      label: 'Monto Comprometido en Órdenes de Compra (USD)',
      value: audit.committedBudgetUsd,
      numFmt: '"$"#,##0.00',
      ref: 'ISO 9001 Cl. 8.4.3',
      status:
        audit.totalBudgetUsd > 0
          ? `${Math.round((audit.committedBudgetUsd / audit.totalBudgetUsd) * 100)}% Comprometido`
          : '0% Comprometido',
      tone: 'info',
    },
    {
      label: 'Consumibles Críticos Registrados',
      value: inventoryEval.items.length,
      numFmt: '#,##0',
      ref: 'Bitácora de Almacén y Obra',
      status: `${inventoryEval.belowReorderItems.length} Bajo Punto de Pedido`,
      tone: inventoryEval.belowReorderItems.length > 0 ? 'danger' : 'success',
    },
    {
      label: 'Consumibles Próximos a Punto de Pedido',
      value: inventoryEval.nearReorderItems.length,
      numFmt: '#,##0',
      ref: 'Control ROP / Cobertura Días',
      status:
        inventoryEval.nearReorderItems.length > 0 ? 'Revisión Preventiva' : 'Sin Riesgo Cercano',
      tone: inventoryEval.nearReorderItems.length > 0 ? 'warning' : 'success',
    },
    {
      label: 'Proveedores Registrados / Homologados (>=85% QA)',
      value: `${supplierRows.length} (${homologatedSuppliers} Homologados)`,
      ref: 'ISO 9001 Cl. 8.4.1',
      status: homologatedSuppliers > 0 ? 'Evaluación Activa' : 'Pendiente Homologación',
      tone: homologatedSuppliers > 0 ? 'success' : 'warning',
    },
    {
      label: 'Alertas y Brechas de Reposición Detectadas',
      value: audit.detectedAlerts.length,
      numFmt: '#,##0',
      ref: 'API 653 / Bitácora / OT Activas',
      status: audit.detectedAlerts.length > 0 ? 'Requiere Atención' : 'Cero Brechas',
      tone: audit.detectedAlerts.length > 0 ? 'danger' : 'success',
    },
    {
      label: 'Órdenes de Reposición Emitidas (Abiertas)',
      value: `${replenishmentOrders.length} Total (${openReplenishmentCount} Emitidas)`,
      ref: 'Módulo Órdenes de Compra',
      status: openReplenishmentCount > 0 ? 'En Tránsito / Gestión' : 'Al Día',
      tone: openReplenishmentCount > 0 ? 'info' : 'success',
    },
  ];

  execKpis.forEach((kpi, idx) => {
    const r = wsExec.getRow(6 + idx);
    r.values = [kpi.label, kpi.value, kpi.ref, kpi.status];
    styleDataRow(r, 4, idx % 2 === 1);
    r.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    const valCell = r.getCell(2);
    valCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0369A1' } };
    valCell.alignment = {
      vertical: 'middle',
      horizontal: typeof kpi.value === 'number' ? 'right' : 'center',
      wrapText: true,
    };
    if (kpi.numFmt) valCell.numFmt = kpi.numFmt;
    applySemanticBadge(r.getCell(4), kpi.tone);
  });

  // Mini navigation index on Resumen_Ejecutivo
  const navStartRow = 6 + execKpis.length + 1;
  const navHeader = wsExec.getRow(navStartRow);
  navHeader.values = ['Pestaña del Libro (.xlsx)', 'Contenido Detallado', 'Registros', 'Normativa Principal'];
  styleTableHeaderRow(navHeader, 4);

  const sheetIndexRows = [
    ['Consumibles_Stock', 'Inventario vivo, consumo 30d, ROP, stockout y reposición API 653', inventoryEval.items.length, 'API 653 / AWS A5.1 / PDVSA O-201'],
    ['Proveedores_ISO_84', 'Seguimiento a proveedores, OCs emitidas, montos USD y % QA/QC', supplierRows.length, 'ISO 9001:2015 Cl. 8.4.1 & 8.4.3'],
    ['Alertas_Reposicion', 'Alertas detectadas en tiempo real + Órdenes de Reposición generadas', audit.detectedAlerts.length + replenishmentOrders.length, 'API 653 Sec. 4-13 / Control ROP'],
    ['Matriz_Variables', 'Todas las variables editables de procura, etapas y checklists QA', items.length, 'ISO 9001 Cl. 8.4 - 8.6 / EN 10204'],
  ];
  sheetIndexRows.forEach((rowVals, idx) => {
    const r = wsExec.getRow(navStartRow + 1 + idx);
    r.values = rowVals;
    styleDataRow(r, 4, idx % 2 === 1);
    r.getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0369A1' } };
    r.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
  });

  addAttributionFooter(wsExec, 4, navStartRow + 1 + sheetIndexRows.length);

  /* ============================================================================
   * HOJA 2: RESUMEN CONSOLIDADO DE CONSUMIBLES E INVENTARIO
   * ============================================================================ */
  const wsCons = workbook.addWorksheet('Consumibles_Stock', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsCons.columns = [
    { width: 15 }, // 1 Codigo
    { width: 34 }, // 2 Nombre
    { width: 18 }, // 3 Categoria
    { width: 9 },  // 4 Unidad
    { width: 13 }, // 5 Stock Inicial
    { width: 14 }, // 6 Recibido
    { width: 14 }, // 7 Consumido Total
    { width: 14 }, // 8 Stock Actual
    { width: 13 }, // 9 Punto Pedido
    { width: 13 }, // 10 Stock Max
    { width: 13 }, // 11 Cobertura d
    { width: 14 }, // 12 Consumo 30d/d
    { width: 14 }, // 13 Sugerido Reponer
    { width: 14 }, // 14 Fecha Sugerida OC
    { width: 14 }, // 15 Agotamiento Est
    { width: 13 }, // 16 Urgencia
    { width: 24 }, // 17 Estado Normativo
    { width: 26 }, // 18 OC / Variables Procura Vinculadas
  ];
  addInstitutionalBanner(
    workbook,
    wsCons,
    18,
    'RESUMEN CONSOLIDADO DE CONSUMIBLES CRÍTICOS, COBERTURA Y PUNTOS DE PEDIDO (ROP)',
    'AWS A5.1 / A5.5 · SSPC-AB1 · PDVSA O-201 · Control de Almacén y Bitácora SGM API 653',
    generatedAtLabel
  );

  const consHeader = wsCons.getRow(5);
  consHeader.values = [
    'Código Material',
    'Consumible Crítico',
    'Categoría',
    'Unidad',
    'Stock Inicial',
    'Reposición Recibida',
    'Consumo Acumulado',
    'Stock Disponible',
    'Punto de Pedido (ROP)',
    'Stock Máximo',
    'Cobertura (Días)',
    'Consumo Prom. 30d/día',
    'Cant. Sugerida Reponer',
    'Fecha Sugerida OC',
    'Agotamiento Estimado',
    'Urgencia',
    'Estado Normativo',
    'OC Base / Ítems Procura Enlazados',
  ];
  styleTableHeaderRow(consHeader, 18);
  wsCons.autoFilter = 'A5:R5';

  inventoryEval.items.forEach((cItem, idx) => {
    const linkedProcuraCodes = items
      .filter((p) => p.linkedConsumableId === cItem.def.id)
      .map((p) => `${p.code}${p.ocNumber ? ` (${p.ocNumber})` : ''}`)
      .join(', ');
    const st = getConsumableStatusLabel(cItem);
    const r = wsCons.getRow(6 + idx);
    r.values = [
      cItem.def.code,
      cItem.def.name,
      cItem.def.category,
      cItem.def.unit,
      cItem.initialStock,
      cItem.receivedRestock,
      cItem.totalConsumed,
      cItem.currentStock,
      cItem.reorderPoint,
      cItem.maxStock,
      cItem.daysOfCover30d ?? cItem.daysOfCover ?? 'N/D',
      Number(cItem.avgDailyBurn30d.toFixed(2)),
      cItem.suggestedOrderQty,
      cItem.suggestedOrderDateYmd ?? 'No requerida',
      cItem.stockoutDateYmd ?? 'Sin agotamiento',
      cItem.suggestedOrderUrgency,
      st.label,
      linkedProcuraCodes ? `${cItem.def.linkedOcCode} | ${linkedProcuraCodes}` : cItem.def.linkedOcCode,
    ];
    styleDataRow(r, 18, idx % 2 === 1);
    r.getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0369A1' } };
    r.getCell(4).alignment = { vertical: 'middle', horizontal: 'center' };
    [5, 6, 7, 8, 9, 10, 12, 13].forEach((colIdx) => {
      r.getCell(colIdx).numFmt = '#,##0.##';
      r.getCell(colIdx).alignment = { vertical: 'middle', horizontal: 'right' };
    });
    r.getCell(8).font = {
      name: 'Calibri',
      size: 9.5,
      bold: true,
      color: { argb: cItem.isBelowReorderPoint ? 'FF991B1B' : 'FF0F172A' },
    };
    if (typeof (cItem.daysOfCover30d ?? cItem.daysOfCover) === 'number') {
      r.getCell(11).numFmt = '#,##0.0';
      r.getCell(11).alignment = { vertical: 'middle', horizontal: 'right' };
    } else {
      r.getCell(11).alignment = { vertical: 'middle', horizontal: 'center' };
    }
    [14, 15, 16].forEach((colIdx) => {
      r.getCell(colIdx).alignment = { vertical: 'middle', horizontal: 'center' };
    });
    if (cItem.suggestedOrderUrgency === 'Inmediato') {
      applySemanticBadge(r.getCell(16), 'danger');
    } else if (cItem.suggestedOrderUrgency === 'Próximo') {
      applySemanticBadge(r.getCell(16), 'warning');
    } else {
      applySemanticBadge(r.getCell(16), 'neutral');
    }
    applySemanticBadge(r.getCell(17), st.tone);
  });

  const consLastDataRow = 5 + inventoryEval.items.length;
  const consTotalRow = wsCons.getRow(consLastDataRow + 1);
  consTotalRow.values = [
    'TOTAL',
    `${inventoryEval.items.length} Consumibles Críticos Evaluados`,
    '',
    '',
    { formula: `SUM(E6:E${consLastDataRow})` },
    { formula: `SUM(F6:F${consLastDataRow})` },
    { formula: `SUM(G6:G${consLastDataRow})` },
    { formula: `SUM(H6:H${consLastDataRow})` },
    '',
    '',
    '',
    '',
    { formula: `SUM(M6:M${consLastDataRow})` },
    '',
    '',
    '',
    `${inventoryEval.belowReorderItems.length} Críticos / ${inventoryEval.nearReorderItems.length} Próximos`,
    '',
  ];
  styleDataRow(consTotalRow, 18, false);
  for (let c = 1; c <= 18; c += 1) {
    consTotalRow.getCell(c).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
    consTotalRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  }
  [5, 6, 7, 8, 13].forEach((colIdx) => {
    consTotalRow.getCell(colIdx).numFmt = '#,##0.##';
    consTotalRow.getCell(colIdx).alignment = { vertical: 'middle', horizontal: 'right' };
  });
  addAttributionFooter(wsCons, 18, consLastDataRow + 1);

  /* ============================================================================
   * HOJA 3: SEGUIMIENTO CONSOLIDADO DE PROVEEDORES (ISO 9001 CL. 8.4)
   * ============================================================================ */
  const wsProv = workbook.addWorksheet('Proveedores_ISO_84', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsProv.columns = [
    { width: 32 }, // 1 Proveedor
    { width: 13 }, // 2 Partidas
    { width: 24 }, // 3 Tanques (T-23-01 a T-23-08)
    { width: 28 }, // 4 Paquetes Normativos
    { width: 28 }, // 5 Normativa Exigida
    { width: 12 }, // 6 OCs Emitidas
    { width: 24 }, // 7 Codigos OC
    { width: 14 }, // 8 Liberadas Obra
    { width: 15 }, // 9 % QA/QC Prom
    { width: 15 }, // 10 Fecha Meta Prox
    { width: 18 }, // 11 Monto Estimado USD
    { width: 24 }, // 12 Estatus Homologacion
  ];
  addInstitutionalBanner(
    workbook,
    wsProv,
    12,
    'SEGUIMIENTO DE PROVEEDORES, EVALUACIÓN DE DESEMPEÑO Y ÓRDENES COMPROMETIDAS',
    'ISO 9001:2015/2026 Cl. 8.4.1 (Evaluación y Selección) · Cl. 8.4.3 (Información Proveedores)',
    generatedAtLabel
  );

  const provHeader = wsProv.getRow(5);
  provHeader.values = [
    'Proveedor / Contratista',
    'Partidas Asignadas',
    'Tanques / Activos',
    'Paquetes Normativos',
    'Normas Aplicables',
    'OCs Emitidas',
    'Números de OC Vinculadas',
    'Liberadas a Obra',
    'Cumplimiento QA/QC',
    'Fecha Meta Próxima',
    'Presupuesto Total (USD)',
    'Estatus Homologación ISO 8.4',
  ];
  styleTableHeaderRow(provHeader, 12);
  wsProv.autoFilter = 'A5:L5';

  supplierRows.forEach((sup, idx) => {
    const isUnassigned = sup.supplierName.toLowerCase().includes('por adjudicar');
    const tanks = Array.from(new Set(sup.items.map((i) => i.tankTag))).join(', ');
    const pkgs = Array.from(
      new Set(sup.items.map((i) => pkgMap.get(i.packageId)?.shortTitle ?? i.packageId))
    ).join(', ');
    const norms = Array.from(
      new Set(sup.items.map((i) => i.normaRefs).filter(Boolean))
    )
      .slice(0, 3)
      .join(' | ');
    const ocCodes = Array.from(
      new Set(sup.items.map((i) => i.ocNumber.trim()).filter(Boolean))
    ).join(', ');

    let statusLabel = 'PENDIENTE EVALUACIÓN (<50%)';
    let statusTone: 'danger' | 'warning' | 'success' | 'info' = 'warning';
    if (isUnassigned) {
      statusLabel = 'POR ADJUDICAR (EN COTIZACIÓN)';
      statusTone = 'danger';
    } else if (sup.qaPctAvg >= 85) {
      statusLabel = 'HOMOLOGADO CONFORME (>=85%)';
      statusTone = 'success';
    } else if (sup.qaPctAvg >= 50) {
      statusLabel = 'HOMOLOGACIÓN CONDICIONADA';
      statusTone = 'warning';
    }

    const r = wsProv.getRow(6 + idx);
    r.values = [
      sup.supplierName,
      sup.items.length,
      tanks,
      pkgs,
      norms || 'ISO 9001 Cl. 8.4 / API 653',
      sup.ocCount,
      ocCodes || 'Sin OC emitida',
      sup.releasedCount,
      sup.qaPctAvg / 100,
      sup.nearestTargetDate,
      sup.totalUsd,
      statusLabel,
    ];
    styleDataRow(r, 12, idx % 2 === 1);
    r.getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
    [2, 6, 8, 10].forEach((colIdx) => {
      r.getCell(colIdx).alignment = { vertical: 'middle', horizontal: 'center' };
    });
    r.getCell(9).numFmt = '0.0%';
    r.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(11).numFmt = '"$"#,##0.00';
    r.getCell(11).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(11).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0369A1' } };
    applySemanticBadge(r.getCell(12), statusTone);
  });

  if (supplierRows.length > 0) {
    const provLastRow = 5 + supplierRows.length;
    const provTotal = wsProv.getRow(provLastRow + 1);
    provTotal.values = [
      `TOTAL (${supplierRows.length} Proveedores / Grupos)`,
      { formula: `SUM(B6:B${provLastRow})` },
      '',
      '',
      '',
      { formula: `SUM(F6:F${provLastRow})` },
      '',
      { formula: `SUM(H6:H${provLastRow})` },
      { formula: `AVERAGE(I6:I${provLastRow})` },
      '',
      { formula: `SUM(K6:K${provLastRow})` },
      '',
    ];
    styleDataRow(provTotal, 12, false);
    for (let c = 1; c <= 12; c += 1) {
      provTotal.getCell(c).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
      provTotal.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    }
    [2, 6, 8].forEach((c) => {
      provTotal.getCell(c).alignment = { vertical: 'middle', horizontal: 'center' };
    });
    provTotal.getCell(9).numFmt = '0.0%';
    provTotal.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' };
    provTotal.getCell(11).numFmt = '"$"#,##0.00';
    provTotal.getCell(11).alignment = { vertical: 'middle', horizontal: 'right' };
    addAttributionFooter(wsProv, 12, provLastRow + 1);
  } else {
    addAttributionFooter(wsProv, 12, 6);
  }

  /* ============================================================================
   * HOJA 4: ALERTAS DETECTADAS Y ÓRDENES DE REPOSICIÓN API 653
   * ============================================================================ */
  const wsAlerts = workbook.addWorksheet('Alertas_Reposicion', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsAlerts.columns = [
    { width: 16 }, // 1 Tipo / Fuente
    { width: 13 }, // 2 Severidad
    { width: 14 }, // 3 Tanque
    { width: 22 }, // 4 Paquete / Modulo
    { width: 32 }, // 5 Titulo Alerta
    { width: 42 }, // 6 Detalle Tecnico
    { width: 24 }, // 7 Norma
    { width: 15 }, // 8 Cant Sugerida
    { width: 16 }, // 9 Costo Est USD
    { width: 24 }, // 10 Estado Gestion
  ];
  addInstitutionalBanner(
    workbook,
    wsAlerts,
    10,
    'ALERTAS DE REPOSICIÓN DETECTADAS EN TIEMPO REAL Y SOLICITUDES API 653 EMITIDAS',
    'API 653 Sec. 4-13 · Control de Punto de Pedido (ROP) · Trazabilidad de Órdenes de Reposición',
    generatedAtLabel
  );

  const alertHeader = wsAlerts.getRow(5);
  alertHeader.values = [
    'Módulo Origen',
    'Severidad',
    'Tanque / Activo',
    'Paquete Normativo',
    'Alerta / Brecha Detectada',
    'Detalle Técnico y Sustento',
    'Norma Rectora',
    'Cantidad Sugerida',
    'Costo Estimado (USD)',
    'Estado en Gestión Procura',
  ];
  styleTableHeaderRow(alertHeader, 10);
  wsAlerts.autoFilter = 'A5:J5';

  let nextAlertRow = 6;
  if (audit.detectedAlerts.length === 0) {
    const r = wsAlerts.getRow(nextAlertRow);
    r.values = [
      'Sistema Integral',
      'SIN ALERTAS',
      'Todos',
      'Control Global',
      'Cero brechas de reposición o integridad abiertas',
      'Todos los consumibles y requisitos normativos detectados están cubiertos actualmente.',
      'API 653 / ISO 9001',
      0,
      0,
      'CUMPLE',
    ];
    styleDataRow(r, 10, false);
    applySemanticBadge(r.getCell(2), 'success');
    applySemanticBadge(r.getCell(10), 'success');
    nextAlertRow += 1;
  } else {
    audit.detectedAlerts.forEach((al, idx) => {
      const covered = items.some(
        (it) =>
          (al.suggestedConsumableId && it.linkedConsumableId === al.suggestedConsumableId) ||
          it.title.toLowerCase().includes(al.title.toLowerCase().slice(0, 14))
      );
      const r = wsAlerts.getRow(nextAlertRow);
      r.values = [
        al.sourceModule,
        al.severity === 'critica' ? 'CRÍTICA' : al.severity === 'alta' ? 'ALTA' : 'INFORMATIVA',
        al.suggestedTank,
        pkgMap.get(al.suggestedPackageId)?.shortTitle ?? al.suggestedPackageId,
        al.title,
        al.detail,
        al.normaRef,
        `${al.suggestedQuantity} ${al.suggestedUnit}`,
        al.suggestedCostUsd,
        covered ? 'REGISTRADA EN PROCURA' : 'PENDIENTE REQUISICIÓN',
      ];
      styleDataRow(r, 10, idx % 2 === 1);
      r.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
      r.getCell(8).alignment = { vertical: 'middle', horizontal: 'center' };
      r.getCell(9).numFmt = '"$"#,##0.00';
      r.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' };
      applySemanticBadge(
        r.getCell(2),
        al.severity === 'critica' ? 'danger' : al.severity === 'alta' ? 'warning' : 'info'
      );
      applySemanticBadge(r.getCell(10), covered ? 'success' : 'warning');
      nextAlertRow += 1;
    });
  }

  // Sub-section B inside Alertas_Reposicion: Replenishment OCs Table
  const ocSectionStart = nextAlertRow + 2;
  wsAlerts.mergeCells(`A${ocSectionStart}:J${ocSectionStart}`);
  const ocBanner = wsAlerts.getCell(`A${ocSectionStart}`);
  ocBanner.value = `REGISTRO DE SOLICITUDES Y ÓRDENES DE REPOSICIÓN EMITIDAS (${replenishmentOrders.length})`;
  ocBanner.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  ocBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  ocBanner.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsAlerts.getRow(ocSectionStart).height = 22;

  const ocHeader = wsAlerts.getRow(ocSectionStart + 1);
  ocHeader.values = [
    'N° Orden Compra',
    'Código Material',
    'Unidad',
    'Estatus OC',
    'Consumible / Insumo Solicitado',
    'Consumo Promedio 30d/día',
    'Fecha Sugerida OC',
    'Cantidad Ordenada',
    'Agotamiento Estimado',
    'Fecha Emisión / Recepción',
  ];
  styleTableHeaderRow(ocHeader, 10);

  let ocCursor = ocSectionStart + 2;
  if (replenishmentOrders.length === 0) {
    const r = wsAlerts.getRow(ocCursor);
    r.values = [
      '—',
      '—',
      '—',
      'SIN ÓRDENES',
      'No hay solicitudes de reposición emitidas registradas actualmente.',
      0,
      '—',
      0,
      '—',
      '—',
    ];
    styleDataRow(r, 10, false);
    ocCursor += 1;
  } else {
    replenishmentOrders.forEach((ord, idx) => {
      const r = wsAlerts.getRow(ocCursor);
      r.values = [
        ord.ocCode,
        ord.consumableCode,
        ord.unit,
        ord.status.toUpperCase(),
        ord.consumableName,
        Number(ord.avgDailyBurn30d.toFixed(2)),
        ord.suggestedOrderDateYmd,
        ord.orderedQty,
        ord.stockoutDateYmd ?? 'N/D',
        ord.receivedAt
          ? `Recibida ${ord.receivedAt.slice(0, 10)}`
          : `Emitida ${ord.createdAt.slice(0, 10)}`,
      ];
      styleDataRow(r, 10, idx % 2 === 1);
      r.getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0369A1' } };
      [2, 3, 7, 9, 10].forEach((c) => {
        r.getCell(c).alignment = { vertical: 'middle', horizontal: 'center' };
      });
      r.getCell(6).numFmt = '#,##0.##';
      r.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' };
      r.getCell(8).numFmt = '#,##0.##';
      r.getCell(8).alignment = { vertical: 'middle', horizontal: 'right' };
      applySemanticBadge(r.getCell(4), ord.status === 'Recibida' ? 'success' : 'info');
      ocCursor += 1;
    });
  }

  addAttributionFooter(wsAlerts, 10, ocCursor);

  /* ============================================================================
   * HOJA 5: MATRIZ COMPLETA DE VARIABLES DE PROCURA NORMATIVA
   * ============================================================================ */
  const wsMat = workbook.addWorksheet('Matriz_Variables', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsMat.columns = [
    { width: 14 }, // 1 Codigo
    { width: 20 }, // 2 Paquete
    { width: 32 }, // 3 Titulo
    { width: 12 }, // 4 Fase
    { width: 12 }, // 5 Tanque
    { width: 22 }, // 6 OTs
    { width: 24 }, // 7 Normativa
    { width: 12 }, // 8 Cantidad
    { width: 10 }, // 9 Unidad
    { width: 12 }, // 10 Prioridad
    { width: 24 }, // 11 Etapa
    { width: 26 }, // 12 Proveedor
    { width: 18 }, // 13 OC
    { width: 13 }, // 14 Fecha Meta
    { width: 16 }, // 15 Presupuesto USD
    { width: 14 }, // 16 Cumplimiento QA
    { width: 34 }, // 17 Requisitos QA y Preservacion
  ];
  addInstitutionalBanner(
    workbook,
    wsMat,
    17,
    'MATRIZ COMPLETA DE VARIABLES DE INSUMOS, REQUISICIONES Y PRESERVACIÓN QA/QC',
    'ISO 9001 Cl. 8.4 - 8.6 · API 653 / 650 · MTR EN 10204 3.1 · Calibración ISO 17025',
    generatedAtLabel
  );

  const matHeader = wsMat.getRow(5);
  matHeader.values = [
    'Código',
    'Paquete Normativo',
    'Requisición / Variable',
    'Fase EDT',
    'Tanque',
    'OT Vinculadas',
    'Normas Aplicables',
    'Cantidad',
    'Unidad',
    'Prioridad',
    'Etapa Ciclo ISO 8.4',
    'Proveedor Asignado',
    'N° OC',
    'Fecha Meta',
    'Presupuesto (USD)',
    'Cumplimiento QA',
    'Requisitos QA/QC y Preservación',
  ];
  styleTableHeaderRow(matHeader, 17);
  wsMat.autoFilter = 'A5:Q5';

  items.forEach((item, idx) => {
    const done = item.checklist.filter((c) => c.done).length;
    const qaRatio = item.checklist.length > 0 ? done / item.checklist.length : 0;
    const r = wsMat.getRow(6 + idx);
    r.values = [
      item.code,
      pkgMap.get(item.packageId)?.shortTitle ?? item.packageId,
      item.title,
      item.phaseId,
      item.tankTag,
      item.linkedOts || 'General',
      item.normaRefs,
      item.quantity,
      item.unit,
      item.priority,
      stageMap.get(item.stage) ?? item.stage,
      item.supplierName,
      item.ocNumber || 'Pendiente',
      item.targetDateYmd,
      item.estimatedCostUsd,
      qaRatio,
      `${item.qaRequirements} | ${item.preservationSpec}`,
    ];
    styleDataRow(r, 17, idx % 2 === 1);
    r.getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0369A1' } };
    [4, 5, 9, 14].forEach((c) => {
      r.getCell(c).alignment = { vertical: 'middle', horizontal: 'center' };
    });
    r.getCell(8).numFmt = '#,##0.##';
    r.getCell(8).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(15).numFmt = '"$"#,##0.00';
    r.getCell(15).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(16).numFmt = '0%';
    r.getCell(16).alignment = { vertical: 'middle', horizontal: 'right' };
    applySemanticBadge(
      r.getCell(10),
      item.priority === 'Crítica' ? 'danger' : item.priority === 'Alta' ? 'warning' : 'info'
    );
  });

  if (items.length > 0) {
    const matLastRow = 5 + items.length;
    const matTotal = wsMat.getRow(matLastRow + 1);
    matTotal.values = [
      'TOTAL',
      `${items.length} Ítems`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      { formula: `SUM(O6:O${matLastRow})` },
      { formula: `AVERAGE(P6:P${matLastRow})` },
      '',
    ];
    styleDataRow(matTotal, 17, false);
    for (let c = 1; c <= 17; c += 1) {
      matTotal.getCell(c).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
      matTotal.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    }
    matTotal.getCell(15).numFmt = '"$"#,##0.00';
    matTotal.getCell(15).alignment = { vertical: 'middle', horizontal: 'right' };
    matTotal.getCell(16).numFmt = '0.0%';
    matTotal.getCell(16).alignment = { vertical: 'middle', horizontal: 'right' };
    addAttributionFooter(wsMat, 17, matLastRow + 1);
  } else {
    addAttributionFooter(wsMat, 17, 6);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function buildXlsxExportFileName(dateYmd = new Date().toISOString().slice(0, 10)): string {
  return `Consolidado_Gestion_Procura_API653_${dateYmd}.xlsx`;
}
