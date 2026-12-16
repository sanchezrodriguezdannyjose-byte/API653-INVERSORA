import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { FRAC_TANK_T2303 } from '../data/fracTankData';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import {
  GuatireFleetRow,
  TankCleaningInput,
  TankCleaningResult,
  buildTankCalculationMemo,
  computeGuatireFleetSummary,
  formatEsNumber,
} from './tankCleaningCalculator';

interface AutoTableDoc extends jsPDF {
  lastAutoTable?: { finalY: number };
}

export interface ExportTankCleaningPdfParams {
  input: TankCleaningInput;
  result: TankCleaningResult;
  integralPng: string | null;
  desglosePng: string | null;
  plantaApiPng: string | null;
  fleet?: GuatireFleetRow[];
  preparedBy?: string;
}

export interface ExportGuatireFleetPdfParams {
  fleet: GuatireFleetRow[];
  activeTankCode?: string;
  preparedBy?: string;
  sheetDate: string;
}

const NAVY: [number, number, number] = [15, 61, 86]; // #0F3D56
const SKY_TINT: [number, number, number] = [224, 242, 254]; // #E0F2FE
const SLATE_TINT: [number, number, number] = [241, 245, 249]; // #F1F5F9
const SLATE_TEXT: [number, number, number] = [15, 23, 42]; // #0F172A
const SLATE_MUTED: [number, number, number] = [71, 85, 105]; // #475569
const BORDER_GRAY: [number, number, number] = [203, 213, 225]; // #CBD5E1

/**
 * Sanitizes Unicode math symbols unsupported by jsPDF's built-in Helvetica WinAnsi encoding
 * while preserving Spanish accents and Latin-1 engineering characters (², ³, Ø, °, ·, ×, §).
 */
export function pdfSafeText(raw: string): string {
  return raw
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .replace(/≈/g, '~')
    .replace(/Δ/g, 'Delta')
    .replace(/Σ/g, 'Suma')
    .replace(/θ/g, 'theta')
    .replace(/α/g, 'alpha')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/−/g, '-')
    .replace(/–/g, '-')
    .replace(/—/g, ' - ')
    .replace(/⅓/g, '1/3')
    .replace(/¾/g, '3/4')
    .replace(/½/g, '1/2')
    .replace(/¼/g, '1/4')
    .replace(/…/g, '...')
    .replace(/•/g, '-')
    .replace(/→/g, '->')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/ₙ/g, 'n');
}

function formatDateEs(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getLastY(doc: jsPDF, fallback: number): number {
  const typed = doc as AutoTableDoc;
  return typeof typed.lastAutoTable?.finalY === 'number' ? typed.lastAutoTable.finalY : fallback;
}

function drawRunningHeader(
  doc: jsPDF,
  margin: number,
  pageWidth: number,
  title: string,
  rightMeta: string
): void {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(title), margin, 11.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(pdfSafeText(rightMeta), pageWidth - margin, 11.8, { align: 'right' });

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.45);
  doc.line(margin, 14.2, pageWidth - margin, 14.2);
}

function drawSectionHeading(
  doc: jsPDF,
  margin: number,
  pageWidth: number,
  y: number,
  label: string,
  rightTag?: string
): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(label), margin, y);
  if (rightTag) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(pdfSafeText(rightTag), pageWidth - margin, y, { align: 'right' });
  }
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.line(margin, y + 1.6, pageWidth - margin, y + 1.6);
  return y + 4.4;
}

function drawFooters(
  doc: jsPDF,
  margin: number,
  pageWidth: number,
  pageHeight: number,
  leftText: string
): void {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    const yLine = pageHeight - 12;
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.28);
    doc.line(margin, yLine, pageWidth - margin, yLine);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(pdfSafeText(leftText), margin, yLine + 4);
    doc.text(pdfSafeText(`Página ${i} de ${totalPages}`), pageWidth - margin, yLine + 4, {
      align: 'right',
    });
  }
}

function drawPlaceholderDrawing(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  caption: string
): void {
  doc.setFillColor(...SLATE_TINT);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.35);
  doc.rect(x, y, w, h, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(pdfSafeText(caption), x + w / 2, y + h / 2, { align: 'center' });
}

function roofLabelEs(roofType: TankCleaningInput['roofType']): string {
  if (roofType === 'flotante') return 'Flotante externo (API 650 Anexo C)';
  if (roofType === 'conico_autosoportado') return 'Cónico autosoportado (API 650 §5.10.5)';
  return 'Cónico soportado (API 650 §5.10.4)';
}

/**
 * Generates the complete, audit-ready PDF technical report & step-by-step calculation memorandum
 * for the selected tank, including summary valuation table, activities, 8-step derivation,
 * normative shell/column breakdown, signature block, Guatire fleet comparison, and 3 CAD sheets.
 */
export function exportTankCleaningPdf({
  input,
  result,
  integralPng,
  desglosePng,
  plantaApiPng,
  fleet,
  preparedBy,
}: ExportTankCleaningPdfParams): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 215.9 mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 279.4 mm
  const margin = 14;
  const contentW = pageWidth - margin * 2; // 187.9 mm
  const cleanCode = input.tankCode.trim() || 'T23-01';
  const hasPartialProgress = result.partidas.some(
    (p) => p.enabled && Math.abs(p.pctExecuted - 100) > 0.05
  );
  const enabledExtras = result.optionalExtras.filter((e) => e.enabled);
  const precisionLabel =
    input.precisionMode === 'valuacion' ? 'Valuación (redondeo intermedio)' : 'Exacto continuo (pi)';
  const memoSteps = buildTankCalculationMemo(input, result);
  const fleetRows = fleet && fleet.length > 0 ? fleet : computeGuatireFleetSummary(input.sheetDate);

  // ===========================================================================
  // PAGE 1: EXECUTIVE VALUATION SUMMARY, INPUT SPECS & CLEANING ACTIVITIES
  // ===========================================================================
  const logoW = drawOfficialLogoInPdf(doc, margin, 9, 34, 13, false);
  const titleX = logoW > 0 ? margin + logoW + 4 : margin;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.6);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(`Tanque ${cleanCode} · Memoria de Cálculo y Valuación`), titleX, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    pdfSafeText(
      `Consolidado de superficies internas limpiadas (Ø nom = ${formatEsNumber(result.dNomM, 3)} m · Espesor = ${formatEsNumber(result.tMm, 1, true)} mm)`
    ),
    titleX,
    18.5
  );
  doc.text(pdfSafeText(`${INSTITUTIONAL_META.planta} · Criterio: ${precisionLabel}`), titleX, 22.3);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(`Fecha: ${formatDateEs(input.sheetDate)}`), pageWidth - margin, 14, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(pdfSafeText('API 650 / API 653 / API 2015'), pageWidth - margin, 18.5, {
    align: 'right',
  });
  doc.text(pdfSafeText(`Producto: ${input.fuelType || 'Hidrocarburo'}`), pageWidth - margin, 22.3, {
    align: 'right',
  });

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.7);
  doc.line(margin, 25, pageWidth - margin, 25);

  // Reviewers bar (faithful to reference valuation sheet)
  let cursorY = 28;
  doc.setFillColor(...SLATE_TINT);
  doc.rect(margin, cursorY, contentW, 7.2, 'F');
  doc.setFillColor(...NAVY);
  doc.rect(margin, cursorY, 1.3, 7.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_TEXT);
  const revPrefix = 'Revisión para valuaciones: ';
  doc.text(pdfSafeText(revPrefix), margin + 3.8, cursorY + 4.7);
  const prefixW = doc.getTextWidth(pdfSafeText(revPrefix));
  doc.setFont('helvetica', 'normal');
  doc.text(
    pdfSafeText(input.reviewers || 'Ing. Samuel · Ing. Miranda · Yrania'),
    margin + 3.8 + prefixW,
    cursorY + 4.7
  );

  // Intro paragraph
  cursorY += 10.6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_TEXT);
  const introText = pdfSafeText(
    input.notes?.trim() ||
      `Este informe consolida las superficies lavadas y el desarrollo aritmético paso a paso del Tanque ${cleanCode} (${INSTITUTIONAL_META.planta}) para respaldo técnico de valuaciones y programación de limpieza interna.`
  );
  const introLines = doc.splitTextToSize(introText, contentW) as string[];
  doc.text(introLines.slice(0, 3), margin, cursorY);
  cursorY += Math.min(introLines.length, 3) * 3.5 + 3;

  // Section 1: Summary Table
  cursorY = drawSectionHeading(doc, margin, pageWidth, cursorY, '1. Cuadro Resumen de Área Lavada');

  const summaryHead = hasPartialProgress
    ? [['Partida / Superficie', 'Criterio de Cálculo', 'Área 100% (m²)', '% Ejec.', 'Valuable (m²)']]
    : [['Partida / Superficie', 'Criterio de Cálculo', 'Área Lavada (m²)']];

  const summaryBody: string[][] = [];
  for (const p of result.partidas) {
    if (!p.enabled) continue;
    const fullStr = `${formatEsNumber(p.areaFullM2, p.displayDecimals)} m²`;
    if (hasPartialProgress) {
      summaryBody.push([
        pdfSafeText(p.label),
        pdfSafeText(p.criterion),
        pdfSafeText(fullStr),
        pdfSafeText(`${formatEsNumber(p.pctExecuted, 1)}%`),
        pdfSafeText(`${formatEsNumber(p.areaExecutedM2, p.displayDecimals)} m²`),
      ]);
    } else {
      summaryBody.push([pdfSafeText(p.label), pdfSafeText(p.criterion), pdfSafeText(fullStr)]);
    }
  }
  for (const extra of enabledExtras) {
    const valStr = `${formatEsNumber(extra.areaM2, 2)} m²`;
    if (hasPartialProgress) {
      summaryBody.push([
        pdfSafeText(`${extra.label} (Opc.)`),
        pdfSafeText(extra.criterion),
        pdfSafeText(valStr),
        '100,0%',
        pdfSafeText(valStr),
      ]);
    } else {
      summaryBody.push([
        pdfSafeText(`${extra.label} (Opc.)`),
        pdfSafeText(extra.criterion),
        pdfSafeText(valStr),
      ]);
    }
  }

  const totalRowIdx = summaryBody.length;
  if (hasPartialProgress) {
    summaryBody.push([
      'AREA TOTAL LAVADA',
      'Suma de partidas de superficie interna intervenida',
      pdfSafeText(`${formatEsNumber(result.grandTotalFullM2, 3)} m²`),
      pdfSafeText(`${formatEsNumber(result.weightedProgressPct, 1)}%`),
      pdfSafeText(`${formatEsNumber(result.grandTotalExecutedM2, 3)} m²`),
    ]);
  } else {
    summaryBody.push([
      'AREA TOTAL LAVADA',
      'Suma de partidas de superficie interna intervenida',
      pdfSafeText(`${formatEsNumber(result.grandTotalFullM2, 3)} m²`),
    ]);
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: summaryHead,
    body: summaryBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: hasPartialProgress ? 7.6 : 8,
      cellPadding: { top: 2.1, bottom: 2.1, left: 2.6, right: 2.6 },
      textColor: SLATE_TEXT,
      lineColor: BORDER_GRAY,
      lineWidth: 0.22,
      valign: 'middle',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: hasPartialProgress ? 7.6 : 8,
      halign: 'left',
    },
    columnStyles: hasPartialProgress
      ? {
          0: { cellWidth: 42, fontStyle: 'bold' },
          1: { cellWidth: 74 },
          2: { cellWidth: 25, halign: 'right' },
          3: { cellWidth: 18, halign: 'right' },
          4: { cellWidth: 28.9, halign: 'right', fontStyle: 'bold' },
        }
      : {
          0: { cellWidth: 48, fontStyle: 'bold' },
          1: { cellWidth: 103.9 },
          2: { cellWidth: 36, halign: 'right' },
        },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (
          (hasPartialProgress && data.column.index >= 2) ||
          (!hasPartialProgress && data.column.index === 2)
        ) {
          data.cell.styles.halign = 'right';
        }
      }
      if (data.section === 'body' && data.row.index === totalRowIdx) {
        data.cell.styles.fillColor = SKY_TINT;
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = SLATE_TEXT;
      }
    },
  });

  cursorY = getLastY(doc, cursorY + 42) + 5.5;

  // Section 2: Input & Official Dimensions Table
  cursorY = drawSectionHeading(
    doc,
    margin,
    pageWidth,
    cursorY,
    '2. Datos Oficiales y Parámetros de Entrada',
    result.officialCatalog ? 'Fuente: Tabla Oficial Guatire' : 'Configuración personalizada'
  );

  const officialVolText = result.officialCatalog
    ? `${formatEsNumber(result.officialCatalog.volumeM3, 2)} m³ (${formatEsNumber(result.officialCatalog.volumeBarrels, 2)} Bbl)`
    : `${formatEsNumber(result.totalInternalVolumeM3, 2)} m³ (${formatEsNumber(result.totalInternalVolumeBbl, 1)} Bbl)`;

  const colSummary =
    result.activeColumnCount > 0
      ? `${result.activeColumnCount} und (${result.columnRingSummaryLabel}) · Ø ${formatEsNumber(result.columnDiaInEffective, 2, true)}"`
      : '0 (no incluidos)';

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    body: [
      [
        'Diámetro nominal (Ø nom)',
        pdfSafeText(`${formatEsNumber(result.dNomM, 3)} m (${formatEsNumber(result.dNomM * 3.28084, 1)} ft)`),
        'Tipo de techo',
        pdfSafeText(roofLabelEs(input.roofType)),
      ],
      [
        'Radio nominal (R nom)',
        pdfSafeText(`${formatEsNumber(result.rNomM, 3)} m`),
        'Pendiente / pontón',
        pdfSafeText(
          input.roofType === 'flotante'
            ? `Pontón anular ${formatEsNumber(result.pontoonWidthM, 2)} m`
            : `${result.slopeLabel} (h_c = ${formatEsNumber(result.coneRiseM, 3)} m)`
        ),
      ],
      [
        'Espesor de pared (t)',
        pdfSafeText(`${formatEsNumber(result.tMm, 1, true)} mm (${formatEsNumber(result.tM, 3)} m)`),
        'Parales / patas',
        pdfSafeText(colSummary),
      ],
      [
        'Diámetro interno (Ø int)',
        pdfSafeText(`${formatEsNumber(result.dIntM, 3)} m (R int = ${formatEsNumber(result.rIntM, 3)} m)`),
        'Base de cálculo piso',
        pdfSafeText(input.floorBasis === 'nominal' ? 'Ø nominal' : 'Ø interno'),
      ],
      [
        'Altura total / lavada',
        pdfSafeText(
          `${formatEsNumber(result.shellHeightM, 3)} m / ${formatEsNumber(result.washedHeightM, 3)} m (${result.courses.length} vir.)`
        ),
        'Volumen oficial',
        pdfSafeText(officialVolText),
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: { top: 1.5, bottom: 1.5, left: 2.2, right: 2.2 },
      textColor: SLATE_TEXT,
      lineColor: BORDER_GRAY,
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold', fillColor: SLATE_TINT },
      1: { cellWidth: 55.95 },
      2: { cellWidth: 36, fontStyle: 'bold', fillColor: SLATE_TINT },
      3: { cellWidth: 57.95 },
    },
  });

  cursorY = getLastY(doc, cursorY + 34) + 5.5;

  // Section 3: Internal Cleaning Activities (API 2015 / 2016 / GTEC)
  const enabledActivities = result.activities.filter((a) => a.enabled);
  if (enabledActivities.length > 0) {
    cursorY = drawSectionHeading(
      doc,
      margin,
      pageWidth,
      cursorY,
      '3. Cómputo de Actividades de Limpieza Interna',
      'API 2015 / API 2016 / GTEC Cap. 6.2 y 6.10'
    );

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['Cód.', 'Actividad de Limpieza / Norma', 'Fórmula', 'Cantidad', 'Referencia Técnica']],
      body: enabledActivities.map((act) => [
        pdfSafeText(act.gtecCode),
        pdfSafeText(`${act.name}\n(${act.apiRef})`),
        pdfSafeText(act.formula),
        pdfSafeText(`${act.quantityDisplay} ${act.unit}`),
        pdfSafeText(act.secondaryNote),
      ]),
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 6.8,
        cellPadding: { top: 1.45, bottom: 1.45, left: 1.9, right: 1.9 },
        textColor: SLATE_TEXT,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        valign: 'middle',
      },
      headStyles: {
        fillColor: NAVY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 6.9,
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 16, fontStyle: 'bold' },
        1: { cellWidth: 50 },
        2: { cellWidth: 34 },
        3: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
        4: { cellWidth: 61.9 },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index === 3) {
          data.cell.styles.halign = 'right';
        }
      },
    });
  }

  // ===========================================================================
  // PAGES 2+: STEP-BY-STEP CALCULATION MEMORANDUM (PASOS 1 A 8)
  // ===========================================================================
  const startMemoPage = (isCont = false) => {
    doc.addPage();
    drawRunningHeader(
      doc,
      margin,
      pageWidth,
      `Tanque ${cleanCode} · Memoria de Cálculo Paso a Paso${isCont ? ' (continuación)' : ''}`,
      `${precisionLabel} · ${formatDateEs(input.sheetDate)}`
    );
    return 19.5;
  };

  let memoY = startMemoPage(false);
  memoY = drawSectionHeading(
    doc,
    margin,
    pageWidth,
    memoY,
    `4. Memoria de Cálculo Detallada — Cómo se Calcula (Pasos 1 a ${memoSteps.length})`,
    'Desarrollo aritmético verificable'
  );

  for (const step of memoSteps) {
    // Estimate minimum vertical height for header + summary + 2 rows to prevent orphaned step headers
    const estimatedNeed = 26 + Math.min(step.lines.length, 3) * 5.2;
    if (memoY + estimatedNeed > pageHeight - 18) {
      memoY = startMemoPage(true);
    }

    // Step band
    doc.setFillColor(...NAVY);
    doc.rect(margin, memoY, contentW, 5.6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(255, 255, 255);
    doc.text(pdfSafeText(`Paso ${step.stepNumber}. ${step.title}`), margin + 2.4, memoY + 3.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(219, 234, 254);
    doc.text(pdfSafeText(step.normRef), pageWidth - margin - 2.4, memoY + 3.8, { align: 'right' });
    memoY += 7.2;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.9);
    doc.setTextColor(...SLATE_MUTED);
    const sumLines = doc.splitTextToSize(pdfSafeText(step.summary), contentW) as string[];
    doc.text(sumLines, margin, memoY);
    memoY += sumLines.length * 3.1 + 1.2;

    autoTable(doc, {
      startY: memoY,
      margin: { left: margin, right: margin, top: 18, bottom: 16 },
      head: [['Concepto', 'Fórmula', 'Sustitución y desarrollo', 'Resultado', 'Observación']],
      body: step.lines.map((line) => [
        pdfSafeText(line.concept),
        pdfSafeText(line.formula),
        pdfSafeText(line.substitution),
        pdfSafeText(line.result),
        pdfSafeText(line.note ?? ''),
      ]),
      theme: 'grid',
      showHead: 'everyPage',
      styles: {
        font: 'helvetica',
        fontSize: 6.5,
        cellPadding: { top: 1.25, bottom: 1.25, left: 1.8, right: 1.8 },
        textColor: SLATE_TEXT,
        lineColor: BORDER_GRAY,
        lineWidth: 0.18,
        valign: 'middle',
      },
      headStyles: {
        fillColor: SLATE_TINT,
        textColor: NAVY,
        fontStyle: 'bold',
        fontSize: 6.4,
      },
      columnStyles: {
        0: { cellWidth: 43, fontStyle: 'bold' },
        1: { cellWidth: 33 },
        2: { cellWidth: 55 },
        3: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
        4: { cellWidth: 30.9, textColor: SLATE_MUTED },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index === 3) {
          data.cell.styles.halign = 'right';
        }
        if (data.section === 'body' && step.lines[data.row.index]?.isTotal) {
          data.cell.styles.fillColor = SKY_TINT;
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = NAVY;
        }
      },
    });

    memoY = getLastY(doc, memoY + 20) + 4.2;
  }

  // Normative shell courses + column rings breakdown tables side-by-side
  const normNeed = Math.max(result.courses.length, result.columnRings.length, 2) * 5 + 52;
  if (memoY + normNeed > pageHeight - 16) {
    memoY = startMemoPage(true);
  } else {
    memoY += 2;
  }

  const gap = 5.5;
  const halfW = (contentW - gap) / 2; // 91.2 mm
  const leftTableX = margin;
  const rightTableX = margin + halfW + gap;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText('5. Virolas de Envolvente (API 653 §4.3)'), leftTableX, memoY);
  doc.text(pdfSafeText('6. Anillos de Parales (API 650 §5.10.4)'), rightTableX, memoY);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.25);
  doc.line(leftTableX, memoY + 1.4, leftTableX + halfW, memoY + 1.4);
  doc.line(rightTableX, memoY + 1.4, rightTableX + halfW, memoY + 1.4);

  const tablesStartY = memoY + 3.2;

  autoTable(doc, {
    startY: tablesStartY,
    margin: { left: leftTableX, right: pageWidth - (leftTableX + halfW) },
    tableWidth: halfW,
    head: [['Vir.', 'Cota (m)', 'h (m)', 't ref.', 'Área (m²)']],
    body: result.courses.slice(0, 12).map((c) => [
      c.code,
      pdfSafeText(`${formatEsNumber(c.bottomElevM, 2)}-${formatEsNumber(c.topElevM, 2)}`),
      pdfSafeText(formatEsNumber(c.heightM, 2)),
      pdfSafeText(`${formatEsNumber(c.nominalThicknessMm, 1)} mm`),
      pdfSafeText(formatEsNumber(c.washedAreaM2, 2)),
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.4,
      cellPadding: 1.2,
      textColor: SLATE_TEXT,
      lineColor: BORDER_GRAY,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.4 },
    columnStyles: {
      0: { cellWidth: 11, fontStyle: 'bold', halign: 'center' },
      1: { cellWidth: 28, halign: 'center' },
      2: { cellWidth: 14, halign: 'right' },
      3: { cellWidth: 16, halign: 'right' },
      4: { cellWidth: 22.2, halign: 'right', fontStyle: 'bold' },
    },
  });
  const leftEndY = getLastY(doc, tablesStartY + 30);

  const ringRows =
    result.columnRings.length > 0
      ? result.columnRings.map((r) => [
          pdfSafeText(r.label.replace('Columna ', '').replace('Anillo ', '')),
          String(r.count),
          pdfSafeText(`${formatEsNumber(r.radiusM, 2)} m`),
          pdfSafeText(r.arcSpacingM > 0 ? `${formatEsNumber(r.arcSpacingM, 2)} m` : '-'),
          pdfSafeText(formatEsNumber(r.areaTotalM2, 2)),
        ])
      : [['Sin parales', '0', '-', '-', '0,00']];

  autoTable(doc, {
    startY: tablesStartY,
    margin: { left: rightTableX, right: margin },
    tableWidth: halfW,
    head: [['Anillo', 'Cant.', 'Radio', 'Arco', 'Área (m²)']],
    body: ringRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.4,
      cellPadding: 1.2,
      textColor: SLATE_TEXT,
      lineColor: BORDER_GRAY,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.4 },
    columnStyles: {
      0: { cellWidth: 27, fontStyle: 'bold' },
      1: { cellWidth: 12, halign: 'center' },
      2: { cellWidth: 16, halign: 'right' },
      3: { cellWidth: 15, halign: 'right' },
      4: { cellWidth: 21.2, halign: 'right', fontStyle: 'bold' },
    },
  });
  const rightEndY = getLastY(doc, tablesStartY + 26);

  memoY = Math.max(leftEndY, rightEndY) + 3.5;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    pdfSafeText(
      `Nota: Espesores superiores de virolas y distribución de parales (${result.columnRingSummaryLabel}) son referenciales según API 650/653; validar con plano as-built antes de emitir valuación final.`
    ),
    margin,
    memoY,
    { maxWidth: contentW }
  );

  // 4-column Approval Signature Block
  let sigY = memoY + 12;
  if (sigY + 26 > pageHeight - 15) {
    sigY = startMemoPage(true) + 6;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText('7. Revisión y Conformidad de Valuación'), margin, sigY - 4);

  const signers = [
    { role: 'Ing. Residente / Elaboró', name: preparedBy || 'Ing. Danny Sánchez' },
    { role: 'Revisión Técnica', name: 'Ing. Samuel Gill' },
    { role: 'Revisión Valuaciones', name: 'Ing. Miranda' },
    { role: 'Planificación y Control', name: INSTITUTIONAL_META.planificador || 'Ing. Yrania Blanco' },
  ];
  const sigGap = 4.5;
  const sigW = (contentW - sigGap * 3) / 4;
  signers.forEach((s, idx) => {
    const sx = margin + idx * (sigW + sigGap);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.25);
    doc.rect(sx, sigY, sigW, 23, 'S');
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.35);
    doc.line(sx + 4, sigY + 14, sx + sigW - 4, sigY + 14);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(...SLATE_TEXT);
    doc.text(pdfSafeText(s.name), sx + sigW / 2, sigY + 17.6, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(pdfSafeText(s.role), sx + sigW / 2, sigY + 21, { align: 'center' });
  });

  // ===========================================================================
  // NEXT PAGE: LÁMINA 1 (INTEGRAL A–A + PLANTA) + GUATIRE FLEET COMPARISON
  // ===========================================================================
  doc.addPage();
  drawRunningHeader(
    doc,
    margin,
    pageWidth,
    `Tanque ${cleanCode} · Lámina 1 y Comparativo Planta Guatire`,
    `Ø int = ${formatEsNumber(result.dIntM, 3)} m · H = ${formatEsNumber(result.shellHeightM, 3)} m · Total = ${formatEsNumber(result.grandTotalFullM2, 3)} m²`
  );

  let pDrawY = drawSectionHeading(
    doc,
    margin,
    pageWidth,
    20.5,
    'Lámina 1 — Corte Transversal A–A y Vista en Planta (API 650 / API 653)'
  );

  const integralW = contentW; // 187.9 mm
  const integralH = integralW * (620 / 1120); // ~104.0 mm
  if (integralPng) {
    doc.addImage(integralPng, 'PNG', margin, pDrawY, integralW, integralH, undefined, 'FAST');
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.rect(margin, pDrawY, integralW, integralH, 'S');
  } else {
    drawPlaceholderDrawing(doc, margin, pDrawY, integralW, integralH, 'Lámina 1 no disponible en este entorno');
  }
  pDrawY += integralH + 7;

  // Compact Guatire fleet comparison table highlighting the selected tank
  pDrawY = drawSectionHeading(
    doc,
    margin,
    pageWidth,
    pDrawY,
    '8. Referencia Comparativa — Flota Planta Guatire (T 23-01 a T 23-08)',
    'Fuente: MEDIDAS_TANQUES.pdf'
  );

  const fleetSum = fleetRows.reduce(
    (acc, r) => ({
      volM3: acc.volM3 + r.officialVolumeM3,
      piso: acc.piso + r.pisoM2,
      paredes: acc.paredes + r.paredesM2,
      parales: acc.parales + r.paralesM2,
      techo: acc.techo + r.techoM2,
      total: acc.total + r.totalLavadoM2,
    }),
    { volM3: 0, piso: 0, paredes: 0, parales: 0, techo: 0, total: 0 }
  );

  const fleetBody = fleetRows.map((r) => [
    r.displayCode,
    r.roofType,
    r.fuelType,
    pdfSafeText(formatEsNumber(r.diameterM, 3)),
    pdfSafeText(formatEsNumber(r.heightM, 3)),
    pdfSafeText(formatEsNumber(r.pisoM2, 2)),
    pdfSafeText(formatEsNumber(r.paredesM2, 2)),
    pdfSafeText(r.paralesM2 > 0 ? formatEsNumber(r.paralesM2, 2) : '-'),
    pdfSafeText(formatEsNumber(r.techoM2, 2)),
    pdfSafeText(formatEsNumber(r.totalLavadoM2, r.id === 'T-23-01' ? 3 : 2)),
  ]);
  const fleetTotalIdx = fleetBody.length;
  fleetBody.push([
    'TOTAL (8)',
    '-',
    '-',
    '-',
    '-',
    pdfSafeText(formatEsNumber(fleetSum.piso, 1)),
    pdfSafeText(formatEsNumber(fleetSum.paredes, 1)),
    pdfSafeText(formatEsNumber(fleetSum.parales, 1)),
    pdfSafeText(formatEsNumber(fleetSum.techo, 1)),
    pdfSafeText(formatEsNumber(fleetSum.total, 2)),
  ]);

  autoTable(doc, {
    startY: pDrawY,
    margin: { left: margin, right: margin },
    head: [
      ['Tanque', 'Techo', 'Producto', 'Ø (m)', 'H (m)', 'Piso m²', 'Pared m²', 'Paral m²', 'Techo m²', 'Total Lavado m²'],
    ],
    body: fleetBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.4,
      cellPadding: { top: 1.35, bottom: 1.35, left: 1.5, right: 1.5 },
      textColor: SLATE_TEXT,
      lineColor: BORDER_GRAY,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.3 },
    columnStyles: {
      0: { cellWidth: 17, fontStyle: 'bold' },
      1: { cellWidth: 16 },
      2: { cellWidth: 19 },
      3: { cellWidth: 15, halign: 'right' },
      4: { cellWidth: 14, halign: 'right' },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 21, halign: 'right' },
      7: { cellWidth: 17, halign: 'right' },
      8: { cellWidth: 21, halign: 'right' },
      9: { cellWidth: 27.9, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index >= 3) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'body') {
        const row = fleetRows[data.row.index];
        if (row && input.presetId === row.id) {
          data.cell.styles.fillColor = SKY_TINT;
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = NAVY;
        } else if (data.row.index === fleetTotalIdx) {
          data.cell.styles.fillColor = SLATE_TINT;
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  // ===========================================================================
  // FINAL PAGE: LÁMINAS 2 & 3 (DESGLOSE 4 PARTIDAS + PLANTA AMPLIADA Y DETALLES)
  // ===========================================================================
  doc.addPage();
  drawRunningHeader(
    doc,
    margin,
    pageWidth,
    `Tanque ${cleanCode} · Láminas 2 y 3 — Desglose Geométrico y Detalles API 650/653`,
    `${formatDateEs(input.sheetDate)} · SGM API 653`
  );

  const p3DrawW = 180;
  const p3DrawX = (pageWidth - p3DrawW) / 2;

  let p3Y = drawSectionHeading(
    doc,
    margin,
    pageWidth,
    20.5,
    'Lámina 2 — Desglose Geométrico de las 4 Partidas de Superficie'
  );
  const desgloseH = p3DrawW * (700 / 1120); // 112.5 mm
  if (desglosePng) {
    doc.addImage(desglosePng, 'PNG', p3DrawX, p3Y, p3DrawW, desgloseH, undefined, 'FAST');
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.rect(p3DrawX, p3Y, p3DrawW, desgloseH, 'S');
  } else {
    drawPlaceholderDrawing(doc, p3DrawX, p3Y, p3DrawW, desgloseH, 'Lámina 2 no disponible en este entorno');
  }
  p3Y += desgloseH + 6.5;

  p3Y = drawSectionHeading(
    doc,
    margin,
    pageWidth,
    p3Y,
    'Lámina 3 — Planta Ampliada de Parales y Detalles Constructivos API 650/653'
  );
  const plantaH = p3DrawW * (640 / 1120); // ~102.86 mm
  if (plantaApiPng) {
    doc.addImage(plantaApiPng, 'PNG', p3DrawX, p3Y, p3DrawW, plantaH, undefined, 'FAST');
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.rect(p3DrawX, p3Y, p3DrawW, plantaH, 'S');
  } else {
    drawPlaceholderDrawing(doc, p3DrawX, p3Y, p3DrawW, plantaH, 'Lámina 3 no disponible en este entorno');
  }

  drawFooters(
    doc,
    margin,
    pageWidth,
    pageHeight,
    `Tanque ${cleanCode} · Memoria de Cálculo y Valuación · ${INSTITUTIONAL_META.empresa} (${INSTITUTIONAL_META.rif})`
  );

  const safeSlug = cleanCode.replace(/[^A-Za-z0-9_-]/g, '');
  const filename = `Reporte_Detallado_Limpieza_${safeSlug}_${input.sheetDate}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Generates a landscape executive PDF comparing all 8 official tanks in Planta Guatire
 * alongside the auxiliary FRAC T 23-03 rectangular unit and the calculation methodology.
 */
export function exportGuatireFleetPdf({
  fleet,
  activeTankCode,
  preparedBy,
  sheetDate,
}: ExportGuatireFleetPdfParams): string {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 279.4 mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 215.9 mm
  const margin = 12;
  const contentW = pageWidth - margin * 2; // 255.4 mm

  const logoW = drawOfficialLogoInPdf(doc, margin, 8.5, 34, 13, false);
  const titleX = logoW > 0 ? margin + logoW + 4 : margin;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text(
    pdfSafeText('Consolidado Comparativo de Limpieza — Planta de Distribución Guatire'),
    titleX,
    13.8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    pdfSafeText(
      'Cálculo automático de superficies internas para los 8 tanques oficiales (T 23-01 a T 23-08) · Fuente: MEDIDAS_TANQUES_PLANTA_GUATIRE.pdf'
    ),
    titleX,
    18.3
  );
  doc.text(
    pdfSafeText(`Elaboró: ${preparedBy || INSTITUTIONAL_META.residente} · Normas: API 650 / API 653 / API 2015 / GTEC 6.2`),
    titleX,
    22
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(`Fecha: ${formatDateEs(sheetDate)}`), pageWidth - margin, 13.8, {
    align: 'right',
  });

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.7);
  doc.line(margin, 24.8, pageWidth - margin, 24.8);

  const totals = fleet.reduce(
    (acc, r) => ({
      volM3: acc.volM3 + r.officialVolumeM3,
      volBbl: acc.volBbl + r.officialVolumeBarrels,
      piso: acc.piso + r.pisoM2,
      paredes: acc.paredes + r.paredesM2,
      parales: acc.parales + r.paralesM2,
      techo: acc.techo + r.techoM2,
      total: acc.total + r.totalLavadoM2,
    }),
    { volM3: 0, volBbl: 0, piso: 0, paredes: 0, parales: 0, techo: 0, total: 0 }
  );

  const body = fleet.map((r) => [
    r.displayCode,
    r.roofType,
    r.fuelType,
    pdfSafeText(formatEsNumber(r.diameterM, 3)),
    pdfSafeText(formatEsNumber(r.heightM, 3)),
    pdfSafeText(formatEsNumber(r.officialVolumeM3, 2)),
    pdfSafeText(formatEsNumber(r.officialVolumeBarrels, 1)),
    `${r.shellThicknessMm} mm`,
    String(r.columnCount),
    pdfSafeText(formatEsNumber(r.pisoM2, 2)),
    pdfSafeText(formatEsNumber(r.paredesM2, r.id === 'T-23-01' ? 3 : 2)),
    pdfSafeText(r.paralesM2 > 0 ? formatEsNumber(r.paralesM2, 2) : '-'),
    pdfSafeText(formatEsNumber(r.techoM2, 2)),
    pdfSafeText(formatEsNumber(r.totalLavadoM2, r.id === 'T-23-01' ? 3 : 2)),
  ]);
  const totalIdx = body.length;
  body.push([
    'TOTAL (8)',
    '-',
    '-',
    '-',
    '-',
    pdfSafeText(formatEsNumber(totals.volM3, 2)),
    pdfSafeText(formatEsNumber(totals.volBbl, 1)),
    '-',
    String(fleet.reduce((a, r) => a + r.columnCount, 0)),
    pdfSafeText(formatEsNumber(totals.piso, 2)),
    pdfSafeText(formatEsNumber(totals.paredes, 2)),
    pdfSafeText(formatEsNumber(totals.parales, 2)),
    pdfSafeText(formatEsNumber(totals.techo, 2)),
    pdfSafeText(formatEsNumber(totals.total, 2)),
  ]);

  autoTable(doc, {
    startY: 29,
    margin: { left: margin, right: margin },
    head: [
      [
        'Tanque',
        'Techo',
        'Producto',
        'Ø nom (m)',
        'H (m)',
        'Vol. of. (m³)',
        'Vol. of. (Bbl)',
        't ref.',
        'Par.',
        'Piso (m²)',
        'Paredes (m²)',
        'Parales (m²)',
        'Techo (m²)',
        'Total Lavado (m²)',
      ],
    ],
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: { top: 2, bottom: 2, left: 1.7, right: 1.7 },
      textColor: SLATE_TEXT,
      lineColor: BORDER_GRAY,
      lineWidth: 0.22,
      valign: 'middle',
    },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.9 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 18, fontStyle: 'bold' },
      1: { cellWidth: 17 },
      2: { cellWidth: 19 },
      3: { cellWidth: 17, halign: 'right' },
      4: { cellWidth: 15, halign: 'right' },
      5: { cellWidth: 21, halign: 'right' },
      6: { cellWidth: 22, halign: 'right' },
      7: { cellWidth: 12, halign: 'right' },
      8: { cellWidth: 11, halign: 'center' },
      9: { cellWidth: 19, halign: 'right' },
      10: { cellWidth: 22, halign: 'right' },
      11: { cellWidth: 18, halign: 'right' },
      12: { cellWidth: 19, halign: 'right' },
      13: { cellWidth: 25.4, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index >= 3) {
        data.cell.styles.halign = data.column.index === 8 ? 'center' : 'right';
      }
      if (data.section === 'body') {
        const row = fleet[data.row.index];
        if (data.row.index === totalIdx) {
          data.cell.styles.fillColor = SKY_TINT;
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = NAVY;
        } else if (
          row &&
          activeTankCode &&
          row.displayCode.replace(/\s+/g, '') === activeTankCode.replace(/\s+/g, '')
        ) {
          data.cell.styles.fillColor = [240, 249, 255];
        }
      }
    },
  });

  let y = getLastY(doc, 110) + 7;

  // Auxiliary Frac Tank note
  const fFloor = FRAC_TANK_T2303.lengthM * FRAC_TANK_T2303.widthM;
  const fWalls = 2 * (FRAC_TANK_T2303.lengthM + FRAC_TANK_T2303.widthM) * FRAC_TANK_T2303.heightM;
  const fTotal = fFloor * 2 + fWalls;
  doc.setFillColor(...SLATE_TINT);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.25);
  doc.rect(margin, y, contentW, 13, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...NAVY);
  doc.text(
    pdfSafeText(`Unidad Auxiliar Rectangular — ${FRAC_TANK_T2303.displayCode} (${FRAC_TANK_T2303.baysCount} paños soldados)`),
    margin + 3,
    y + 4.8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...SLATE_TEXT);
  doc.text(
    pdfSafeText(
      `Dimensiones: L = ${formatEsNumber(FRAC_TANK_T2303.lengthM, 2)} m · A = ${formatEsNumber(FRAC_TANK_T2303.widthM, 2)} m · H = ${formatEsNumber(FRAC_TANK_T2303.heightM, 2)} m  |  Volumen: ${formatEsNumber(FRAC_TANK_T2303.volumeM3, 2)} m³ (${formatEsNumber(FRAC_TANK_T2303.volumeBarrels, 2)} Bbl)  |  Área interna: Piso ${formatEsNumber(fFloor, 2)} + Paredes ${formatEsNumber(fWalls, 2)} + Techo ${formatEsNumber(fFloor, 2)} = ${formatEsNumber(fTotal, 2)} m²`
    ),
    margin + 3,
    y + 9.6
  );

  y += 19;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText('Metodología de Cálculo Aplicada (Fórmulas Base API 650 / API 653)'), margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  const methLines = [
    '- Geometría interna: Ø int = Ø nom - 2t  |  R int = Ø int / 2  |  P int = pi × Ø int.',
    '- Piso: A = pi × R² (T 23-01 usa R nom = 16,764 m según valuación aprobada; resto usa R int por defecto). Paredes: A = P int × H.',
    '- Parales (techos cónicos soportados): A = N × (pi × d × H), con d = Ø in × 0,0254 m. Patas de techos flotantes configurables por tanque.',
    '- Techo cónico: h_c = R int × pendiente (1:16 soportado, 2:12 autosoportado)  |  g = sqrt(R int² + h_c²)  |  A = pi × R int × g. Techo flotante: A = pi × R int².',
    '- T 23-01 se presenta en modo Valuación (3.564,129 m²); T 23-02 a T 23-08 en modo Exacto continuo (pi). Espesores t y parales son referenciales y editables.',
  ];
  methLines.forEach((line, idx) => {
    doc.text(pdfSafeText(line), margin, y + 4.8 + idx * 3.8);
  });

  drawFooters(
    doc,
    margin,
    pageWidth,
    pageHeight,
    `Comparativo Planta Guatire (8 Tanques) · ${INSTITUTIONAL_META.empresa} (${INSTITUTIONAL_META.rif})`
  );

  const filename = `Comparativo_Limpieza_Planta_Guatire_${sheetDate}.pdf`;
  doc.save(filename);
  return filename;
}
