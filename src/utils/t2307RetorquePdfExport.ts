import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { INSTITUTIONAL_META, withBaseUrl } from '../data/activitiesData';
import {
  FLANGE_ASSEMBLY_MAP,
  LUBRICANT_MAP,
} from '../data/boltingTorqueData';
import {
  FindingSeverity,
  T2307_PHOTO_EVIDENCE,
  T2307_REFERENCE_SIZES,
  T2307_SPEC_DRAWINGS,
  T2307_TANK_SPEC,
  T2307JointRow,
  T2307SheetState,
} from '../data/t2307RetorqueSheetData';
import {
  TorqueCalculationResult,
  TorqueUnit,
  computeBoltTorque,
  createDefaultTorqueInput,
  formatTorqueNum,
  generateBoltSequence,
} from './boltingTorqueEngine';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import { pdfSafeText } from './tankCleaningPdfExport';

export interface LoadedPdfPhoto {
  dataUrl: string;
  width: number;
  height: number;
}

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY?: number };
};

const PAGE_W = 279.4;
const PAGE_H = 215.9;
const MARGIN_X = 8;
const USABLE_W = PAGE_W - MARGIN_X * 2;

const NAVY: [number, number, number] = [15, 61, 86];
const SKY: [number, number, number] = [2, 132, 199];
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const BORDER: [number, number, number] = [203, 213, 225];
const BG_SOFT: [number, number, number] = [248, 250, 252];
const BG_MUTED: [number, number, number] = [241, 245, 249];

function clean(raw: string | number | undefined | null): string {
  if (raw === null || raw === undefined) return '';
  return pdfSafeText(String(raw))
    .replace(/ft·lb/g, 'ft-lb')
    .replace(/N·m/g, 'N-m')
    .replace(/kgf·m/g, 'kgf-m')
    .replace(/↔/g, '<->')
    .replace(/→/g, '->')
    .replace(/₂/g, '2')
    .replace(/³/g, '3')
    .replace(/²/g, '2')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/…/g, '...')
    .replace(/«/g, '"')
    .replace(/»/g, '"')
    .replace(/®/g, '(R)')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/·/g, ' | ')
    .replace(/Ø\s*/g, 'D=')
    .replace(/×/g, 'x')
    .replace(/±/g, '+/-')
    .replace(/≈/g, '~')
    .replace(/§/g, 'Sec. ')
    .replace(/º/g, 'o')
    .replace(/°/g, ' deg')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function unitShortLabel(unit: TorqueUnit): string {
  if (unit === 'N-m') return 'N-m';
  if (unit === 'kgf-m') return 'kgf-m';
  return 'ft-lb';
}

function formatTorqueCompact(calc: { ftLb: number; nM: number; kgfM: number }, unit: TorqueUnit): string {
  if (unit === 'N-m') {
    const dec = calc.nM < 20 ? 1 : 0;
    return `${formatTorqueNum(calc.nM, dec)} N-m`;
  }
  if (unit === 'kgf-m') {
    return `${formatTorqueNum(calc.kgfM, 1)} kgf-m`;
  }
  const dec = calc.ftLb < 20 ? 1 : 0;
  return `${formatTorqueNum(calc.ftLb, dec)} ft-lb`;
}

function formatDateDisplay(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return clean(ymd);
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function computeJointCalc(row: T2307JointRow, lubricantId: string): TorqueCalculationResult {
  const base = createDefaultTorqueInput(row.assemblyId);
  base.materialId = row.materialId;
  base.gasketId = row.gasketId;
  base.lubricantId = lubricantId;
  return computeBoltTorque(base);
}

function severityPalette(sev: FindingSeverity): {
  bg: [number, number, number];
  fg: [number, number, number];
  border: [number, number, number];
} {
  if (sev === 'critico') {
    return { bg: [254, 226, 226], fg: [153, 27, 27], border: [248, 113, 113] };
  }
  if (sev === 'atencion') {
    return { bg: [254, 243, 199], fg: [146, 64, 14], border: [251, 191, 36] };
  }
  if (sev === 'verificar') {
    return { bg: [224, 242, 254], fg: [7, 89, 133], border: [125, 211, 252] };
  }
  return { bg: [236, 253, 245], fg: [6, 95, 70], border: [110, 231, 183] };
}

function drawPageHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  state: T2307SheetState
): void {
  const barY = 6;
  const barH = 16;

  doc.setFillColor(...NAVY);
  doc.rect(MARGIN_X, barY, USABLE_W, barH, 'F');

  const logoW = drawOfficialLogoInPdf(doc, MARGIN_X + 2.2, barY + 1.8, 30, 12.4, true);
  const textX = MARGIN_X + (logoW > 0 ? logoW + 6 : 4);

  doc.setTextColor(186, 230, 253);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.text(
    clean(`${INSTITUTIONAL_META.empresa.toUpperCase()}  |  ${INSTITUTIONAL_META.rif}`),
    textX,
    barY + 4.9
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.4);
  doc.text(clean(title), textX, barY + 10.2);

  doc.setTextColor(224, 242, 254);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.text(clean(INSTITUTIONAL_META.planta), textX, barY + 14.0);

  const rightX = MARGIN_X + USABLE_W - 2.6;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text(clean(state.header.documentCode), rightX, barY + 5.6, { align: 'right' });

  doc.setTextColor(186, 230, 253);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.3);
  doc.text(clean(subtitle), rightX, barY + 9.8, { align: 'right' });

  doc.setTextColor(224, 242, 254);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.text(
    clean(`TANQUE ${T2307_TANK_SPEC.tankId} | FECHA: ${formatDateDisplay(state.header.dateYmd)}`),
    rightX,
    barY + 13.8,
    { align: 'right' }
  );
}

function drawSectionHeading(doc: jsPDF, y: number, text: string): void {
  doc.setFillColor(...BG_MUTED);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.2);
  doc.rect(MARGIN_X, y, USABLE_W, 5.2, 'FD');

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.line(MARGIN_X, y, MARGIN_X, y + 5.2);

  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(clean(text), MARGIN_X + 2.8, y + 3.6);
}

function drawMetaCell(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  boldValue = false
): void {
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.18);
  doc.rect(x, y, w, h, 'FD');

  doc.setTextColor(...SLATE_500);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.9);
  doc.text(clean(label.toUpperCase()), x + 1.4, y + 2.1);

  const display = clean(value).trim();
  doc.setTextColor(...(display ? SLATE_900 : SLATE_500));
  doc.setFont('helvetica', boldValue && display ? 'bold' : 'normal');
  doc.setFontSize(6.2);
  const clipped = doc.splitTextToSize(display || ' ', w - 2.8) as string[];
  if (clipped[0] && clipped[0].trim().length > 0) {
    doc.text(clipped[0], x + 1.4, y + h - 1.35);
  }
}

function drawVectorStarDiagram(
  doc: jsPDF,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  boltCount: number,
  title: string,
  subtitle: string,
  footerNote: string
): void {
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.22);
  doc.rect(bx, by, bw, bh, 'FD');

  doc.setFillColor(...BG_SOFT);
  doc.rect(bx, by, bw, 8.6, 'F');
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.15);
  doc.line(bx, by + 8.6, bx + bw, by + 8.6);

  const cx = bx + bw / 2;
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text(clean(title), cx, by + 3.8, { align: 'center' });

  doc.setTextColor(...SLATE_500);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.2);
  doc.text(clean(subtitle), cx, by + 7.1, { align: 'center' });

  const cy = by + 31.2;
  const rOut = 20.0;
  const rBc = boltCount === 42 ? 15.6 : 15.1;
  const rIn = boltCount === 42 ? 10.1 : 8.8;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.32);
  doc.circle(cx, cy, rOut, 'FD');

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.14);
  doc.circle(cx, cy, rBc, 'S');

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.24);
  doc.circle(cx, cy, rIn, 'FD');

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.12);
  doc.line(cx, cy - rOut - 1.0, cx, cy + rOut + 1.0);
  doc.line(cx - rOut - 1.0, cy, cx + rOut + 1.0, cy);

  const points = generateBoltSequence(boltCount, 'circular', 'crisscross');
  const byStep = [...points].sort((a, b) => a.step - b.step);

  const maxLines =
    boltCount <= 12 ? boltCount - 1 : boltCount === 20 ? 12 : 8;
  doc.setDrawColor(...SKY);
  doc.setLineWidth(0.18);
  for (let i = 0; i < maxLines; i += 1) {
    const a = byStep[i];
    const b = byStep[i + 1];
    doc.line(cx + a.x * rBc, cy + a.y * rBc, cx + b.x * rBc, cy + b.y * rBc);
  }

  if (boltCount === 42) {
    for (const pt of points) {
      const px = cx + pt.x * rBc;
      const py = cy + pt.y * rBc;
      const isStart = pt.step === 1 || pt.step === 2;
      if (isStart) {
        doc.setFillColor(...NAVY);
        doc.setDrawColor(...NAVY);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(51, 65, 85);
      }
      doc.setLineWidth(0.16);
      doc.circle(px, py, 0.92, 'FD');

      const rLbl = pt.position % 2 === 1 ? 18.25 : 12.65;
      const lx = cx + pt.x * rLbl;
      const ly = cy + pt.y * rLbl + 0.55;
      doc.setTextColor(...(isStart ? SKY : SLATE_900));
      doc.setFont('helvetica', isStart ? 'bold' : 'normal');
      doc.setFontSize(3.85);
      doc.text(String(pt.step), lx, ly, { align: 'center' });
    }
  } else {
    const rDot = boltCount <= 8 ? 3.05 : boltCount <= 12 ? 2.55 : 2.0;
    const fSize = boltCount <= 8 ? 5.9 : boltCount <= 12 ? 5.0 : 4.2;
    const yOff = boltCount <= 8 ? 0.95 : boltCount <= 12 ? 0.8 : 0.65;

    for (const pt of points) {
      const px = cx + pt.x * rBc;
      const py = cy + pt.y * rBc;
      const isStart = pt.step === 1 || pt.step === 2;
      if (isStart) {
        doc.setFillColor(...NAVY);
        doc.setDrawColor(...NAVY);
        doc.setTextColor(255, 255, 255);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(30, 41, 59);
        doc.setTextColor(...SLATE_900);
      }
      doc.setLineWidth(0.22);
      doc.circle(px, py, rDot, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(fSize);
      doc.text(String(pt.step), px, py + yOff, { align: 'center' });
    }
  }

  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.text(`${boltCount} pernos`, cx, cy - 0.5, { align: 'center' });
  doc.setTextColor(...SLATE_500);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.2);
  doc.text('12h a horcajadas', cx, cy + 2.3, { align: 'center' });

  doc.setTextColor(...SLATE_700);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.9);
  doc.text(clean(footerNote), cx, by + bh - 1.8, { align: 'center' });
}

function drawFooters(doc: jsPDF, state: T2307SheetState): void {
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_X, PAGE_H - 9.2, MARGIN_X + USABLE_W, PAGE_H - 9.2);

    doc.setTextColor(...SLATE_500);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.6);
    doc.text(
      clean(
        `${INSTITUTIONAL_META.empresa} (${INSTITUTIONAL_META.rif}) | ${state.header.documentCode} | Tanque ${T2307_TANK_SPEC.tankId} (${T2307_TANK_SPEC.product}) | Prohibido retorquear bajo presion.`
      ),
      MARGIN_X,
      PAGE_H - 5.6
    );

    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.0);
    doc.text(`Pagina ${p} de ${totalPages}`, MARGIN_X + USABLE_W, PAGE_H - 5.6, {
      align: 'right',
    });
  }
}

export function buildT2307RetorquePdfDoc(
  state: T2307SheetState,
  unit: TorqueUnit,
  photoMap: Record<string, LoadedPdfPhoto> = {}
): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
    compress: true,
  }) as JsPdfWithAutoTable;

  const lub = LUBRICANT_MAP[state.header.lubricantId] ?? LUBRICANT_MAP['nickel_antiseize'];
  const computedRows = state.joints.map((row) => ({
    row,
    calc: computeJointCalc(row, lub.id),
  }));

  /* ===================== PAGE 1: MASTER ANNOTATION SHEET ===================== */
  drawPageHeader(
    doc,
    'HOJA DE CONTROL DE TORQUEO Y RETORQUEO - TANQUE T-23-07',
    'ASME PCC-1-2022 | API 650 / API 653 | REGISTRO DE CAMPO',
    state
  );

  const metaY = 23.8;
  const rowH = 6.0;

  drawMetaCell(
    doc,
    MARGIN_X,
    metaY,
    138,
    rowH,
    'Tanque / Servicio / Especificacion',
    `${T2307_TANK_SPEC.tankId} | ${T2307_TANK_SPEC.product} | ${T2307_TANK_SPEC.roofType} | ${T2307_TANK_SPEC.diameterM} x ${T2307_TANK_SPEC.heightM} | ${T2307_TANK_SPEC.capacity}`,
    true
  );
  drawMetaCell(
    doc,
    MARGIN_X + 138,
    metaY,
    30,
    rowH,
    'Fecha ejecucion',
    formatDateDisplay(state.header.dateYmd),
    true
  );
  drawMetaCell(
    doc,
    MARGIN_X + 168,
    metaY,
    47.7,
    rowH,
    'Orden de Trabajo (OT)',
    state.header.otCode
  );
  drawMetaCell(
    doc,
    MARGIN_X + 215.7,
    metaY,
    47.7,
    rowH,
    'Permiso SIHO / PT',
    state.header.permitCode
  );

  const w1Text = [
    state.header.wrench1ModelSerial,
    state.header.wrench1CalDue ? `Venc: ${formatDateDisplay(state.header.wrench1CalDue)}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  const w2Text = [
    state.header.wrench2ModelSerial,
    state.header.wrench2CalDue ? `Venc: ${formatDateDisplay(state.header.wrench2CalDue)}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  drawMetaCell(
    doc,
    MARGIN_X,
    metaY + rowH,
    98,
    rowH,
    'Lubricante aplicado y Factor K',
    `${lub.name} (K = ${lub.kFactor.toFixed(2)}, +/-${lub.scatterPct}%)`,
    true
  );
  drawMetaCell(
    doc,
    MARGIN_X + 98,
    metaY + rowH,
    82.7,
    rowH,
    'Torquimetro #1 (Modelo / Serial / Venc. Cal.)',
    w1Text
  );
  drawMetaCell(
    doc,
    MARGIN_X + 180.7,
    metaY + rowH,
    82.7,
    rowH,
    'Torquimetro #2 / Hidraulico (Serial / Venc. Cal.)',
    w2Text
  );

  const pColW = USABLE_W / 3;
  drawMetaCell(
    doc,
    MARGIN_X,
    metaY + rowH * 2,
    pColW,
    rowH,
    'Tecnico mecanico ejecutor',
    state.header.technician
  );
  drawMetaCell(
    doc,
    MARGIN_X + pColW,
    metaY + rowH * 2,
    pColW,
    rowH,
    'Inspector QA / API 653',
    state.header.inspector
  );
  drawMetaCell(
    doc,
    MARGIN_X + pColW * 2,
    metaY + rowH * 2,
    pColW,
    rowH,
    'Supervision PDVSA',
    state.header.pdvsaSupervisor
  );

  const legendY = metaY + rowH * 3 + 1.6;
  doc.setFillColor(...BG_MUTED);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.18);
  doc.rect(MARGIN_X, legendY, USABLE_W, 4.4, 'FD');
  doc.setTextColor(...SLATE_700);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.text(
    clean(
      `CLAVE:  Pre-ajuste: L = Roscas limpias y lubricadas | P = Proyeccion 2-3 hilos (100% tuerca) | E = Empacadura nueva/OK.  Rondas R1-R3 en estrella (Pag. 3), R4 circular 100%.  Marcar [X] al completar.  Unidad: ${unitShortLabel(unit)}.`
    ),
    MARGIN_X + 2.0,
    legendY + 3.0
  );

  const tableBody = computedRows.map(({ row, calc }) => {
    const r1 = formatTorqueCompact(calc.rounds[1].torque, unit);
    const r2 = formatTorqueCompact(calc.rounds[2].torque, unit);
    const r3 = formatTorqueCompact(calc.finalTorque, unit);
    const preText = `L: ${row.chkCleanedLubed ? '[X]' : '[  ]'}\nP: ${row.chkThreadProjection ? '[X]' : '[  ]'}\nE: ${row.chkGasketOk ? '[X]' : '[  ]'}`;
    const noteParts: string[] = [];
    if (row.measuredTorque.trim()) {
      noteParts.push(`Real: ${row.measuredTorque.trim()}`);
    }
    if (row.fieldNote.trim()) {
      noteParts.push(row.fieldNote.trim());
    } else if (row.visualFinding.trim()) {
      noteParts.push(row.visualFinding.trim());
    }

    return [
      clean(`${row.itemCode}\n${row.evidenceRef}`),
      clean(`${row.equipmentGroup}\n${row.faceLabel}\n(${calc.assembly.nominalSize} ${calc.assembly.ratingClass})`),
      clean(`${calc.boltCount} x ${calc.bolt.label}\nL: ${calc.studLength.recommendedLabel}`),
      clean(`${calc.bolt.heavyHexNutAfLabel}\n(${calc.bolt.heavyHexNutAfMm} mm)`),
      clean(`${calc.material.shortName}\n${calc.gasket.shortName}`),
      preText,
      `${r1}\n${row.chkR1 ? '[X]' : '[  ]'}`,
      `${r2}\n${row.chkR2 ? '[X]' : '[  ]'}`,
      `${r3}\n${row.chkR3 ? '[X]' : '[  ]'}`,
      `${r3}\n${row.chkR4 ? '[X]' : '[  ]'}`,
      `24 h\n${row.chkRetorque24h ? '[X]' : '[  ]'}`,
      clean(row.status),
      clean(noteParts.join(' | ')),
    ];
  });

  autoTable(doc, {
    startY: legendY + 5.6,
    margin: { left: MARGIN_X, right: MARGIN_X, bottom: 13 },
    tableWidth: USABLE_W,
    head: [
      [
        'Item /\nEvid.',
        'Equipo / Cara /\nEspecificacion',
        'Cant. x Dia.\n/ Long.',
        'Llave\nAF',
        'Material /\nEmpacadura',
        'Pre\n(L/P/E)',
        'R1\n30%',
        'R2\n60%',
        'R3\n100%',
        'R4\nCirc.',
        'Ret.\n24 h',
        'Estado',
        'Torq. real / Hallazgo /\nObservaciones de campo',
      ],
    ],
    body: tableBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 5.55,
      cellPadding: { top: 1.35, right: 1.15, bottom: 1.35, left: 1.15 },
      lineColor: BORDER,
      lineWidth: 0.16,
      textColor: SLATE_900,
      valign: 'middle',
      overflow: 'linebreak',
      minCellHeight: 11.2,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 5.55,
      halign: 'center',
      valign: 'middle',
      minCellHeight: 7.4,
    },
    columnStyles: {
      0: { cellWidth: 14.5, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 42.5, halign: 'left' },
      2: { cellWidth: 18.5, halign: 'center' },
      3: { cellWidth: 13.5, halign: 'center' },
      4: { cellWidth: 20.5, halign: 'left' },
      5: { cellWidth: 13.0, halign: 'center', font: 'courier', fontSize: 5.2 },
      6: { cellWidth: 14.5, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 14.5, halign: 'center', fontStyle: 'bold' },
      8: { cellWidth: 15.0, halign: 'center', fontStyle: 'bold' },
      9: { cellWidth: 14.5, halign: 'center', fontStyle: 'bold' },
      10: { cellWidth: 11.5, halign: 'center' },
      11: { cellWidth: 18.5, halign: 'center', fontStyle: 'bold' },
      12: { cellWidth: 52.4, halign: 'left', fontSize: 5.25 },
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body') return;
      const entry = computedRows[hookData.row.index];
      if (!entry) return;
      const { row } = entry;

      if (hookData.column.index === 0 && (row.severity === 'critico' || row.severity === 'atencion')) {
        const pal = severityPalette(row.severity);
        hookData.cell.styles.fillColor = pal.bg;
        hookData.cell.styles.textColor = pal.fg;
      }

      if (hookData.column.index === 8) {
        hookData.cell.styles.fillColor = [240, 249, 255];
        hookData.cell.styles.textColor = NAVY;
      }

      if (hookData.column.index === 11) {
        if (row.status === 'Corregir antes') {
          hookData.cell.styles.fillColor = [254, 226, 226];
          hookData.cell.styles.textColor = [153, 27, 27];
        } else if (row.status === 'Conforme') {
          hookData.cell.styles.fillColor = [236, 253, 245];
          hookData.cell.styles.textColor = [6, 95, 70];
        } else if (row.status === 'No aplica') {
          hookData.cell.styles.fillColor = [241, 245, 249];
          hookData.cell.styles.textColor = [100, 116, 139];
        }
      }

      if (row.status === 'No aplica' && hookData.column.index !== 11) {
        hookData.cell.styles.textColor = [148, 163, 184];
      }
    },
  });

  const activeEntries = computedRows.filter((e) => e.row.status !== 'No aplica');
  const conformeCount = activeEntries.filter((e) => e.row.status === 'Conforme').length;
  const fixCount = activeEntries.filter((e) => e.row.status === 'Corregir antes').length;

  const byDia = new Map<string, { count: number; diaIn: number; afLabel: string; afMm: number }>();
  let totalStuds = 0;
  let optionalStuds = 0;
  let maxFtLb = 0;

  for (const { row, calc } of activeEntries) {
    totalStuds += calc.boltCount;
    if (row.optionalFace) optionalStuds += calc.boltCount;
    if (calc.finalTorque.ftLb > maxFtLb) maxFtLb = calc.finalTorque.ftLb;
    const prev = byDia.get(calc.bolt.label);
    if (prev) {
      prev.count += calc.boltCount;
    } else {
      byDia.set(calc.bolt.label, {
        count: calc.boltCount,
        diaIn: calc.bolt.diameterIn,
        afLabel: calc.bolt.heavyHexNutAfLabel,
        afMm: calc.bolt.heavyHexNutAfMm,
      });
    }
  }

  const sortedDias = Array.from(byDia.entries()).sort((a, b) => a[1].diaIn - b[1].diaIn);
  const diaSummary = sortedDias.map(([lbl, info]) => `${info.count} x ${lbl}`).join('  |  ');
  const socketSummary = sortedDias
    .map(([, info]) => `${info.afLabel} (${info.afMm} mm)`)
    .join('  |  ');

  let sumY = (doc.lastAutoTable?.finalY ?? 182) + 2.8;
  const sumH = 14.5;
  if (sumY + sumH > PAGE_H - 11) {
    doc.addPage();
    drawPageHeader(
      doc,
      'HOJA DE CONTROL DE TORQUEO Y RETORQUEO - TANQUE T-23-07',
      'RESUMEN DE PERNERIA Y HERRAMIENTAS',
      state
    );
    sumY = 25;
  }

  doc.setFillColor(...BG_SOFT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.2);
  doc.rect(MARGIN_X, sumY, USABLE_W, sumH, 'FD');
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.55);
  doc.line(MARGIN_X, sumY, MARGIN_X + USABLE_W, sumY);

  const midX = MARGIN_X + 132;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.18);
  doc.line(midX, sumY + 1.5, midX, sumY + sumH - 1.5);

  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.7);
  doc.text(
    clean(`RESUMEN DE PERNERIA ACTIVA:  ${totalStuds} ESPARRAGOS  (${totalStuds * 2} TUERCAS 2H)`),
    MARGIN_X + 2.2,
    sumY + 4.3
  );
  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.7);
  doc.text(clean(diaSummary || 'Sin juntas activas'), MARGIN_X + 2.2, sumY + 8.3);
  doc.setTextColor(...SLATE_500);
  doc.setFontSize(5.1);
  const optNote =
    optionalStuds > 0
      ? `Incluye ${optionalStuds} uds. de cara abierta opcional (sin opcionales: ${totalStuds - optionalStuds}).  |  `
      : '';
  doc.text(
    clean(
      `${optNote}Avance: ${conformeCount}/${activeEntries.length} conformes  |  ${fixCount} por corregir antes.`
    ),
    MARGIN_X + 2.2,
    sumY + 12.1
  );

  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.7);
  doc.text('COPAS HEX. PESADAS REQUERIDAS (AF)', midX + 2.5, sumY + 4.3);
  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.7);
  doc.text(clean(socketSummary || '-'), midX + 2.5, sumY + 8.3);
  doc.setTextColor(maxFtLb >= 500 ? 153 : 71, maxFtLb >= 500 ? 27 : 85, maxFtLb >= 500 ? 27 : 105);
  doc.setFont('helvetica', maxFtLb >= 500 ? 'bold' : 'normal');
  doc.setFontSize(5.05);
  doc.text(
    clean(
      maxFtLb >= 500
        ? `AVISO: Torque maximo ${formatTorqueNum(maxFtLb)} ft-lb (MCT 20"). Usar torquimetro >= 600 ft-lb, multiplicador o llave hidraulica.`
        : 'Usar torquimetro calibrado dentro del 20%-100% de su escala. Prohibido usar llave de impacto.'
    ),
    midX + 2.5,
    sumY + 12.1
  );

  /* ===================== PAGE 2: PHOTOS + CHECKLIST + SIGNATURES ===================== */
  doc.addPage();
  drawPageHeader(
    doc,
    'EVIDENCIA FOTOGRAFICA, VERIFICACION PREVIA Y FIRMAS - T-23-07',
    'INSPECCION VISUAL DE TORNILLERIA | CHECKLIST API 653 / ASME PCC-1',
    state
  );

  drawSectionHeading(
    doc,
    24.0,
    `1. EVIDENCIA FOTOGRAFICA Y HALLAZGOS VISUALES (${T2307_TANK_SPEC.inspectionDate} - PRE-TORQUEO)`
  );

  const gapX = 4.0;
  const gapY = 3.2;
  const cardW = (USABLE_W - gapX * 2) / 3;
  const cardH = 51.0;
  const gridStartY = 30.8;

  T2307_PHOTO_EVIDENCE.slice(0, 6).forEach((ev, idx) => {
    const col = idx % 3;
    const rowIdx = Math.floor(idx / 3);
    const cx = MARGIN_X + col * (cardW + gapX);
    const cy = gridStartY + rowIdx * (cardH + gapY);
    const pal = severityPalette(ev.severity);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.rect(cx, cy, cardW, cardH, 'FD');

    const hdrH = 6.2;
    doc.setFillColor(...pal.bg);
    doc.rect(cx, cy, cardW, hdrH, 'F');
    doc.setDrawColor(...pal.border);
    doc.setLineWidth(0.18);
    doc.line(cx, cy + hdrH, cx + cardW, cy + hdrH);

    doc.setTextColor(...pal.fg);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.35);
    const badgeText = clean(ev.severityLabel);
    const badgeW = doc.getTextWidth(badgeText) + 2;
    const titleMaxW = cardW - badgeW - 3.6;
    const titleLines = doc.splitTextToSize(clean(`${ev.itemRange}: ${ev.title}`), titleMaxW) as string[];
    doc.text(titleLines[0] ?? '', cx + 1.6, cy + 4.1);
    doc.text(badgeText, cx + cardW - 1.5, cy + 4.1, { align: 'right' });

    const imgBoxX = cx + 1.8;
    const imgBoxY = cy + hdrH + 1.6;
    const imgBoxW = 32.5;
    const imgBoxH = 38.6;

    doc.setFillColor(...BG_MUTED);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.15);
    doc.rect(imgBoxX, imgBoxY, imgBoxW, imgBoxH, 'FD');

    const loaded = photoMap[ev.id];
    if (loaded && loaded.dataUrl && loaded.width > 0 && loaded.height > 0) {
      const boxRatio = imgBoxW / imgBoxH;
      const imgRatio = loaded.width / loaded.height;
      let drawW = imgBoxW;
      let drawH = imgBoxH;
      if (imgRatio > boxRatio) {
        drawH = imgBoxW / imgRatio;
      } else {
        drawW = imgBoxH * imgRatio;
      }
      const dx = imgBoxX + (imgBoxW - drawW) / 2;
      const dy = imgBoxY + (imgBoxH - drawH) / 2;
      try {
        doc.addImage(loaded.dataUrl, 'JPEG', dx, dy, drawW, drawH, undefined, 'MEDIUM');
      } catch {
        doc.setTextColor(...SLATE_500);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.0);
        doc.text('Imagen no disponible', imgBoxX + imgBoxW / 2, imgBoxY + imgBoxH / 2, {
          align: 'center',
        });
      }
    } else {
      doc.setTextColor(...SLATE_500);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.2);
      doc.text(
        ev.sourceType === 'video' ? 'Captura de video' : 'Fotografia de campo',
        imgBoxX + imgBoxW / 2,
        imgBoxY + imgBoxH / 2 - 1,
        { align: 'center' }
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.6);
      doc.text(clean(ev.itemRange), imgBoxX + imgBoxW / 2, imgBoxY + imgBoxH / 2 + 2.4, {
        align: 'center',
      });
    }

    doc.setTextColor(...SLATE_500);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.55);
    doc.text(
      clean(`${ev.sourceType === 'video' ? 'VIDEO' : 'FOTO'} | ${ev.timestampLabel}`),
      imgBoxX + imgBoxW / 2,
      cy + cardH - 1.3,
      { align: 'center' }
    );

    const tx = imgBoxX + imgBoxW + 2.2;
    const tw = cardW - (tx - cx) - 1.8;
    let ty = imgBoxY + 2.4;

    doc.setTextColor(...SLATE_500);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.75);
    const castLines = (doc.splitTextToSize(clean(`Marca: ${ev.castingRead}`), tw) as string[]).slice(0, 2);
    doc.text(castLines, tx, ty);
    ty += castLines.length * 2.15 + 1.0;

    doc.setTextColor(...SLATE_900);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.85);
    const maxBodyY = cy + cardH - 11.2;
    for (const f of ev.findings) {
      if (ty > maxBodyY) break;
      const lines = doc.splitTextToSize(clean(`- ${f}`), tw) as string[];
      const allowed = Math.max(1, Math.floor((maxBodyY - ty + 2.1) / 2.15));
      const clipped = lines.slice(0, Math.min(3, allowed));
      doc.text(clipped, tx, ty);
      ty += clipped.length * 2.15 + 0.65;
    }

    const actBoxY = cy + cardH - 10.6;
    const actBoxH = 9.0;
    doc.setFillColor(...BG_SOFT);
    doc.setDrawColor(...pal.border);
    doc.setLineWidth(0.15);
    doc.rect(tx, actBoxY, tw, actBoxH, 'FD');
    doc.setTextColor(...pal.fg);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.65);
    const actLines = (doc.splitTextToSize(clean(`Accion: ${ev.actionRequired}`), tw - 2.0) as string[]).slice(0, 3);
    doc.text(actLines, tx + 1.0, actBoxY + 2.55);
  });

  const ckHeadingY = 138.0;
  drawSectionHeading(
    doc,
    ckHeadingY,
    '2. LISTA DE VERIFICACION PREVIA AL CIERRE Y TORQUEO (API 653 / ASME PCC-1)'
  );

  const ckStartY = ckHeadingY + 6.4;
  const ckColW = (USABLE_W - 3.6) / 2;
  const ckRowH = 6.35;

  state.checklist.slice(0, 10).forEach((item, idx) => {
    const isRight = idx >= 5;
    const localIdx = isRight ? idx - 5 : idx;
    const x = MARGIN_X + (isRight ? ckColW + 3.6 : 0);
    const y = ckStartY + localIdx * ckRowH;

    doc.setFillColor(item.checked ? 236 : 255, item.checked ? 253 : 255, item.checked ? 245 : 255);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.15);
    doc.rect(x, y, ckColW, ckRowH, 'FD');

    doc.setTextColor(...(item.checked ? [6, 95, 70] : NAVY) as [number, number, number]);
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.0);
    doc.text(item.checked ? '[X]' : '[ ]', x + 1.4, y + 3.9);

    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.05);
    doc.text(clean(`${item.code}`), x + 8.6, y + 2.9);

    doc.setTextColor(...SLATE_900);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.95);
    const textLines = (
      doc.splitTextToSize(clean(`${item.text} [${item.reference}]`), ckColW - 18.0) as string[]
    ).slice(0, 2);
    doc.text(textLines, x + 16.2, textLines.length > 1 ? y + 2.45 : y + 3.85);
  });

  const sigHeadingY = 178.0;
  drawSectionHeading(doc, sigHeadingY, '3. VALIDACION, ACEPTACION Y FIRMAS');

  const sigY = sigHeadingY + 6.2;
  const sigH = 19.6;
  const sigW = (USABLE_W - 8) / 3;
  const signers = [
    {
      role: 'EJECUTADO POR (TECNICO MECANICO)',
      org: INSTITUTIONAL_META.empresa,
      name: state.header.technician,
    },
    {
      role: 'VERIFICADO POR (INSPECTOR QA / API 653)',
      org: INSTITUTIONAL_META.empresa,
      name: state.header.inspector,
    },
    {
      role: 'APROBADO POR (SUPERVISION PDVSA)',
      org: 'Planta de Distribucion y Llenado Guatire',
      name: state.header.pdvsaSupervisor,
    },
  ];

  signers.forEach((s, idx) => {
    const sx = MARGIN_X + idx * (sigW + 4);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.rect(sx, sigY, sigW, sigH, 'FD');

    doc.setFillColor(...BG_SOFT);
    doc.rect(sx, sigY, sigW, 4.6, 'F');
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.25);
    doc.text(clean(s.role), sx + sigW / 2, sigY + 3.2, { align: 'center' });

    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.22);
    doc.line(sx + 6, sigY + 12.2, sx + sigW - 6, sigY + 12.2);

    doc.setTextColor(...SLATE_900);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.text(
      clean(`Nombre: ${s.name.trim() || '_____________________________'}`),
      sx + 3.0,
      sigY + 15.2
    );

    doc.setTextColor(...SLATE_500);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.75);
    doc.text(
      clean(`${s.org}  |  C.I. / Fecha: ______________`),
      sx + 3.0,
      sigY + 18.0
    );
  });

  /* ===================== PAGE 3: DIAGRAMS + QUICK REF + NOTES ===================== */
  doc.addPage();
  drawPageHeader(
    doc,
    'DIAGRAMAS DE APRIETE, REFERENCIA RAPIDA Y NOTAS - T-23-07',
    'SECUENCIAS EN ESTRELLA ASME PCC-1 | TABLA ALTERNATIVA DE DIAMETROS',
    state
  );

  drawSectionHeading(
    doc,
    24.0,
    '1. SECUENCIAS DE APRIETE EN ESTRELLA (RONDAS 1 AL 30%, 2 AL 60% Y 3 AL 100%)'
  );

  const diagSpecs = [
    {
      count: 4,
      title: '4 Pernos (Cruz)',
      sub: 'Item 6 (1-1/2", 2", 3")',
      foot: 'R4: 1 vuelta circular al 100%',
    },
    {
      count: 8,
      title: '8 Pernos (Estrella)',
      sub: 'Items 4 y 5 (Bola 4" y 6")',
      foot: 'R4: 1 vuelta circular al 100%',
    },
    {
      count: 12,
      title: '12 Pernos (Estrella)',
      sub: 'Item 3 (CNV 14" / 12")',
      foot: 'R4: 1 vuelta circular al 100%',
    },
    {
      count: 20,
      title: '20 Pernos (Estrella)',
      sub: 'Item 2 (MCT 20" Cl. 150)',
      foot: 'R4: >= 2 vueltas circulares',
    },
    {
      count: 42,
      title: '42 Pernos (MH API 650)',
      sub: 'Item 1 (Manhole 30" / 36")',
      foot: 'R4: >= 2 vueltas (hasta sin giro)',
    },
  ];

  const dGap = 3.2;
  const dW = (USABLE_W - dGap * 4) / 5;
  const dH = 56.5;
  const dY = 30.8;

  diagSpecs.forEach((spec, idx) => {
    drawVectorStarDiagram(
      doc,
      MARGIN_X + idx * (dW + dGap),
      dY,
      dW,
      dH,
      spec.count,
      spec.title,
      spec.sub,
      spec.foot
    );
  });

  const refHeadingY = 90.5;
  drawSectionHeading(
    doc,
    refHeadingY,
    `2. TABLA DE REFERENCIA RAPIDA (CAMBIO DE DIAMETRO EN CAMPO) — A193-B7/2H | ${lub.shortName.toUpperCase()} (K=${lub.kFactor.toFixed(2)})`
  );

  const refItems = T2307_REFERENCE_SIZES.map((id) => FLANGE_ASSEMBLY_MAP[id]).filter(Boolean);
  const half = Math.ceil(refItems.length / 2);
  const leftRefs = refItems.slice(0, half);
  const rightRefs = refItems.slice(half);
  const refColW = (USABLE_W - 4.0) / 2;

  const buildRefBody = (list: typeof refItems) =>
    list.map((asm) => {
      const cfg = createDefaultTorqueInput(asm.id);
      cfg.materialId = 'A193-B7';
      cfg.lubricantId = lub.id;
      const c = computeBoltTorque(cfg);
      return [
        clean(`${asm.nominalSize} ${asm.ratingClass} (${asm.category === 'manhole_cuerpo' ? 'MH API 650' : asm.subType})`),
        clean(`${c.boltCount} x ${c.bolt.label}`),
        clean(c.bolt.heavyHexNutAfLabel),
        clean(c.studLength.recommendedLabel),
        formatTorqueCompact(c.rounds[1].torque, unit),
        formatTorqueCompact(c.rounds[2].torque, unit),
        formatTorqueCompact(c.finalTorque, unit),
      ];
    });

  const commonRefTableOpts = {
    startY: refHeadingY + 6.4,
    tableWidth: refColW,
    head: [['Elemento / Clase', 'Cant.xDia.', 'AF', 'Long.', 'R1 30%', 'R2 60%', 'R3 100%']],
    theme: 'grid' as const,
    styles: {
      font: 'helvetica',
      fontSize: 5.45,
      cellPadding: { top: 1.25, right: 1.0, bottom: 1.25, left: 1.0 },
      lineColor: BORDER,
      lineWidth: 0.16,
      textColor: SLATE_900,
      valign: 'middle' as const,
      halign: 'center' as const,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255] as [number, number, number],
      fontStyle: 'bold' as const,
      fontSize: 5.35,
    },
    columnStyles: {
      0: { cellWidth: 44.7, halign: 'left' as const },
      1: { cellWidth: 16.5 },
      2: { cellWidth: 12.0 },
      3: { cellWidth: 12.0 },
      4: { cellWidth: 14.5 },
      5: { cellWidth: 14.5 },
      6: { cellWidth: 15.5, fontStyle: 'bold' as const, fillColor: [240, 249, 255] as [number, number, number] },
    },
  };

  autoTable(doc, {
    ...commonRefTableOpts,
    margin: { left: MARGIN_X, right: PAGE_W - MARGIN_X - refColW },
    body: buildRefBody(leftRefs),
  });
  const leftEndY = doc.lastAutoTable?.finalY ?? 140;

  autoTable(doc, {
    ...commonRefTableOpts,
    margin: { left: MARGIN_X + refColW + 4.0, right: MARGIN_X },
    body: buildRefBody(rightRefs),
  });
  const rightEndY = doc.lastAutoTable?.finalY ?? 140;
  const refEndY = Math.max(leftEndY, rightEndY);

  doc.setTextColor(...SLATE_500);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.1);
  doc.text(
    clean(
      `Nota: Valores calculados con modo automatico ASME PCC-1 Ap. O (empacadura estandar por junta: SWG grafito en bridas/valvulas RF, CNA 1/8" en manholes). Si se usa perneria A307 o B8, recalcular en la pestana Calculadora antes de aplicar torque.`
    ),
    MARGIN_X,
    refEndY + 3.4
  );

  const notesHeadingY = Math.max(146.5, refEndY + 6.4);
  drawSectionHeading(
    doc,
    notesHeadingY,
    '3. OBSERVACIONES DE CAMPO, NO CONFORMIDADES Y SEGUIMIENTO DE RETORQUEO (24 H)'
  );

  const notesBoxY = notesHeadingY + 6.2;
  const notesBoxH = Math.max(28, PAGE_H - 12.2 - notesBoxY);
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.2);
  doc.rect(MARGIN_X, notesBoxY, USABLE_W, notesBoxH, 'FD');

  const lineStep = 6.2;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.15);
  for (let ly = notesBoxY + lineStep; ly < notesBoxY + notesBoxH - 1.5; ly += lineStep) {
    doc.line(MARGIN_X + 2.5, ly, MARGIN_X + USABLE_W - 2.5, ly);
  }

  const noteText = clean(state.header.generalNotes).trim();
  if (noteText) {
    doc.setTextColor(...SLATE_900);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    const wrapped = doc.splitTextToSize(noteText, USABLE_W - 6) as string[];
    const maxLinesFit = Math.floor((notesBoxH - 3) / 4.2);
    doc.text(wrapped.slice(0, maxLinesFit), MARGIN_X + 3.0, notesBoxY + 4.4);
  }

  /* ===================== PAGE 4: TECHNICAL STUD-BOLT SPEC DRAWINGS ===================== */
  const hasAnyDrawing = T2307_SPEC_DRAWINGS.some((dr) => Boolean(photoMap[dr.id]));
  if (hasAnyDrawing) {
    doc.addPage();
    drawPageHeader(
      doc,
      'ANEXO: PLANOS DE ESPECIFICACION TECNICA DE ESPARRAGOS - T-23-07',
      'ESPECIFICACION ASTM A193 GR. B7 / A194 GR. 2H | PROYECTO 4600141942 | REQ. ILE-00308',
      state
    );
    drawSectionHeading(
      doc,
      24.0,
      'PLANOS DE ESPECIFICACION TECNICA DE TORNILLERIA (MANHOLE 2, BRIDAS Y VALVULAS)'
    );

    const dGap = 5.0;
    const dCardW = (USABLE_W - dGap) / 2;
    const dCardY = 31.0;
    const dCardH = 166.0;
    const dHdrH = 7.0;
    const dImgH = 96.0;

    T2307_SPEC_DRAWINGS.slice(0, 2).forEach((dr, idx) => {
      const cx = MARGIN_X + idx * (dCardW + dGap);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.25);
      doc.rect(cx, dCardY, dCardW, dCardH, 'FD');

      doc.setFillColor(...NAVY);
      doc.rect(cx, dCardY, dCardW, dHdrH, 'F');
      doc.setFillColor(...SKY);
      doc.rect(cx, dCardY + dHdrH - 0.8, dCardW, 0.8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.text(clean(`${dr.itemRange} | ${dr.title}`), cx + 2.5, dCardY + 4.4, {
        maxWidth: dCardW - 5,
      });

      const imgBoxY = dCardY + dHdrH + 1.5;
      const boxW = dCardW - 3.6;
      const boxH = dImgH - 2.0;
      const loaded = photoMap[dr.id];
      if (loaded && loaded.dataUrl && loaded.width > 0 && loaded.height > 0) {
        const imgRatio = loaded.width / loaded.height;
        let drawW = boxW;
        let drawH = boxH;
        if (imgRatio > boxW / boxH) {
          drawH = boxW / imgRatio;
        } else {
          drawW = boxH * imgRatio;
        }
        const dx = cx + (dCardW - drawW) / 2;
        const dy = imgBoxY + (boxH - drawH) / 2;
        try {
          doc.addImage(loaded.dataUrl, 'JPEG', dx, dy, drawW, drawH, undefined, 'MEDIUM');
        } catch {
          // Leave clean box on decode error
        }
      }

      const infoY = dCardY + dHdrH + dImgH + 1.0;
      doc.setFillColor(...BG_SOFT);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.2);
      doc.rect(cx + 0.1, infoY, dCardW - 0.2, dCardH - dHdrH - dImgH - 1.1, 'F');
      doc.line(cx, infoY, cx + dCardW, infoY);

      let ty = infoY + 4.6;
      const tw = dCardW - 6.0;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.3);
      doc.setTextColor(...NAVY);
      const subLines = doc.splitTextToSize(clean(`${dr.subtitle} | ${dr.timestampLabel}`), tw) as string[];
      doc.text(subLines.slice(0, 2), cx + 3.0, ty);
      ty += Math.min(2, subLines.length) * 3.0 + 1.6;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.9);
      doc.setTextColor(...SLATE_700);
      const castLines = doc.splitTextToSize(clean(dr.castingRead), tw) as string[];
      doc.text(castLines.slice(0, 2), cx + 3.0, ty);
      ty += Math.min(2, castLines.length) * 2.8 + 2.0;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.9);
      doc.setTextColor(...SLATE_900);
      for (const f of dr.findings) {
        const fLines = doc.splitTextToSize(clean(`- ${f}`), tw) as string[];
        doc.text(fLines, cx + 3.0, ty);
        ty += fLines.length * 2.85 + 1.2;
      }

      ty = Math.max(ty + 1.0, dCardY + dCardH - 13.0);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.8);
      doc.setTextColor(...NAVY);
      const actLines = doc.splitTextToSize(clean(`Nota de montaje: ${dr.actionRequired}`), tw) as string[];
      doc.text(actLines.slice(0, 3), cx + 3.0, ty);
    });
  }

  drawFooters(doc, state);
  return doc;
}

export async function loadResizedJpegDataUrl(
  rawUrl: string,
  maxDim = 560,
  quality = 0.78
): Promise<LoadedPdfPhoto | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }
  const resolvedUrl = withBaseUrl(rawUrl);
  return await new Promise<LoadedPdfPhoto | null>((resolve) => {
    let settled = false;
    const finish = (val: LoadedPdfPhoto | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 8000);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        if (!natW || !natH) {
          finish(null);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        finish({
          dataUrl: canvas.toDataURL('image/jpeg', quality),
          width: w,
          height: h,
        });
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = resolvedUrl;
  });
}

export async function exportT2307RetorquePdf(
  state: T2307SheetState,
  unit: TorqueUnit
): Promise<string> {
  const loadedPairs = await Promise.all([
    ...T2307_PHOTO_EVIDENCE.map(async (ev) => {
      const photo = await loadResizedJpegDataUrl(ev.imageUrl, 560, 0.78);
      return [ev.id, photo] as const;
    }),
    ...T2307_SPEC_DRAWINGS.map(async (dr) => {
      const photo = await loadResizedJpegDataUrl(dr.imageUrl, 1040, 0.86);
      return [dr.id, photo] as const;
    }),
  ]);

  const photoMap: Record<string, LoadedPdfPhoto> = {};
  for (const [id, photo] of loadedPairs) {
    if (photo) photoMap[id] = photo;
  }

  const doc = buildT2307RetorquePdfDoc(state, unit, photoMap);
  const safeDate = state.header.dateYmd.replace(/[^0-9-]/g, '') || '2026-12-17';
  const fileName = `Hoja_Retorqueo_T23-07_${safeDate}.pdf`;
  doc.save(fileName);
  return fileName;
}
