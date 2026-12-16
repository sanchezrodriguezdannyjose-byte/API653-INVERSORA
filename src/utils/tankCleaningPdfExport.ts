import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import {
  TankCleaningInput,
  TankCleaningResult,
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
  preparedBy?: string;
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
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(title), margin, 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(pdfSafeText(rightMeta), pageWidth - margin, 12.5, { align: 'right' });

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.45);
  doc.line(margin, 15, pageWidth - margin, 15);
}

function drawSectionHeading(
  doc: jsPDF,
  margin: number,
  pageWidth: number,
  y: number,
  label: string
): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(label), margin, y);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.line(margin, y + 1.8, pageWidth - margin, y + 1.8);
  return y + 4.8;
}

function drawFooters(doc: jsPDF, margin: number, pageWidth: number, pageHeight: number, tankCode: string): void {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    const yLine = pageHeight - 13;
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.28);
    doc.line(margin, yLine, pageWidth - margin, yLine);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      pdfSafeText(`Tanque ${tankCode} · Resumen de Valuaciones · ${INSTITUTIONAL_META.empresa} (${INSTITUTIONAL_META.rif})`),
      margin,
      yLine + 4.2
    );
    doc.text(
      pdfSafeText(`Página ${i} de ${totalPages}`),
      pageWidth - margin,
      yLine + 4.2,
      { align: 'right' }
    );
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

export function exportTankCleaningPdf({
  input,
  result,
  integralPng,
  desglosePng,
  plantaApiPng,
  preparedBy,
}: ExportTankCleaningPdfParams): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 215.9 mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 279.4 mm
  const margin = 14;
  const contentW = pageWidth - margin * 2; // 187.9 mm
  const cleanCode = input.tankCode.trim() || 'T23-01';
  const hasPartialProgress = result.partidas.some((p) => p.enabled && Math.abs(p.pctExecuted - 100) > 0.05);
  const enabledExtras = result.optionalExtras.filter((e) => e.enabled);
  const precisionLabel =
    input.precisionMode === 'valuacion' ? 'Valuación (redondeo intermedio)' : 'Exacto continuo (pi)';

  // ===========================================================================
  // PAGE 1: VALUATION SUMMARY, FORMULAS & CLEANING ACTIVITIES
  // ===========================================================================
  const logoW = drawOfficialLogoInPdf(doc, margin, 9.5, 34, 13.5, false);
  const titleX = logoW > 0 ? margin + logoW + 4 : margin;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(`Tanque ${cleanCode} · Resumen de Valuaciones`), titleX, 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    pdfSafeText(
      `Consolidado de superficies internas limpiadas (Ø nom = ${formatEsNumber(result.dNomM, 3)} m · Espesor estimado = ${formatEsNumber(result.tMm, 1, true)} mm)`
    ),
    titleX,
    19.2
  );
  doc.text(
    pdfSafeText(
      `Ø int = ${formatEsNumber(result.dIntM, 3)} m · H = ${formatEsNumber(result.shellHeightM, 3)} m · Criterio: ${precisionLabel}`
    ),
    titleX,
    23.1
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText(`Fecha: ${formatDateEs(input.sheetDate)}`), pageWidth - margin, 14.5, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(pdfSafeText('API 650 / API 653 / API 2015'), pageWidth - margin, 19.2, {
    align: 'right',
  });
  doc.text(pdfSafeText(input.fuelType || 'Hidrocarburo'), pageWidth - margin, 23.1, {
    align: 'right',
  });

  // Top primary navy hairline matching reference sheet
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.7);
  doc.line(margin, 25.8, pageWidth - margin, 25.8);

  // Reviewers bar (faithful to attached valuation sheet)
  let cursorY = 29.2;
  doc.setFillColor(...SLATE_TINT);
  doc.rect(margin, cursorY, contentW, 8, 'F');
  doc.setFillColor(...NAVY);
  doc.rect(margin, cursorY, 1.3, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_TEXT);
  const revPrefix = 'Revisión para valuaciones: ';
  doc.text(pdfSafeText(revPrefix), margin + 4, cursorY + 5.2);
  const prefixW = doc.getTextWidth(pdfSafeText(revPrefix));
  doc.setFont('helvetica', 'normal');
  doc.text(pdfSafeText(input.reviewers || 'Ing. Samuel · Ing. Miranda · Yrania'), margin + 4 + prefixW, cursorY + 5.2);

  // Intro paragraph
  cursorY += 12.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_TEXT);
  const introText = pdfSafeText(
    input.notes?.trim() ||
      `Este resumen consolida las superficies lavadas del interior del Tanque ${cleanCode} para fines de valuación, integrando el piso, la envolvente cilíndrica interna, los parales de soporte y la superficie interna del techo.`
  );
  const introLines = doc.splitTextToSize(introText, contentW) as string[];
  doc.text(introLines.slice(0, 3), margin, cursorY);
  cursorY += Math.min(introLines.length, 3) * 3.8 + 3.5;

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
      fontSize: hasPartialProgress ? 7.8 : 8.2,
      cellPadding: { top: 2.3, bottom: 2.3, left: 2.8, right: 2.8 },
      textColor: SLATE_TEXT,
      lineColor: BORDER_GRAY,
      lineWidth: 0.22,
      valign: 'middle',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: hasPartialProgress ? 7.8 : 8.2,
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
        if ((hasPartialProgress && data.column.index >= 2) || (!hasPartialProgress && data.column.index === 2)) {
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

  cursorY = getLastY(doc, cursorY + 45) + 6.5;

  // Section 2: Explanation by Partida
  cursorY = drawSectionHeading(doc, margin, pageWidth, cursorY, '2. Explicación por Partida');

  const activePartidas = result.partidas.filter((p) => p.enabled);
  const explanationItems: Array<{ lead: string; body: string }> = activePartidas.map((p) => {
    const val = `${formatEsNumber(p.areaFullM2, p.displayDecimals)} m²`;
    if (p.key === 'piso') {
      return {
        lead: `${p.label} (${val}): `,
        body: `Corresponde al área base interior lavada dentro del perímetro del tanque ${cleanCode}. Fórmula: ${p.formula} = ${p.substitution}. ${p.detailNote}`,
      };
    }
    if (p.key === 'paredes') {
      return {
        lead: `${p.label} (${val}): `,
        body: `Resulta de multiplicar el perímetro interno de la pared cilíndrica por la altura limpia considerada en la valuación (${p.substitution}). ${p.detailNote}`,
      };
    }
    if (p.key === 'parales') {
      return {
        lead: `${p.label} (${val}): `,
        body: `Área lateral cilíndrica (${p.formula}) de ${result.activeColumnCount} unidades de Ø = ${formatEsNumber(result.columnDiaInEffective, 2, true)} in (${formatEsNumber(result.columnAreaUniformEachM2, 2)} m² por unidad base). ${p.detailNote}`,
      };
    }
    return {
      lead: `${p.label} (${val}): `,
      body: `Fórmula: ${p.formula} = ${p.substitution}. ${p.detailNote}`,
    };
  });

  for (const extra of enabledExtras) {
    explanationItems.push({
      lead: `${extra.label} (${formatEsNumber(extra.areaM2, 2)} m²): `,
      body: `${extra.criterion}. ${extra.detailNote}`,
    });
  }

  const sumTerms = [
    ...activePartidas.map((p) => formatEsNumber(p.areaFullM2, p.displayDecimals)),
    ...enabledExtras.map((e) => formatEsNumber(e.areaM2, 2)),
  ].join(' + ');
  explanationItems.push({
    lead: `Área Total Lavada (${formatEsNumber(result.grandTotalFullM2, 3)} m²): `,
    body: `Es la sumatoria directa de las partidas activas: ${sumTerms} = ${formatEsNumber(result.grandTotalFullM2, 3)} m².`,
  });

  for (const item of explanationItems) {
    if (cursorY > pageHeight - 28) {
      doc.addPage();
      drawRunningHeader(doc, margin, pageWidth, `Tanque ${cleanCode} · Resumen de Valuaciones`, 'Continuación');
      cursorY = 22;
    }
    const leadSafe = pdfSafeText(`- ${item.lead}`);
    const bodySafe = pdfSafeText(item.body);
    doc.setFontSize(7.6);
    doc.setTextColor(...SLATE_TEXT);

    doc.setFont('helvetica', 'bold');
    const leadW = doc.getTextWidth(leadSafe);
    doc.text(leadSafe, margin + 1.5, cursorY);

    doc.setFont('helvetica', 'normal');
    const firstLineMaxW = Math.max(25, contentW - 3 - leadW);
    const words = bodySafe.split(' ');
    let firstLine = '';
    let idx = 0;
    while (idx < words.length) {
      const candidate = firstLine ? `${firstLine} ${words[idx]}` : words[idx];
      if (doc.getTextWidth(candidate) <= firstLineMaxW) {
        firstLine = candidate;
        idx += 1;
      } else {
        break;
      }
    }
    if (firstLine) {
      doc.text(firstLine, margin + 1.5 + leadW, cursorY);
    }
    const remainder = words.slice(idx).join(' ');
    if (remainder) {
      const restLines = doc.splitTextToSize(remainder, contentW - 4.5) as string[];
      cursorY += 3.5;
      doc.text(restLines, margin + 4.2, cursorY);
      cursorY += (restLines.length - 1) * 3.5;
    }
    cursorY += 4.3;
  }

  // Section 3: Internal Cleaning Activities (API 2015 / 2016 / GTEC)
  const enabledActivities = result.activities.filter((a) => a.enabled);
  if (enabledActivities.length > 0) {
    cursorY += 2.2;
    if (cursorY > pageHeight - 62) {
      doc.addPage();
      drawRunningHeader(doc, margin, pageWidth, `Tanque ${cleanCode} · Actividades de Limpieza`, 'API 2015 / 2016 / GTEC');
      cursorY = 22;
    }
    cursorY = drawSectionHeading(
      doc,
      margin,
      pageWidth,
      cursorY,
      '3. Cómputo de Actividades de Limpieza Interna (API 2015 / API 2016 / GTEC)'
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
        fontSize: 6.9,
        cellPadding: { top: 1.55, bottom: 1.55, left: 2, right: 2 },
        textColor: SLATE_TEXT,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        valign: 'middle',
      },
      headStyles: {
        fillColor: NAVY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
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
  // PAGE 2: LÁMINA 1 (INTEGRAL A–A + PLANTA) + NORM BREAKDOWN + SIGNATURES
  // ===========================================================================
  doc.addPage();
  drawRunningHeader(
    doc,
    margin,
    pageWidth,
    `Tanque ${cleanCode} · Lámina 1 — Vista Integral y Desglose Normativo`,
    `Ø int = ${formatEsNumber(result.dIntM, 3)} m · H = ${formatEsNumber(result.shellHeightM, 3)} m · Total = ${formatEsNumber(result.grandTotalFullM2, 3)} m²`
  );

  let p2Y = drawSectionHeading(
    doc,
    margin,
    pageWidth,
    21.5,
    'Lámina 1 — Corte Transversal A–A y Vista en Planta (API 650 / API 653)'
  );

  const integralW = contentW; // 187.9 mm
  const integralH = integralW * (620 / 1120); // ~104.0 mm
  if (integralPng) {
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.addImage(integralPng, 'PNG', margin, p2Y, integralW, integralH, undefined, 'FAST');
    doc.rect(margin, p2Y, integralW, integralH, 'S');
  } else {
    drawPlaceholderDrawing(doc, margin, p2Y, integralW, integralH, 'Lámina 1 no disponible en este entorno');
  }
  p2Y += integralH + 6.5;

  // Two compact normative tables side-by-side (Virolas | Anillos de Parales)
  const gap = 5.5;
  const halfW = (contentW - gap) / 2;
  const leftTableX = margin;
  const rightTableX = margin + halfW + gap;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafeText('4. Virolas de Envolvente (API 653 §4.3)'), leftTableX, p2Y);
  doc.text(pdfSafeText('5. Anillos de Parales (API 650 §5.10.4)'), rightTableX, p2Y);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.25);
  doc.line(leftTableX, p2Y + 1.5, leftTableX + halfW, p2Y + 1.5);
  doc.line(rightTableX, p2Y + 1.5, rightTableX + halfW, p2Y + 1.5);

  const tablesStartY = p2Y + 3.5;

  autoTable(doc, {
    startY: tablesStartY,
    margin: { left: leftTableX, right: pageWidth - (leftTableX + halfW) },
    tableWidth: halfW,
    head: [['Vir.', 'Cota (m)', 'h (m)', 't ref.', 'Área (m²)']],
    body: result.courses.slice(0, 10).map((c) => [
      c.code,
      pdfSafeText(`${formatEsNumber(c.bottomElevM, 2)}-${formatEsNumber(c.topElevM, 2)}`),
      pdfSafeText(formatEsNumber(c.heightM, 2)),
      pdfSafeText(`${formatEsNumber(c.nominalThicknessMm, 1)} mm`),
      pdfSafeText(formatEsNumber(c.washedAreaM2, 2)),
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.7,
      cellPadding: 1.35,
      textColor: SLATE_TEXT,
      lineColor: BORDER_GRAY,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.7 },
    columnStyles: {
      0: { cellWidth: 11, fontStyle: 'bold', halign: 'center' },
      1: { cellWidth: 28, halign: 'center' },
      2: { cellWidth: 14, halign: 'right' },
      3: { cellWidth: 16, halign: 'right' },
      4: { cellWidth: 22.2, halign: 'right', fontStyle: 'bold' },
    },
  });
  const leftEndY = getLastY(doc, tablesStartY + 38);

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
      fontSize: 6.7,
      cellPadding: 1.35,
      textColor: SLATE_TEXT,
      lineColor: BORDER_GRAY,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.7 },
    columnStyles: {
      0: { cellWidth: 27, fontStyle: 'bold' },
      1: { cellWidth: 12, halign: 'center' },
      2: { cellWidth: 16, halign: 'right' },
      3: { cellWidth: 15, halign: 'right' },
      4: { cellWidth: 21.2, halign: 'right', fontStyle: 'bold' },
    },
  });
  const rightEndY = getLastY(doc, tablesStartY + 30);

  const afterTablesY = Math.max(leftEndY, rightEndY) + 4;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.8);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    pdfSafeText(
      `Nota: Espesores superiores de virolas y distribución de parales (${result.columnRingSummaryLabel}) son referenciales según API 650/653; validar con plano as-built antes de emitir valuación final.`
    ),
    margin,
    afterTablesY,
    { maxWidth: contentW }
  );

  // 4-column Approval Signature Block at bottom of Page 2
  const sigY = Math.max(afterTablesY + 18, 224);
  if (sigY < pageHeight - 30) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...NAVY);
    doc.text(pdfSafeText('6. Revisión y Conformidad de Valuación'), margin, sigY - 5);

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
      doc.rect(sx, sigY, sigW, 25, 'S');
      doc.setDrawColor(...NAVY);
      doc.setLineWidth(0.35);
      doc.line(sx + 4, sigY + 15.5, sx + sigW - 4, sigY + 15.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...SLATE_TEXT);
      doc.text(pdfSafeText(s.name), sx + sigW / 2, sigY + 19.3, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(pdfSafeText(s.role), sx + sigW / 2, sigY + 22.8, { align: 'center' });
    });
  }

  // ===========================================================================
  // PAGE 3: LÁMINAS 2 & 3 (DESGLOSE 4 PARTIDAS + PLANTA AMPLIADA Y DETALLES API)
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
    21.5,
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
  p3Y += desgloseH + 7;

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

  // Footers across all pages
  drawFooters(doc, margin, pageWidth, pageHeight, cleanCode);

  const safeSlug = cleanCode.replace(/[^A-Za-z0-9_-]/g, '');
  const filename = `Resumen_Limpieza_${safeSlug}_${input.sheetDate}.pdf`;
  doc.save(filename);
  return filename;
}
