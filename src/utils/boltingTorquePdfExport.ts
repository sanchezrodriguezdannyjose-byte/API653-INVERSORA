import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { INSTITUTIONAL_META, TankId } from '../data/activitiesData';
import {
  PCC1_ALIGNMENT_TOLERANCES,
  TIGHTENING_STAGES,
} from '../data/boltingTorqueData';
import {
  TorqueCalculationResult,
  TorqueUnit,
  formatTorqueByUnit,
  formatTorqueNum,
} from './boltingTorqueEngine';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import { pdfSafeText } from './tankCleaningPdfExport';

export interface BoltingPdfMetadata {
  tankId: TankId;
  equipmentTag: string;
  otCode: string;
  dateYmd: string;
  wrenchSerial: string;
  wrenchCalDue: string;
  technician: string;
  inspector: string;
  retorqueStatus: string;
  notes: string;
  unit: TorqueUnit;
  diagramPngDataUrl?: string | null;
}

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY?: number };
};

const NAVY: [number, number, number] = [15, 61, 86];
const SLATE_DARK: [number, number, number] = [15, 23, 42];
const SLATE_MUTED: [number, number, number] = [71, 85, 105];
const BORDER_LIGHT: [number, number, number] = [203, 213, 225];
const BG_TINT: [number, number, number] = [248, 250, 252];
const SKY_ACCENT: [number, number, number] = [2, 132, 199];

function clean(raw: string | number | undefined | null): string {
  if (raw === null || raw === undefined) return '—';
  return pdfSafeText(String(raw))
    .replace(/₂/g, '2')
    .replace(/³/g, '3')
    .replace(/²/g, '2')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/→/g, '->')
    .replace(/…/g, '...')
    .replace(/«/g, '"')
    .replace(/»/g, '"')
    .replace(/®/g, '(R)')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/·/g, ' - ')
    .replace(/Ø/g, 'D=')
    .replace(/×/g, 'x')
    .replace(/±/g, '+/-')
    .replace(/§/g, 'Sec. ')
    .replace(/º/g, 'o')
    .replace(/°/g, ' deg')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

/**
 * Serializes an in-DOM SVG element into a crisp high-DPI PNG data URL for jsPDF embedding.
 */
export async function renderSvgElementToPngDataUrl(
  svgEl: SVGSVGElement | null,
  widthPx = 1120,
  heightPx = 1200
): Promise<string | null> {
  if (!svgEl || typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }
  try {
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(widthPx));
    clone.setAttribute('height', String(heightPx));
    const serialized = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = widthPx;
          canvas.height = heightPx;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve(null);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, widthPx, heightPx);
          ctx.drawImage(img, 0, 0, widthPx, heightPx);
          const dataUrl = canvas.toDataURL('image/png', 0.96);
          URL.revokeObjectURL(url);
          resolve(dataUrl);
        } catch {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  } catch {
    return null;
  }
}

function drawPageHeader(doc: jsPDF, pageTitle: string, subtitle: string, codeLabel: string): void {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;

  doc.setFillColor(...NAVY);
  doc.rect(margin, 8, pageW - margin * 2, 18, 'F');

  const logoW = drawOfficialLogoInPdf(doc, margin + 2, 10.5, 32, 13, true);
  const textX = logoW > 0 ? margin + logoW + 6 : margin + 4;

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(clean(pageTitle), textX, 15.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(186, 230, 253);
  doc.text(clean(subtitle), textX, 20.5);
  doc.text(
    clean(`${INSTITUTIONAL_META.empresa} (${INSTITUTIONAL_META.rif}) - ${INSTITUTIONAL_META.planta}`),
    textX,
    24.2
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(224, 242, 254);
  doc.text(clean(codeLabel), pageW - margin - 3, 15.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text('API 650 / API 653 / ASME PCC-1', pageW - margin - 3, 20.5, { align: 'right' });
}

function drawPageFooters(doc: jsPDF, meta: BoltingPdfMetadata): void {
  const total = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;

  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.3);
    doc.line(margin, pageH - 11, pageW - margin, pageH - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      clean(
        `${INSTITUTIONAL_META.selloCodigo} | Tanque ${meta.tankId} | Fecha: ${meta.dateYmd} | Confirmar planitud, grado y longitud en campo antes de presurizar.`
      ),
      margin,
      pageH - 7
    );
    doc.text(`Pagina ${p} de ${total}`, pageW - margin, pageH - 7, { align: 'right' });
  }
}

export function buildBoltingTorquePdfDoc(
  result: TorqueCalculationResult,
  meta: BoltingPdfMetadata
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' }) as JsPdfWithAutoTable;
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;
  const contentW = pageW - margin * 2;

  // PAGE 1: Calculation Sheet + 5-Round Table + Diagram
  drawPageHeader(
    doc,
    'PROTOCOLO DE TORQUEO Y RETORQUEO DE BRIDAS Y MANHOLES',
    `${result.assembly.name} (${result.assembly.standardRef})`,
    `COD: ${result.assembly.code}`
  );

  // Identification metadata grid
  autoTable(doc, {
    startY: 29,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.4,
      cellPadding: 1.8,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.25,
      textColor: SLATE_DARK,
    },
    body: [
      [
        { content: 'Tanque / Unidad:', styles: { fontStyle: 'bold', fillColor: BG_TINT, cellWidth: 28 } },
        { content: clean(meta.tankId), styles: { cellWidth: 34 } },
        { content: 'Tag / Junta:', styles: { fontStyle: 'bold', fillColor: BG_TINT, cellWidth: 24 } },
        { content: clean(meta.equipmentTag || result.assembly.code), styles: { cellWidth: 44 } },
        { content: 'Orden de Trabajo:', styles: { fontStyle: 'bold', fillColor: BG_TINT, cellWidth: 29 } },
        { content: clean(meta.otCode || 'S/N') },
      ],
      [
        { content: 'Fecha ejecucion:', styles: { fontStyle: 'bold', fillColor: BG_TINT } },
        { content: clean(meta.dateYmd) },
        { content: 'Torquimetro:', styles: { fontStyle: 'bold', fillColor: BG_TINT } },
        { content: clean(meta.wrenchSerial || 'Por registrar en campo') },
        { content: 'Venc. calibracion:', styles: { fontStyle: 'bold', fillColor: BG_TINT } },
        { content: clean(meta.wrenchCalDue || 'Verificar cert.') },
      ],
      [
        { content: 'Tecnico ejecutor:', styles: { fontStyle: 'bold', fillColor: BG_TINT } },
        { content: clean(meta.technician || 'Por asignar') },
        { content: 'Inspector QA/653:', styles: { fontStyle: 'bold', fillColor: BG_TINT } },
        { content: clean(meta.inspector || INSTITUTIONAL_META.residente) },
        { content: 'Estado retorque:', styles: { fontStyle: 'bold', fillColor: BG_TINT } },
        { content: clean(meta.retorqueStatus) },
      ],
    ],
  });

  let y = (doc.lastAutoTable?.finalY ?? 50) + 4;

  // KPI highlight strip (4 boxes)
  const kpiW = contentW / 4;
  const kpiH = 19;
  const kpis = [
    {
      label: 'TORQUE FINAL (100%)',
      value: clean(formatTorqueByUnit(result.finalTorque, meta.unit)),
      sub: clean(
        `${formatTorqueNum(result.finalTorque.ftLb)} ft-lb | ${formatTorqueNum(result.finalTorque.nM)} N-m`
      ),
      primary: true,
    },
    {
      label: 'RANGO REFERENCIAL',
      value: clean(
        `${formatTorqueNum(result.torqueRangeLow.ftLb)} - ${formatTorqueNum(result.torqueRangeHigh.ftLb)} ft-lb`
      ),
      sub: clean(`Factor K = ${result.effectiveK.toFixed(2)} | ${formatTorqueNum(result.finalTorque.kgfM, 1)} kgf-m`),
      primary: false,
    },
    {
      label: 'ESFUERZO EN PERNO',
      value: clean(`${formatTorqueNum(result.selectedBoltStressPsi)} psi`),
      sub: clean(`${result.selectedYieldPct.toFixed(1)}% Sy (Sy = ${formatTorqueNum(result.materialYieldPsi)} psi)`),
      primary: false,
    },
    {
      label: 'PERNERIA / LLAVE AF',
      value: clean(`${result.boltCount} x ${result.bolt.label}`),
      sub: clean(`Llave ${result.bolt.heavyHexNutAfLabel} (${result.bolt.heavyHexNutAfMm} mm)`),
      primary: false,
    },
  ];

  kpis.forEach((k, idx) => {
    const x = margin + idx * kpiW;
    if (k.primary) {
      doc.setFillColor(...NAVY);
      doc.rect(x, y, kpiW - 1.5, kpiH, 'F');
      doc.setTextColor(186, 230, 253);
    } else {
      doc.setFillColor(...BG_TINT);
      doc.setDrawColor(...BORDER_LIGHT);
      doc.rect(x, y, kpiW - (idx === 3 ? 0 : 1.5), kpiH, 'FD');
      doc.setTextColor(...SLATE_MUTED);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(k.label, x + 2.5, y + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(k.primary ? 11.5 : 9.8);
    doc.setTextColor(k.primary ? 255 : SLATE_DARK[0], k.primary ? 255 : SLATE_DARK[1], k.primary ? 255 : SLATE_DARK[2]);
    doc.text(k.value, x + 2.5, y + 11.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(k.primary ? 224 : SLATE_MUTED[0], k.primary ? 242 : SLATE_MUTED[1], k.primary ? 254 : SLATE_MUTED[2]);
    doc.text(k.sub, x + 2.5, y + 16);
  });

  y += kpiH + 4;

  // Two-column zone: left specs + PCC-1 calc, right diagram (if provided)
  const hasDiagram = Boolean(meta.diagramPngDataUrl);
  const leftW = hasDiagram ? 104 : contentW;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('1. ESPECIFICACION DE LA JUNTA Y TORNILLERIA', margin, y + 3);

  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: pageW - margin - leftW },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.1,
      cellPadding: 1.5,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
      textColor: SLATE_DARK,
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: BG_TINT, cellWidth: 38 },
      1: { cellWidth: leftW - 38 },
    },
    body: [
      ['Elemento / Clase', clean(`${result.assembly.name} (${result.assembly.ratingClass} - ${result.assembly.facing})`)],
      ['Norma / Ref. API 653', clean(`${result.assembly.standardRef} | ${result.assembly.api653Ref}`)],
      ['Tamano nominal / DN', clean(`${result.assembly.nominalSize} (${result.assembly.dnLabel})`)],
      [
        result.assembly.patternShape === 'rectangular' ? 'Geometria / BC' : 'OD Brida / Circ. Pernos',
        result.assembly.patternShape === 'rectangular'
          ? clean(`${result.assembly.rectWidthIn}" x ${result.assembly.rectHeightIn}" (perimetro rectangular)`)
          : clean(`OD ${result.assembly.flangeOdIn}" | BC ${result.assembly.boltCircleIn}"`),
      ],
      [
        'Perno / Rosca / Area As',
        clean(`${result.boltCount} x ${result.bolt.label} (${result.bolt.tpi} ${result.bolt.threadSeries}) - As = ${result.bolt.tensileAreaIn2} in2`),
      ],
      ['Llave hex. pesada', clean(`${result.bolt.heavyHexNutAfLabel} (${result.bolt.heavyHexNutAfMm} mm) | Agujero ${result.bolt.stdHoleLabel}`)],
      ['Long. esparrago rec.', clean(`${result.studLength.recommendedLabel} (~${result.studLength.recommendedMm} mm) - min. ${result.studLength.minRequiredIn}"`)],
      ['Material / Tuerca', clean(`${result.material.code} | ${result.material.matchingNut}`)],
      ['Empacadura', clean(`${result.gasket.name}`)],
      ['Lubricante / Factor K', clean(`${result.lubricant.name} | K = ${result.effectiveK.toFixed(2)}`)],
      ['Precarga por perno', clean(`${formatTorqueNum(result.preloadPerBoltLbf)} lbf (${formatTorqueNum(result.preloadPerBoltKn, 1)} kN)`)],
      ['Carga total de apriete', clean(`${formatTorqueNum(result.totalClampLoadLbf)} lbf (${formatTorqueNum(result.totalClampLoadKn, 1)} kN)`)],
      [
        'Esfuerzo empacadura',
        result.gasketAreaIn2 > 0
          ? clean(
              `${formatTorqueNum(result.resultingGasketStressPsi)} psi (${result.resultingGasketStressMpa.toFixed(1)} MPa) | Area ${result.gasketAreaIn2.toFixed(1)} in2`
            )
          : 'Sin empacadura (contacto metalico)',
      ],
      ['Criterio gobernante', clean(result.governingFactor)],
    ],
  });

  const leftEndY = doc.lastAutoTable?.finalY ?? y + 88;

  if (hasDiagram && meta.diagramPngDataUrl) {
    const diagX = margin + leftW + 4;
    const diagW = contentW - leftW - 4;
    const diagH = Math.min(diagW * (1200 / 1120), leftEndY - y);
    try {
      doc.setDrawColor(...BORDER_LIGHT);
      doc.setLineWidth(0.3);
      doc.rect(diagX, y, diagW, diagH);
      doc.addImage(meta.diagramPngDataUrl, 'PNG', diagX + 0.3, y + 0.3, diagW - 0.6, diagH - 0.6);
    } catch {
      // Ignore malformed image fallback
    }
  }

  y = leftEndY + 5;

  // Formula line
  doc.setFillColor(...BG_TINT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.rect(margin, y, contentW, 8.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(...NAVY);
  doc.text('Ecuacion aplicada (ASME PCC-1):', margin + 2.5, y + 3.6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_DARK);
  doc.text(
    clean(
      `T = K x D x F / 12 = ${result.effectiveK.toFixed(2)} x ${result.bolt.diameterIn} in x ${formatTorqueNum(result.preloadPerBoltLbf)} lbf / 12 = ${formatTorqueNum(result.finalTorque.ftLb, 1)} ft-lb (${formatTorqueNum(result.finalTorque.nM, 1)} N-m)`
    ),
    margin + 46,
    y + 3.6
  );
  doc.setFontSize(6.6);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(clean(`Longitud esparrago: ${result.studLength.formulaText}`), margin + 2.5, y + 7.1);

  y += 12;

  // 5-stage tightening table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('2. TABLA DE APRIETE POR RONDAS (ASME PCC-1-2022)', margin, y);

  autoTable(doc, {
    startY: y + 2,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: 1.7,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
      textColor: SLATE_DARK,
    },
    columnStyles: {
      0: { cellWidth: 40, fontStyle: 'bold' },
      1: { cellWidth: 14, halign: 'right' },
      2: { cellWidth: 34 },
      3: { cellWidth: 21, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 21, halign: 'right' },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 20, halign: 'center' },
      7: { halign: 'center' },
    },
    head: [['Etapa', '%', 'Patron', 'ft-lb', 'N-m', 'kgf-m', 'Hora', 'Firma / OK']],
    body: result.rounds.map((r) => [
      clean(r.label),
      `${r.pct}%`,
      clean(r.pattern),
      formatTorqueNum(r.torque.ftLb, r.torque.ftLb < 20 ? 1 : 0),
      formatTorqueNum(r.torque.nM, r.torque.nM < 20 ? 1 : 0),
      formatTorqueNum(r.torque.kgfM, 1),
      '',
      '[   ]',
    ]),
  });

  y = (doc.lastAutoTable?.finalY ?? y + 40) + 4;

  // Alerts section (if any)
  if (result.alerts.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...NAVY);
    doc.text('3. ALERTAS DE INGENIERIA Y SEGURIDAD', margin, y);

    autoTable(doc, {
      startY: y + 2,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 6.9,
        cellPadding: 1.5,
        lineColor: BORDER_LIGHT,
        lineWidth: 0.2,
        textColor: SLATE_DARK,
      },
      columnStyles: {
        0: { cellWidth: 20, fontStyle: 'bold', halign: 'center' },
        1: { cellWidth: 54, fontStyle: 'bold' },
      },
      body: result.alerts.slice(0, 5).map((a) => [
        {
          content: a.level === 'danger' ? 'CRITICO' : a.level === 'warning' ? 'ATENCION' : 'NOTA',
          styles: {
            textColor:
              a.level === 'danger'
                ? ([153, 27, 27] as [number, number, number])
                : a.level === 'warning'
                  ? ([146, 64, 14] as [number, number, number])
                  : SKY_ACCENT,
            fillColor:
              a.level === 'danger'
                ? ([254, 242, 242] as [number, number, number])
                : a.level === 'warning'
                  ? ([255, 251, 235] as [number, number, number])
                  : BG_TINT,
          },
        },
        clean(a.title),
        clean(a.detail),
      ]),
    });
    y = (doc.lastAutoTable?.finalY ?? y + 25) + 4;
  }

  // Notes box if space remains on page 1
  if (y < 236) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...NAVY);
    doc.text('Observaciones de campo:', margin, y + 2);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.rect(margin, y + 3.5, contentW, Math.min(20, 260 - y - 4));
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_DARK);
    const noteText = clean(meta.notes || result.assembly.notes);
    doc.text(doc.splitTextToSize(noteText, contentW - 4), margin + 2, y + 7.5);
  }

  // PAGE 2: Retorque Protocol, Alignment Tolerances & Sign-Off
  doc.addPage('letter', 'portrait');
  drawPageHeader(
    doc,
    'PROCEDIMIENTO DE RETORQUEO, TOLERANCIAS Y APROBACION',
    `${result.assembly.code} - ${result.gasket.shortName} - Tanque ${meta.tankId}`,
    `OT: ${meta.otCode || 'S/N'}`
  );

  let y2 = 31;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('4. INSTRUCCIONES POR ETAPA DE APRIETE Y RETORQUEO', margin, y2);

  autoTable(doc, {
    startY: y2 + 2,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontSize: 7.1 },
    styles: {
      font: 'helvetica',
      fontSize: 6.9,
      cellPadding: 1.7,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
      textColor: SLATE_DARK,
    },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold' },
      1: { cellWidth: 34 },
      2: { cellWidth: 62 },
    },
    head: [['Etapa', 'Patron', 'Accion operativa', 'Verificacion QA']],
    body: TIGHTENING_STAGES.map((s) => [clean(s.label), clean(s.pattern), clean(s.action), clean(s.verification)]),
  });

  y2 = (doc.lastAutoTable?.finalY ?? 100) + 5;

  // Retorque wait window box for the selected gasket
  doc.setFillColor(...BG_TINT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.rect(margin, y2, contentW, 18, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...NAVY);
  doc.text(clean(`VENTANA DE RETORQUEO PARA ${result.gasket.shortName.toUpperCase()}`), margin + 3, y2 + 4.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...SLATE_DARK);
  doc.text(doc.splitTextToSize(clean(result.gasket.retorqueWindow), contentW - 6), margin + 3, y2 + 9.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(153, 27, 27);
  doc.text(
    'REGLA CRITICA: PROHIBIDO retorquear bridas bajo presion con fuga activa (hidrocarburo o prueba hidrostatica). Despresurizar primero.',
    margin + 3,
    y2 + 15.2
  );

  y2 += 23;

  // Alignment tolerances
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('5. VERIFICACION DE ALINEACION Y CARAS (ASME PCC-1 APENDICE E)', margin, y2);

  autoTable(doc, {
    startY: y2 + 2,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontSize: 7.1 },
    styles: {
      font: 'helvetica',
      fontSize: 6.8,
      cellPadding: 1.6,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
      textColor: SLATE_DARK,
    },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold' },
      1: { cellWidth: 30 },
      2: { cellWidth: 46 },
      4: { cellWidth: 16, halign: 'center' },
    },
    head: [['Inspeccion', 'Referencia', 'Limite admisible', 'Accion en campo', 'OK / N/A']],
    body: PCC1_ALIGNMENT_TOLERANCES.map((t) => [
      clean(t.check),
      clean(t.reference),
      clean(t.limit),
      clean(t.fieldAction),
      '[   ]',
    ]),
  });

  y2 = (doc.lastAutoTable?.finalY ?? 175) + 5;

  // Field retorque 4-24h log block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('6. REGISTRO DE VERIFICACION DE RETORQUEO (4 - 24 H / POST-PRUEBA API 653 SEC. 12.3)', margin, y2);

  autoTable(doc, {
    startY: y2 + 2,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: 2,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
      textColor: SLATE_DARK,
    },
    headStyles: { fillColor: BG_TINT, textColor: SLATE_DARK, fontStyle: 'bold', fontSize: 6.9 },
    head: [['Control', 'Fecha / Hora', 'Torque verificado', 'Hubo giro tuerca?', 'Condicion de linea', 'Iniciales']],
    body: [
      ['Retorque 4 - 24 h (1 vuelta horaria)', '', clean(formatTorqueByUnit(result.finalTorque, meta.unit)), '[ ] Si   [ ] No', 'Despresurizada', ''],
      ['Inspeccion visual prueba hidrostatica', '', 'Solo inspeccion', 'Sin fuga: [ ] Si  [ ] No', 'Llenado prueba', ''],
      ['Retorque post-prueba (si requirio)', '', clean(formatTorqueByUnit(result.finalTorque, meta.unit)), '[ ] Si   [ ] No', 'Despresurizada', ''],
    ],
  });

  // Signature block at bottom of page 2
  const sigY = Math.max((doc.lastAutoTable?.finalY ?? 220) + 12, 232);
  const sigW = contentW / 3;
  const signers = [
    { role: 'TECNICO MECANICO EJECUTOR', name: meta.technician || '_______________________', org: INSTITUTIONAL_META.empresa },
    { role: 'INSPECTOR QA/QC / API 653', name: meta.inspector || INSTITUTIONAL_META.residente, org: INSTITUTIONAL_META.empresa },
    { role: 'SUPERVISION / CUSTODIO DE PLANTA', name: '_______________________', org: 'PDVSA - Planta Guatire' },
  ];

  signers.forEach((s, i) => {
    const sx = margin + i * sigW;
    doc.setDrawColor(...BORDER_LIGHT);
    doc.rect(sx, sigY, sigW - (i === 2 ? 0 : 2), 28);
    doc.setDrawColor(...SLATE_DARK);
    doc.setLineWidth(0.3);
    doc.line(sx + 6, sigY + 15, sx + sigW - 8, sigY + 15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...NAVY);
    doc.text(clean(s.role), sx + (sigW - 2) / 2, sigY + 19, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_DARK);
    doc.text(clean(s.name), sx + (sigW - 2) / 2, sigY + 22.8, { align: 'center' });
    doc.setTextColor(...SLATE_MUTED);
    doc.text(clean(s.org), sx + (sigW - 2) / 2, sigY + 26, { align: 'center' });
  });

  drawPageFooters(doc, meta);
  return doc;
}

export async function exportBoltingTorquePdf(
  result: TorqueCalculationResult,
  meta: BoltingPdfMetadata
): Promise<string> {
  const doc = buildBoltingTorquePdfDoc(result, meta);
  const safeTag = (meta.equipmentTag || result.assembly.code)
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const fileName = `Protocolo_Torque_${meta.tankId}_${safeTag}_${meta.dateYmd}.pdf`;
  doc.save(fileName);
  return fileName;
}
