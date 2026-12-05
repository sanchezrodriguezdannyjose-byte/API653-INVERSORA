import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  WorkOrder,
} from '../data/activitiesData';
import {
  COMPLEMENTARY_MAINTENANCE_TASKS,
  EFFICIENCY_PILLARS,
  ISO_9001_CLAUSES,
  ISO_9001_DOC_META,
  MASTER_ANNUAL_MATRIX_MM001,
  METROLOGY_REQUIREMENTS,
  MPD_NDT_PROGRAM_MM001,
  OPERATING_PROCEDURES_MM001,
  SYSTEM_COMPONENTS,
} from '../data/iso9001MaintenanceData';
import {
  EMPTY_ORDER_STATE,
  FieldStateMap,
  getOrderProgress,
  getOrderStatus,
} from '../types/fieldState';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import { OFFICIAL_LOGO_DATA_URL } from './officialLogoBase64';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

export interface Iso9001ExportInput {
  archetypes: ActivityArchetype[];
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function addIsoPageFooters(doc: jsPDF) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const maxLeftW = Math.max(60, pageWidth - marginX * 2 - 34);

  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 12.5, pageWidth - marginX, pageHeight - 12.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    const leftLines = doc.splitTextToSize(
      `${INSTITUTIONAL_META.empresa} · ${ISO_9001_DOC_META.code} · Planificadora Principal: ${INSTITUTIONAL_META.planificador}`,
      maxLeftW
    ) as string[];
    doc.text(leftLines[0] ?? '', marginX, pageHeight - 8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(184, 134, 11);
    doc.text(
      'Sistema diseñado por: Ingeniero Sánchez Danny',
      pageWidth / 2,
      pageHeight - 4.2,
      { align: 'center' }
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }
}

function buildSystemSummaryStats(input: Iso9001ExportInput) {
  const totalOt = input.workOrders.length;
  const totalHh = input.workOrders.reduce((sum, wo) => sum + wo.hh, 0);
  const archMap = new Map(input.archetypes.map((a) => [a.code, a]));

  let completedOt = 0;
  let inProgressOt = 0;
  let earnedHh = 0;

  for (const wo of input.workOrders) {
    const state = input.fieldStateMap[wo.otCode] ?? EMPTY_ORDER_STATE;
    const status = getOrderStatus(state);
    if (status === 'Completada') completedOt += 1;
    else if (status === 'En Ejecución') inProgressOt += 1;

    const arch = archMap.get(wo.archetypeCode);
    if (arch) {
      const prog = getOrderProgress(arch, state);
      const pct = prog.total > 0 ? prog.checked / prog.total : 0;
      earnedHh += wo.hh * pct;
    }
  }

  const prevCount = input.workOrders.filter((w) => w.modality === 'Preventivo').length;
  const predCount = input.workOrders.filter((w) => w.modality === 'Predictivo').length;
  const corrCount = input.workOrders.filter((w) => w.modality === 'Correctivo').length;

  return {
    totalOt,
    totalHh,
    completedOt,
    inProgressOt,
    earnedHh: Math.round(earnedHh),
    pctGlobal: totalHh > 0 ? Math.round((earnedHh / totalHh) * 100) : 0,
    prevCount,
    predCount,
    corrCount,
  };
}

export function generateIso9001MasterPdfBlob(input: Iso9001ExportInput): Blob {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const stats = buildSystemSummaryStats(input);

  // Header Block with dynamic wrapping leaving clean room on right for official logo
  const textMaxW = contentWidth - 34;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  const hdrEyebrow = doc.splitTextToSize(
    `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.rif} · SGM API 653`,
    textMaxW
  ) as string[];
  doc.setFontSize(11.5);
  const hdrTitle = doc.splitTextToSize(
    'DOCUMENTO MAESTRO DE MANTENIMIENTO INTEGRAL — NORMA ISO 9001:2026',
    textMaxW
  ) as string[];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const hdrSub = doc.splitTextToSize(
    `Códigos: ${ISO_9001_DOC_META.code} · ${ISO_9001_DOC_META.masterManualCode} · Planificadora Principal: ${INSTITUTIONAL_META.planificador} · Ing. Residente: ${INSTITUTIONAL_META.residente} · Inicio: ${input.programStartDate}`,
    textMaxW
  ) as string[];

  const bannerH = Math.max(
    22,
    5 + hdrEyebrow.length * 3.8 + hdrTitle.length * 5.0 + hdrSub.length * 3.6 + 3
  );
  doc.setFillColor(15, 23, 42);
  doc.rect(marginX, 11, contentWidth, bannerH, 'F');
  drawOfficialLogoInPdf(doc, marginX + contentWidth - 22.5, 14, 18.5, 12.5);

  let bannerY = 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(56, 189, 248);
  doc.text(hdrEyebrow, marginX + 4, bannerY);
  bannerY += hdrEyebrow.length * 3.8 + 1;

  doc.setFontSize(11.5);
  doc.setTextColor(255, 255, 255);
  doc.text(hdrTitle, marginX + 4, bannerY);
  bannerY += hdrTitle.length * 5.0;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(226, 232, 240);
  doc.text(hdrSub, marginX + 4, bannerY);

  let y = 11 + bannerH + 4.5;

  // Context & Summary Card
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  doc.setTextColor(51, 65, 85);
  const scopeLines = doc.splitTextToSize(
    `Norma Rectora: ${ISO_9001_DOC_META.standard} y API Std. 653 (Secciones 4, 6, 9 y 12). ${ISO_9001_DOC_META.transitionNote} Alcance: ${ISO_9001_DOC_META.scope}`,
    contentWidth
  ) as string[];
  doc.text(scopeLines, marginX, y);
  y += scopeLines.length * 3.8 + 2.5;

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2.0,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.4,
    },
    columnStyles: {
      0: { cellWidth: 42 },
      1: { cellWidth: 42 },
      2: { cellWidth: 52 },
      3: { cellWidth: contentWidth - 136 },
    },
    head: [
      [
        'Actividades Maestras / OT',
        'Distribución Programada',
        'Horas-Hombre y Avance',
        'Cobertura Complementaria y Normativa',
      ],
    ],
    body: [
      [
        `${input.archetypes.length} Actividades Maestras\n${stats.totalOt} Órdenes de Trabajo (${INSTITUTIONAL_META.tanques.length} tanques Guatire)`,
        `Preventivo: ${stats.prevCount} OT\nPredictivo: ${stats.predCount} OT\nCorrectivo: ${stats.corrCount} OT`,
        `Total: ${stats.totalHh.toLocaleString('es-VE')} HH\nGanadas: ${stats.earnedHh.toLocaleString('es-VE')} HH (${stats.pctGlobal}%)\nCompletadas: ${stats.completedOt}/${stats.totalOt} OT`,
        `${SYSTEM_COMPONENTS.length} Subsistemas / Componentes\n${COMPLEMENTARY_MAINTENANCE_TASKS.length} Programas Complementarios\nCapítulos 4–10 ISO 9001:2026 + API 653`,
      ],
    ],
  });

  y = (doc.lastAutoTable?.finalY ?? y + 25) + 6;
  if (y > pageHeight - 48) {
    doc.addPage();
    y = 14;
  }

  // Section 1: ISO 9001:2026 Clauses 4-10
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(3, 105, 161);
  const s1Title = doc.splitTextToSize(
    '1. MARCO NORMATIVO ISO 9001:2026 (CAPÍTULOS 4 AL 10) APLICADO AL MANTENIMIENTO API 653',
    contentWidth
  ) as string[];
  doc.text(s1Title, marginX, y);
  y += s1Title.length * 4.4 + 1;

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.1,
      cellPadding: 1.9,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.3,
    },
    columnStyles: {
      0: { cellWidth: 28, fontStyle: 'bold' },
      1: { cellWidth: 46 },
      2: { cellWidth: contentWidth - 122 },
      3: { cellWidth: 48 },
    },
    head: [
      [
        'Capítulo ISO 9001',
        'Enfoque 2026 y Requisitos Clave',
        'Aplicación Directa en Tanques y Equipos',
        'Evidencias / Formatos / KPIs',
      ],
    ],
    body: ISO_9001_CLAUSES.map((c) => [
      `${c.clause}\n${c.title}`,
      `${c.revision2026Highlight}\n\n${c.requirements.map((r) => `• ${r}`).join('\n')}`,
      `${c.objective}\n\nAplicación: ${c.maintenanceApplication}\n\nResponsable: ${c.responsibleRole}`,
      `${c.evidenceAndFormats.map((e) => `• ${e}`).join('\n')}\n\nKPIs:\n${c.kpis.map((k) => `- ${k}`).join('\n')}`,
    ]),
  });

  // Section 2: Component-by-Component Deep Breakdown
  doc.addPage();
  y = 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(3, 105, 161);
  const s2Title = doc.splitTextToSize(
    '2. DESGLOSE DETALLADO POR COMPONENTE DEL SISTEMA DE TANQUES Y EQUIPOS',
    contentWidth
  ) as string[];
  doc.text(s2Title, marginX, y);
  y += s2Title.length * 4.4 + 1;

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.0,
      cellPadding: 1.9,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [3, 105, 161],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
    },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: 'bold' },
      1: { cellWidth: contentWidth - 138 },
      2: { cellWidth: 56 },
      3: { cellWidth: 50 },
    },
    head: [
      [
        'Subsistema / Criticidad',
        'Subcomponentes y Modos de Falla',
        'Mantenimientos Programados + Complementarios',
        'Criterios QA/QC, Metrología y Repuestos',
      ],
    ],
    body: SYSTEM_COMPONENTS.map((comp) => [
      `${comp.code} · ${comp.name}\n(${comp.category})\nCriticidad: ${comp.criticality}\nISO: ${comp.isoClauses.join(', ')}\nNormas: ${comp.applicableStandards}`,
      `Subcomponentes:\n${comp.subcomponents.map((s) => `• ${s}`).join('\n')}\n\nModos de Falla:\n${comp.failureModes.map((f) => `- ${f}`).join('\n')}`,
      `OT Programadas: ${comp.scheduledOtCodes.join(', ')}\n\nMantenimientos Complementarios:\n${comp.complementaryMaintenances.map((m) => `• ${m}`).join('\n')}`,
      `Aceptación:\n${comp.inspectionAndAcceptance}\n\nMetrología:\n${comp.metrologyAndTools}\n\nMateriales/Repuestos:\n${comp.criticalSparesAndMaterials}`,
    ]),
  });

  // Section 3A: Scheduled Activities Inventory
  doc.addPage();
  y = 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(3, 105, 161);
  const s3Title = doc.splitTextToSize(
    '3. INVENTARIO INTEGRAL DE MANTENIMIENTOS PROGRAMADOS EN CAMPAÑA',
    contentWidth
  ) as string[];
  doc.text(s3Title, marginX, y);
  y += s3Title.length * 4.4 + 1;

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'striped',
    styles: {
      fontSize: 7.0,
      cellPadding: 1.7,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.1,
    },
    columnStyles: {
      0: { cellWidth: 16, fontStyle: 'bold' },
      1: { cellWidth: 15 },
      2: { cellWidth: contentWidth - 136 },
      3: { cellWidth: 20 },
      4: { cellWidth: 28 },
      5: { cellWidth: 57 },
    },
    head: [
      ['Código', 'EDT', 'Actividad Programada', 'Modalidad', 'Norma / Formato', 'Criterio QA/QC y HH Base'],
    ],
    body: input.archetypes.map((arch) => [
      arch.code,
      arch.edt,
      `${arch.name}\n(${arch.days} d · ${arch.turno})`,
      `${arch.modality}\n(${arch.priority})`,
      `${arch.norma}\n${arch.formatoNormativo}`,
      `${arch.criterioQaQc} (${arch.hh} HH/tanque)`,
    ]),
  });

  // Section 3B: Complementary Maintenances for Equipment Operation
  doc.addPage();
  y = 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(3, 105, 161);
  const s4Title = doc.splitTextToSize(
    '4. MANTENIMIENTOS COMPLEMENTARIOS PARA BUEN FUNCIONAMIENTO DE EQUIPOS',
    contentWidth
  ) as string[];
  doc.text(s4Title, marginX, y);
  y += s4Title.length * 4.4 + 1;

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.0,
      cellPadding: 1.9,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [4, 120, 87],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.1,
    },
    columnStyles: {
      0: { cellWidth: 16, fontStyle: 'bold' },
      1: { cellWidth: 28 },
      2: { cellWidth: 38 },
      3: { cellWidth: contentWidth - 130 },
      4: { cellWidth: 48 },
    },
    head: [
      ['Código', 'Componente / Frec.', 'Actividad Complementaria', 'Alcance y Procedimiento Técnico', 'Aceptación / ISO / Instrumentos'],
    ],
    body: COMPLEMENTARY_MAINTENANCE_TASKS.map((t) => [
      `${t.code}\n${t.modality}`,
      `${t.componentName}\nFrec.: ${t.frequency}\nISO: ${t.isoClause}`,
      `${t.title}\nNorma: ${t.norma}\nResp.: ${t.responsible}`,
      t.scopeAndProcedure,
      `Criterio: ${t.acceptanceCriteria}\n\nInstrumentos: ${t.requiredInstruments}`,
    ]),
  });

  // Section 5: Metrology & 7 Pillars of Efficient Maintenance
  doc.addPage();
  y = 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(3, 105, 161);
  const s5Title = doc.splitTextToSize(
    '5. ASEGURAMIENTO METROLÓGICO (CLÁUSULA 7.1.5) Y PILARES DE EFICIENCIA',
    contentWidth
  ) as string[];
  doc.text(s5Title, marginX, y);
  y += s5Title.length * 4.4 + 1;

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.0,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.1,
    },
    columnStyles: {
      0: { cellWidth: 44, fontStyle: 'bold' },
      1: { cellWidth: 42 },
      2: { cellWidth: 34 },
      3: { cellWidth: contentWidth - 120 },
    },
    head: [
      [
        'Instrumento / Equipo de Medición',
        'Actividad Controlada',
        'Frecuencia Calibración',
        'Norma y Tolerancia de Aceptación (ISO 7.1.5)',
      ],
    ],
    body: METROLOGY_REQUIREMENTS.map((m) => [
      m.instrument,
      m.controlledActivity,
      m.calibrationFrequency,
      `${m.referenceStandard}\n${m.acceptanceTolerance} (ISO ${m.isoClause})`,
    ]),
  });

  y = (doc.lastAutoTable?.finalY ?? y + 60) + 6;
  if (y > pageHeight - 48) {
    doc.addPage();
    y = 14;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(3, 105, 161);
  const s6Title = doc.splitTextToSize(
    '6. LOS 7 PILARES PARA UN MANTENIMIENTO EFICIENTE BAJO ISO 9001:2026',
    contentWidth
  ) as string[];
  doc.text(s6Title, marginX, y);
  y += s6Title.length * 4.3 + 1;

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.0,
      cellPadding: 1.9,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [180, 83, 9],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.1,
    },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold' },
      1: { cellWidth: contentWidth - 80 },
      2: { cellWidth: 42 },
    },
    head: [
      ['Pilar y Cláusula ISO', 'Prácticas Operativas de Ingeniería y Control', 'Impacto Esperado'],
    ],
    body: EFFICIENCY_PILLARS.map((p) => [
      `${p.number}: ${p.title}\n(${p.isoClause})`,
      `${p.summary}\n${p.practices.map((pr) => `• ${pr}`).join('\n')}`,
      p.impactMetrics,
    ]),
  });

  // Section 7: MM-MANT-API-001 Annual Matrix & Predictive NDT Program
  doc.addPage();
  y = 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(3, 105, 161);
  const s7Title = doc.splitTextToSize(
    `7. MATRIZ MAESTRA ANUAL M1–M12 (${ISO_9001_DOC_META.masterManualCode}) Y PROGRAMA PREDICTIVO END`,
    contentWidth
  ) as string[];
  doc.text(s7Title, marginX, y);
  y += s7Title.length * 4.4 + 1;

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 6.1,
      cellPadding: 1.3,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.2,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 12, fontStyle: 'bold' },
      1: { cellWidth: 25 },
      2: { cellWidth: contentWidth - 151 },
      3: { cellWidth: 9.5, halign: 'center' },
      4: { cellWidth: 9.5, halign: 'center' },
      5: { cellWidth: 9.5, halign: 'center' },
      6: { cellWidth: 9.5, halign: 'center' },
      7: { cellWidth: 9.5, halign: 'center' },
      8: { cellWidth: 9.5, halign: 'center' },
      9: { cellWidth: 9.5, halign: 'center' },
      10: { cellWidth: 9.5, halign: 'center' },
      11: { cellWidth: 9.5, halign: 'center' },
      12: { cellWidth: 9.5, halign: 'center' },
      13: { cellWidth: 9.5, halign: 'center' },
      14: { cellWidth: 9.5, halign: 'center' },
    },
    head: [
      ['Cód.', 'Sistema', 'Actividad', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12'],
    ],
    body: MASTER_ANNUAL_MATRIX_MM001.map((row) => [
      row.code,
      `${row.sistemaEquipo}\n(${row.disciplina})`,
      `${row.actividad}\nOT: ${row.linkedOtCodes.join(', ')}`,
      ...row.months,
    ]),
  });

  y = (doc.lastAutoTable?.finalY ?? y + 60) + 6;
  if (y > pageHeight - 48) {
    doc.addPage();
    y = 14;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(3, 105, 161);
  const s8Title = doc.splitTextToSize(
    '8. PROCEDIMIENTOS OPERATIVOS ESTÁNDAR (3.1–3.6) Y CRITERIOS DE ALARMA MPd / END',
    contentWidth
  ) as string[];
  doc.text(s8Title, marginX, y);
  y += s8Title.length * 4.3 + 1;

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 6.9,
      cellPadding: 1.7,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [3, 105, 161],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.0,
    },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold' },
      1: { cellWidth: 44 },
      2: { cellWidth: contentWidth - 98 },
      3: { cellWidth: 28 },
    },
    head: [['SOP / Programa', 'Procedimiento y Normativa', 'Pasos Clave', 'OT / Subsistemas']],
    body: OPERATING_PROCEDURES_MM001.map((s) => [
      `SOP ${s.sectionNum}\n${s.programCodes}`,
      `${s.title}\n${s.norma}`,
      s.steps.map((st) => `• ${st.stepTitle}: ${st.detail}`).join('\n'),
      `OT: ${s.linkedOtCodes.join(', ')}`,
    ]),
  });

  y = (doc.lastAutoTable?.finalY ?? y + 60) + 6;
  if (y > pageHeight - 44) {
    doc.addPage();
    y = 14;
  }

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.0,
      cellPadding: 1.7,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [180, 83, 9],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.0,
    },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold' },
      1: { cellWidth: 52 },
      2: { cellWidth: 32 },
      3: { cellWidth: contentWidth - 120 },
    },
    head: [['Técnica END / Cód.', 'Equipos e Instrumentación', 'Frecuencia', 'Criterio de Alarma / Rechazo']],
    body: MPD_NDT_PROGRAM_MM001.map((m) => [
      `${m.technique}\n(${m.mmCode})`,
      `${m.equipment}\nInst.: ${m.instrumentation}`,
      m.frequency,
      m.alarmCriteria,
    ]),
  });

  addIsoPageFooters(doc);
  return doc.output('blob');
}

export function generateIso9001MasterPrintHtml(input: Iso9001ExportInput): string {
  const stats = buildSystemSummaryStats(input);

  const clausesRows = ISO_9001_CLAUSES.map(
    (c) => `
      <tr>
        <td><strong>${escapeHtml(c.clause)}</strong><br/>${escapeHtml(c.title)}</td>
        <td><div class="tag">${escapeHtml(c.revision2026Highlight)}</div><ul>${c.requirements
          .map((r) => `<li>${escapeHtml(r)}</li>`)
          .join('')}</ul></td>
        <td>${escapeHtml(c.maintenanceApplication)}<br/><small><strong>Resp.:</strong> ${escapeHtml(c.responsibleRole)}</small></td>
        <td><ul>${c.evidenceAndFormats.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul></td>
      </tr>`
  ).join('');

  const compRows = SYSTEM_COMPONENTS.map(
    (comp) => `
      <tr>
        <td><strong>${escapeHtml(comp.code)} · ${escapeHtml(comp.name)}</strong><br/><small>${escapeHtml(comp.category)} · Criticidad: ${escapeHtml(comp.criticality)}</small><br/><small>${escapeHtml(comp.applicableStandards)}</small></td>
        <td><strong>Subcomponentes:</strong><ul>${comp.subcomponents
          .map((s) => `<li>${escapeHtml(s)}</li>`)
          .join('')}</ul><strong>Modos de falla:</strong><ul>${comp.failureModes
          .map((f) => `<li>${escapeHtml(f)}</li>`)
          .join('')}</ul></td>
        <td><strong>OT Programadas:</strong> ${escapeHtml(comp.scheduledOtCodes.join(', '))}<br/><strong>Complementarios:</strong><ul>${comp.complementaryMaintenances
          .map((m) => `<li>${escapeHtml(m)}</li>`)
          .join('')}</ul></td>
        <td><strong>Criterio QA/QC:</strong> ${escapeHtml(comp.inspectionAndAcceptance)}<br/><strong>Metrología:</strong> ${escapeHtml(comp.metrologyAndTools)}</td>
      </tr>`
  ).join('');

  const cmpRows = COMPLEMENTARY_MAINTENANCE_TASKS.map(
    (t) => `
      <tr>
        <td><strong>${escapeHtml(t.code)}</strong><br/><small>${escapeHtml(t.modality)}</small></td>
        <td>${escapeHtml(t.componentName)}<br/><small>${escapeHtml(t.frequency)} · ISO ${escapeHtml(t.isoClause)}</small></td>
        <td><strong>${escapeHtml(t.title)}</strong><br/><small>${escapeHtml(t.norma)}</small></td>
        <td>${escapeHtml(t.scopeAndProcedure)}</td>
        <td>${escapeHtml(t.acceptanceCriteria)}</td>
      </tr>`
  ).join('');

  const matrixRowsHtml = MASTER_ANNUAL_MATRIX_MM001.map(
    (row) => `
      <tr>
        <td><strong>${escapeHtml(row.code)}</strong><br/><small>${escapeHtml(row.disciplina)}</small></td>
        <td>${escapeHtml(row.sistemaEquipo)}</td>
        <td>${escapeHtml(row.actividad)}<br/><small>OT: ${escapeHtml(row.linkedOtCodes.join(', '))}</small></td>
        ${row.months.map((m) => `<td style="text-align:center;font-family:monospace;font-size:10px;">${escapeHtml(m)}</td>`).join('')}
      </tr>`
  ).join('');

  const mpdRowsHtml = MPD_NDT_PROGRAM_MM001.map(
    (m) => `
      <tr>
        <td><strong>${escapeHtml(m.technique)}</strong><br/><small>${escapeHtml(m.mmCode)}</small></td>
        <td>${escapeHtml(m.equipment)}<br/><small>${escapeHtml(m.instrumentation)}</small></td>
        <td>${escapeHtml(m.frequency)}</td>
        <td>${escapeHtml(m.alarmCriteria)}</td>
      </tr>`
  ).join('');

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Documento Maestro ISO 9001:2026 + MM-MANT-API-001 — SGM API 653</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 16px; font-size: 11px; line-height: 1.4; }
  h1 { font-size: 16px; margin: 4px 0; }
  h2 { font-size: 13px; color: #0369a1; border-bottom: 2px solid #0369a1; padding-bottom: 3px; margin: 16px 0 8px; page-break-after: avoid; }
  .banner { background: #0f172a; color: #fff; padding: 12px 14px; border-radius: 6px; margin-bottom: 10px; break-inside: avoid; display: flex; align-items: center; justify-content: space-between; gap: 14px; }
  .banner small { color: #38bdf8; font-weight: bold; display: block; }
  .banner img.logo { height: 40px; max-height: 40px; width: auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 5px; padding: 3px 5px; flex-shrink: 0; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; break-inside: avoid; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 5px; padding: 8px; background: #f8fafc; }
  .kpi strong { display: block; font-size: 13px; color: #0f172a; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; table-layout: fixed; }
  thead { display: table-header-group; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 6px; vertical-align: top; text-align: left; overflow-wrap: anywhere; word-break: break-word; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th { background: #0f172a; color: #fff; font-size: 10px; }
  ul { margin: 3px 0; padding-left: 15px; }
  li { margin-bottom: 2px; }
  .tag { background: #e0f2fe; color: #0c4a6e; padding: 3px 5px; border-radius: 3px; font-size: 10px; margin-bottom: 4px; }
  .credit { text-align: center; color: #b8860b; font-size: 10px; font-weight: bold; margin-top: 14px; border-top: 1px solid #e2e8f0; padding-top: 6px; }
  @media print { @page { size: letter portrait; margin: 12mm 14mm; } .no-print { display: none; } body { margin: 0; } }
</style>
</head>
<body>
  <div class="banner">
    <div>
      <small>${escapeHtml(INSTITUTIONAL_META.empresa)} · ${escapeHtml(INSTITUTIONAL_META.rif)} · ${escapeHtml(ISO_9001_DOC_META.code)} · ${escapeHtml(ISO_9001_DOC_META.masterManualCode)}</small>
      <h1>DOCUMENTO MAESTRO DE MANTENIMIENTO INTEGRAL — ISO 9001:2026 Y MP/MPd</h1>
      <div>${escapeHtml(ISO_9001_DOC_META.standard)} · Planificadora Principal: <strong>${escapeHtml(INSTITUTIONAL_META.planificador)}</strong> · Ing. Residente: <strong>${escapeHtml(INSTITUTIONAL_META.residente)}</strong></div>
    </div>
    <img src="${OFFICIAL_LOGO_DATA_URL}" alt="${escapeHtml(INSTITUTIONAL_META.empresa)}" class="logo" />
  </div>
  <p><strong>Alcance y Transición:</strong> ${escapeHtml(ISO_9001_DOC_META.transitionNote)} ${escapeHtml(ISO_9001_DOC_META.scope)}</p>

  <div class="kpis">
    <div class="kpi"><small>Órdenes Programadas</small><strong>${stats.totalOt} OT (${input.archetypes.length} maestras)</strong></div>
    <div class="kpi"><small>Horas-Hombre Campaña</small><strong>${stats.totalHh.toLocaleString('es-VE')} HH (${stats.pctGlobal}% avance)</strong></div>
    <div class="kpi"><small>Subsistemas / Componentes</small><strong>${SYSTEM_COMPONENTS.length} Subsistemas Integrales</strong></div>
    <div class="kpi"><small>Mantenimientos Complementarios</small><strong>${COMPLEMENTARY_MAINTENANCE_TASKS.length} Programas + ${MASTER_ANNUAL_MATRIX_MM001.length} Matriz M1–M12</strong></div>
  </div>

  <h2>1. Capítulos 4 al 10 — Norma ISO 9001:2026 Aplicada al Mantenimiento</h2>
  <table>
    <thead><tr><th>Capítulo</th><th>Requisitos y Novedades 2026</th><th>Aplicación en Planta</th><th>Evidencias y Formatos</th></tr></thead>
    <tbody>${clausesRows}</tbody>
  </table>

  <h2>2. Taxonomía de Activos y Desglose por Subsistema (Sistemas 100 / 200 / 300)</h2>
  <table>
    <thead><tr><th>Componente / Normativa</th><th>Subcomponentes y Modos de Falla</th><th>Programados + Complementarios</th><th>Criterios QA/QC y Metrología</th></tr></thead>
    <tbody>${compRows}</tbody>
  </table>

  <h2>3. Mantenimientos Complementarios para Buen Funcionamiento de Equipos</h2>
  <table>
    <thead><tr><th>Código</th><th>Componente / Frec.</th><th>Actividad</th><th>Procedimiento Técnico</th><th>Criterio de Aceptación</th></tr></thead>
    <tbody>${cmpRows}</tbody>
  </table>

  <h2>4. Matriz Maestra de Programación Anual M1–M12 (${escapeHtml(ISO_9001_DOC_META.masterManualCode)})</h2>
  <table>
    <thead><tr><th>Cód.</th><th>Sistema</th><th>Actividad / OT</th><th>M1</th><th>M2</th><th>M3</th><th>M4</th><th>M5</th><th>M6</th><th>M7</th><th>M8</th><th>M9</th><th>M10</th><th>M11</th><th>M12</th></tr></thead>
    <tbody>${matrixRowsHtml}</tbody>
  </table>

  <h2>5. Programa Predictivo (MPd) y Ensayos No Destructivos (END)</h2>
  <table>
    <thead><tr><th>Técnica END</th><th>Equipos e Instrumentación</th><th>Frecuencia</th><th>Criterio de Alarma / Rechazo</th></tr></thead>
    <tbody>${mpdRowsHtml}</tbody>
  </table>

  <div class="credit">Sistema diseñado por: Ingeniero Sánchez Danny</div>
</body>
</html>`;
}
