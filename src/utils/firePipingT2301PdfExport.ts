import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CATEGORY_LABELS,
  FIRE_PIPING_COMPONENTS,
  FIRE_PIPING_DOC_CODE,
  FIRE_PIPING_ISSUE_DATE,
  FIRE_PIPING_REVISION,
  FIRE_PIPING_SYSTEM_META,
  SEVERITY_META,
} from '../data/firePipingT2301Data';
import {
  BLUEPRINT_SHEETS,
  rasterizeBlueprintToPngDataUrl,
} from '../components/FirePiping2DBlueprints';
import {
  cleanControlledText,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';

export interface ExportFirePipingPdfOptions {
  snapshot3DDataUrl?: string | null;
}

export async function exportFirePipingT2301Pdf(
  opts: ExportFirePipingPdfOptions = {}
): Promise<void> {
  // Landscape Letter (279.4 × 215.9 mm) for full-width crisp blueprints
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
    compress: true,
  });

  const headerBaseOpts = {
    title: 'PLANOS 2D Y ESPECIFICACIONES — SISTEMA CONTRAINCENDIOS T-23-01',
    subtitle: `${FIRE_PIPING_SYSTEM_META.contractRef} · ${FIRE_PIPING_SYSTEM_META.specRef} · Planta Guatire`,
    documentCode: FIRE_PIPING_DOC_CODE,
    revision: FIRE_PIPING_REVISION,
    issueDateLabel: FIRE_PIPING_ISSUE_DATE,
    compact: true,
  };

  // Pre-compute shared header geometry for pagination stamp consistency
  const geom = drawControlledDocHeader(doc, headerBaseOpts);
  const { marginX, usableW, pageH } = geom;

  // =========================================================
  // PAGE 1 — FICHA TÉCNICA, RESUMEN EJECUTIVO Y CAPTURA 3D
  // =========================================================
  let y = geom.contentTopY + 1;

  y = drawControlledSectionHeading(
    doc,
    y,
    '1. FICHA TÉCNICA Y DATOS DE REFERENCIA DEL SISTEMA',
    marginX,
    usableW,
    { compact: true }
  );

  const infoRows = [
    ['Cliente / Instalación', FIRE_PIPING_SYSTEM_META.client, 'Contrato / Espec.', `${FIRE_PIPING_SYSTEM_META.contractRef} · ${FIRE_PIPING_SYSTEM_META.specRef}`],
    ['Equipo Asociado', `Tanque ${FIRE_PIPING_SYSTEM_META.tankCode} (${FIRE_PIPING_SYSTEM_META.tankProduct})`, 'Dimensiones Tanque', `Ø ${FIRE_PIPING_SYSTEM_META.tankDiameterM} m × H ${FIRE_PIPING_SYSTEM_META.tankHeightM} m (${FIRE_PIPING_SYSTEM_META.tankRoofType})`],
    ['Sistema Modelado', 'Múltiple de Alimentación y Red Contraincendios (2 Ramas Paralelas)', 'Marcas Identificadas', 'Gate Valve "HECHO EN VENEZUELA" · Swing Check "ANACO" · Tag "V-86"'],
    ['Fuente de Datos', 'Levantamiento fotográfico de campo (6 vistas de inspección)', 'Componentes Catalogados', `${FIRE_PIPING_COMPONENTS.length} ítems técnicos (Ver BOM en Pág. 6)`],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: usableW,
    theme: 'grid',
    styles: {
      fontSize: 7.4,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 38 },
      1: { cellWidth: usableW / 2 - 38 },
      2: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 38 },
      3: { cellWidth: usableW / 2 - 38 },
    },
    body: infoRows.map((r) => r.map(cleanControlledText)),
  });
  y = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 32;
  y += 4;

  // Split lower Page 1: Left = 3D snapshot (if captured) or summary box, Right = Norms & Index
  const colGap = 5;
  const leftW = usableW * 0.56;
  const rightW = usableW - leftW - colGap;
  const panelTopY = y;

  if (opts.snapshot3DDataUrl) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(15, 23, 42);
    doc.text('2. VISTA ISOMÉTRICA DEL MODELO 3D INTERACTIVO', marginX, panelTopY + 3.2);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(marginX, panelTopY + 4.4, marginX + leftW, panelTopY + 4.4);

    const imgBoxY = panelTopY + 6.2;
    const imgBoxH = 92;
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, imgBoxY, leftW, imgBoxH, 'FD');
    try {
      doc.addImage(opts.snapshot3DDataUrl, 'PNG', marginX + 1, imgBoxY + 1, leftW - 2, imgBoxH - 2, undefined, 'FAST');
    } catch {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.text('Vista 3D disponible en la aplicación interactiva.', marginX + 10, imgBoxY + 45);
    }
  } else {
    drawControlledCalloutBox(
      doc,
      panelTopY + 4,
      marginX,
      leftW,
      'ALCANCE DEL DOSSIER TÉCNICO:',
      'Este expediente compila las 4 láminas técnicas 2D (Elevación Frontal, Planta, Sección A-A de Talud y Diagrama Isométrico/P&ID), la Lista de Materiales (BOM) de los 17 subconjuntos identificados en campo y las acciones prioritarias de integridad y mantenimiento.',
      'slate'
    );
  }

  // Right panel: Norms + Sheet index
  const rx = marginX + leftW + colGap;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(15, 23, 42);
  doc.text('3. ÍNDICE DE LÁMINAS Y NORMAS APLICABLES', rx, panelTopY + 3.2);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(rx, panelTopY + 4.4, rx + rightW, panelTopY + 4.4);

  autoTable(doc, {
    startY: panelTopY + 6.2,
    margin: { left: rx, right: marginX },
    tableWidth: rightW,
    theme: 'grid',
    head: [['Lámina', 'Contenido Técnico']],
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 6.9 },
    styles: { fontSize: 6.8, cellPadding: 1.8, textColor: [30, 41, 59] },
    columnStyles: { 0: { cellWidth: 20, fontStyle: 'bold' } },
    body: [
      ...BLUEPRINT_SHEETS.map((s) => [cleanControlledText(s.code), cleanControlledText(s.title)]),
      ['BOM', 'Lista de Materiales, Marcas, Condiciones y Acciones'],
      ['FIRMAS', 'Matriz de Hallazgos Críticos y Cuadro de Aprobaciones'],
    ],
  });

  const rightAfterIdx =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? panelTopY + 46;

  autoTable(doc, {
    startY: rightAfterIdx + 3,
    margin: { left: rx, right: marginX },
    tableWidth: rightW,
    theme: 'grid',
    head: [['Normas y Especificaciones de Referencia']],
    headStyles: { fillColor: [185, 28, 28], textColor: 255, fontSize: 6.9 },
    styles: { fontSize: 6.4, cellPadding: 1.5, textColor: [30, 41, 59] },
    body: FIRE_PIPING_SYSTEM_META.applicableNorms.map((n) => [cleanControlledText(n)]),
  });

  // Bottom disclaimer bar on Page 1
  drawControlledCalloutBox(
    doc,
    pageH - 30,
    marginX,
    usableW,
    'ADVERTENCIA METROLÓGICA:',
    FIRE_PIPING_SYSTEM_META.measurementDisclaimer,
    'amber'
  );

  // =========================================================
  // PAGES 2–5 — 4 FULL-WIDTH 2D ENGINEERING BLUEPRINT SHEETS
  // =========================================================
  for (const sheet of BLUEPRINT_SHEETS) {
    doc.addPage('letter', 'landscape');
    const sg = drawControlledDocHeader(
      doc,
      {
        ...headerBaseOpts,
        subtitle: `${sheet.code} · ${sheet.title}`,
      },
      geom
    );

    const pngDataUrl = await rasterizeBlueprintToPngDataUrl(sheet.id, 2.2);
    const drawY = sg.contentTopY + 1;
    const availH = pageH - drawY - 12.5;
    const aspect = 1200 / 720;
    let drawW = usableW;
    let drawH = drawW / aspect;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * aspect;
    }
    const drawX = marginX + (usableW - drawW) / 2;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.rect(drawX, drawY, drawW, drawH);
    doc.addImage(pngDataUrl, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');
  }

  // =========================================================
  // PAGE 6 — LISTA COMPLETA DE MATERIALES Y COMPONENTES (BOM)
  // =========================================================
  doc.addPage('letter', 'landscape');
  const bg = drawControlledDocHeader(
    doc,
    {
      ...headerBaseOpts,
      subtitle: 'Lista de Materiales, Especificaciones Técnicas y Estado Observado (BOM)',
    },
    geom
  );
  let by = bg.contentTopY + 1;
  by = drawControlledSectionHeading(
    doc,
    by,
    '4. LISTA DE MATERIALES Y COMPONENTES (BILL OF MATERIALS — AS-BUILT PRELIMINAR)',
    marginX,
    usableW,
    { compact: true }
  );

  autoTable(doc, {
    startY: by,
    margin: { left: marginX, right: marginX, bottom: 13 },
    tableWidth: usableW,
    theme: 'grid',
    head: [[
      'Ítem',
      'Tag',
      'Cant.',
      'Descripción / Tipo',
      'Ø / Dim. Ref.',
      'Material / Marca',
      'Rating / Norma',
      'Prioridad',
    ]],
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: 255,
      fontSize: 6.8,
      halign: 'center',
    },
    styles: {
      fontSize: 6.4,
      cellPadding: 1.5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 23, fontStyle: 'bold' },
      2: { cellWidth: 10, halign: 'center' },
      3: { cellWidth: 62 },
      4: { cellWidth: 34 },
      5: { cellWidth: 52 },
      6: { cellWidth: 46 },
      7: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
    },
    body: FIRE_PIPING_COMPONENTS.map((c) => [
      String(c.callout),
      cleanControlledText(c.tag),
      String(c.quantity),
      cleanControlledText(`${c.name}\n[${CATEGORY_LABELS[c.category]}]`),
      cleanControlledText(c.nominalSizeRef),
      cleanControlledText(`${c.material} · ${c.brandOrStamp}`),
      cleanControlledText(`${c.ratingRef} · ${c.normRef}`),
      cleanControlledText(SEVERITY_META[c.severity].label),
    ]),
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7) {
        const val = String(data.cell.raw || '');
        if (val.includes('Alta')) {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fillColor = [254, 242, 242];
        } else if (val.includes('Media')) {
          data.cell.styles.textColor = [146, 64, 14];
          data.cell.styles.fillColor = [255, 251, 235];
        } else {
          data.cell.styles.textColor = [4, 120, 87];
          data.cell.styles.fillColor = [236, 253, 245];
        }
      }
    },
  });

  // =========================================================
  // PAGE 7 — HALLAZGOS CRÍTICOS Y CUADRO DE FIRMAS
  // =========================================================
  doc.addPage('letter', 'landscape');
  const hg = drawControlledDocHeader(
    doc,
    {
      ...headerBaseOpts,
      subtitle: 'Diagnóstico Visual, Plan de Acciones Recomendadas y Firmas de Revisión',
    },
    geom
  );
  let hy = hg.contentTopY + 1;
  hy = drawControlledSectionHeading(
    doc,
    hy,
    '5. HALLAZGOS PRIORITARIOS Y PLAN DE ACCIONES DE MANTENIMIENTO',
    marginX,
    usableW,
    { compact: true }
  );

  const highPriority = FIRE_PIPING_COMPONENTS.filter((c) => c.severity === 'alta');
  autoTable(doc, {
    startY: hy,
    margin: { left: marginX, right: marginX, bottom: 52 },
    tableWidth: usableW,
    theme: 'grid',
    head: [['Tag', 'Subsistema', 'Condición Observada en Fotos de Campo', 'Acción Recomendada / Norma']],
    headStyles: { fillColor: [185, 28, 28], textColor: 255, fontSize: 7.0 },
    styles: { fontSize: 6.9, cellPadding: 2.0, textColor: [30, 41, 59], valign: 'top' },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold' },
      1: { cellWidth: 46, fontStyle: 'bold' },
      2: { cellWidth: 94 },
      3: { cellWidth: usableW - 166 },
    },
    body: highPriority.map((c) => [
      cleanControlledText(c.tag),
      cleanControlledText(c.name),
      cleanControlledText(c.observedCondition),
      cleanControlledText(c.recommendedAction),
    ]),
  });

  const sigY = Math.min(
    pageH - 46,
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? hy + 72) + 8
  );

  drawControlledSignatureStrip(
    doc,
    sigY,
    marginX,
    usableW,
    [
      {
        label: 'ELABORADO POR',
        name: 'Ing. Danny Sánchez',
        role: 'Ingeniero Residente',
        organization: FIRE_PIPING_SYSTEM_META.company,
      },
      {
        label: 'REVISADO QA/QC',
        name: 'Inspector NDT / QA-QC',
        role: 'Integridad Mecánica API 653',
        organization: FIRE_PIPING_SYSTEM_META.company,
      },
      {
        label: 'VERIFICACIÓN EN CAMPO',
        name: 'Planificación / SIHO-A',
        role: 'Control de Alcance',
        organization: FIRE_PIPING_SYSTEM_META.company,
      },
      {
        label: 'CONFORMIDAD CLIENTE',
        name: 'Representante PDVSA',
        role: 'Planta Guatire · T-23-01',
        organization: 'PDVSA — Gerencia Técnica',
      },
    ],
    { boxH: 31 }
  );

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: FIRE_PIPING_DOC_CODE,
    revision: FIRE_PIPING_REVISION,
    dateLabel: FIRE_PIPING_ISSUE_DATE,
    extraNote: 'Tanque T-23-01 · Sistema Contraincendios',
  });

  doc.save(`${FIRE_PIPING_DOC_CODE}_Rev${FIRE_PIPING_REVISION}_Planos_T23-01.pdf`);
}
