import ExcelJS from 'exceljs';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { COMPUTOS_METRICOS_CHAPTERS } from '../data/computosMetricosData';
import {
  EETT_EQUIPOS_SIHO,
  EETT_NORMAS_CATEGORIAS,
  EETT_PERSONAL_CLAVE,
  EETT_SISTEMAS_PINTURA,
  T2301_DISCREPANCIAS_CONTRACTUALES,
  T2301_EETT_DOC_META,
  T2301_PRECONDICIONES_VALUACION,
} from '../data/t2301EettValuacionesData';
import {
  EETT_PHASES,
  EETT_PHASE_MAP,
  EettTankGeometryResult,
  EettTankParams,
  EnrichedEettPartida,
} from '../data/eettVolumetriaCalculations';
import { addOfficialLogoToExcelWorksheet } from './officialLogoAsset';
import { formatControlledDateSlash } from './controlledDocPdfHeader';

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

function estimateRowHeight(
  texts: string[],
  widths: number[],
  baseHeight = 18,
  lineHeight = 12.2
): number {
  let maxLines = 1;
  texts.forEach((txt, idx) => {
    if (!txt) return;
    const colChars = Math.max(10, Math.floor((widths[idx] ?? 20) * 1.04));
    const lines = String(txt)
      .split(/\r?\n/)
      .reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / colChars)), 0);
    if (lines > maxLines) maxLines = lines;
  });
  return Math.min(260, Math.max(baseHeight, maxLines * lineHeight + 6));
}

export interface ExportEettVolumetriaExcelOptions {
  tankParams: EettTankParams;
  geometry: EettTankGeometryResult;
  partidas: EnrichedEettPartida[]; // sorted as desired
  onlyIncluded?: boolean;
  docCode?: string;
  revision?: string;
}

export async function exportEettVolumetriaExcel(
  opts: ExportEettVolumetriaExcelOptions
): Promise<void> {
  const {
    tankParams,
    geometry,
    partidas,
    onlyIncluded = false,
    docCode = 'SGM-API653-EETT-COMP-01',
    revision = 'Rev. 0',
  } = opts;

  const exportedPartidas = onlyIncluded
    ? partidas.filter((p) => p.org.incluida)
    : partidas;

  const todayIso = new Date().toISOString().slice(0, 10);
  const dateSlash = formatControlledDateSlash(todayIso);

  const wb = new ExcelJS.Workbook();
  wb.creator = INSTITUTIONAL_META.empresa;
  wb.lastModifiedBy = INSTITUTIONAL_META.empresa;
  wb.company = INSTITUTIONAL_META.empresa;
  wb.subject = `Cómputos, Volumetría y Alcance EETT — ${T2301_EETT_DOC_META.tanque}`;
  wb.title = `${docCode} — Memoria de Cálculo y Organización de Partidas EETT`;
  wb.created = new Date();
  wb.modified = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // Exact corporate palette from Valuaciones T-23-01
  const C_NAVY = 'FF0F375F';
  const C_DARK = 'FF1E293B';
  const C_SKY_DARK = 'FF0369A1';
  const C_SKY_SOFT = 'FFE0F2FE';
  const C_SKY_TINT = 'FFF0F9FF';
  const C_ZEBRA = 'FFF8FAFC';
  const C_SUB = 'FFE2E8F0';
  const C_INPUT = 'FFFFFBEB';
  const C_BORDER = 'FFCBD5E1';
  const C_RED_SOFT = 'FFFEF2F2';
  const C_RED_TEXT = 'FF991B1B';
  const C_AMBER_SOFT = 'FFFFFBEB';
  const C_AMBER_TEXT = 'FF92400E';
  const C_NEW_YELLOW = 'FFFEF08A'; // Yellow shade for newly added EETT-evaluated partidas
  const C_NEW_YELLOW_TEXT = 'FF713F12';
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
    bottom: { style: 'double', color: { argb: C_NAVY } },
    right: { style: 'thin', color: { argb: C_BORDER } },
  };

  const applyPageSetup = (ws: ExcelJS.Worksheet, fitHeight = 0) => {
    ws.views = [{ showGridLines: true }];
    ws.pageSetup = {
      paperSize: 1 as ExcelJS.PaperSize,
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
      oddFooter: `&L${INSTITUTIONAL_META.empresa} · ${docCode} (${revision})&CBase: ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}&RPágina &P de &N`,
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

    ws.getRow(1).height = 22;
    ws.getRow(2).height = 17;
    ws.getRow(3).height = 16;

    for (let r = 1; r <= 3; r++) {
      for (let c = 1; c <= totalCols; c++) {
        const cell = ws.getCell(r, c);
        cell.fill = fillSolid('FFFFFFFF');
        cell.border = {
          top: r === 1 ? { style: 'medium', color: { argb: accentArgb } } : undefined,
          bottom: r === 3 ? { style: 'medium', color: { argb: accentArgb } } : undefined,
          left:
            c === 1 || c === metaStartCol
              ? { style: 'thin', color: { argb: C_BORDER } }
              : undefined,
          right: c === totalCols ? { style: 'thin', color: { argb: C_BORDER } } : undefined,
        };
      }
    }

    ws.mergeCells('A1:A3');
    addOfficialLogoToExcelWorksheet(wb, ws, { tlCol: 0, tlRow: 0, heightPx: 44 });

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
    orgCell.value = `${INSTITUTIONAL_META.empresa} · Tanque ${T2301_EETT_DOC_META.tanque} (Ø ${tankParams.diametroM} m × H ${tankParams.alturaM} m) · ${T2301_EETT_DOC_META.ubicacion}`;
    orgCell.font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: C_MUTED } };
    orgCell.alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells(`${metaStartLetter}1:${lastCol}1`);
    const m1 = ws.getCell(`${metaStartLetter}1`);
    m1.value = `CÓDIGO: ${docCode}`;
    m1.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_NAVY } };
    m1.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

    ws.mergeCells(`${metaStartLetter}2:${lastCol}2`);
    const m2 = ws.getCell(`${metaStartLetter}2`);
    m2.value = `REVISIÓN: ${revision} · ${dateSlash}`;
    m2.font = { name: 'Calibri', size: 8.5, color: { argb: C_TEXT } };
    m2.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

    ws.mergeCells(`${metaStartLetter}3:${lastCol}3`);
    const m3 = ws.getCell(`${metaStartLetter}3`);
    m3.value = `BASE EETT: ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}`;
    m3.font = { name: 'Calibri', size: 8, color: { argb: C_MUTED } };
    m3.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  };

  const styleTableHeader = (row: ExcelJS.Row, colCount: number, bgArgb = C_NAVY) => {
    row.height = 26;
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = fillSolid(bgArgb);
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    }
  };

  const addSectionStrip = (ws: ExcelJS.Worksheet, rowNum: number, colCount: number, label: string) => {
    const r = ws.getRow(rowNum);
    ws.mergeCells(`A${rowNum}:${colLetter(colCount)}${rowNum}`);
    const cell = r.getCell(1);
    cell.value = label;
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: C_NAVY } };
    cell.fill = fillSolid(C_SKY_SOFT);
    cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    cell.border = {
      top: { style: 'thin', color: { argb: C_SKY_DARK } },
      bottom: { style: 'thin', color: { argb: C_SKY_DARK } },
      left: { style: 'thin', color: { argb: C_BORDER } },
      right: { style: 'thin', color: { argb: C_BORDER } },
    };
    r.height = 20;
  };

  // =========================================================================
  // SHEET 1: RESUMEN EJECUTIVO (Live parameters & chapter rollup)
  // =========================================================================
  const wsRes = wb.addWorksheet('Resumen Ejecutivo');
  const resWidths = [16, 26, 15, 13, 38, 16, 16];
  wsRes.columns = resWidths.map((w) => ({ width: w }));
  applyPageSetup(wsRes, 0);
  await drawCorporateBanner(
    wsRes,
    resWidths.length,
    'COMPENDIO MAESTRO API 653 — RESUMEN EJECUTIVO DE CÓMPUTOS Y VOLUMETRÍA EETT',
    'Organización de Partidas, Parámetros Geométricos y Auditoría de Volumetría TK 23-01',
    C_NAVY
  );

  // Parameters block (cells referenced by live formulas in Resumen & Memoria de Cálculo)
  addSectionStrip(wsRes, 5, resWidths.length, '1. PARÁMETROS GEOMÉTRICOS Y OPERATIVOS BASE (Celdas amarillas editables)');
  const paramHeader = wsRes.getRow(6);
  paramHeader.values = [
    'Símbolo',
    'Parámetro del Tanque / Proyecto',
    'Valor',
    'Unidad',
    'Referencia / Fórmula Derivada en Excel',
    'Resultado Calc.',
    'Unidad',
  ];
  styleTableHeader(paramHeader, resWidths.length, C_DARK);

  const paramRows: Array<[string, string, number, string, string, ExcelJS.CellValue, string, string?]> = [
    ['D', 'Diámetro nominal del tanque', tankParams.diametroM, 'm', 'Radio R = D / 2', { formula: 'C7/2', result: geometry.radioM }, 'm', '0.000'],
    ['H', 'Altura del cuerpo cilíndrico', tankParams.alturaM, 'm', 'Perímetro P = π × D', { formula: 'PI()*C7', result: geometry.perimetroM }, 'm', '0.00'],
    ['pend', 'Pendiente del techo cónico', tankParams.pendienteTechoRatio, 'm/m', 'Altura cono h_c = R × pend', { formula: 'F7*C9', result: geometry.alturaConoM }, 'm', '0.000'],
    ['h_fibra', 'Altura fibra de vidrio en pared int.', tankParams.alturaFibraParedM, 'm', 'Generatriz g = √(R² + h_c²)', { formula: 'SQRT(F7^2+F9^2)', result: geometry.generatrizTechoM }, 'm', '0.000'],
    ['e_piso', 'Espesor lámina piso (A/SA-36)', tankParams.espesorPisoMm, 'mm', 'Área piso A_piso = π × R² × (1+desp)', { formula: 'PI()*F7^2*(1+C18/100)', result: geometry.areaPisoM2 }, 'm²', '#,##0.00'],
    ['e_techo', 'Espesor lámina techo (A/SA-36)', tankParams.espesorTechoMm, 'mm', 'Área cuerpo A_cuerpo = π × D × H × (1+desp)', { formula: 'PI()*C7*C8*(1+C18/100)', result: geometry.areaCuerpoM2 }, 'm²', '#,##0.00'],
    ['ρ_acero', 'Densidad acero al carbono', tankParams.densidadAceroKgM3, 'kg/m³', 'Área techo ext. A_techo = π × R × g × (1+desp)', { formula: 'PI()*F7*F10*(1+C18/100)', result: geometry.areaTechoExtM2 }, 'm²', '#,##0.00'],
    ['V_lodo', 'Volumen estimado de lodos', tankParams.volumenLodoM3, 'm³', 'Fibra total (piso + pared) A_fibra', { formula: 'F11+F8*C10*(1+C18/100)', result: geometry.areaFibraTotalM2 }, 'm²', '#,##0.00'],
    ['d_km', 'Distancia traslado lodos (RACDA)', tankParams.distanciaLodoKm, 'km', 'Momento transporte = V_lodo × d_km', { formula: 'C14*C15', result: geometry.transporteLodoM3Km }, 'm³×km', '#,##0'],
    ['dias_lodo', 'Días cuadrilla extracción lodo', tankParams.diasCuadrillaLodo, 'días', 'Volumen nominal bruto V = π × R² × H', { formula: 'PI()*F7^2*C8', result: geometry.volumenNominalM3 }, 'm³', '#,##0.0'],
    ['f_est', 'Factor estructura techo interno', tankParams.areaTechoIntFactor, '×', 'Capacidad nominal aprox. (barriles)', { formula: 'F16*6.28981', result: geometry.volumenNominalBbl }, 'bbl', '#,##0'],
    ['%desp', 'Desperdicio / holgura planificación', tankParams.factorDesperdicioPct, '%', 'Área interna total geométrica (piso+cuerpo+techo)', { formula: 'F11+F12+(F13*C17)', result: geometry.areaInternaTotalGeomM2 }, 'm²', '#,##0.00'],
  ];

  paramRows.forEach((p, idx) => {
    const r = wsRes.getRow(7 + idx);
    r.values = [p[0], p[1], p[2], p[3], p[4], p[5], p[6]];
    r.height = 19;
    r.getCell(1).font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_NAVY } };
    r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(1).fill = fillSolid(C_SKY_TINT);
    r.getCell(2).font = { name: 'Calibri', size: 9, color: { argb: C_TEXT } };
    r.getCell(3).fill = fillSolid(C_INPUT);
    r.getCell(3).font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF1D4ED8' } };
    r.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(3).numFmt = p[0] === 'pend' ? '0.0000' : p[0] === 'ρ_acero' || p[0] === 'V_lodo' || p[0] === 'd_km' || p[0] === 'dias_lodo' ? '#,##0' : '0.00';
    r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(5).font = { name: 'Calibri', size: 8.5, color: { argb: C_MUTED } };
    r.getCell(6).font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_TEXT } };
    r.getCell(6).fill = fillSolid(idx % 2 === 0 ? C_ZEBRA : 'FFFFFFFF');
    r.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(6).numFmt = p[7] || '#,##0.00';
    r.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };
    for (let c = 1; c <= 7; c++) r.getCell(c).border = thinBorder;
  });

  // Chapter rollup table referencing 'Partidas y Volumetría'
  const chStartRow = 21;
  addSectionStrip(wsRes, chStartRow, resWidths.length, '2. RESUMEN DE ORGANIZACIÓN POR CAPÍTULO EETT (6.1 – 6.20) — Incluye nuevas partidas (sombreado amarillo)');
  const chHead = wsRes.getRow(chStartRow + 1);
  chHead.values = [
    'Capítulo',
    'Título del Capítulo EETT',
    'Partidas',
    'Incluidas',
    'Fase Principal Asignada',
    'Nuevas (Amarillo)',
    'Estado Alcance',
  ];
  styleTableHeader(chHead, resWidths.length, C_NAVY);

  const lastPartidaRow = 6 + exportedPartidas.length;
  COMPUTOS_METRICOS_CHAPTERS.forEach((ch, idx) => {
    const chItems = exportedPartidas.filter((p) => p.item.capituloCodigo === ch.codigo);
    const incCount = chItems.filter((p) => p.org.incluida).length;
    const newCount = chItems.filter((p) => p.isNewPartida).length;
    const varCount = chItems.filter((p) => p.hasSignificantVariance).length;
    const mainPhase = chItems[0] ? EETT_PHASE_MAP[chItems[0].org.fase].label : '—';
    const r = wsRes.getRow(chStartRow + 2 + idx);
    r.values = [
      ch.codigo,
      ch.titulo,
      { formula: `COUNTIF('Partidas y Volumetría'!$C$7:$C$${Math.max(7, lastPartidaRow)},A${chStartRow + 2 + idx})`, result: chItems.length },
      { formula: `COUNTIFS('Partidas y Volumetría'!$C$7:$C$${Math.max(7, lastPartidaRow)},A${chStartRow + 2 + idx},'Partidas y Volumetría'!$R$7:$R$${Math.max(7, lastPartidaRow)},"Sí")`, result: incCount },
      mainPhase,
      { formula: `COUNTIFS('Partidas y Volumetría'!$C$7:$C$${Math.max(7, lastPartidaRow)},A${chStartRow + 2 + idx},'Partidas y Volumetría'!$T$7:$T$${Math.max(7, lastPartidaRow)},"NUEVA EETT")`, result: newCount },
      newCount > 0 ? `+${newCount} nueva(s)` : varCount > 0 ? 'Revisar nota/var.' : 'Conforme base',
    ];
    r.height = 18;
    const bg = idx % 2 === 0 ? 'FFFFFFFF' : C_ZEBRA;
    for (let c = 1; c <= 7; c++) {
      const cell = r.getCell(c);
      cell.fill = fillSolid(bg);
      cell.border = thinBorder;
      cell.font = { name: 'Calibri', size: 8.5, color: { argb: C_TEXT } };
    }
    r.getCell(1).font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_NAVY } };
    r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };
    if (newCount > 0) {
      r.getCell(6).fill = fillSolid(C_NEW_YELLOW);
      r.getCell(6).font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_NEW_YELLOW_TEXT } };
      r.getCell(7).fill = fillSolid(C_NEW_YELLOW);
      r.getCell(7).font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_NEW_YELLOW_TEXT } };
    } else if (varCount > 0) {
      r.getCell(7).fill = fillSolid(C_AMBER_SOFT);
      r.getCell(7).font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_AMBER_TEXT } };
    } else {
      r.getCell(7).fill = fillSolid(C_GREEN_SOFT);
      r.getCell(7).font = { name: 'Calibri', size: 8.5, color: { argb: C_GREEN_TEXT } };
    }
  });

  const totalNewExported = exportedPartidas.filter((p) => p.isNewPartida).length;
  const totChRowIdx = chStartRow + 2 + COMPUTOS_METRICOS_CHAPTERS.length;
  const totChRow = wsRes.getRow(totChRowIdx);
  totChRow.values = [
    'TOTAL',
    `${COMPUTOS_METRICOS_CHAPTERS.length} Capítulos EETT`,
    { formula: `SUM(C${chStartRow + 2}:C${totChRowIdx - 1})`, result: exportedPartidas.length },
    { formula: `SUM(D${chStartRow + 2}:D${totChRowIdx - 1})`, result: exportedPartidas.filter((p) => p.org.incluida).length },
    onlyIncluded ? 'Solo partidas incluidas' : 'Listado maestro completo',
    { formula: `SUM(F${chStartRow + 2}:F${totChRowIdx - 1})`, result: totalNewExported },
    totalNewExported > 0 ? `${totalNewExported} nueva(s) en amarillo` : 'Sin nuevas anexadas',
  ];
  totChRow.height = 22;
  for (let c = 1; c <= 7; c++) {
    const cell = totChRow.getCell(c);
    cell.fill = fillSolid(C_SUB);
    cell.border = totalBorder;
    cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_NAVY } };
    if (c === 1 || c === 3 || c === 4 || c === 6 || c === 7) {
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  }

  // =========================================================================
  // SHEET 2: PARTIDAS Y VOLUMETRÍA (Full organized table with live formulas)
  // =========================================================================
  const wsPart = wb.addWorksheet('Partidas y Volumetría', {
    views: [{ state: 'frozen', ySplit: 6, showGridLines: true }],
  });
  const partWidths = [
    7,  // A Orden
    11, // B Partida
    8,  // C Cap.
    24, // D Fase
    10, // E Prioridad
    34, // F Descripción
    46, // G Alcance EETT
    9,  // H Unidad
    13, // I Cant. Contrato
    13, // J Cant. Calculada
    13, // K Cant. Organizada
    12, // L Dif. Org-Contr
    10, // M % Var
    28, // N Fórmula Simbólica
    36, // O Sustitución / Cálculo
    30, // P Medición y Forma de Pago
    28, // Q Normas / Soportes
    9,  // R Incluida
    26, // S Observaciones / Alerta
    15, // T Tipo (Base / NUEVA EETT)
  ];
  wsPart.columns = partWidths.map((w) => ({ width: w }));
  applyPageSetup(wsPart, 0);
  await drawCorporateBanner(
    wsPart,
    partWidths.length,
    `ORGANIZACIÓN MAESTRA DE PARTIDAS, VOLUMETRÍA Y ALCANCE EETT — ${T2301_EETT_DOC_META.tanque}`,
    `Documento base ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} · ${exportedPartidas.length} partida(s) (${totalNewExported} nueva(s) sombreadas en amarillo)`,
    C_NAVY
  );

  wsPart.getRow(4).height = 17;
  wsPart.mergeCells(`A4:${colLetter(partWidths.length)}4`);
  const legendCell = wsPart.getCell('A4');
  legendCell.value =
    'LEYENDA: [AMARILLO] = Nueva partida anexada y evaluada según EETT (numerada cronológicamente en su capítulo) · [ÁMBAR SUAVE] = Partida base con alerta/variación > 3% · [GRIS] = Excluida.';
  legendCell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_NEW_YELLOW_TEXT } };
  legendCell.fill = fillSolid(C_NEW_YELLOW);

  const partHead = wsPart.getRow(6);
  partHead.values = [
    'Orden',
    'Partida',
    'Cap.',
    'Fase de Ejecución',
    'Prioridad',
    'Descripción Contractual',
    'Alcance Técnico Completo (EETT)',
    'Unidad',
    'Cant. Contrato',
    'Cant. Calculada',
    'Cant. Organizada',
    'Dif. (Org-Contr)',
    '% Var.',
    'Fórmula / Ecuación Base',
    'Sustitución Numérica',
    'Medición y Forma de Pago',
    'Normas y Soportes',
    'Incluida',
    'Alertas / Notas Custom',
    'Tipo',
  ];
  styleTableHeader(partHead, partWidths.length, C_NAVY);

  exportedPartidas.forEach((p, idx) => {
    const rNum = 7 + idx;
    const r = wsPart.getRow(rNum);
    const phaseLabel = EETT_PHASE_MAP[p.org.fase].label;
    const normasSoportes = [
      p.eettDetail.normasAplicables.slice(0, 3).join(', '),
      p.eettDetail.soportesExigidos.slice(0, 2).join('; '),
    ]
      .filter(Boolean)
      .join(' | ');
    const alertCombined = [
      p.effectiveNote,
      p.eettDetail.alertaNota,
      Math.abs(p.calc.porcentajeDiferencia) > 0.03 ? p.calc.criterioIngenieria : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const rowTexts = [
      String(idx + 1),
      p.item.codigo,
      p.item.capituloCodigo,
      phaseLabel,
      p.org.prioridad,
      p.item.descripcion,
      p.effectiveAlcance,
      p.effectiveUnit,
      String(p.item.cantidad),
      String(p.calc.cantidadCalculada),
      String(p.effectiveQty),
      '',
      '',
      p.calc.formulaSimbolica,
      p.calc.sustitucionNumerica,
      p.eettDetail.formaPago,
      normasSoportes,
      p.org.incluida ? 'Sí' : 'No',
      alertCombined,
    ];

    r.values = [
      idx + 1,
      p.item.codigoTablaPdf ? `${p.item.codigo} (${p.item.codigoTablaPdf})` : p.item.codigo,
      p.item.capituloCodigo,
      phaseLabel,
      p.org.prioridad,
      p.item.descripcion,
      p.effectiveAlcance,
      p.effectiveUnit,
      p.item.cantidad,
      p.calc.cantidadCalculada,
      p.effectiveQty,
      { formula: `K${rNum}-I${rNum}`, result: p.diffOrgVsContract },
      { formula: `IF(I${rNum}>0,(K${rNum}-I${rNum})/I${rNum},0)`, result: p.pctOrgVsContract },
      p.calc.formulaSimbolica,
      p.calc.sustitucionNumerica,
      p.eettDetail.formaPago,
      normasSoportes,
      p.org.incluida ? 'Sí' : 'No',
      alertCombined,
      p.isNewPartida ? 'NUEVA EETT' : 'Base',
    ];

    r.height = estimateRowHeight([...rowTexts, p.isNewPartida ? 'NUEVA EETT' : 'Base'], partWidths, 22, 11.8);
    const bg = !p.org.incluida
      ? 'FFF1F5F9'
      : p.isNewPartida
        ? C_NEW_YELLOW
        : p.hasSignificantVariance
          ? C_AMBER_SOFT
          : idx % 2 === 0
            ? 'FFFFFFFF'
            : C_ZEBRA;

    for (let c = 1; c <= partWidths.length; c++) {
      const cell = r.getCell(c);
      cell.fill = fillSolid(bg);
      cell.border = thinBorder;
      cell.font = {
        name: 'Calibri',
        size: 8.5,
        bold: p.isNewPartida && (c === 2 || c === 20),
        color: {
          argb: !p.org.incluida ? C_MUTED : p.isNewPartida && c === 20 ? C_NEW_YELLOW_TEXT : C_TEXT,
        },
      };
      cell.alignment = { vertical: 'middle', wrapText: true };
    }
    r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(2).font = {
      name: 'Calibri',
      size: 8.5,
      bold: true,
      color: { argb: p.isNewPartida ? C_NEW_YELLOW_TEXT : C_NAVY },
    };
    r.getCell(2).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    r.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
    if (p.org.prioridad === 'Alta' && !p.isNewPartida) {
      r.getCell(5).fill = fillSolid(C_RED_SOFT);
      r.getCell(5).font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: C_RED_TEXT } };
    }
    r.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(9).numFmt = '#,##0.##';
    r.getCell(10).numFmt = '#,##0.##';
    r.getCell(11).numFmt = '#,##0.##';
    r.getCell(11).font = {
      name: 'Calibri',
      size: 8.5,
      bold: true,
      color: { argb: p.isNewPartida ? C_NEW_YELLOW_TEXT : C_NAVY },
    };
    r.getCell(12).numFmt = '#,##0.##';
    r.getCell(13).numFmt = '0.0%';
    r.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(10).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(11).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(12).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(13).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(18).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(20).alignment = { horizontal: 'center', vertical: 'middle' };
  });

  // Enable AutoFilter
  wsPart.autoFilter = {
    from: { row: 6, column: 1 },
    to: { row: 6 + exportedPartidas.length, column: partWidths.length },
  };

  // =========================================================================
  // SHEET 3: MEMORIA DE CÁLCULO (Detailed parametric formulas & breakdown)
  // =========================================================================
  const wsMem = wb.addWorksheet('Memoria de Cálculo', {
    views: [{ state: 'frozen', ySplit: 6, showGridLines: true }],
  });
  const memWidths = [11, 28, 22, 30, 38, 14, 14, 12, 10, 40];
  wsMem.columns = memWidths.map((w) => ({ width: w }));
  applyPageSetup(wsMem, 0);
  await drawCorporateBanner(
    wsMem,
    memWidths.length,
    `MEMORIA DE CÁLCULO DETALLADA — CÓMPUTOS MÉTRICOS ${T2301_EETT_DOC_META.tanque}`,
    'Fórmulas simbólicas, sustituciones numéricas, comparativo vs contrato y criterios de ingeniería API 653 / EETT',
    C_SKY_DARK
  );

  wsMem.getRow(4).height = 16;
  wsMem.mergeCells(`A4:${colLetter(memWidths.length)}4`);
  wsMem.getCell('A4').value =
    'Incluye todas las partidas paramétricas y de cálculo técnico (geometría, áreas de preparación/pintura, lodos, peso de acero y END).';
  wsMem.getCell('A4').font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: C_MUTED } };

  const memHead = wsMem.getRow(6);
  memHead.values = [
    'Partida',
    'Concepto / Descripción',
    'Categoría de Cálculo',
    'Ecuación / Fórmula Simbólica',
    'Sustitución Numérica Paso a Paso',
    'Cant. Calc.',
    'Cant. Contrato',
    'Dif.',
    '% Var.',
    'Criterio de Ingeniería / Referencia PDF',
  ];
  styleTableHeader(memHead, memWidths.length, C_SKY_DARK);

  const memItems = exportedPartidas.filter(
    (p) =>
      p.isNewPartida ||
      p.calc.esParametrica ||
      p.calc.categoriaCalculo === 'Peso de Acero' ||
      p.calc.categoriaCalculo === 'Transporte / Disposición' ||
      p.calc.categoriaCalculo === 'END / Soldadura' ||
      p.hasSignificantVariance
  );

  memItems.forEach((p, idx) => {
    const rNum = 7 + idx;
    const r = wsMem.getRow(rNum);
    const criterio = `${p.calc.criterioIngenieria} [Ref: ${p.calc.referenciaPdf} · Excel: ${p.calc.excelFormulaHint}]`;
    r.values = [
      p.item.codigo,
      p.item.descripcion,
      p.calc.categoriaCalculo,
      p.calc.formulaSimbolica,
      p.calc.sustitucionNumerica,
      p.calc.cantidadCalculada,
      p.calc.cantidadContrato,
      { formula: `F${rNum}-G${rNum}`, result: p.calc.diferencia },
      { formula: `IF(G${rNum}>0,(F${rNum}-G${rNum})/G${rNum},0)`, result: p.calc.porcentajeDiferencia },
      criterio,
    ];
    r.height = estimateRowHeight(
      [
        p.item.codigo,
        p.item.descripcion,
        p.calc.categoriaCalculo,
        p.calc.formulaSimbolica,
        p.calc.sustitucionNumerica,
        '',
        '',
        '',
        '',
        criterio,
      ],
      memWidths,
      22,
      11.8
    );
    const hasBigVar = Math.abs(p.calc.porcentajeDiferencia) > 0.03;
    const bg = p.isNewPartida
      ? C_NEW_YELLOW
      : hasBigVar
        ? C_AMBER_SOFT
        : idx % 2 === 0
          ? 'FFFFFFFF'
          : C_ZEBRA;
    for (let c = 1; c <= memWidths.length; c++) {
      const cell = r.getCell(c);
      cell.fill = fillSolid(bg);
      cell.border = thinBorder;
      cell.font = { name: 'Calibri', size: 8.5, color: { argb: C_TEXT } };
      cell.alignment = { vertical: 'middle', wrapText: true };
    }
    r.getCell(1).font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_NAVY } };
    r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(4).font = { name: 'Consolas', size: 8.5, color: { argb: C_SKY_DARK } };
    r.getCell(6).numFmt = '#,##0.##';
    r.getCell(7).numFmt = '#,##0.##';
    r.getCell(8).numFmt = '#,##0.##';
    r.getCell(9).numFmt = '0.0%';
    r.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
    r.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
  });

  // =========================================================================
  // SHEET 4: RESUMEN POR FASE Y PRIORIDAD
  // =========================================================================
  const wsFase = wb.addWorksheet('Fases y Prioridad');
  const faseWidths = [38, 14, 14, 14, 14, 42];
  wsFase.columns = faseWidths.map((w) => ({ width: w }));
  applyPageSetup(wsFase, 1);
  await drawCorporateBanner(
    wsFase,
    faseWidths.length,
    'DISTRIBUCIÓN DE PARTIDAS POR FASE DE EJECUCIÓN Y PRIORIDAD',
    `Planificación de frentes y priorización técnica — ${T2301_EETT_DOC_META.tanque}`,
    C_NAVY
  );

  addSectionStrip(wsFase, 5, faseWidths.length, '1. CONSOLIDADO POR FASE DE EJECUCIÓN');
  const fHead = wsFase.getRow(6);
  fHead.values = ['Fase', 'Total', 'Alta', 'Media', 'Baja', 'Capítulos / Alcance'];
  styleTableHeader(fHead, faseWidths.length, C_NAVY);

  const pLast = Math.max(7, 6 + exportedPartidas.length);
  EETT_PHASES.forEach((ph, idx) => {
    const rNum = 7 + idx;
    const phItems = exportedPartidas.filter((p) => p.org.fase === ph.id);
    const caps = Array.from(new Set(phItems.map((p) => p.item.capituloCodigo))).sort().join(', ');
    const r = wsFase.getRow(rNum);
    r.values = [
      ph.label,
      { formula: `COUNTIF('Partidas y Volumetría'!$D$7:$D$${pLast},A${rNum})`, result: phItems.length },
      { formula: `COUNTIFS('Partidas y Volumetría'!$D$7:$D$${pLast},A${rNum},'Partidas y Volumetría'!$E$7:$E$${pLast},"Alta")`, result: phItems.filter((p) => p.org.prioridad === 'Alta').length },
      { formula: `COUNTIFS('Partidas y Volumetría'!$D$7:$D$${pLast},A${rNum},'Partidas y Volumetría'!$E$7:$E$${pLast},"Media")`, result: phItems.filter((p) => p.org.prioridad === 'Media').length },
      { formula: `COUNTIFS('Partidas y Volumetría'!$D$7:$D$${pLast},A${rNum},'Partidas y Volumetría'!$E$7:$E$${pLast},"Baja")`, result: phItems.filter((p) => p.org.prioridad === 'Baja').length },
      caps ? `Capítulos: ${caps}` : 'Sin partidas asignadas',
    ];
    r.height = 20;
    const bg = idx % 2 === 0 ? 'FFFFFFFF' : C_ZEBRA;
    for (let c = 1; c <= faseWidths.length; c++) {
      const cell = r.getCell(c);
      cell.fill = fillSolid(bg);
      cell.border = thinBorder;
      cell.font = { name: 'Calibri', size: 9, color: { argb: C_TEXT } };
      if (c >= 2 && c <= 5) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  });

  const fTot = wsFase.getRow(7 + EETT_PHASES.length);
  fTot.values = [
    'TOTAL GENERAL',
    { formula: `SUM(B7:B${6 + EETT_PHASES.length})`, result: exportedPartidas.length },
    { formula: `SUM(C7:C${6 + EETT_PHASES.length})`, result: exportedPartidas.filter((p) => p.org.prioridad === 'Alta').length },
    { formula: `SUM(D7:D${6 + EETT_PHASES.length})`, result: exportedPartidas.filter((p) => p.org.prioridad === 'Media').length },
    { formula: `SUM(E7:E${6 + EETT_PHASES.length})`, result: exportedPartidas.filter((p) => p.org.prioridad === 'Baja').length },
    `${exportedPartidas.length} partidas organizadas`,
  ];
  fTot.height = 22;
  for (let c = 1; c <= faseWidths.length; c++) {
    const cell = fTot.getCell(c);
    cell.fill = fillSolid(C_SUB);
    cell.border = totalBorder;
    cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: C_NAVY } };
    if (c >= 2 && c <= 5) cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  // =========================================================================
  // SHEET 5: REFERENCIA EETT, DISCREPANCIAS Y FIRMAS
  // =========================================================================
  const wsRef = wb.addWorksheet('EETT Referencia y Firmas');
  const refWidths = [24, 48, 22, 34];
  wsRef.columns = refWidths.map((w) => ({ width: w }));
  applyPageSetup(wsRef, 0);
  await drawCorporateBanner(
    wsRef,
    refWidths.length,
    'REFERENCIA NORMATIVA EETT, DISCREPANCIAS CONTRACTUALES Y FIRMAS',
    `${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} · Emisión ${T2301_EETT_DOC_META.fechaEmision} · Sello Comisión ${T2301_EETT_DOC_META.fechaSelloComision}`,
    C_DARK
  );

  let rr = 5;
  addSectionStrip(wsRef, rr++, 4, '1. SISTEMAS DE PINTURA CONTRACTUALES (PDVSA O-201)');
  const spHead = wsRef.getRow(rr++);
  spHead.values = ['Sistema', 'Esquema de Capas', 'Espesor / Perfil', 'Colores / Controles'];
  styleTableHeader(spHead, 4, C_NAVY);
  EETT_SISTEMAS_PINTURA.sistemas.forEach((s) => {
    const row = wsRef.getRow(rr++);
    row.values = [s.codigo, s.esquema, `${s.espesorTotal} · ${s.perfil}`, s.colores];
    row.height = estimateRowHeight([s.codigo, s.esquema, s.espesorTotal, s.colores], refWidths, 22, 12);
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { vertical: 'middle', wrapText: true };
      row.getCell(c).font = { name: 'Calibri', size: 8.5, color: { argb: C_TEXT } };
    }
  });

  rr += 1;
  addSectionStrip(wsRef, rr++, 4, '2. DISCREPANCIAS CONTRACTUALES DETECTADAS EN EETT (250 PÁGS.)');
  const dHead = wsRef.getRow(rr++);
  dHead.values = ['Severidad / Ref.', 'Título y Detalle', 'Impacto', 'Acción Recomendada'];
  styleTableHeader(dHead, 4, 'FF991B1B');
  T2301_DISCREPANCIAS_CONTRACTUALES.forEach((d) => {
    const row = wsRef.getRow(rr++);
    row.values = [
      `${d.severidad}\n${d.referencia}`,
      `${d.titulo}\n${d.detalle}`,
      d.impactoValuacion,
      d.accionRecomendada,
    ];
    row.height = estimateRowHeight(
      [d.referencia, `${d.titulo} ${d.detalle}`, d.impactoValuacion, d.accionRecomendada],
      refWidths,
      26,
      12
    );
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).border = thinBorder;
      row.getCell(c).fill = fillSolid(d.severidad === 'ALTA' ? C_RED_SOFT : C_AMBER_SOFT);
      row.getCell(c).alignment = { vertical: 'middle', wrapText: true };
      row.getCell(c).font = { name: 'Calibri', size: 8.5, color: { argb: C_TEXT } };
    }
  });

  rr += 1;
  addSectionStrip(wsRef, rr++, 4, '3. PERSONAL CLAVE Y EQUIPOS SI-HO EXIGIDOS');
  const pkHead = wsRef.getRow(rr++);
  pkHead.values = ['Cargo / Equipo', 'Requisito / Especificación', 'Clasificación / Ref.', 'Observación'];
  styleTableHeader(pkHead, 4, C_DARK);
  EETT_PERSONAL_CLAVE.forEach((pk) => {
    const row = wsRef.getRow(rr++);
    row.values = [pk.cargo, pk.requisito, pk.clasificacion, 'Personal clave exigido en EETT'];
    row.height = 19;
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).border = thinBorder;
      row.getCell(c).font = { name: 'Calibri', size: 8.5 };
      row.getCell(c).alignment = { vertical: 'middle', wrapText: true };
    }
  });
  EETT_EQUIPOS_SIHO.forEach((eq) => {
    const row = wsRef.getRow(rr++);
    row.values = [eq.item, eq.nota, eq.ref, 'Equipo obligatorio SI-HO / ejecución'];
    row.height = 19;
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).border = thinBorder;
      row.getCell(c).fill = fillSolid(C_ZEBRA);
      row.getCell(c).font = { name: 'Calibri', size: 8.5 };
      row.getCell(c).alignment = { vertical: 'middle', wrapText: true };
    }
  });

  rr += 1;
  addSectionStrip(wsRef, rr++, 4, '4. PRECONDICIONES Y NORMAS APLICABLES');
  T2301_PRECONDICIONES_VALUACION.forEach((pre) => {
    const row = wsRef.getRow(rr++);
    row.values = [pre.titulo, pre.detalle, pre.referencia, 'Condición contractual'];
    row.height = 24;
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).border = thinBorder;
      row.getCell(c).font = { name: 'Calibri', size: 8.5 };
      row.getCell(c).alignment = { vertical: 'middle', wrapText: true };
    }
  });
  EETT_NORMAS_CATEGORIAS.forEach((nc) => {
    const row = wsRef.getRow(rr++);
    row.values = [nc.categoria, nc.normas.join(' · '), 'Normativa', 'Aplicable según alcance'];
    row.height = 22;
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).border = thinBorder;
      row.getCell(c).fill = fillSolid(C_SKY_TINT);
      row.getCell(c).font = { name: 'Calibri', size: 8.5 };
      row.getCell(c).alignment = { vertical: 'middle', wrapText: true };
    }
  });

  rr += 2;
  addSectionStrip(wsRef, rr++, 4, '5. BLOQUE DE APROBACIÓN Y FIRMAS');
  const sigHead = wsRef.getRow(rr++);
  sigHead.values = ['Elaborado por', 'Revisado por (Calidad / Ing.)', 'Aprobado por (Contratista)', 'Validado por (PDVSA)'];
  styleTableHeader(sigHead, 4, C_NAVY);
  const sigBox = wsRef.getRow(rr++);
  sigBox.values = [
    '\n\n___________________________\nNombre / Firma / CIV\nFecha: ____/____/______',
    '\n\n___________________________\nNombre / Firma / CIV\nFecha: ____/____/______',
    '\n\n___________________________\nNombre / Firma / Sello\nFecha: ____/____/______',
    '\n\n___________________________\nRepresentante PDVSA\nFecha: ____/____/______',
  ];
  sigBox.height = 68;
  for (let c = 1; c <= 4; c++) {
    sigBox.getCell(c).border = thinBorder;
    sigBox.getCell(c).alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
    sigBox.getCell(c).font = { name: 'Calibri', size: 8.5, color: { argb: C_MUTED } };
  }

  // Trigger download
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${docCode}_TK23-01_Computos_Volumetria_EETT_${todayIso}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
