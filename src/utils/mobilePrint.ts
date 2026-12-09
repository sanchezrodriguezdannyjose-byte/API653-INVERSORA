import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  Modality,
  PHASE_GROUPS,
  PhaseId,
  TANK_INFO,
  TankId,
  WorkOrder,
  buildLevelsForArchetype,
  getTankWindowsForStart,
} from '../data/activitiesData';
import {
  EMPTY_ORDER_STATE,
  FieldStateMap,
  OrderFieldState,
  OrderStatus,
  SignatureRole,
  evaluateOrderExpiry48h,
  evaluateOrderHhDeviation,
  getOrderProgress,
  getOrderStatus,
  resolveOrderAssignee,
} from '../types/fieldState';
import {
  RealHhOverrideMap,
  buildSpecialtyHhComparison,
} from '../types/personnel';
import { resolveMm001Binding } from '../data/mmMantApi001Catalog';
import { getGtecChaptersForArchetype } from '../data/gtecCorrectiveIntegration';
import {
  TankApi653EvaluationRecord,
  buildApi653ReportTableRows,
  resolveApi653LinkForArchetype,
} from './api653SystemIntegration';
import { drawOfficialLogoInPdf, getOfficialLogoDataUrl } from './officialLogoAsset';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

export function isMobileOrEmbeddedDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
  const coarseNarrow =
    Boolean(window.matchMedia?.('(pointer: coarse)').matches) && window.innerWidth < 1024;
  let isEmbedded = false;
  try {
    isEmbedded = window.self !== window.top;
  } catch {
    isEmbedded = true;
  }
  return uaMobile || coarseNarrow || isEmbedded;
}

export function tryNativeWindowPrint(onBlockedOrUnavailable: () => void): void {
  if (typeof window === 'undefined' || typeof window.print !== 'function') {
    onBlockedOrUnavailable();
    return;
  }

  let didPrintFire = false;
  const onBeforePrint = () => {
    didPrintFire = true;
  };

  window.addEventListener('beforeprint', onBeforePrint, { once: true });

  try {
    window.print();
  } catch {
    window.removeEventListener('beforeprint', onBeforePrint);
    onBlockedOrUnavailable();
    return;
  }

  window.setTimeout(() => {
    window.removeEventListener('beforeprint', onBeforePrint);
    if (!didPrintFire) {
      onBlockedOrUnavailable();
    }
  }, 280);
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function addPageFooters(doc: jsPDF, docLabel: string, marginX = 12) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxLeftW = Math.max(60, pageWidth - marginX * 2 - 34);
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 12.5, pageWidth - marginX, pageHeight - 12.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    const footerLines = doc.splitTextToSize(
      `${INSTITUTIONAL_META.empresa} · ${INSTITUTIONAL_META.sistema} · ${docLabel}`,
      maxLeftW
    ) as string[];
    doc.text(footerLines[0] ?? '', marginX, pageHeight - 8);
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
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }
}

export interface WorkOrderPdfInput {
  archetype: ActivityArchetype;
  workOrder: WorkOrder;
  orderState: OrderFieldState;
  tankApi653Record?: TankApi653EvaluationRecord;
}

const SIGNATORY_LIST: { role: SignatureRole; title: string; subtitle: string }[] = [
  {
    role: 'residente',
    title: `Nivel I · Ing. Residente (${INSTITUTIONAL_META.residente})`,
    subtitle: 'Dirección Técnica y Aprobación API 653',
  },
  {
    role: 'siaho',
    title: 'Nivel II · Supervisor SIAHO',
    subtitle: 'Control Atmosférico y Permisología',
  },
  {
    role: 'qaqc',
    title: 'Nivel III · Inspector QA/QC',
    subtitle: 'Certificación API 653 / NDT II-III',
  },
  {
    role: 'frente',
    title: 'Nivel IV · Supervisor de Frente',
    subtitle: 'Ejecución en Campo y Conteo FME',
  },
];

export function generateWorkOrderPdfBlob({
  archetype,
  workOrder,
  orderState,
  tankApi653Record,
}: WorkOrderPdfInput): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' }) as JsPdfWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const status = getOrderStatus(orderState);
  const progress = getOrderProgress(archetype, orderState);
  const levels = buildLevelsForArchetype(archetype);
  const api653Link = resolveApi653LinkForArchetype(archetype);
  const mmBinding = resolveMm001Binding(archetype.code, {
    phaseId: archetype.phaseId,
    modality: archetype.modality,
    name: archetype.name,
    mmSystemGroup: archetype.mmSystemGroup,
    mmProgramCodes: archetype.mmProgramCodes,
    mmFrequencyCode: archetype.mmFrequencyCode,
  });

  const assignee = resolveOrderAssignee(workOrder, orderState);
  const executedHhDisplay =
    typeof orderState.executedHh === 'number' && Number.isFinite(orderState.executedHh)
      ? `${orderState.executedHh} HH`
      : status === 'Completada'
        ? `${workOrder.hh} HH`
        : 'Pendiente';
  const issuedStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  // Cajetín Normativo de Orden de Trabajo (ISO 9001 / COVENIN 3049-93 / API 653 / MM-001)
  const boxTop = 10;
  const boxH = 22;
  const logoColW = 26;
  const ctrlColW = 50;
  const titleColW = contentWidth - logoColW - ctrlColW;

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.45);
  doc.rect(marginX, boxTop, contentWidth, boxH);
  doc.setLineWidth(0.25);
  doc.line(marginX + logoColW, boxTop, marginX + logoColW, boxTop + boxH);
  doc.line(
    marginX + logoColW + titleColW,
    boxTop,
    marginX + logoColW + titleColW,
    boxTop + boxH
  );

  // Columna Izquierda: Logo Oficial de la Empresa (compacto, nítido y proporcional)
  drawOfficialLogoInPdf(doc, marginX + (logoColW - 18.5) / 2, boxTop + 4.75, 18.5, 12.5);

  // Columna Central: Título y Alcance Controlado OT
  const titleX = marginX + logoColW + 3;
  const titleMaxW = titleColW - 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(3, 105, 161);
  doc.text(
    `ORDEN DE TRABAJO DE MANTENIMIENTO (OT) · ${INSTITUTIONAL_META.empresa.toUpperCase()}`,
    titleX,
    boxTop + 4.4,
    { maxWidth: titleMaxW }
  );
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(
    `${workOrder.otCode} — EDT ${archetype.edt}: ${archetype.name}`,
    titleMaxW
  ) as string[];
  doc.text(titleLines.slice(0, 2), titleX, boxTop + 9.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `RIF: ${INSTITUTIONAL_META.rif} · Norma: ${workOrder.norma} · ${archetype.formatoDescripcion}`,
    titleX,
    boxTop + 19.6,
    { maxWidth: titleMaxW }
  );

  // Columna Derecha: Control Documental ISO 9001 Cl. 7.5
  const ctrlX = marginX + logoColW + titleColW + 2.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 23, 42);
  doc.text(`Código: ${workOrder.otCode}`, ctrlX, boxTop + 4.4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(`Formato: ${archetype.formatoNormativo}`, ctrlX, boxTop + 8.3);
  doc.text(`Rev.: REV-01 · ${INSTITUTIONAL_META.selloCodigo}`, ctrlX, boxTop + 12.1);
  doc.text(`Emisión: ${issuedStamp}`, ctrlX, boxTop + 15.9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(
    status === 'Completada' ? 5 : status === 'En Ejecución' ? 3 : 71,
    status === 'Completada' ? 120 : status === 'En Ejecución' ? 105 : 85,
    status === 'Completada' ? 85 : status === 'En Ejecución' ? 161 : 105
  );
  doc.text(
    `Estado: ${status} (${progress.checked}/${progress.total})`,
    ctrlX,
    boxTop + 19.7
  );

  let y = boxTop + boxH + 4;

  // Bloque 1: Identificación del Activo, Programación y Responsables
  const thirdColW = Math.floor((contentWidth / 3) * 10) / 10;
  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.7,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: thirdColW },
      1: { cellWidth: thirdColW },
      2: { cellWidth: contentWidth - thirdColW * 2 },
    },
    body: [
      [
        `Activo / Tanque: ${workOrder.tank} (${TANK_INFO[workOrder.tank].label})`,
        `Fase / EDT: ${workOrder.phaseLabel}`,
        `Norma Rectora: ${workOrder.norma}`,
      ],
      [
        `Modalidad / Prioridad: ${workOrder.modality} · ${workOrder.priority}`,
        `Ventana: ${
          workOrder.startDate === workOrder.endDate
            ? workOrder.startDate
            : `${workOrder.startDate} a ${workOrder.endDate}`
        } (${workOrder.days}d)`,
        `HH Plan / Ejec.: ${workOrder.hh} HH / ${executedHhDisplay} (${workOrder.headcount} pers. · ${workOrder.turno})`,
      ],
      [
        `Permiso SIAHO: ${workOrder.permisoSiaho} (${workOrder.permitType})`,
        `Emisor / Ing. Residente: ${INSTITUTIONAL_META.residente}`,
        `Responsable / Cuadrilla: ${assignee.userName} (${workOrder.cuadrilla})`,
      ],
      [
        `MM-001: ${mmBinding.mmProgramCodes.join(' / ')} (${mmBinding.mmFrequencyCode})`,
        `Sistema Taxonómico: ${mmBinding.mmSystemLabel}`,
        `Procedimiento SOP: ${mmBinding.mmSopSection} · Prec.: ${archetype.predecessors}`,
      ],
    ],
  });

  y = (doc.lastAutoTable?.finalY ?? y + 24) + 5;

  // Section A: Procedure Levels
  const procRows: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] = [];
  levels.forEach((lvl, lIdx) => {
    procRows.push([
      {
        content: `${lvl.levelNum} — ${lvl.levelTitle} (${lvl.scopeNote})`,
        colSpan: 2,
        styles: { fillColor: [241, 245, 249], fontStyle: 'bold', textColor: [3, 105, 161] },
      },
    ]);
    lvl.steps.forEach((stepText, sIdx) => {
      const checked = Boolean(orderState.checkedSteps[`${lIdx}-${sIdx}`]);
      procRows.push([
        checked ? '[X]' : '[  ]',
        `${sIdx + 1}. ${stepText}`,
      ]);
    });
    procRows.push([
      {
        content: `EPP Obligatorio del Nivel: ${lvl.epp}`,
        colSpan: 2,
        styles: { fillColor: [248, 250, 252], textColor: [71, 85, 105], fontSize: 7.5 },
      },
    ]);
  });

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    head: [['Est.', 'Sección A · Procedimiento Operativo Normativo (Niveles I–V)']],
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: contentWidth - 11 },
    },
    body: procRows,
  });

  y = (doc.lastAutoTable?.finalY ?? y + 40) + 5;
  if (y > pageHeight - 48) {
    doc.addPage();
    y = 16;
  }

  // Section B: Resources & SIAHO
  const sectionBRows: [string, string][] = [
    ['Equipos Mayores', archetype.equipos],
    ['Herramientas Especiales', archetype.herramientas],
    ['Instrumentos de Control', archetype.instrumentos],
    ['Materiales y Consumibles', archetype.materiales],
    ['Límites Atmosféricos SIAHO', `${archetype.limitesSiaho} (Permiso: ${workOrder.permisoSiaho})`],
    ['Regla SIAHO MM-MANT-API-001', mmBinding.siahoMmRule],
    ['Umbrales Técnicos MM-001', mmBinding.mpdThresholds.join(' | ')],
    ['EPP Especializado', archetype.eppEspecializado],
    ['Criterio QA/QC', archetype.criterioQaQc],
    ['Observaciones / Bitácora', orderState.notes.trim() || 'Sin observaciones registradas en bitácora.'],
  ];
  const gtecChapters = getGtecChaptersForArchetype(archetype.code);
  if (gtecChapters.length > 0) {
    sectionBRows.push([
      'Partidas GTEC-IM-ET-2023-009',
      gtecChapters.map((c) => `Cap. ${c.chapter.codigo} (${c.profile.tituloCorto})`).join(' · '),
    ]);
    sectionBRows.push([
      'Criterios PIE / QC GTEC',
      gtecChapters[0].profile.criteriosQcPie.join(' · '),
    ]);
  }
  if (orderState.api653ClosureOverride) {
    const ov = orderState.api653ClosureOverride;
    const modeLabel =
      ov.mode === 'reparacion_previa' ? 'Reparación Previa' : 'Justificación Técnica';
    sectionBRows.push([
      'Excepción Cierre API 653',
      `${modeLabel}: ${ov.justification}${ov.repairRefOtOrCert ? ` · Ref.: ${ov.repairRefOtOrCert}` : ''} · Autorizado por: ${ov.approvedBy} · Reg.: ${ov.recordedAt}`,
    ]);
  }

  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    head: [['Sección B · Recursos Certificados, Límites SIAHO y EPP Especializado', 'Especificación']],
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 52, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: contentWidth - 52 },
    },
    body: sectionBRows,
  });

  y = (doc.lastAutoTable?.finalY ?? y + 30) + 5;
  if (y > pageHeight - 48) {
    doc.addPage();
    y = 16;
  }

  // Section C: Formal Normative Signatures & Release Block (ISO 9001 / COVENIN 3049-93 / API 653)
  autoTable(doc, {
    startY: y,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    head: [
      [
        'Sección C · Nivel y Rol',
        'Responsable / Alcance de Control',
        'Fecha / Verificación',
        'Firma y Sello',
      ],
    ],
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.2 },
    styles: {
      fontSize: 7.7,
      cellPadding: 2.3,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold' },
      1: { cellWidth: contentWidth - 116 },
      2: { cellWidth: 36, fontStyle: 'normal' },
      3: { cellWidth: 32, halign: 'center', fontStyle: 'bold' },
    },
    body: SIGNATORY_LIST.map((sig) => {
      const signed = Boolean(orderState.signatures[sig.role]);
      const meta = orderState.signatureDetails?.[sig.role];
      const signerText = meta?.signerName
        ? `${meta.signerName} — ${sig.subtitle}`
        : sig.subtitle;
      const stampText = signed
        ? `${(meta?.signedAt ?? issuedStamp).slice(0, 16).replace('T', ' ')}\n${meta?.verificationCode ?? INSTITUTIONAL_META.selloCodigo}`
        : 'Fecha: ____/____/20__\nC.I.: _______________';
      return [
        sig.title,
        signerText,
        stampText,
        signed ? 'FIRMADO' : '_________________\nPENDIENTE',
      ];
    }),
  });

  if (api653Link.isApplicable) {
    y = (doc.lastAutoTable?.finalY ?? y + 30) + 5;
    if (y > pageHeight - 48) {
      doc.addPage();
      y = 16;
    }
    const apiRows = tankApi653Record
      ? buildApi653ReportTableRows(tankApi653Record, api653Link)
      : [
          ['Alcance Normativo API 653', `${api653Link.normativeClause} (${api653Link.stepLabels.join(', ') || 'Secc. 4/6/9'})`],
          ['Requisito de Integridad', api653Link.scopeNote],
          [
            'Estado de Evaluación t_min',
            `Evaluación estructural de ${workOrder.tank} pendiente de carga en Calculadora API 653 antes de liberación Nivel IV.`,
          ],
        ];
    autoTable(doc, {
      startY: y,
      margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
      theme: 'grid',
      head: [
        [
          `Anexo Técnico · Evaluación API 653 (${workOrder.tank})`,
          `Normativa: ${api653Link.normativeClause}`,
        ],
      ],
      headStyles: { fillColor: [3, 105, 161], textColor: [255, 255, 255], fontSize: 8.5 },
      styles: {
        fontSize: 7.8,
        cellPadding: 2.1,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        overflow: 'linebreak',
      },
      columnStyles: {
        0: { cellWidth: 52, fontStyle: 'bold', fillColor: [248, 250, 252] },
        1: { cellWidth: contentWidth - 52 },
      },
      body: apiRows,
    });
  }

  addPageFooters(doc, `${workOrder.otCode} · Sello ${INSTITUTIONAL_META.selloCodigo}`, marginX);
  return doc.output('blob');
}

export function generateWorkOrderPrintHtml({
  archetype,
  workOrder,
  orderState,
  tankApi653Record,
}: WorkOrderPdfInput): string {
  const status = getOrderStatus(orderState);
  const progress = getOrderProgress(archetype, orderState);
  const levels = buildLevelsForArchetype(archetype);
  const api653Link = resolveApi653LinkForArchetype(archetype);
  const api653RowsHtml = api653Link.isApplicable
    ? (tankApi653Record
        ? buildApi653ReportTableRows(tankApi653Record, api653Link)
        : [
            ['Alcance Normativo API 653', `${api653Link.normativeClause} (${api653Link.stepLabels.join(', ') || 'Secc. 4/6/9'})`],
            ['Requisito de Integridad', api653Link.scopeNote],
            [
              'Estado de Evaluación t_min',
              `Evaluación estructural de ${workOrder.tank} pendiente de carga en Calculadora API 653 antes de liberación Nivel IV.`,
            ],
          ]
      )
        .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
        .join('')
    : '';
  const api653AnnexHtml = api653Link.isApplicable
    ? `
    <div class="section-hdr">Anexo Técnico · Evaluación API 653 del Tanque (${escapeHtml(workOrder.tank)}) — ${escapeHtml(api653Link.normativeClause)}</div>
    <table>
      ${api653RowsHtml}
    </table>`
    : '';
  const mmBinding = resolveMm001Binding(archetype.code, {
    phaseId: archetype.phaseId,
    modality: archetype.modality,
    name: archetype.name,
    mmSystemGroup: archetype.mmSystemGroup,
    mmProgramCodes: archetype.mmProgramCodes,
    mmFrequencyCode: archetype.mmFrequencyCode,
  });
  const gtecChapters = getGtecChaptersForArchetype(archetype.code);
  const gtecPrintRowsHtml =
    gtecChapters.length > 0
      ? `<tr><th>Partidas GTEC-IM-ET-2023-009</th><td>${escapeHtml(
          gtecChapters.map((c) => `Cap. ${c.chapter.codigo} (${c.profile.tituloCorto})`).join(' · ')
        )}</td></tr><tr><th>Criterios PIE / QC GTEC</th><td>${escapeHtml(
          gtecChapters[0].profile.criteriosQcPie.join(' · ')
        )}</td></tr>`
      : '';

  const levelsHtml = levels
    .map(
      (lvl, lIdx) => `
      <div class="level-block">
        <div class="level-header">
          <div class="level-num">${escapeHtml(lvl.levelNum)}</div>
          <div class="level-title">${escapeHtml(lvl.levelTitle)}</div>
          <div class="level-note">${escapeHtml(lvl.scopeNote)}</div>
        </div>
        <ul class="step-list">
          ${lvl.steps
            .map((step, sIdx) => {
              const checked = Boolean(orderState.checkedSteps[`${lIdx}-${sIdx}`]);
              return `<li class="${checked ? 'checked' : ''}">
                <span class="box">${checked ? '☑' : '☐'}</span>
                <span><strong>${sIdx + 1}.</strong> ${escapeHtml(step)}</span>
              </li>`;
            })
            .join('')}
        </ul>
        <div class="epp-box"><strong>EPP Obligatorio del Nivel:</strong> ${escapeHtml(lvl.epp)}</div>
      </div>`
    )
    .join('');

  const assignee = resolveOrderAssignee(workOrder, orderState);
  const executedHhLabel =
    typeof orderState.executedHh === 'number' && Number.isFinite(orderState.executedHh)
      ? `${orderState.executedHh} HH`
      : status === 'Completada'
        ? `${workOrder.hh} HH`
        : 'Pendiente';
  const issuedStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const signaturesHtml = SIGNATORY_LIST.map((sig) => {
    const signed = orderState.signatures[sig.role];
    const meta = orderState.signatureDetails?.[sig.role];
    return `<div class="sig-card ${signed ? 'signed' : ''}">
      <div class="sig-title">${escapeHtml(sig.title)}</div>
      <div class="sig-sub">${escapeHtml(meta?.signerName ? `${meta.signerName} · ${sig.subtitle}` : sig.subtitle)}</div>
      <div class="sig-line">${
        signed
          ? `FIRMADO ✓ · ${escapeHtml((meta?.signedAt ?? issuedStamp).slice(0, 16).replace('T', ' '))} · ${escapeHtml(meta?.verificationCode ?? INSTITUTIONAL_META.selloCodigo)}`
          : 'Firma: ______________________ · Fecha: ____/____/____'
      }</div>
      <div class="sig-status">${signed ? 'VALIDADO Y LIBERADO' : 'PENDIENTE DE FIRMA'}</div>
    </div>`;
  }).join('');

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Orden de Trabajo ${escapeHtml(workOrder.otCode)} — SGM API 653</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; color: #0f172a; background: #f8fafc; font-size: 12px; line-height: 1.45; }
  .toolbar { position: sticky; top: 0; z-index: 20; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; background: #0f172a; color: #fff; padding: 12px 16px; }
  .toolbar-title { font-size: 12px; font-weight: 700; }
  .toolbar-sub { font-size: 11px; color: #cbd5e1; }
  .btn-print { background: #0284c7; color: #fff; border: 0; border-radius: 6px; padding: 9px 16px; font-size: 12px; font-weight: 700; cursor: pointer; }
  .sheet { max-width: 900px; margin: 16px auto; background: #fff; border: 1px solid #cbd5e1; padding: 20px; }
  .ot-cajetin { display: grid; grid-template-columns: 108px 1fr 195px; border: 2px solid #0f172a; margin-bottom: 12px; background: #fff; }
  .ot-cajetin-logo { display: flex; align-items: center; justify-content: center; padding: 6px; border-right: 1px solid #0f172a; background: #fff; }
  .ot-cajetin-logo img { height: 40px; max-height: 40px; width: auto; object-fit: contain; display: block; }
  .ot-cajetin-main { padding: 8px 12px; border-right: 1px solid #0f172a; min-width: 0; }
  .ot-cajetin-ctrl { padding: 7px 10px; background: #f8fafc; font-size: 10px; line-height: 1.45; }
  .eyebrow { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: #0369a1; }
  h1 { margin: 3px 0; font-size: 15px; line-height: 1.25; color: #0f172a; }
  .subtitle { font-size: 10.5px; color: #475569; margin: 0; }
  .meta-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1px; background: #cbd5e1; border: 1px solid #cbd5e1; margin-bottom: 14px; }
  .meta-cell { background: #fff; padding: 7px 10px; }
  .meta-k { font-size: 9px; font-weight: 700; text-transform: uppercase; color: #64748b; }
  .meta-v { font-size: 11px; font-weight: 600; margin-top: 2px; }
  .section-hdr { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 7px 10px; font-size: 11px; font-weight: 700; text-transform: uppercase; margin: 14px 0 8px; }
  .level-block { border: 1px solid #cbd5e1; padding: 10px 12px; margin-bottom: 10px; break-inside: avoid; }
  .level-num { font-size: 10px; font-weight: 700; color: #0369a1; text-transform: uppercase; }
  .level-title { font-size: 13px; font-weight: 700; margin-top: 2px; }
  .level-note { font-size: 11px; color: #475569; margin-bottom: 8px; }
  .step-list { list-style: none; padding: 0; margin: 0 0 8px; }
  .step-list li { display: flex; gap: 8px; padding: 4px 0; border-top: 1px solid #f1f5f9; font-size: 11px; }
  .step-list li.checked { color: #475569; text-decoration: line-through; }
  .box { font-size: 13px; line-height: 1; }
  .epp-box { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 6px 8px; font-size: 11px; color: #334155; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; table-layout: fixed; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; font-size: 11px; overflow-wrap: anywhere; word-break: break-word; }
  tr { break-inside: avoid; }
  th { background: #f8fafc; width: 28%; font-weight: 700; }
  .sig-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 8px; }
  .sig-card { border: 1px solid #cbd5e1; padding: 10px; break-inside: avoid; }
  .sig-card.signed { border-color: #059669; background: #ecfdf5; }
  .sig-title { font-size: 11px; font-weight: 700; }
  .sig-sub { font-size: 10px; color: #475569; margin-top: 2px; }
  .sig-line { margin-top: 10px; padding-top: 6px; border-top: 1px dashed #94a3b8; font-size: 10px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #334155; }
  .sig-status { margin-top: 5px; font-size: 10px; font-weight: 700; color: #0f172a; }
  @media (max-width: 640px) { .ot-cajetin { grid-template-columns: 1fr; } .ot-cajetin-logo, .ot-cajetin-main { border-right: 0; border-bottom: 1px solid #0f172a; } .meta-grid, .sig-grid { grid-template-columns: 1fr; } .sheet { margin: 0; border: 0; padding: 14px; } }
  @media print {
    @page { size: letter portrait; margin: 12mm 14mm; }
    body { background: #fff; }
    .toolbar { display: none !important; }
    .sheet { max-width: none; margin: 0; border: 0; padding: 0; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <div class="toolbar-title">Orden de Trabajo Normativa · ${escapeHtml(workOrder.otCode)}</div>
      <div class="toolbar-sub">Pulse Imprimir para elegir Guardar como PDF o impresora externa</div>
    </div>
    <button class="btn-print" type="button" onclick="window.print()">Imprimir / Guardar PDF / Buscar Impresora</button>
  </div>
  <div class="sheet">
    <div class="ot-cajetin">
      <div class="ot-cajetin-logo">
        <img src="${escapeHtml(getOfficialLogoDataUrl() ?? INSTITUTIONAL_META.officialLogoPath)}" alt="${escapeHtml(INSTITUTIONAL_META.empresa)}" />
      </div>
      <div class="ot-cajetin-main">
        <div class="eyebrow">ORDEN DE TRABAJO DE MANTENIMIENTO (OT) · ${escapeHtml(INSTITUTIONAL_META.empresa)} · RIF ${escapeHtml(INSTITUTIONAL_META.rif)}</div>
        <h1>${escapeHtml(workOrder.otCode)} — EDT ${escapeHtml(archetype.edt)} · ${escapeHtml(archetype.name)}</h1>
        <p class="subtitle">${escapeHtml(archetype.formatoDescripcion)} · Norma: ${escapeHtml(workOrder.norma)}</p>
      </div>
      <div class="ot-cajetin-ctrl">
        <div><strong>Código OT:</strong> ${escapeHtml(workOrder.otCode)}</div>
        <div><strong>Formato:</strong> ${escapeHtml(archetype.formatoNormativo)}</div>
        <div><strong>Rev.:</strong> REV-01 · ${escapeHtml(INSTITUTIONAL_META.selloCodigo)}</div>
        <div><strong>Emisión:</strong> ${escapeHtml(issuedStamp)}</div>
        <div><strong>Estado:</strong> ${escapeHtml(status)} (${progress.checked}/${progress.total} · ${progress.signatures}/4)</div>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-cell"><div class="meta-k">Activo / Tanque</div><div class="meta-v">${escapeHtml(workOrder.tank)} (${escapeHtml(TANK_INFO[workOrder.tank].label)})</div></div>
      <div class="meta-cell"><div class="meta-k">Fase / EDT</div><div class="meta-v">${escapeHtml(workOrder.phaseLabel)}</div></div>
      <div class="meta-cell"><div class="meta-k">Norma Rectora</div><div class="meta-v">${escapeHtml(workOrder.norma)}</div></div>
      <div class="meta-cell"><div class="meta-k">Modalidad / Prioridad</div><div class="meta-v">${escapeHtml(workOrder.modality)} · ${escapeHtml(workOrder.priority)}</div></div>
      <div class="meta-cell"><div class="meta-k">Ventana Programada</div><div class="meta-v">${escapeHtml(workOrder.startDate === workOrder.endDate ? workOrder.startDate : `${workOrder.startDate} → ${workOrder.endDate}`)} (${workOrder.days}d)</div></div>
      <div class="meta-cell"><div class="meta-k">HH Plan / Ejecutada</div><div class="meta-v">${workOrder.hh} HH / ${escapeHtml(executedHhLabel)} (${workOrder.headcount} pers. · ${escapeHtml(workOrder.turno)})</div></div>
      <div class="meta-cell"><div class="meta-k">Permiso SIAHO</div><div class="meta-v">${escapeHtml(workOrder.permisoSiaho)} (${escapeHtml(workOrder.permitType)})</div></div>
      <div class="meta-cell"><div class="meta-k">Emisor / Ing. Residente</div><div class="meta-v">${escapeHtml(INSTITUTIONAL_META.residente)}</div></div>
      <div class="meta-cell"><div class="meta-k">Responsable / Cuadrilla</div><div class="meta-v">${escapeHtml(assignee.userName)} (${escapeHtml(workOrder.cuadrilla)})</div></div>
      <div class="meta-cell"><div class="meta-k">Manual Maestro MM-001</div><div class="meta-v">${escapeHtml(mmBinding.mmProgramCodes.join(' / '))} · ${escapeHtml(mmBinding.mmSopSection)}</div></div>
      <div class="meta-cell"><div class="meta-k">Sistema Taxonómico</div><div class="meta-v">${escapeHtml(mmBinding.mmSystemLabel)}</div></div>
      <div class="meta-cell"><div class="meta-k">Frecuencia / Precedencias</div><div class="meta-v">${escapeHtml(mmBinding.mmFrequencyCode)} (${escapeHtml(mmBinding.mmFrequencyLabel)}) · ${escapeHtml(archetype.predecessors)}</div></div>
    </div>

    <div class="section-hdr">Sección A · Procedimiento Operativo Normativo (Niveles I–V)</div>
    ${levelsHtml}

    <div class="section-hdr">Sección B · Recursos Certificados, Límites SIAHO y Criterio QA/QC</div>
    <table>
      <tr><th>Equipos Mayores</th><td>${escapeHtml(archetype.equipos)}</td></tr>
      <tr><th>Herramientas Especiales</th><td>${escapeHtml(archetype.herramientas)}</td></tr>
      <tr><th>Instrumentos</th><td>${escapeHtml(archetype.instrumentos)}</td></tr>
      <tr><th>Materiales</th><td>${escapeHtml(archetype.materiales)}</td></tr>
      <tr><th>Límites Atmosféricos SIAHO</th><td>${escapeHtml(archetype.limitesSiaho)} (${escapeHtml(workOrder.permisoSiaho)} · ${escapeHtml(workOrder.permitType)})</td></tr>
      <tr><th>Regla SIAHO MM-001</th><td>${escapeHtml(mmBinding.siahoMmRule)}</td></tr>
      <tr><th>Umbrales Técnicos MM-001</th><td>${escapeHtml(mmBinding.mpdThresholds.join(' | '))}</td></tr>
      <tr><th>EPP Especializado</th><td>${escapeHtml(archetype.eppEspecializado)}</td></tr>
      <tr><th>Criterio QA/QC</th><td>${escapeHtml(archetype.criterioQaQc)}</td></tr>
      ${gtecPrintRowsHtml}
      <tr><th>Bitácora de Campo</th><td>${escapeHtml(orderState.notes.trim() || 'Sin observaciones registradas.')}</td></tr>
      ${
        orderState.api653ClosureOverride
          ? `<tr><th>Excepción Cierre API 653</th><td>${escapeHtml(
              `${orderState.api653ClosureOverride.mode === 'reparacion_previa' ? 'Reparación Previa' : 'Justificación Técnica'}: ${orderState.api653ClosureOverride.justification}${orderState.api653ClosureOverride.repairRefOtOrCert ? ` · Ref.: ${orderState.api653ClosureOverride.repairRefOtOrCert}` : ''} · Autorizado por: ${orderState.api653ClosureOverride.approvedBy} · Reg.: ${orderState.api653ClosureOverride.recordedAt}`
            )}</td></tr>`
          : ''
      }
    </table>

    <div class="section-hdr">Sección C · Validación Jerárquica y Firmas de Liberación (${progress.signatures}/4)</div>
    <div class="sig-grid">${signaturesHtml}</div>
    ${api653AnnexHtml}
    <div style="margin-top:14px;padding-top:8px;border-top:1px solid #fde68a;text-align:right;font-size:10px;font-weight:600;color:#b8860b;">
      Sistema diseñado por: Ingeniero Sánchez Danny
    </div>
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        try { window.print(); } catch (e) {}
      }, 350);
    });
  </script>
</body>
</html>`;
}

export interface StatusReportPdfInput {
  granularity: '28' | '84';
  tankFilter: 'Todos' | TankId;
  phaseFilter: 'Todas' | PhaseId;
  modalityFilter: 'Todas' | Modality;
  searchQuery: string;
  includeNotes: boolean;
  fieldStateMap: FieldStateMap;
  archetypes: ActivityArchetype[];
  workOrders: WorkOrder[];
}

function compactTankStatusLabel(status: OrderStatus): string {
  if (status === 'Completada') return 'Comp.';
  if (status === 'En Ejecución') return 'Ejec.';
  return 'Prog.';
}

export function generateStatusReportPdfBlob(input: StatusReportPdfInput): Blob {
  const {
    granularity,
    tankFilter,
    phaseFilter,
    modalityFilter,
    searchQuery,
    includeNotes,
    fieldStateMap,
    archetypes,
    workOrders,
  } = input;

  const q = searchQuery.trim().toLowerCase();
  const visiblePhases =
    phaseFilter === 'Todas' ? PHASE_GROUPS : PHASE_GROUPS.filter((p) => p.id === phaseFilter);

  const filteredArchetypes = archetypes.filter((arch) => {
    if (phaseFilter !== 'Todas' && arch.phaseId !== phaseFilter) return false;
    if (modalityFilter !== 'Todas' && arch.modality !== modalityFilter) return false;
    if (!q) return true;
    return (
      arch.code.toLowerCase().includes(q) ||
      arch.edt.toLowerCase().includes(q) ||
      arch.name.toLowerCase().includes(q) ||
      arch.shortName.toLowerCase().includes(q) ||
      arch.norma.toLowerCase().includes(q) ||
      arch.permitType.toLowerCase().includes(q) ||
      (arch.mmProgramCodes?.some((c) => c.toLowerCase().includes(q)) ?? false) ||
      (arch.mmSystemGroup?.toLowerCase().includes(q) ?? false) ||
      (arch.mmSopSection?.toLowerCase().includes(q) ?? false)
    );
  });

  const filteredWorkOrders = workOrders.filter((wo) => {
    if (tankFilter !== 'Todos' && wo.tank !== tankFilter) return false;
    if (phaseFilter !== 'Todas' && wo.phaseId !== phaseFilter) return false;
    if (modalityFilter !== 'Todas' && wo.modality !== modalityFilter) return false;
    if (!q) return true;
    return (
      wo.otCode.toLowerCase().includes(q) ||
      wo.edt.toLowerCase().includes(q) ||
      wo.name.toLowerCase().includes(q) ||
      wo.norma.toLowerCase().includes(q) ||
      wo.permisoSiaho.toLowerCase().includes(q) ||
      wo.tank.toLowerCase().includes(q) ||
      (wo.mmProgramCodes?.some((c) => c.toLowerCase().includes(q)) ?? false) ||
      (wo.mmSystemGroup?.toLowerCase().includes(q) ?? false) ||
      (wo.mmSopSection?.toLowerCase().includes(q) ?? false)
    );
  });

  let completed = 0;
  let inProgress = 0;
  let scheduled = 0;
  let totalHh = 0;
  filteredWorkOrders.forEach((wo) => {
    totalHh += wo.hh;
    const st = getOrderStatus(fieldStateMap[wo.otCode]);
    if (st === 'Completada') completed += 1;
    else if (st === 'En Ejecución') inProgress += 1;
    else scheduled += 1;
  });

  const isSingleTank = tankFilter !== 'Todos';
  const showDetailedOt = granularity === '84' || isSingleTank;

  const doc = new jsPDF({
    orientation: showDetailedOt ? 'portrait' : 'landscape',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = showDetailedOt ? 12 : 10;
  const contentWidth = pageWidth - marginX * 2;
  const dateStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const statusLogoW = drawOfficialLogoInPdf(doc, pageWidth - marginX - 18.5, 9.5, 18.5, 12.5);
  const statusHeaderW = contentWidth - (statusLogoW > 0 ? statusLogoW + 5 : 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161);
  const statusEyebrow = doc.splitTextToSize(
    `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.sistema}`,
    statusHeaderW
  ) as string[];
  doc.text(statusEyebrow, marginX, 12);

  let headerY = 12 + statusEyebrow.length * 4 + 1.5;
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  const statusTitle = doc.splitTextToSize(
    `REPORTE DE ESTADO DE ACTIVIDADES — ${INSTITUTIONAL_META.tanques.join(' · ')}`,
    statusHeaderW
  ) as string[];
  doc.text(statusTitle, marginX, headerY);

  headerY += statusTitle.length * 4.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const statusSub = doc.splitTextToSize(
    `Documento: ${INSTITUTIONAL_META.documentoMaster} · Planificadora Principal: ${INSTITUTIONAL_META.planificador} · Ing. Residente: ${INSTITUTIONAL_META.residente} · Emisión: ${dateStamp}`,
    statusHeaderW
  ) as string[];
  doc.text(statusSub, marginX, headerY);

  // KPI strip
  autoTable(doc, {
    startY: Math.max(27, headerY + statusSub.length * 3.8 + 2),
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
      halign: 'center',
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [241, 245, 249], textColor: [71, 85, 105], fontSize: 7 },
    head: [['Órdenes en Alcance', 'Carga Total HH', 'Completadas', 'En Ejecución', 'Programadas']],
    body: [
      [
        `${filteredWorkOrders.length} OT`,
        `${totalHh.toLocaleString('es-VE')} HH`,
        `${completed} OT`,
        `${inProgress} OT`,
        `${scheduled} OT`,
      ],
    ],
  });

  const tableStartY = (doc.lastAutoTable?.finalY ?? 42) + 4;

  if (!showDetailedOt) {
    const tankCount = INSTITUTIONAL_META.tanques.length;
    const totalCols = 5 + tankCount;
    const rows: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] = [];
    visiblePhases.forEach((phase) => {
      const items = filteredArchetypes.filter((a) => a.phaseId === phase.id);
      if (items.length === 0) return;
      rows.push([
        {
          content: `${phase.isRoutine ? 'RUTINAS CBM' : `EDT ${phase.edt}`} · ${phase.roman}: ${phase.title} (${phase.norma})`,
          colSpan: totalCols,
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold', textColor: [15, 23, 42] },
        },
      ]);
      items.forEach((arch) => {
        const tankCells = INSTITUTIONAL_META.tanques.map((tId) => {
          const wo = workOrders.find((w) => w.archetypeCode === arch.code && w.tank === tId);
          const state = wo ? fieldStateMap[wo.otCode] : undefined;
          const st = getOrderStatus(state);
          const prog = getOrderProgress(arch, state);
          return `${compactTankStatusLabel(st)}\n${prog.checked}/${prog.total}·${prog.signatures}F`;
        });
        rows.push([
          `${arch.code}\n${arch.edt}`,
          arch.shortName,
          `${arch.modality}\n${arch.norma}`,
          `${arch.days}d\n${arch.hh} HH`,
          arch.permitType,
          ...tankCells,
        ]);
      });
    });

    const tankColWidth = 17.5;
    const fixedSum = 16 + 22 + 14 + 20 + tankCount * tankColWidth;
    const columnStyles: Record<number, { cellWidth: number }> = {
      0: { cellWidth: 16 },
      1: { cellWidth: Math.max(36, contentWidth - fixedSum) },
      2: { cellWidth: 22 },
      3: { cellWidth: 14 },
      4: { cellWidth: 20 },
    };
    INSTITUTIONAL_META.tanques.forEach((_, idx) => {
      columnStyles[5 + idx] = { cellWidth: tankColWidth };
    });

    autoTable(doc, {
      startY: tableStartY,
      margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      theme: 'grid',
      styles: {
        fontSize: 6.3,
        cellPadding: 1.3,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        overflow: 'linebreak',
      },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 6.2 },
      columnStyles,
      head: [
        [
          'Cód./EDT',
          'Actividad Normativa',
          'Modalidad',
          'Días·HH',
          'Permiso SIAHO',
          ...INSTITUTIONAL_META.tanques.map((t) => t.replace('T-', 'T ')),
        ],
      ],
      body: rows,
    });
  } else {
    const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
    const rows: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] = [];
    visiblePhases.forEach((phase) => {
      const items = filteredWorkOrders.filter((w) => w.phaseId === phase.id);
      if (items.length === 0) return;
      rows.push([
        {
          content: `${phase.isRoutine ? 'RUTINAS CBM' : `EDT ${phase.edt}`} · ${phase.roman}: ${phase.title}`,
          colSpan: 8,
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold', textColor: [15, 23, 42] },
        },
      ]);
      items.forEach((wo) => {
        const arch = archetypeMap.get(wo.archetypeCode);
        const stState = fieldStateMap[wo.otCode] ?? EMPTY_ORDER_STATE;
        const st = getOrderStatus(stState);
        const prog = arch ? getOrderProgress(arch, stState) : { checked: 0, total: 0, signatures: 0 };
        rows.push([
          wo.otCode,
          wo.tank,
          arch?.shortName ?? wo.name,
          wo.startDate === wo.endDate ? wo.startDate : `${wo.startDate}→${wo.endDate}`,
          `${wo.hh}`,
          wo.permisoSiaho,
          `${prog.checked}/${prog.total} (${prog.signatures}/4F)`,
          st,
        ]);
        if (includeNotes && stState.notes.trim()) {
          rows.push([
            {
              content: `Bitácora (${wo.otCode}): ${stState.notes.trim()}`,
              colSpan: 8,
              styles: { fillColor: [248, 250, 252], fontSize: 6.8, textColor: [71, 85, 105] },
            },
          ]);
        }
      });
    });

    autoTable(doc, {
      startY: tableStartY,
      margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
      theme: 'grid',
      styles: {
        fontSize: 7.0,
        cellPadding: 1.7,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        overflow: 'linebreak',
      },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 6.9 },
      columnStyles: {
        0: { cellWidth: 23, fontStyle: 'bold' },
        1: { cellWidth: 15 },
        2: { cellWidth: contentWidth - 148 },
        3: { cellWidth: 24 },
        4: { cellWidth: 11, halign: 'right' },
        5: { cellWidth: 24 },
        6: { cellWidth: 27, halign: 'center' },
        7: { cellWidth: 24 },
      },
      head: [['Código OT', 'Tanque', 'Actividad', 'Ventana', 'HH', 'Permiso', 'Avance', 'Estado']],
      body: rows,
    });
  }

  let sigY = (doc.lastAutoTable?.finalY ?? 180) + 10;
  if (sigY > pageHeight - 36) {
    doc.addPage();
    sigY = 22;
  }

  const colW = contentWidth / 4;
  [
    `${INSTITUTIONAL_META.residente} — Ing. Residente`,
    `${INSTITUTIONAL_META.planificador} — Planificadora Principal`,
    'Supervisor SIAHO',
    `Inspector QA/QC (${INSTITUTIONAL_META.selloCodigo})`,
  ].forEach((label, idx) => {
    const x = marginX + idx * colW;
    doc.setDrawColor(148, 163, 184);
    doc.line(x + 2, sigY + 8, x + colW - 4, sigY + 8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(15, 23, 42);
    const sigLines = doc.splitTextToSize(label, colW - 5) as string[];
    doc.text(sigLines, x + 2, sigY + 12);
  });

  addPageFooters(doc, INSTITUTIONAL_META.documentoMaster, marginX);
  return doc.output('blob');
}

export function generateStatusReportPrintHtml(reportInnerHtml: string, title: string): string {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; font-size: 12px; }
  .toolbar { position: sticky; top: 0; z-index: 20; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; background: #0f172a; color: #fff; padding: 12px 16px; }
  .toolbar-title { font-size: 12px; font-weight: 700; }
  .toolbar-sub { font-size: 11px; color: #cbd5e1; }
  .btn-print { background: #0284c7; color: #fff; border: 0; border-radius: 6px; padding: 9px 16px; font-size: 12px; font-weight: 700; cursor: pointer; }
  .sheet { max-width: 1000px; margin: 16px auto; background: #ffffff; border: 1px solid #cbd5e1; padding: 18px; }
  .flex { display: flex; }
  .flex-col { flex-direction: column; }
  .flex-wrap { flex-wrap: wrap; }
  .flex-1 { flex: 1 1 0%; }
  .min-w-0 { min-width: 0; }
  .items-start { align-items: flex-start; }
  .items-center { align-items: center; }
  .justify-between { justify-content: space-between; }
  .justify-center { justify-content: center; }
  .inline-flex { display: inline-flex; }
  .shrink-0 { flex-shrink: 0; }
  .gap-2\\.5 { gap: 10px; }
  .gap-3 { gap: 12px; }
  .gap-4 { gap: 16px; }
  .gap-x-4 { column-gap: 16px; }
  .gap-y-1 { row-gap: 4px; }
  .rounded-lg, .rounded-md { border-radius: 6px; }
  .border { border: 1px solid #cbd5e1; }
  .border-b-2 { border-bottom: 2px solid #0f172a; }
  .border-slate-900 { border-color: #0f172a; }
  .border-slate-200 { border-color: #e2e8f0; }
  .border-t { border-top: 1px solid #e2e8f0; }
  .bg-white { background: #ffffff; }
  .pb-3 { padding-bottom: 10px; }
  .pt-2 { padding-top: 8px; }
  .px-1\\.5 { padding-left: 6px; padding-right: 6px; }
  .py-1 { padding-top: 4px; padding-bottom: 4px; }
  .mt-0\\.5 { margin-top: 2px; }
  .mt-2\\.5 { margin-top: 8px; }
  .my-3 { margin-top: 10px; margin-bottom: 10px; }
  .tabular-nums { font-variant-numeric: tabular-nums; }
  .whitespace-nowrap { white-space: nowrap; }
  .uppercase { text-transform: uppercase; }
  .tracking-wider { letter-spacing: 0.05em; }
  .leading-snug { line-height: 1.3; }
  .text-\\[10px\\] { font-size: 10px; }
  .text-\\[11px\\] { font-size: 11px; }
  .text-sm { font-size: 13px; }
  .text-base { font-size: 14.5px; }
  .sgm-official-logo-img { display: block; height: 38px !important; max-height: 38px !important; width: auto !important; object-fit: contain; }
  img { max-height: 44px; width: auto; object-fit: contain; }
  @media (min-width: 640px), print {
    .sm\\:flex-row { flex-direction: row; }
    .sm\\:items-start { align-items: flex-start; }
    .sm\\:justify-between { justify-content: space-between; }
    .sm\\:text-right { text-align: right; }
  }
  .overflow-x-auto { width: 100%; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; table-layout: fixed; }
  thead { display: table-header-group; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; overflow-wrap: anywhere; word-break: break-word; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  .print-avoid-break { break-inside: avoid; page-break-inside: avoid; }
  th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: #334155; }
  .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .text-right { text-align: right; }
  .text-center { text-align: center; }
  .grid { display: grid; }
  .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; border: 1px solid #cbd5e1; margin: 12px 0; background: #cbd5e1; }
  .grid-cols-2 > div { padding: 8px 10px; background: #f8fafc; }
  .col-span-2 { grid-column: span 2; }
  .grid-cols-1 { grid-template-columns: 1fr; gap: 16px; margin-top: 24px; padding-top: 12px; border-top: 1px solid #cbd5e1; }
  @media (min-width: 640px), print {
    .sm\\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .sm\\:col-span-1 { grid-column: span 1 !important; }
  }
  @media (min-width: 768px), print {
    .md\\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .md\\:grid-cols-5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  }
  @media print {
    .print\\:grid-cols-5 { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
  }
  .h-8 { height: 32px; border-bottom: 1px solid #94a3b8; }
  .font-bold { font-weight: 700; }
  .font-semibold { font-weight: 600; }
  .text-emerald-800, .text-emerald-700 { color: #065f46; }
  .text-sky-800, .text-sky-700 { color: #075985; }
  .text-slate-500, .text-slate-600 { color: #475569; }
  @media print {
    @page { size: letter portrait; margin: 12mm 14mm; }
    body { background: #fff; }
    .toolbar { display: none !important; }
    .sheet { max-width: none; margin: 0; border: 0; padding: 0; }
    .overflow-x-auto { overflow: visible; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <div class="toolbar-title">Vista Imprimible SGM API 653</div>
      <div class="toolbar-sub">Seleccione Guardar como PDF o su impresora externa desde el dispositivo</div>
    </div>
    <button class="btn-print" type="button" onclick="window.print()">Imprimir / Guardar PDF / Buscar Impresora</button>
  </div>
  <div class="sheet">
    ${reportInnerHtml}
    <div style="margin-top:14px;padding-top:8px;border-top:1px solid #fde68a;text-align:right;font-size:10px;font-weight:600;color:#b8860b;">
      Sistema diseñado por: Ingeniero Sánchez Danny
    </div>
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        try { window.print(); } catch (e) {}
      }, 350);
    });
  </script>
</body>
</html>`;
}

export interface WeekWindow {
  startDate: string; // YYYY-MM-DD (Monday)
  endDate: string; // YYYY-MM-DD (Sunday)
  label: string;
}

function formatLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentWeekWindow(referenceDate: Date = new Date()): WeekWindow {
  const base = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const jsDay = base.getDay(); // 0=Sun, 1=Mon..6=Sat
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(base);
  monday.setDate(base.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const startDate = formatLocalYmd(monday);
  const endDate = formatLocalYmd(sunday);
  return {
    startDate,
    endDate,
    label: `${startDate} al ${endDate}`,
  };
}

export interface WeeklyTankCompliance {
  tank: TankId;
  weeklyOtCount: number;
  weeklyHh: number;
  weeklyCompleted: number;
  weeklyInProgress: number;
  weeklyScheduled: number;
  weeklyCompliancePct: number;
  overallOtCount: number;
  overallCompleted: number;
  overallHh: number;
  overallCompliancePct: number;
  ventanaInicio: string;
  ventanaFin: string;
}

export interface WeeklyReportSummary {
  week: WeekWindow;
  weeklyOrders: WorkOrder[];
  weeklyHhTotal: number;
  weeklyCompletedHh: number;
  weeklyCompletedCount: number;
  weeklyInProgressCount: number;
  weeklyScheduledCount: number;
  perTank: WeeklyTankCompliance[];
}

export function buildWeeklyReportSummary({
  workOrders,
  fieldStateMap,
  referenceDate,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
}: {
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  referenceDate?: Date;
  programStartDate?: string;
}): WeeklyReportSummary {
  const tankWindows = getTankWindowsForStart(programStartDate);
  const week = getCurrentWeekWindow(referenceDate);
  const weeklyOrders = workOrders.filter(
    (wo) => wo.startDate <= week.endDate && wo.endDate >= week.startDate
  );

  let weeklyHhTotal = 0;
  let weeklyCompletedHh = 0;
  let weeklyCompletedCount = 0;
  let weeklyInProgressCount = 0;
  let weeklyScheduledCount = 0;

  weeklyOrders.forEach((wo) => {
    weeklyHhTotal += wo.hh;
    const st = getOrderStatus(fieldStateMap[wo.otCode]);
    if (st === 'Completada') {
      weeklyCompletedCount += 1;
      weeklyCompletedHh += wo.hh;
    } else if (st === 'En Ejecución') {
      weeklyInProgressCount += 1;
    } else {
      weeklyScheduledCount += 1;
    }
  });

  const perTank: WeeklyTankCompliance[] = INSTITUTIONAL_META.tanques.map((tank) => {
    const tankWeekly = weeklyOrders.filter((w) => w.tank === tank);
    const tankOverall = workOrders.filter((w) => w.tank === tank);

    let wHh = 0;
    let wComp = 0;
    let wProg = 0;
    let wSched = 0;
    tankWeekly.forEach((wo) => {
      wHh += wo.hh;
      const st = getOrderStatus(fieldStateMap[wo.otCode]);
      if (st === 'Completada') wComp += 1;
      else if (st === 'En Ejecución') wProg += 1;
      else wSched += 1;
    });

    let oHh = 0;
    let oComp = 0;
    tankOverall.forEach((wo) => {
      oHh += wo.hh;
      if (getOrderStatus(fieldStateMap[wo.otCode]) === 'Completada') {
        oComp += 1;
      }
    });

    return {
      tank,
      weeklyOtCount: tankWeekly.length,
      weeklyHh: wHh,
      weeklyCompleted: wComp,
      weeklyInProgress: wProg,
      weeklyScheduled: wSched,
      weeklyCompliancePct:
        tankWeekly.length > 0 ? Math.round((wComp / tankWeekly.length) * 100) : 0,
      overallOtCount: tankOverall.length,
      overallCompleted: oComp,
      overallHh: oHh,
      overallCompliancePct:
        tankOverall.length > 0 ? Math.round((oComp / tankOverall.length) * 100) : 0,
      ventanaInicio: tankWindows[tank].ventanaInicio,
      ventanaFin: tankWindows[tank].ventanaFin,
    };
  });

  return {
    week,
    weeklyOrders,
    weeklyHhTotal,
    weeklyCompletedHh,
    weeklyCompletedCount,
    weeklyInProgressCount,
    weeklyScheduledCount,
    perTank,
  };
}

export interface WeeklyPdfInput {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  referenceDate?: Date;
  programStartDate?: string;
}

export function generateWeeklyReportPdfBlob({
  workOrders,
  archetypes,
  fieldStateMap,
  referenceDate,
  programStartDate,
}: WeeklyPdfInput): Blob {
  const summary = buildWeeklyReportSummary({
    workOrders,
    fieldStateMap,
    referenceDate,
    programStartDate,
  });
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  const issuedStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const weekLogoW = drawOfficialLogoInPdf(doc, pageWidth - marginX - 18.5, 9.5, 18.5, 12.5);
  const weekHeaderW = contentWidth - (weekLogoW > 0 ? weekLogoW + 5 : 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161);
  const weekEyebrow = doc.splitTextToSize(
    `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.sistema}`,
    weekHeaderW
  ) as string[];
  doc.text(weekEyebrow, marginX, 12);

  let headerY = 12 + weekEyebrow.length * 4 + 1.5;
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  const weekTitle = doc.splitTextToSize(
    'INFORME SEMANAL DE ACTIVIDADES, HORAS-HOMBRE Y CUMPLIMIENTO',
    weekHeaderW
  ) as string[];
  doc.text(weekTitle, marginX, headerY);

  headerY += weekTitle.length * 4.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const weekSub = doc.splitTextToSize(
    `Semana en Curso: ${summary.week.label} · Planificadora Principal: ${INSTITUTIONAL_META.planificador} · Ing. Residente: ${INSTITUTIONAL_META.residente} · Emisión: ${issuedStamp}`,
    weekHeaderW
  ) as string[];
  doc.text(weekSub, marginX, headerY);

  // Weekly KPI Summary
  autoTable(doc, {
    startY: Math.max(27, headerY + weekSub.length * 3.8 + 2),
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
      halign: 'center',
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [241, 245, 249], textColor: [71, 85, 105], fontSize: 7 },
    head: [
      [
        'Actividades Semana',
        'HH Semana Plan.',
        'HH Completadas',
        'Completadas / Ejec.',
        'Programadas',
      ],
    ],
    body: [
      [
        `${summary.weeklyOrders.length} OT`,
        `${summary.weeklyHhTotal.toLocaleString('es-VE')} HH`,
        `${summary.weeklyCompletedHh.toLocaleString('es-VE')} HH`,
        `${summary.weeklyCompletedCount} Comp. / ${summary.weeklyInProgressCount} Ejec.`,
        `${summary.weeklyScheduledCount} OT`,
      ],
    ],
  });

  // Tank HH & Compliance Summary Table
  let tankTableStartY = (doc.lastAutoTable?.finalY ?? 42) + 5;
  if (tankTableStartY > pageHeight - 48) {
    doc.addPage();
    tankTableStartY = 16;
  }
  autoTable(doc, {
    startY: tankTableStartY,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.4,
      cellPadding: 1.9,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 7.1 },
    columnStyles: {
      0: { cellWidth: 16, fontStyle: 'bold' },
      1: { cellWidth: contentWidth - 155 },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 23, halign: 'right' },
      4: { cellWidth: 34, halign: 'center' },
      5: { cellWidth: 34, halign: 'center' },
      6: { cellWidth: 28, halign: 'right' },
    },
    head: [
      [
        'Tanque',
        'Ventana Frente',
        'OT Semana',
        'HH Semana',
        'Cumpl. Semanal',
        'Cumpl. Global',
        'HH Campaña',
      ],
    ],
    body: summary.perTank.map((t) => [
      t.tank,
      `${t.ventanaInicio} → ${t.ventanaFin}`,
      `${t.weeklyOtCount} OT`,
      `${t.weeklyHh.toLocaleString('es-VE')} HH`,
      t.weeklyOtCount > 0
        ? `${t.weeklyCompliancePct}% (${t.weeklyCompleted}/${t.weeklyOtCount})`
        : 'Sin frente esta sem.',
      `${t.overallCompliancePct}% (${t.overallCompleted}/${t.overallOtCount})`,
      `${t.overallHh.toLocaleString('es-VE')} HH`,
    ]),
  });

  // Weekly Activities Detail Table
  let ordersStartY = (doc.lastAutoTable?.finalY ?? 85) + 5;
  if (ordersStartY > pageHeight - 48) {
    doc.addPage();
    ordersStartY = 16;
  }
  autoTable(doc, {
    startY: ordersStartY,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.0,
      cellPadding: 1.7,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [3, 105, 161], textColor: [255, 255, 255], fontSize: 6.9 },
    columnStyles: {
      0: { cellWidth: 23, fontStyle: 'bold' },
      1: { cellWidth: 15 },
      2: { cellWidth: 14 },
      3: { cellWidth: contentWidth - 145 },
      4: { cellWidth: 26 },
      5: { cellWidth: 13, halign: 'right' },
      6: { cellWidth: 28, halign: 'center' },
      7: { cellWidth: 26 },
    },
    head: [['Código OT', 'Tanque', 'EDT', 'Actividad de la Semana', 'Ventana', 'HH', 'Avance', 'Estado']],
    body:
      summary.weeklyOrders.length > 0
        ? summary.weeklyOrders.map((wo) => {
            const arch = archetypeMap.get(wo.archetypeCode);
            const stState = fieldStateMap[wo.otCode] ?? EMPTY_ORDER_STATE;
            const st = getOrderStatus(stState);
            const prog = arch
              ? getOrderProgress(arch, stState)
              : { checked: 0, total: 0, signatures: 0 };
            return [
              wo.otCode,
              wo.tank,
              wo.edt,
              arch?.shortName ?? wo.name,
              wo.startDate === wo.endDate ? wo.startDate : `${wo.startDate}→${wo.endDate}`,
              `${wo.hh}`,
              `${prog.checked}/${prog.total} (${prog.signatures}/4F)`,
              st,
            ];
          })
        : [
            [
              {
                content: `No existen órdenes con ventana activa dentro de la semana ${summary.week.label}. Consulte el cuadro de ventanas por tanque arriba.`,
                colSpan: 8,
                styles: { halign: 'center', textColor: [71, 85, 105] },
              },
            ],
          ],
  });

  let sigY = (doc.lastAutoTable?.finalY ?? 180) + 10;
  if (sigY > pageHeight - 36) {
    doc.addPage();
    sigY = 22;
  }
  const colW = contentWidth / 3;
  [
    `${INSTITUTIONAL_META.residente} — Ing. Residente`,
    `${INSTITUTIONAL_META.planificador} — Planificadora Principal`,
    `QA/QC (${INSTITUTIONAL_META.selloCodigo})`,
  ].forEach((label, idx) => {
    const x = marginX + idx * colW;
    doc.setDrawColor(148, 163, 184);
    doc.line(x + 2, sigY + 8, x + colW - 4, sigY + 8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(15, 23, 42);
    const sigLines = doc.splitTextToSize(label, colW - 6) as string[];
    doc.text(sigLines, x + 2, sigY + 12);
  });

  addPageFooters(doc, `Informe Semanal ${summary.week.label}`, marginX);
  return doc.output('blob');
}

export function generateWeeklyReportPrintHtml({
  workOrders,
  archetypes,
  fieldStateMap,
  referenceDate,
  programStartDate,
}: WeeklyPdfInput): string {
  const summary = buildWeeklyReportSummary({
    workOrders,
    fieldStateMap,
    referenceDate,
    programStartDate,
  });
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));

  const tankRowsHtml = summary.perTank
    .map(
      (t) => `<tr>
      <td class="font-mono font-bold">${escapeHtml(t.tank)}</td>
      <td class="font-mono">${escapeHtml(t.ventanaInicio)} → ${escapeHtml(t.ventanaFin)}</td>
      <td class="text-center font-mono">${t.weeklyOtCount} OT</td>
      <td class="text-right font-mono font-bold">${t.weeklyHh.toLocaleString('es-VE')} HH</td>
      <td class="text-center font-mono">${
        t.weeklyOtCount > 0
          ? `${t.weeklyCompliancePct}% (${t.weeklyCompleted}/${t.weeklyOtCount})`
          : 'Sin frente esta sem.'
      }</td>
      <td class="text-center font-mono">${t.overallCompliancePct}% (${t.overallCompleted}/${t.overallOtCount})</td>
    </tr>`
    )
    .join('');

  const orderRowsHtml =
    summary.weeklyOrders.length > 0
      ? summary.weeklyOrders
          .map((wo) => {
            const arch = archetypeMap.get(wo.archetypeCode);
            const stState = fieldStateMap[wo.otCode] ?? EMPTY_ORDER_STATE;
            const st = getOrderStatus(stState);
            const prog = arch
              ? getOrderProgress(arch, stState)
              : { checked: 0, total: 0, signatures: 0 };
            return `<tr>
              <td class="font-mono font-bold">${escapeHtml(wo.otCode)}</td>
              <td class="font-mono">${escapeHtml(wo.tank)}</td>
              <td class="font-mono">${escapeHtml(wo.edt)}</td>
              <td>${escapeHtml(arch?.shortName ?? wo.name)}</td>
              <td class="font-mono">${escapeHtml(
                wo.startDate === wo.endDate ? wo.startDate : `${wo.startDate} → ${wo.endDate}`
              )}</td>
              <td class="text-right font-mono">${wo.hh} HH</td>
              <td class="text-center font-mono">${prog.checked}/${prog.total} (${prog.signatures}/4F)</td>
              <td>${escapeHtml(st)}</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="8" class="text-center">Sin órdenes programadas dentro de la semana ${escapeHtml(
          summary.week.label
        )}.</td></tr>`;

  return generateStatusReportPrintHtml(
    `
    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#0369a1;">${escapeHtml(
            INSTITUTIONAL_META.empresa
          )} · ${escapeHtml(INSTITUTIONAL_META.sistema)}</div>
          <h1 style="margin:4px 0;font-size:16px;">INFORME SEMANAL DE ACTIVIDADES, HORAS-HOMBRE Y CUMPLIMIENTO</h1>
          <div style="font-size:11px;color:#475569;">
            Semana en Curso: <strong>${escapeHtml(summary.week.label)}</strong> · Planificadora Principal: <strong>${escapeHtml(INSTITUTIONAL_META.planificador)}</strong> · Ing. Residente: ${escapeHtml(
          INSTITUTIONAL_META.residente
        )}
          </div>
        </div>
        <img src="${escapeHtml(getOfficialLogoDataUrl() ?? INSTITUTIONAL_META.officialLogoPath)}" alt="${escapeHtml(INSTITUTIONAL_META.empresa)}" style="height:38px;max-height:38px;width:auto;background:#fff;border:1px solid #cbd5e1;border-radius:5px;padding:3px 5px;flex-shrink:0;" />
      </div>

      <div class="grid grid-cols-2 md:grid-cols-5">
        <div><div style="font-size:10px;color:#475569;">OT Semana</div><div class="font-mono font-bold">${
          summary.weeklyOrders.length
        } OT</div></div>
        <div><div style="font-size:10px;color:#475569;">HH Semana Plan.</div><div class="font-mono font-bold">${summary.weeklyHhTotal.toLocaleString(
          'es-VE'
        )} HH</div></div>
        <div><div style="font-size:10px;color:#065f46;">HH Completadas</div><div class="font-mono font-bold">${summary.weeklyCompletedHh.toLocaleString(
          'es-VE'
        )} HH</div></div>
        <div><div style="font-size:10px;color:#075985;">En Ejecución</div><div class="font-mono font-bold">${
          summary.weeklyInProgressCount
        } OT</div></div>
        <div class="sm:col-span-1"><div style="font-size:10px;color:#475569;">Programadas</div><div class="font-mono font-bold">${
          summary.weeklyScheduledCount
        } OT</div></div>
      </div>

      <h3 style="margin:14px 0 6px;font-size:12px;text-transform:uppercase;">Resumen de Horas-Hombre y Cumplimiento por Tanque</h3>
      <div class="overflow-x-auto">
        <table>
          <thead><tr><th>Tanque</th><th>Ventana Frente</th><th>OT Semana</th><th>HH Semana</th><th>Cumplimiento Semanal</th><th>Cumplimiento Global</th></tr></thead>
          <tbody>${tankRowsHtml}</tbody>
        </table>
      </div>

      <h3 style="margin:14px 0 6px;font-size:12px;text-transform:uppercase;">Actividades de la Semana en Curso (${escapeHtml(
        summary.week.label
      )})</h3>
      <div class="overflow-x-auto">
        <table>
          <thead><tr><th>OT</th><th>Tanque</th><th>EDT</th><th>Actividad</th><th>Ventana</th><th>HH</th><th>Avance</th><th>Estado</th></tr></thead>
          <tbody>${orderRowsHtml}</tbody>
        </table>
      </div>
    </div>
    `,
    `Informe Semanal SGM API 653 (${summary.week.label})`
  );
}

/* ============================================================================
 * CONSOLIDATED HISTORICAL WORK ORDERS EXPORT (PDF + PRINT HTML + EXCEL CSV)
 * ============================================================================ */
export interface ConsolidatedHistoryInput {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate?: string;
}

function formatIsoStampShort(iso?: string): string {
  if (!iso) return 'Sin registro';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Sin registro';
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function generateConsolidatedHistoryPdfBlob({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
}: ConsolidatedHistoryInput): Blob {
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const tankWindows = getTankWindowsForStart(programStartDate);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 9;
  const issuedStamp = formatIsoStampShort(new Date().toISOString());

  let totalPlannedHh = 0;
  let totalEarnedHh = 0;
  let totalEffectiveRealHh = 0;
  let completedCount = 0;
  let inProgressCount = 0;
  let scheduledCount = 0;
  let alert48hCount = 0;
  let hhAlertCount = 0;

  interface HistoricalRow {
    wo: WorkOrder;
    archName: string;
    status: OrderStatus;
    checked: number;
    totalSteps: number;
    signatures: number;
    pct: number;
    earnedHh: number;
    realHh: number;
    deltaHh: number;
    updatedLabel: string;
    alertText: string;
    sigSummary: string;
    notes: string;
    needsReview: boolean;
    hasHistory: boolean;
  }

  const rowsData: HistoricalRow[] = workOrders.map((wo) => {
    const arch = archetypeMap.get(wo.archetypeCode);
    const state = fieldStateMap[wo.otCode];
    const status = getOrderStatus(state);
    const prog = arch
      ? getOrderProgress(arch, state)
      : { checked: 0, total: 0, signatures: 0 };
    const dev = evaluateOrderHhDeviation(wo, arch, state);
    const exp = evaluateOrderExpiry48h(wo, state);

    const realHh =
      dev.recordedHh !== null ? dev.recordedHh : dev.earnedHh;
    const deltaHh = Math.round((realHh - wo.hh) * 10) / 10;

    totalPlannedHh += wo.hh;
    totalEarnedHh += dev.earnedHh;
    totalEffectiveRealHh += realHh;
    if (status === 'Completada') completedCount += 1;
    else if (status === 'En Ejecución') inProgressCount += 1;
    else scheduledCount += 1;
    if (exp.isExpiringUnder48h) alert48hCount += 1;
    if (dev.severity !== 'none') hhAlertCount += 1;

    const sigParts = [
      state?.signatures.residente ? 'I' : '-',
      state?.signatures.siaho ? 'II' : '-',
      state?.signatures.qaqc ? 'III' : '-',
      state?.signatures.frente ? 'IV' : '-',
    ];

    const alertTags: string[] = [];
    if (exp.isExpiringUnder48h) alertTags.push(exp.urgencyLabel);
    else if (exp.isOverdue && status !== 'Completada') alertTags.push(exp.urgencyLabel);
    if (dev.severity === 'critical') alertTags.push(`Crítica HH +${dev.excessHh}`);
    else if (dev.severity === 'warning') alertTags.push(`Desv. HH +${dev.excessHh}`);
    if (state?.needsReview) alertTags.push('Revisión');

    const notes = state?.notes?.trim() ?? '';
    const updatedLabel = formatIsoStampShort(state?.updatedAt);
    const hasHistory =
      Boolean(state?.updatedAt) ||
      prog.checked > 0 ||
      prog.signatures > 0 ||
      typeof state?.executedHh === 'number' ||
      notes.length > 0 ||
      Boolean(state?.needsReview);

    return {
      wo,
      archName: arch?.shortName ?? wo.name,
      status,
      checked: prog.checked,
      totalSteps: prog.total,
      signatures: prog.signatures,
      pct: dev.actualProgressPct,
      earnedHh: dev.earnedHh,
      realHh,
      deltaHh,
      updatedLabel,
      alertText: alertTags.length > 0 ? alertTags.join(' | ') : 'En Plan',
      sigSummary: `${prog.signatures}/4 (${sigParts.join('·')})`,
      notes,
      needsReview: Boolean(state?.needsReview),
      hasHistory,
    };
  });

  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - marginX * 2;

  // Header
  const histLogoW = drawOfficialLogoInPdf(doc, pageWidth - marginX - 18.5, 9, 18.5, 12.5);
  const histHeaderW = contentWidth - (histLogoW > 0 ? histLogoW + 5 : 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161);
  const histEyebrow = doc.splitTextToSize(
    `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.sistema} · ${INSTITUTIONAL_META.documentoMaster}`,
    histHeaderW
  ) as string[];
  doc.text(histEyebrow, marginX, 11);

  let histY = 11 + histEyebrow.length * 4 + 1.5;
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  const histTitle = doc.splitTextToSize(
    'INFORME CONSOLIDADO HISTÓRICO DE ÓRDENES DE TRABAJO (MATRIZ PARA ANÁLISIS EN HOJA DE CÁLCULO)',
    histHeaderW
  ) as string[];
  doc.text(histTitle, marginX, histY);

  histY += histTitle.length * 4.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const histSub = doc.splitTextToSize(
    `Inicio Programa: ${programStartDate} · Planificadora Principal: ${INSTITUTIONAL_META.planificador} · Ing. Residente: ${INSTITUTIONAL_META.residente} · Total OT: ${workOrders.length} (${completedCount} Comp. / ${inProgressCount} Ejec. / ${scheduledCount} Prog.) · HH Plan: ${totalPlannedHh.toLocaleString('es-VE')} · HH Ganadas: ${totalEarnedHh.toLocaleString('es-VE')} · Emisión: ${issuedStamp}`,
    histHeaderW
  ) as string[];
  doc.text(histSub, marginX, histY);

  // Table 1: Tank Consolidated Summary
  const tankRows = INSTITUTIONAL_META.tanques.map((tank) => {
    const tRows = rowsData.filter((r) => r.wo.tank === tank);
    const comp = tRows.filter((r) => r.status === 'Completada').length;
    const exec = tRows.filter((r) => r.status === 'En Ejecución').length;
    const prog = tRows.length - comp - exec;
    const planHh = tRows.reduce((s, r) => s + r.wo.hh, 0);
    const earnHh = tRows.reduce((s, r) => s + r.earnedHh, 0);
    const rHh = Math.round(tRows.reduce((s, r) => s + r.realHh, 0) * 10) / 10;
    const pct = planHh > 0 ? Math.round((earnHh / planHh) * 100) : 0;
    const alerts = tRows.filter((r) => r.alertText !== 'En Plan').length;
    return [
      tank,
      `${tankWindows[tank].ventanaInicio} → ${tankWindows[tank].ventanaFin}`,
      `${tRows.length}`,
      `${comp}`,
      `${exec}`,
      `${prog}`,
      `${planHh}`,
      `${earnHh}`,
      `${rHh}`,
      `${pct}%`,
      `${alerts}`,
    ];
  });
  const globalPct = totalPlannedHh > 0 ? Math.round((totalEarnedHh / totalPlannedHh) * 100) : 0;
  tankRows.push([
    'CONSOLIDADO',
    `${programStartDate} (93d)`,
    `${workOrders.length}`,
    `${completedCount}`,
    `${inProgressCount}`,
    `${scheduledCount}`,
    `${totalPlannedHh}`,
    `${totalEarnedHh}`,
    `${Math.round(totalEffectiveRealHh * 10) / 10}`,
    `${globalPct}%`,
    `${rowsData.filter((r) => r.alertText !== 'En Plan').length}`,
  ]);

  autoTable(doc, {
    startY: histY + histSub.length * 3.8 + 2,
    margin: { top: 12, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.2,
      cellPadding: 1.6,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 6.8, halign: 'center' },
    columnStyles: {
      0: { fontStyle: 'bold' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right', fontStyle: 'bold' },
      10: { halign: 'right' },
    },
    head: [
      [
        'Tanque',
        'Ventana Vigente',
        'Total OT',
        'Comp.',
        'Ejec.',
        'Prog.',
        'HH Plan.',
        'HH Gan. (EV)',
        'HH Reales',
        '% Avance',
        'OT c/ Alerta',
      ],
    ],
    body: tankRows,
  });

  // Table 2: Complete Spreadsheet-Ready Historical Matrix for All Work Orders
  let matrixStartY = (doc.lastAutoTable?.finalY ?? 58) + 5;
  if (matrixStartY > pageHeight - 40) {
    doc.addPage();
    matrixStartY = 14;
  }
  autoTable(doc, {
    startY: matrixStartY,
    margin: { top: 12, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 5.8,
      cellPadding: 1.2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [3, 105, 161],
      textColor: [255, 255, 255],
      fontSize: 5.8,
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 19, fontStyle: 'bold' },
      1: { cellWidth: 12 },
      2: { cellWidth: 9 },
      3: { cellWidth: contentWidth - 225 },
      4: { cellWidth: 15 },
      5: { cellWidth: 11 },
      6: { cellWidth: 16 },
      7: { cellWidth: 16 },
      8: { cellWidth: 8, halign: 'right' },
      9: { cellWidth: 12, halign: 'right' },
      10: { cellWidth: 12, halign: 'right' },
      11: { cellWidth: 12, halign: 'right' },
      12: { cellWidth: 11, halign: 'right' },
      13: { cellWidth: 11, halign: 'center' },
      14: { cellWidth: 11, halign: 'right' },
      15: { cellWidth: 14, halign: 'center' },
      16: { cellWidth: 16 },
      17: { cellWidth: 20 },
    },
    head: [
      [
        'Código OT',
        'Tanque',
        'EDT',
        'Actividad Normativa',
        'Modalidad',
        'Prioridad',
        'Inicio',
        'Fin',
        'Días',
        'HH Plan',
        'HH Gan.',
        'HH Real',
        'Δ HH',
        'Pasos',
        'Avance',
        'Firmas I-IV',
        'Estado',
        'Últ. Reg. / Alerta',
      ],
    ],
    body: rowsData.map((r) => [
      r.wo.otCode,
      r.wo.tank,
      r.wo.edt,
      r.archName,
      r.wo.modality,
      r.wo.priority,
      r.wo.startDate,
      r.wo.endDate,
      `${r.wo.days}`,
      `${r.wo.hh}`,
      `${r.earnedHh}`,
      `${r.realHh}`,
      r.deltaHh > 0 ? `+${r.deltaHh}` : `${r.deltaHh}`,
      `${r.checked}/${r.totalSteps}`,
      `${r.pct}%`,
      r.sigSummary,
      r.status,
      `${r.updatedLabel} · ${r.alertText}`,
    ]),
  });

  // Table 3: Historical Field Audit Log & Notes (for any OT with recorded updates/notes/flags)
  const historyLogs = rowsData.filter((r) => r.hasHistory);
  if (historyLogs.length > 0) {
    let logStartY = (doc.lastAutoTable?.finalY ?? 150) + 5;
    if (logStartY > pageHeight - 40) {
      doc.addPage();
      logStartY = 14;
    }
    autoTable(doc, {
      startY: logStartY,
      margin: { top: 12, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
      theme: 'grid',
      styles: {
        fontSize: 6.5,
        cellPadding: 1.5,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        overflow: 'linebreak',
      },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 6.5 },
      columnStyles: {
        0: { cellWidth: 22, fontStyle: 'bold' },
        1: { cellWidth: 16 },
        2: { cellWidth: 26 },
        3: { cellWidth: 24 },
        4: { cellWidth: 38 },
        5: { cellWidth: contentWidth - 126 },
      },
      head: [['Código OT', 'Tanque', 'Fecha/Hora Registro', 'Firmas (I-IV)', 'Revisión / Alerta', 'Bitácora de Campo']],
      body: historyLogs.map((r) => [
        r.wo.otCode,
        r.wo.tank,
        r.updatedLabel,
        r.sigSummary,
        r.alertText,
        r.notes || 'Sin observaciones escritas en bitácora.',
      ]),
    });
  }

  addPageFooters(doc, `Consolidado Histórico (${workOrders.length} OT)`, marginX);
  return doc.output('blob');
}

export function generateConsolidatedHistoryPrintHtml({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
}: ConsolidatedHistoryInput): string {
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const rowsHtml = workOrders
    .map((wo) => {
      const arch = archetypeMap.get(wo.archetypeCode);
      const state = fieldStateMap[wo.otCode];
      const status = getOrderStatus(state);
      const prog = arch
        ? getOrderProgress(arch, state)
        : { checked: 0, total: 0, signatures: 0 };
      const dev = evaluateOrderHhDeviation(wo, arch, state);
      const exp = evaluateOrderExpiry48h(wo, state);
      const realHh = dev.recordedHh !== null ? dev.recordedHh : dev.earnedHh;
      const deltaHh = Math.round((realHh - wo.hh) * 10) / 10;
      const stamp = formatIsoStampShort(state?.updatedAt);
      const alertStr = exp.isExpiringUnder48h
        ? exp.urgencyLabel
        : dev.severity !== 'none'
          ? dev.reasonLabel
          : 'En Plan';

      return `<tr>
        <td class="font-mono font-bold">${escapeHtml(wo.otCode)}</td>
        <td class="font-mono">${escapeHtml(wo.tank)}</td>
        <td class="font-mono">${escapeHtml(wo.edt)}</td>
        <td>${escapeHtml(arch?.shortName ?? wo.name)}</td>
        <td>${escapeHtml(wo.modality)}</td>
        <td class="font-mono">${escapeHtml(wo.startDate)}</td>
        <td class="font-mono">${escapeHtml(wo.endDate)}</td>
        <td class="text-right font-mono">${wo.hh}</td>
        <td class="text-right font-mono">${dev.earnedHh}</td>
        <td class="text-right font-mono">${realHh}</td>
        <td class="text-right font-mono">${deltaHh > 0 ? `+${deltaHh}` : deltaHh}</td>
        <td class="text-center font-mono">${prog.checked}/${prog.total} (${dev.actualProgressPct}%)</td>
        <td class="text-center font-mono">${prog.signatures}/4</td>
        <td>${escapeHtml(status)}</td>
        <td class="font-mono">${escapeHtml(stamp)}</td>
        <td>${escapeHtml(alertStr)}</td>
      </tr>`;
    })
    .join('');

  return generateStatusReportPrintHtml(
    `
    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#0369a1;">${escapeHtml(
            INSTITUTIONAL_META.empresa
          )} · ${escapeHtml(INSTITUTIONAL_META.sistema)}</div>
          <h1 style="margin:4px 0;font-size:16px;">INFORME CONSOLIDADO HISTÓRICO DE ÓRDENES DE TRABAJO (${workOrders.length} OT)</h1>
          <div style="font-size:11px;color:#475569;">
            Inicio Programa: <strong>${escapeHtml(programStartDate)}</strong> · Planificadora Principal: <strong>${escapeHtml(INSTITUTIONAL_META.planificador)}</strong> · Ing. Residente: ${escapeHtml(
          INSTITUTIONAL_META.residente
        )}
          </div>
        </div>
        <img src="${escapeHtml(getOfficialLogoDataUrl() ?? INSTITUTIONAL_META.officialLogoPath)}" alt="${escapeHtml(INSTITUTIONAL_META.empresa)}" style="height:38px;max-height:38px;width:auto;background:#fff;border:1px solid #cbd5e1;border-radius:5px;padding:3px 5px;flex-shrink:0;" />
      </div>
      <div class="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>OT</th><th>Tanque</th><th>EDT</th><th>Actividad</th><th>Modalidad</th><th>Inicio</th><th>Fin</th><th>HH Plan</th><th>HH Gan.</th><th>HH Real</th><th>Δ HH</th><th>Avance</th><th>Firmas</th><th>Estado</th><th>Últ. Reg.</th><th>Diagnóstico</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
    `,
    `Consolidado Histórico SGM API 653 (${workOrders.length} OT)`
  );
}

export function generateConsolidatedHistoryCsv({
  workOrders,
  archetypes,
  fieldStateMap,
}: ConsolidatedHistoryInput): string {
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const csvEscape = (val: string | number) => {
    const s = String(val).replace(/"/g, '""');
    return `"${s}"`;
  };

  const headers = [
    'Codigo_OT',
    'Tanque',
    'EDT',
    'Fase',
    'Actividad',
    'Norma',
    'Modalidad',
    'Prioridad',
    'Fecha_Inicio',
    'Fecha_Fin',
    'Dias_Planificados',
    'HH_Planificadas',
    'HH_Ganadas_EV',
    'HH_Reales_Registradas',
    'Desviacion_HH',
    'Pasos_Completados',
    'Pasos_Totales',
    'Avance_Real_Pct',
    'Firma_Residente',
    'Firma_SIAHO',
    'Firma_QAQC',
    'Firma_Frente',
    'Total_Firmas',
    'Estado_OT',
    'Alerta_48h',
    'Alerta_HH',
    'Requiere_Revision',
    'Ultima_Actualizacion',
    'Bitacora_Campo',
  ];

  const lines = [headers.map(csvEscape).join(',')];

  workOrders.forEach((wo) => {
    const arch = archetypeMap.get(wo.archetypeCode);
    const state = fieldStateMap[wo.otCode];
    const status = getOrderStatus(state);
    const prog = arch
      ? getOrderProgress(arch, state)
      : { checked: 0, total: 0, signatures: 0 };
    const dev = evaluateOrderHhDeviation(wo, arch, state);
    const exp = evaluateOrderExpiry48h(wo, state);
    const realHh = dev.recordedHh !== null ? dev.recordedHh : dev.earnedHh;
    const deltaHh = Math.round((realHh - wo.hh) * 10) / 10;

    lines.push(
      [
        wo.otCode,
        wo.tank,
        wo.edt,
        wo.phaseLabel,
        arch?.name ?? wo.name,
        wo.norma,
        wo.modality,
        wo.priority,
        wo.startDate,
        wo.endDate,
        wo.days,
        wo.hh,
        dev.earnedHh,
        realHh,
        deltaHh,
        prog.checked,
        prog.total,
        dev.actualProgressPct,
        state?.signatures.residente ? 'SI' : 'NO',
        state?.signatures.siaho ? 'SI' : 'NO',
        state?.signatures.qaqc ? 'SI' : 'NO',
        state?.signatures.frente ? 'SI' : 'NO',
        prog.signatures,
        status,
        exp.isExpiringUnder48h ? exp.urgencyLabel : exp.isOverdue ? exp.urgencyLabel : 'NO',
        dev.severity === 'none' ? 'En Plan' : dev.reasonLabel,
        state?.needsReview ? 'SI' : 'NO',
        formatIsoStampShort(state?.updatedAt),
        state?.notes?.trim() ?? '',
      ]
        .map(csvEscape)
        .join(',')
    );
  });

  // UTF-8 BOM for clean Spanish characters in Excel / LibreOffice / Sheets
  return `\uFEFF${lines.join('\r\n')}`;
}

export function generateTrackingAuditPdfBlob({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
}: ConsolidatedHistoryInput): Blob {
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;
  const marginX = 9;
  const issuedStamp = formatIsoStampShort(new Date().toISOString());

  let countSigRes = 0;
  let countSigSiaho = 0;
  let countSigQaqc = 0;
  let countSigFrente = 0;
  let countFullSigned = 0;
  let countWithNotes = 0;
  let countNeedsReview = 0;

  const auditRows = workOrders.map((wo) => {
    const arch = archetypeMap.get(wo.archetypeCode);
    const state = fieldStateMap[wo.otCode];
    const status = getOrderStatus(state);
    const prog = arch
      ? getOrderProgress(arch, state)
      : { checked: 0, total: 0, signatures: 0 };
    const pct = prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : 0;

    const sigRes = Boolean(state?.signatures.residente);
    const sigSiaho = Boolean(state?.signatures.siaho);
    const sigQaqc = Boolean(state?.signatures.qaqc);
    const sigFrente = Boolean(state?.signatures.frente);

    if (sigRes) countSigRes += 1;
    if (sigSiaho) countSigSiaho += 1;
    if (sigQaqc) countSigQaqc += 1;
    if (sigFrente) countSigFrente += 1;
    if (prog.signatures === 4) countFullSigned += 1;

    const notesText = state?.notes?.trim() ?? '';
    if (notesText.length > 0) countWithNotes += 1;
    const needsReview = Boolean(state?.needsReview);
    if (needsReview) countNeedsReview += 1;

    const dev = evaluateOrderHhDeviation(wo, arch, state);
    const exp = evaluateOrderExpiry48h(wo, state);
    const flags: string[] = [];
    if (needsReview) flags.push('Revisión');
    if (exp.isExpiringUnder48h) flags.push(exp.urgencyLabel);
    if (dev.severity !== 'none') flags.push(dev.reasonLabel);

    return {
      wo,
      archName: arch?.shortName ?? wo.name,
      status,
      pct,
      prog,
      sigRes,
      sigSiaho,
      sigQaqc,
      sigFrente,
      flagsText: flags.length > 0 ? flags.join(' | ') : 'Conforme',
      updatedLabel: formatIsoStampShort(state?.updatedAt),
      notesText: notesText.length > 0 ? notesText : '— Sin comentarios registrados —',
    };
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - marginX * 2;

  // Header
  const trackLogoW = drawOfficialLogoInPdf(doc, pageWidth - marginX - 18.5, 9, 18.5, 12.5);
  const trackHeaderW = contentWidth - (trackLogoW > 0 ? trackLogoW + 5 : 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161);
  const trackEyebrow = doc.splitTextToSize(
    `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.sistema} · SEGUIMIENTO Y AUDITORÍA`,
    trackHeaderW
  ) as string[];
  doc.text(trackEyebrow, marginX, 11);

  let trackY = 11 + trackEyebrow.length * 4 + 1.5;
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  const trackTitle = doc.splitTextToSize(
    'AUDITORÍA CONSOLIDADA DE COMENTARIOS, NOTAS DE CAMPO Y REGISTRO DE FIRMAS (TODAS LAS OT)',
    trackHeaderW
  ) as string[];
  doc.text(trackTitle, marginX, trackY);

  trackY += trackTitle.length * 4.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const trackSub = doc.splitTextToSize(
    `Inicio Vigente: ${programStartDate} · Planificadora Principal: ${INSTITUTIONAL_META.planificador} · Ing. Residente: ${INSTITUTIONAL_META.residente} · Total OT Auditadas: ${workOrders.length} · 4/4 Firmas: ${countFullSigned} · Con Notas: ${countWithNotes} · En Revisión: ${countNeedsReview} · Emisión: ${issuedStamp}`,
    trackHeaderW
  ) as string[];
  doc.text(trackSub, marginX, trackY);

  // Summary Table of Signatures per Role
  autoTable(doc, {
    startY: Math.max(27, trackY + trackSub.length * 3.8 + 2),
    margin: { top: 12, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.2,
      cellPadding: 1.6,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 7 },
    head: [
      [
        'Total OT Auditadas',
        'Firma I · Residente',
        'Firma II · SIAHO',
        'Firma III · QA/QC',
        'Firma IV · Frente',
        'OT 100% Firmadas (4/4)',
        'OT con Notas / Comentarios',
        'OT Marcadas Revisión',
      ],
    ],
    body: [
      [
        `${workOrders.length}`,
        `${countSigRes} / ${workOrders.length}`,
        `${countSigSiaho} / ${workOrders.length}`,
        `${countSigQaqc} / ${workOrders.length}`,
        `${countSigFrente} / ${workOrders.length}`,
        `${countFullSigned}`,
        `${countWithNotes}`,
        `${countNeedsReview}`,
      ],
    ],
  });

  // Main Audit Table (All Work Orders, all individual signatures, all notes/comments)
  let tableStartY = (doc.lastAutoTable?.finalY ?? 42) + 5;
  if (tableStartY > pageHeight - 40) {
    doc.addPage();
    tableStartY = 14;
  }
  autoTable(doc, {
    startY: tableStartY,
    margin: { top: 12, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 6.0,
      cellPadding: 1.3,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
      valign: 'top',
    },
    headStyles: {
      fillColor: [3, 105, 161],
      textColor: [255, 255, 255],
      fontSize: 6.0,
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 19, fontStyle: 'bold' },
      1: { cellWidth: 12 },
      2: { cellWidth: 10 },
      3: { cellWidth: 36 },
      4: { cellWidth: 16 },
      5: { cellWidth: 10, halign: 'right' },
      6: { cellWidth: 11, halign: 'center' },
      7: { cellWidth: 11, halign: 'center' },
      8: { cellWidth: 11, halign: 'center' },
      9: { cellWidth: 11, halign: 'center' },
      10: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
      11: { cellWidth: 20 },
      12: { cellWidth: 19 },
      13: { cellWidth: contentWidth - 196 },
    },
    head: [
      [
        'Código OT',
        'Tanque',
        'EDT',
        'Actividad',
        'Estado',
        'Avance',
        'I. Res.',
        'II. SIAHO',
        'III. QA/QC',
        'IV. Frente',
        'Firmas',
        'Revisión / Alerta',
        'Últ. Registro',
        'Comentarios, Notas y Bitácora de Campo',
      ],
    ],
    body: auditRows.map((r) => [
      r.wo.otCode,
      r.wo.tank,
      r.wo.edt,
      r.archName,
      r.status,
      `${r.pct}%`,
      r.sigRes ? 'SI' : 'NO',
      r.sigSiaho ? 'SI' : 'NO',
      r.sigQaqc ? 'SI' : 'NO',
      r.sigFrente ? 'SI' : 'NO',
      `${r.prog.signatures}/4`,
      r.flagsText,
      r.updatedLabel,
      r.notesText,
    ]),
  });

  addPageFooters(doc, `Auditoría Notas y Firmas (${workOrders.length} OT)`, marginX);
  return doc.output('blob');
}

export function generateTrackingAuditPrintHtml({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
}: ConsolidatedHistoryInput): string {
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const rowsHtml = workOrders
    .map((wo) => {
      const arch = archetypeMap.get(wo.archetypeCode);
      const state = fieldStateMap[wo.otCode];
      const status = getOrderStatus(state);
      const prog = arch
        ? getOrderProgress(arch, state)
        : { checked: 0, total: 0, signatures: 0 };
      const pct = prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : 0;
      const notes = state?.notes?.trim() || '— Sin comentarios registrados —';
      const sigI = state?.signatures.residente ? 'SI' : 'NO';
      const sigII = state?.signatures.siaho ? 'SI' : 'NO';
      const sigIII = state?.signatures.qaqc ? 'SI' : 'NO';
      const sigIV = state?.signatures.frente ? 'SI' : 'NO';
      return `<tr>
        <td class="font-mono font-bold">${escapeHtml(wo.otCode)}</td>
        <td class="font-mono">${escapeHtml(wo.tank)}</td>
        <td class="font-mono">${escapeHtml(wo.edt)}</td>
        <td>${escapeHtml(arch?.shortName ?? wo.name)}</td>
        <td>${escapeHtml(status)}</td>
        <td class="text-right font-mono">${pct}%</td>
        <td class="text-center font-mono">${sigI}</td>
        <td class="text-center font-mono">${sigII}</td>
        <td class="text-center font-mono">${sigIII}</td>
        <td class="text-center font-mono">${sigIV}</td>
        <td class="text-center font-mono font-bold">${prog.signatures}/4</td>
        <td>${state?.needsReview ? 'SI' : 'NO'}</td>
        <td class="font-mono">${escapeHtml(formatIsoStampShort(state?.updatedAt))}</td>
        <td>${escapeHtml(notes)}</td>
      </tr>`;
    })
    .join('');

  return generateStatusReportPrintHtml(
    `
    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#0369a1;">${escapeHtml(
            INSTITUTIONAL_META.empresa
          )} · ${escapeHtml(INSTITUTIONAL_META.sistema)}</div>
          <h1 style="margin:4px 0;font-size:16px;">AUDITORÍA CONSOLIDADA DE COMENTARIOS, NOTAS Y FIRMAS (${workOrders.length} OT)</h1>
          <div style="font-size:11px;color:#475569;">
            Inicio Vigente: <strong>${escapeHtml(programStartDate)}</strong> · Planificadora Principal: <strong>${escapeHtml(INSTITUTIONAL_META.planificador)}</strong> · Ing. Residente: ${escapeHtml(
          INSTITUTIONAL_META.residente
        )}
          </div>
        </div>
        <img src="${escapeHtml(getOfficialLogoDataUrl() ?? INSTITUTIONAL_META.officialLogoPath)}" alt="${escapeHtml(INSTITUTIONAL_META.empresa)}" style="height:38px;max-height:38px;width:auto;background:#fff;border:1px solid #cbd5e1;border-radius:5px;padding:3px 5px;flex-shrink:0;" />
      </div>
      <div class="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>OT</th><th>Tanque</th><th>EDT</th><th>Actividad</th><th>Estado</th><th>Avance</th><th>I.Res</th><th>II.SIAHO</th><th>III.QA</th><th>IV.Frente</th><th>Firmas</th><th>Rev.</th><th>Últ. Reg.</th><th>Comentarios y Notas de Campo</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
    `,
    `Auditoría Notas y Firmas (${workOrders.length} OT)`
  );
}

export function generateTrackingAuditCsv(input: ConsolidatedHistoryInput): string {
  return generateConsolidatedHistoryCsv(input);
}

export function generateReviewDailyClosePdfBlob({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
}: ConsolidatedHistoryInput): Blob {
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;
  const marginX = 11;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - marginX * 2;
  const issuedStamp = formatIsoStampShort(new Date().toISOString());

  const reviewOrders = workOrders.filter((wo) =>
    Boolean(fieldStateMap[wo.otCode]?.needsReview)
  );

  let withNotesCount = 0;
  let hhAlertCount = 0;
  let expiryAlertCount = 0;
  const perTankCounts = {} as Record<TankId, number>;
  INSTITUTIONAL_META.tanques.forEach((tId) => {
    perTankCounts[tId] = 0;
  });

  const rows = reviewOrders.map((wo) => {
    const arch = archetypeMap.get(wo.archetypeCode);
    const state = fieldStateMap[wo.otCode];
    const status = getOrderStatus(state);
    const prog = arch
      ? getOrderProgress(arch, state)
      : { checked: 0, total: 0, signatures: 0 };
    const pct = prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : 0;
    const notesText = state?.notes?.trim() ?? '';
    const hasNotes = notesText.length > 0;
    if (hasNotes) withNotesCount += 1;

    perTankCounts[wo.tank] += 1;

    const dev = evaluateOrderHhDeviation(wo, arch, state);
    const exp = evaluateOrderExpiry48h(wo, state);
    if (dev.severity !== 'none') hhAlertCount += 1;
    if (exp.isExpiringUnder48h || exp.isOverdue) expiryAlertCount += 1;

    const contextFlags: string[] = [];
    if (exp.isExpiringUnder48h || exp.isOverdue) contextFlags.push(exp.urgencyLabel);
    if (dev.severity !== 'none') contextFlags.push(dev.reasonLabel);

    const pendingSigs: string[] = [];
    if (!state?.signatures.residente) pendingSigs.push('I.Res');
    if (!state?.signatures.siaho) pendingSigs.push('II.SIAHO');
    if (!state?.signatures.qaqc) pendingSigs.push('III.QA');
    if (!state?.signatures.frente) pendingSigs.push('IV.Frente');

    const observationBlock = hasNotes
      ? notesText
      : 'OT marcada En Revisión sin nota escrita aún — validar en reunión de cierre diario.';

    return {
      wo,
      archName: arch?.shortName ?? wo.name,
      status,
      pct,
      prog,
      pendingSigsLabel:
        pendingSigs.length === 0 ? '4/4 Firmadas' : `Faltan: ${pendingSigs.join(', ')}`,
      contextLabel: contextFlags.length > 0 ? contextFlags.join(' | ') : 'Sin desvío adicional',
      updatedLabel: formatIsoStampShort(state?.updatedAt),
      observationBlock,
    };
  });

  const revHeaderW = contentWidth - 34;

  // Header Banner (dynamically wrapped inside revHeaderW)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  const revEyebrow = doc.splitTextToSize(
    `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.sistema} · REUNIÓN DE CIERRE DIARIO`,
    revHeaderW
  ) as string[];
  doc.setFontSize(11.5);
  const revTitle = doc.splitTextToSize(
    "REPORTE DE OBSERVACIONES Y NOTAS DESTACADAS — ÓRDENES DE TRABAJO 'EN REVISIÓN'",
    revHeaderW
  ) as string[];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const revSub = doc.splitTextToSize(
    `Emisión Cierre Diario: ${issuedStamp} · Inicio Campaña: ${programStartDate} · Planificadora Principal: ${INSTITUTIONAL_META.planificador} · Ing. Residente: ${INSTITUTIONAL_META.residente} · OT En Revisión: ${reviewOrders.length}`,
    revHeaderW
  ) as string[];

  const bannerH = Math.max(
    21,
    5 + revEyebrow.length * 3.8 + revTitle.length * 4.8 + revSub.length * 3.6 + 3
  );
  doc.setFillColor(120, 53, 15);
  doc.rect(marginX, 10, contentWidth, bannerH, 'F');
  drawOfficialLogoInPdf(doc, marginX + contentWidth - 22.5, 13.2, 18.5, 12.5);

  let bannerCursorY = 14.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(253, 230, 138);
  doc.text(revEyebrow, marginX + 4, bannerCursorY);
  bannerCursorY += revEyebrow.length * 3.8 + 1;

  doc.setFontSize(11.5);
  doc.setTextColor(255, 255, 255);
  doc.text(revTitle, marginX + 4, bannerCursorY);
  bannerCursorY += revTitle.length * 4.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(254, 243, 199);
  doc.text(revSub, marginX + 4, bannerCursorY);

  // Executive KPI Summary for Daily Close Meeting
  autoTable(doc, {
    startY: 10 + bannerH + 3,
    margin: { top: 12, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.4,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [217, 119, 6],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: 7.2,
    },
    head: [
      [
        "Total OT 'En Revisión'",
        'Con Notas de Campo',
        `Por Tanque (${INSTITUTIONAL_META.tanques.length} Tanques)`,
        'Alertas Plazo (<48h / Venc.)',
        'Desviaciones de HH',
      ],
    ],
    body: [
      [
        `${reviewOrders.length} de ${workOrders.length} OT`,
        `${withNotesCount} con observaciones`,
        INSTITUTIONAL_META.tanques
          .map((tId) => `${tId.replace('T-', '')}:${perTankCounts[tId] ?? 0}`)
          .join(' · '),
        `${expiryAlertCount} OT`,
        `${hhAlertCount} OT`,
      ],
    ],
  });

  let bodyStartY = (doc.lastAutoTable?.finalY ?? 48) + 5;
  if (bodyStartY > doc.internal.pageSize.getHeight() - 40) {
    doc.addPage();
    bodyStartY = 14;
  }

  if (rows.length === 0) {
    autoTable(doc, {
      startY: bodyStartY,
      margin: { top: 12, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
      theme: 'grid',
      styles: {
        fontSize: 9,
        cellPadding: 6,
        textColor: [6, 95, 70],
        fillColor: [236, 253, 245],
        lineColor: [167, 243, 208],
        halign: 'center',
        fontStyle: 'bold',
        overflow: 'linebreak',
      },
      body: [
        [
          "Sin órdenes de trabajo marcadas 'En Revisión' al momento del cierre diario. Todos los frentes sin observaciones pendientes de revisión técnica.",
        ],
      ],
    });
  } else {
    autoTable(doc, {
      startY: bodyStartY,
      margin: { top: 12, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
      theme: 'grid',
      styles: {
        fontSize: 7,
        cellPadding: 2,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        overflow: 'linebreak',
        valign: 'top',
      },
      headStyles: {
        fillColor: [180, 83, 9],
        textColor: [255, 255, 255],
        fontSize: 7.2,
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 22, fontStyle: 'bold' },
        1: { cellWidth: 15 },
        2: { cellWidth: 42 },
        3: { cellWidth: 22 },
        4: { cellWidth: 30 },
        5: { cellWidth: 35 },
        6: { cellWidth: contentWidth - 166, fillColor: [255, 251, 235] },
      },
      head: [
        [
          'Código OT',
          'Tanque · EDT',
          'Actividad de Mantenimiento',
          'Estado · Avance',
          'Firmas Pendientes',
          'Alertas / Últ. Reg.',
          'Observaciones y Notas de Campo Destacadas',
        ],
      ],
      body: rows.map((r) => [
        r.wo.otCode,
        `${r.wo.tank}\nEDT ${r.wo.edt}`,
        r.archName,
        `En Revisión\n${r.status} (${r.pct}%)`,
        `${r.prog.signatures}/4\n${r.pendingSigsLabel}`,
        `${r.contextLabel}\nReg: ${r.updatedLabel}`,
        r.observationBlock,
      ]),
    });
  }

  addPageFooters(doc, `Cierre Diario — OT En Revisión (${reviewOrders.length} OT)`, marginX);
  return doc.output('blob');
}

export function generateReviewDailyClosePrintHtml({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
}: ConsolidatedHistoryInput): string {
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const reviewOrders = workOrders.filter((wo) =>
    Boolean(fieldStateMap[wo.otCode]?.needsReview)
  );
  const issuedStamp = formatIsoStampShort(new Date().toISOString());

  const rowsHtml =
    reviewOrders.length === 0
      ? `<tr><td colspan="7" style="text-align:center;padding:18px;font-weight:700;color:#065f46;background:#ecfdf5;">Sin órdenes marcadas 'En Revisión' al cierre diario.</td></tr>`
      : reviewOrders
          .map((wo) => {
            const arch = archetypeMap.get(wo.archetypeCode);
            const state = fieldStateMap[wo.otCode];
            const status = getOrderStatus(state);
            const prog = arch
              ? getOrderProgress(arch, state)
              : { checked: 0, total: 0, signatures: 0 };
            const pct = prog.total > 0 ? Math.round((prog.checked / prog.total) * 100) : 0;
            const notes =
              state?.notes?.trim() ||
              'OT marcada En Revisión sin nota escrita aún — validar en reunión de cierre diario.';
            const dev = evaluateOrderHhDeviation(wo, arch, state);
            const exp = evaluateOrderExpiry48h(wo, state);
            const alerts: string[] = [];
            if (exp.isExpiringUnder48h || exp.isOverdue) alerts.push(exp.urgencyLabel);
            if (dev.severity !== 'none') alerts.push(dev.reasonLabel);

            return `<tr>
              <td class="font-mono font-bold">${escapeHtml(wo.otCode)}</td>
              <td class="font-mono">${escapeHtml(wo.tank)} · ${escapeHtml(wo.edt)}</td>
              <td>${escapeHtml(arch?.shortName ?? wo.name)}</td>
              <td><strong>En Revisión</strong><br/>${escapeHtml(status)} (${pct}%)</td>
              <td class="font-mono">${prog.signatures}/4</td>
              <td>${escapeHtml(alerts.length > 0 ? alerts.join(' | ') : 'Sin desvío')}<br/><span class="font-mono" style="font-size:10px;color:#475569;">${escapeHtml(formatIsoStampShort(state?.updatedAt))}</span></td>
              <td style="background:#fffbeb;font-weight:600;">${escapeHtml(notes)}</td>
            </tr>`;
          })
          .join('');

  return generateStatusReportPrintHtml(
    `
    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:2px solid #78350f;padding-bottom:8px;margin-bottom:12px;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#b45309;">${escapeHtml(
            INSTITUTIONAL_META.empresa
          )} · REUNIÓN DE CIERRE DIARIO</div>
          <h1 style="margin:4px 0;font-size:16px;">OBSERVACIONES Y NOTAS DESTACADAS — OT 'EN REVISIÓN' (${reviewOrders.length})</h1>
          <div style="font-size:11px;color:#475569;">
            Emisión: <strong>${escapeHtml(issuedStamp)}</strong> · Inicio Vigente: <strong>${escapeHtml(programStartDate)}</strong> · Planificadora Principal: <strong>${escapeHtml(INSTITUTIONAL_META.planificador)}</strong> · Ing. Residente: ${escapeHtml(
          INSTITUTIONAL_META.residente
        )}
          </div>
        </div>
        <img src="${escapeHtml(getOfficialLogoDataUrl() ?? INSTITUTIONAL_META.officialLogoPath)}" alt="${escapeHtml(INSTITUTIONAL_META.empresa)}" style="height:38px;max-height:38px;width:auto;background:#fff;border:1px solid #cbd5e1;border-radius:5px;padding:3px 5px;flex-shrink:0;" />
      </div>
      <div class="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>OT</th><th>Tanque · EDT</th><th>Actividad</th><th>Estado</th><th>Firmas</th><th>Alertas / Registro</th><th>Observaciones y Notas de Campo Destacadas</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
    `,
    `Cierre Diario OT En Revisión (${reviewOrders.length})`
  );
}

/* ============================================================================
 * MONTHLY CONSOLIDATED MANAGEMENT KPI REPORT PDF / HTML / CSV (INDICADORES)
 * ============================================================================ */
export interface MonthlyKpiReportInput {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate?: string;
  monthKey: string; // 'YYYY-MM' or 'ALL'
  realHhOverrides?: RealHhOverrideMap;
  isProgramStarted?: boolean;
}

export type MaintenanceObjectiveStatus =
  | 'Cumplido'
  | 'En Progreso'
  | 'Atención'
  | 'En Espera';

export interface MaintenanceObjectiveItem {
  id: string;
  objective: string;
  category: string;
  target: string;
  actual: string;
  progressPct: number;
  status: MaintenanceObjectiveStatus;
  notes: string;
}

const SPANISH_MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function formatMonthKeyLabel(monthKey: string): string {
  if (monthKey === 'ALL') return 'Consolidado Integral de Campaña';
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${SPANISH_MONTH_NAMES[m - 1]} ${y}`;
}

export function getAvailableCampaignMonths(
  workOrders: WorkOrder[],
  referenceDate: Date = new Date()
): { key: string; label: string }[] {
  const monthSet = new Set<string>();
  const currentMonthKey = `${referenceDate.getFullYear()}-${String(
    referenceDate.getMonth() + 1
  ).padStart(2, '0')}`;
  monthSet.add(currentMonthKey);

  workOrders.forEach((wo) => {
    const startYm = wo.startDate.slice(0, 7);
    const endYm = wo.endDate.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(startYm)) monthSet.add(startYm);
    if (/^\d{4}-\d{2}$/.test(endYm)) monthSet.add(endYm);
  });

  const sortedMonths = Array.from(monthSet).sort();
  return [
    ...sortedMonths.map((key) => ({
      key,
      label: `${formatMonthKeyLabel(key)} (${key})`,
    })),
    {
      key: 'ALL',
      label: 'Consolidado Integral (Todos los Meses)',
    },
  ];
}

function getMonthBounds(monthKey: string): { startYmd: string; endYmd: string } {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) {
    return { startYmd: '0000-01-01', endYmd: '9999-12-31' };
  }
  const lastDay = new Date(y, m, 0).getDate();
  return {
    startYmd: `${y}-${String(m).padStart(2, '0')}-01`,
    endYmd: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function buildMonthlyKpiReportSummary({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate = INSTITUTIONAL_META.inicioCampana,
  monthKey,
  realHhOverrides = {},
  isProgramStarted = true,
}: MonthlyKpiReportInput) {
  const archetypeMap = new Map(archetypes.map((a) => [a.code, a]));
  const isAll = monthKey === 'ALL';
  const bounds = getMonthBounds(monthKey);
  const tankWindows = getTankWindowsForStart(programStartDate);
  const refNow = new Date();

  const monthOrders = isAll
    ? workOrders
    : workOrders.filter((wo) => {
        const overlapsSchedule =
          wo.startDate <= bounds.endYmd && wo.endDate >= bounds.startYmd;
        const st = fieldStateMap[wo.otCode];
        const updatedMonth = st?.updatedAt?.slice(0, 7);
        return overlapsSchedule || updatedMonth === monthKey;
      });

  const evaluateOrderMetrics = (wo: WorkOrder) => {
    const arch = archetypeMap.get(wo.archetypeCode);
    const st = fieldStateMap[wo.otCode];
    const status = getOrderStatus(st);
    const prog = arch
      ? getOrderProgress(arch, st)
      : { checked: 0, total: 0, signatures: 0 };
    const dev = evaluateOrderHhDeviation(wo, arch, st, refNow, isProgramStarted);
    const exp = evaluateOrderExpiry48h(wo, st, refNow, isProgramStarted);
    const realHh = dev.recordedHh !== null ? dev.recordedHh : dev.earnedHh;
    return { wo, arch, st, status, prog, dev, exp, realHh };
  };

  const monthEvaluated = monthOrders.map(evaluateOrderMetrics);
  const allEvaluated = workOrders.map(evaluateOrderMetrics);

  let monthCompleted = 0;
  let monthInProgress = 0;
  let monthScheduled = 0;
  let monthPlannedHh = 0;
  let monthEarnedHh = 0;
  let monthRealHh = 0;
  let monthStepsChecked = 0;
  let monthStepsTotal = 0;
  let monthSignatures = 0;

  monthEvaluated.forEach((item) => {
    monthPlannedHh += item.wo.hh;
    monthEarnedHh += item.dev.earnedHh;
    monthRealHh += item.realHh;
    monthStepsChecked += item.prog.checked;
    monthStepsTotal += item.prog.total;
    monthSignatures += item.prog.signatures;
    if (item.status === 'Completada') monthCompleted += 1;
    else if (item.status === 'En Ejecución') monthInProgress += 1;
    else monthScheduled += 1;
  });

  const allCompletedCount = allEvaluated.filter((i) => i.status === 'Completada').length;
  const allInProgressCount = allEvaluated.filter((i) => i.status === 'En Ejecución').length;
  const allPlannedHh = allEvaluated.reduce((s, i) => s + i.wo.hh, 0);
  const allEarnedHh = allEvaluated.reduce((s, i) => s + i.dev.earnedHh, 0);
  const allRealHh = Math.round(allEvaluated.reduce((s, i) => s + i.realHh, 0) * 10) / 10;
  const allSignaturesSigned = allEvaluated.reduce((s, i) => s + i.prog.signatures, 0);
  const allSignaturesTotal = allEvaluated.length * 4;
  const allSignaturesPct =
    allSignaturesTotal > 0 ? Math.round((allSignaturesSigned / allSignaturesTotal) * 100) : 0;

  const criticalDeviationsCount = allEvaluated.filter(
    (i) => i.dev.severity === 'critical'
  ).length;
  const warningDeviationsCount = allEvaluated.filter(
    (i) => i.dev.severity === 'warning'
  ).length;
  const expiring48hCount = allEvaluated.filter(
    (i) => i.exp.isExpiringUnder48h || i.exp.isOverdue
  ).length;

  // Per-Tank Man-Hours & Execution Breakdown (Selected Month + Campaign Accumulated)
  const perTank = INSTITUTIONAL_META.tanques.map((tank) => {
    const tankAll = allEvaluated.filter((i) => i.wo.tank === tank);
    const tankMonth = monthEvaluated.filter((i) => i.wo.tank === tank);
    const completedAll = tankAll.filter((i) => i.status === 'Completada').length;
    const inProgressAll = tankAll.filter((i) => i.status === 'En Ejecución').length;
    const monthCompletedTank = tankMonth.filter((i) => i.status === 'Completada').length;
    const monthInProgressTank = tankMonth.filter((i) => i.status === 'En Ejecución').length;

    const plannedHhTotal = tankAll.reduce((s, i) => s + i.wo.hh, 0);
    const monthPlannedTankHh = tankMonth.reduce((s, i) => s + i.wo.hh, 0);
    const monthEarnedTankHh = tankMonth.reduce((s, i) => s + i.dev.earnedHh, 0);
    const monthRealTankHh =
      Math.round(tankMonth.reduce((s, i) => s + i.realHh, 0) * 10) / 10;
    const earnedHhTotal = tankAll.reduce((s, i) => s + i.dev.earnedHh, 0);
    const realHhTotal = Math.round(tankAll.reduce((s, i) => s + i.realHh, 0) * 10) / 10;
    const deltaHh = Math.round((realHhTotal - earnedHhTotal) * 10) / 10;
    const compliancePct =
      tankAll.length > 0 ? Math.round((completedAll / tankAll.length) * 100) : 0;
    const monthCompliancePct =
      tankMonth.length > 0 ? Math.round((monthCompletedTank / tankMonth.length) * 100) : 0;
    const hhProgressPct =
      plannedHhTotal > 0 ? Math.round((earnedHhTotal / plannedHhTotal) * 100) : 0;
    const hhSharePct =
      allPlannedHh > 0 ? Math.round((plannedHhTotal / allPlannedHh) * 100) : 0;

    return {
      tank,
      ventanaInicio: tankWindows[tank].ventanaInicio,
      ventanaFin: tankWindows[tank].ventanaFin,
      totalOt: tankAll.length,
      monthOt: tankMonth.length,
      monthCompletedTank,
      monthInProgressTank,
      completedAll,
      inProgressAll,
      plannedHhTotal,
      monthPlannedTankHh,
      monthEarnedTankHh,
      monthRealTankHh,
      earnedHhTotal,
      realHhTotal,
      deltaHh,
      compliancePct,
      monthCompliancePct,
      hhProgressPct,
      hhSharePct,
    };
  });

  // Comparative Statistics: Preventive, Predictive & Corrective Maintenance
  const modalityIndicators = (['Preventivo', 'Predictivo', 'Correctivo'] as Modality[]).map(
    (modality) => {
      const modAll = allEvaluated.filter((i) => i.wo.modality === modality);
      const modMonth = monthEvaluated.filter((i) => i.wo.modality === modality);
      const completedAll = modAll.filter((i) => i.status === 'Completada').length;
      const inProgressAll = modAll.filter((i) => i.status === 'En Ejecución').length;
      const scheduledAll = modAll.length - completedAll - inProgressAll;
      const monthCompletedMod = modMonth.filter((i) => i.status === 'Completada').length;
      const monthInProgressMod = modMonth.filter((i) => i.status === 'En Ejecución').length;

      const plannedHh = modAll.reduce((s, i) => s + i.wo.hh, 0);
      const earnedHh = modAll.reduce((s, i) => s + i.dev.earnedHh, 0);
      const realHh = Math.round(modAll.reduce((s, i) => s + i.realHh, 0) * 10) / 10;

      const monthPlannedModHh = modMonth.reduce((s, i) => s + i.wo.hh, 0);
      const monthEarnedModHh = modMonth.reduce((s, i) => s + i.dev.earnedHh, 0);
      const monthRealModHh =
        Math.round(modMonth.reduce((s, i) => s + i.realHh, 0) * 10) / 10;

      const sigSigned = modAll.reduce((s, i) => s + i.prog.signatures, 0);
      const sigTotal = modAll.length * 4;
      const compliancePct =
        modAll.length > 0 ? Math.round((completedAll / modAll.length) * 100) : 0;
      const monthCompliancePct =
        modMonth.length > 0 ? Math.round((monthCompletedMod / modMonth.length) * 100) : 0;
      const hhProgressPct =
        plannedHh > 0 ? Math.round((earnedHh / plannedHh) * 100) : 0;
      const hhSharePct =
        allPlannedHh > 0 ? Math.round((plannedHh / allPlannedHh) * 100) : 0;
      const otSharePct =
        allEvaluated.length > 0 ? Math.round((modAll.length / allEvaluated.length) * 100) : 0;
      const efficiencyPct =
        realHh > 0 ? Math.min(200, Math.round((earnedHh / realHh) * 100)) : 0;
      const deltaHh = Math.round((realHh - earnedHh) * 10) / 10;
      const sigPct = sigTotal > 0 ? Math.round((sigSigned / sigTotal) * 100) : 0;
      const hasCritical = modAll.some((i) => i.dev.severity === 'critical');

      let indicatorStatus = 'Programado / En Espera';
      if (!isProgramStarted && completedAll === 0 && inProgressAll === 0 && realHh === 0) {
        indicatorStatus = 'Sin Iniciar (En 0)';
      } else if (compliancePct >= 85) {
        indicatorStatus = 'Óptimo / En Meta';
      } else if (hasCritical) {
        indicatorStatus = 'Atención (Desvío HH/Plazo)';
      } else if (completedAll > 0 || inProgressAll > 0) {
        indicatorStatus = 'En Ejecución Activa';
      }

      return {
        modality,
        totalOt: modAll.length,
        monthOt: modMonth.length,
        monthCompletedMod,
        monthInProgressMod,
        monthPlannedModHh,
        monthEarnedModHh,
        monthRealModHh,
        monthCompliancePct,
        completedAll,
        inProgressAll,
        scheduledAll,
        compliancePct,
        plannedHh,
        earnedHh,
        realHh,
        deltaHh,
        hhProgressPct,
        hhSharePct,
        otSharePct,
        efficiencyPct,
        sigPct,
        indicatorStatus,
      };
    }
  );

  // Statistical Breakdown by EDT Phase
  const phaseStats = PHASE_GROUPS.map((phase) => {
    const phMonth = monthEvaluated.filter((i) => i.wo.phaseId === phase.id);
    const phAll = allEvaluated.filter((i) => i.wo.phaseId === phase.id);
    const completedAll = phAll.filter((i) => i.status === 'Completada').length;
    const inProgressAll = phAll.filter((i) => i.status === 'En Ejecución').length;
    const plannedHhAll = phAll.reduce((s, i) => s + i.wo.hh, 0);
    const earnedHhAll = phAll.reduce((s, i) => s + i.dev.earnedHh, 0);
    const pct = phAll.length > 0 ? Math.round((completedAll / phAll.length) * 100) : 0;
    return {
      edt: phase.isRoutine ? 'RUTINAS' : `EDT ${phase.edt}`,
      title: phase.shortTitle,
      monthOt: phMonth.length,
      totalOt: phAll.length,
      completedAll,
      inProgressAll,
      plannedHhAll,
      earnedHhAll,
      pct,
    };
  });

  // Specialty comparison (Campaign 8 Tanks)
  const specialtyRows = buildSpecialtyHhComparison(
    workOrders,
    archetypeMap,
    fieldStateMap,
    'Campana8Tanques',
    realHhOverrides
  );

  const monthCompliancePct =
    monthEvaluated.length > 0
      ? Math.round((monthCompleted / monthEvaluated.length) * 100)
      : 0;
  const campaignCompliancePct =
    allEvaluated.length > 0 ? Math.round((allCompletedCount / allEvaluated.length) * 100) : 0;
  const hhEfficiencyPct =
    allRealHh > 0 ? Math.min(200, Math.round((allEarnedHh / allRealHh) * 100)) : 0;

  const prevMod = modalityIndicators.find((m) => m.modality === 'Preventivo');
  const predMod = modalityIndicators.find((m) => m.modality === 'Predictivo');
  const corrMod = modalityIndicators.find((m) => m.modality === 'Correctivo');

  const resolveObjectiveStatus = (
    pct: number,
    targetThreshold: number,
    hasActivity: boolean,
    forceAttention = false
  ): MaintenanceObjectiveStatus => {
    if (!isProgramStarted && !hasActivity) return 'En Espera';
    if (forceAttention) return 'Atención';
    if (pct >= targetThreshold) return 'Cumplido';
    if (hasActivity || isProgramStarted) return 'En Progreso';
    return 'En Espera';
  };

  const maintenanceObjectives: MaintenanceObjectiveItem[] = [
    {
      id: 'obj-month-ot',
      objective: `Cumplimiento Físico del Período (${formatMonthKeyLabel(monthKey)})`,
      category: 'Planificación Mensual',
      target: '≥ 85% OT cerradas del mes',
      actual: `${monthCompliancePct}% (${monthCompleted}/${monthEvaluated.length} OT)`,
      progressPct: monthCompliancePct,
      status: resolveObjectiveStatus(
        monthCompliancePct,
        85,
        monthCompleted > 0 || monthInProgress > 0
      ),
      notes:
        monthEvaluated.length === 0
          ? 'Sin órdenes programadas en este mes.'
          : `${monthInProgress} OT en ejecución · ${monthScheduled} programadas.`,
    },
    {
      id: 'obj-campaign-ot',
      objective: `Avance Global de Campaña (${INSTITUTIONAL_META.tanques.length} Tanques)`,
      category: 'Alcance Mayor',
      target: `100% al cierre de ${INSTITUTIONAL_META.totalCampanaDias} días`,
      actual: `${campaignCompliancePct}% (${allCompletedCount}/${allEvaluated.length} OT)`,
      progressPct: campaignCompliancePct,
      status: resolveObjectiveStatus(
        campaignCompliancePct,
        100,
        allCompletedCount > 0 || allInProgressCount > 0
      ),
      notes: `${allInProgressCount} OT activas en campo de ${allEvaluated.length} totales.`,
    },
    {
      id: 'obj-hh-ev',
      objective: 'Eficiencia de Horas-Hombre (Valor Ganado EV vs. Real)',
      category: 'Productividad HH',
      target: '≥ 90% eficiencia (Δ ≤ +8%)',
      actual:
        allRealHh > 0
          ? `${hhEfficiencyPct}% (${allEarnedHh.toLocaleString('es-VE')} EV / ${allRealHh.toLocaleString('es-VE')} Real)`
          : '0% (0 HH ejecutadas)',
      progressPct: Math.min(100, hhEfficiencyPct),
      status: resolveObjectiveStatus(
        hhEfficiencyPct,
        90,
        allEarnedHh > 0 || allRealHh > 0,
        allRealHh > 0 && hhEfficiencyPct < 80
      ),
      notes: `Planificado total: ${allPlannedHh.toLocaleString('es-VE')} HH.`,
    },
    {
      id: 'obj-preventivo',
      objective: 'Mantenimiento Preventivo (Saneamiento, LOTO, Sellos y Epóxico)',
      category: 'Confiabilidad Preventiva',
      target: '≥ 90% cumplimiento',
      actual: `${prevMod?.compliancePct ?? 0}% (${prevMod?.completedAll ?? 0}/${prevMod?.totalOt ?? 0} OT)`,
      progressPct: prevMod?.compliancePct ?? 0,
      status: resolveObjectiveStatus(
        prevMod?.compliancePct ?? 0,
        90,
        (prevMod?.completedAll ?? 0) > 0 || (prevMod?.inProgressAll ?? 0) > 0
      ),
      notes: `${(prevMod?.plannedHh ?? 0).toLocaleString('es-VE')} HH asignadas (${prevMod?.hhSharePct ?? 0}% de carga).`,
    },
    {
      id: 'obj-predictivo',
      objective: 'Mantenimiento Predictivo (NDT UT/MFL/PAUT y Rutinas CBM)',
      category: 'Integridad API 653',
      target: '≥ 95% inspección oportuna',
      actual: `${predMod?.compliancePct ?? 0}% (${predMod?.completedAll ?? 0}/${predMod?.totalOt ?? 0} OT)`,
      progressPct: predMod?.compliancePct ?? 0,
      status: resolveObjectiveStatus(
        predMod?.compliancePct ?? 0,
        95,
        (predMod?.completedAll ?? 0) > 0 || (predMod?.inProgressAll ?? 0) > 0
      ),
      notes: `${(predMod?.plannedHh ?? 0).toLocaleString('es-VE')} HH asignadas (${predMod?.hhSharePct ?? 0}% de carga).`,
    },
    {
      id: 'obj-correctivo',
      objective: 'Mantenimiento Correctivo (Soldadura ASME IX e Hidrostática)',
      category: 'Reparación Mayor',
      target: '≥ 85% sin retrabajos',
      actual: `${corrMod?.compliancePct ?? 0}% (${corrMod?.completedAll ?? 0}/${corrMod?.totalOt ?? 0} OT)`,
      progressPct: corrMod?.compliancePct ?? 0,
      status: resolveObjectiveStatus(
        corrMod?.compliancePct ?? 0,
        85,
        (corrMod?.completedAll ?? 0) > 0 || (corrMod?.inProgressAll ?? 0) > 0
      ),
      notes: `${(corrMod?.plannedHh ?? 0).toLocaleString('es-VE')} HH asignadas (${corrMod?.hhSharePct ?? 0}% de carga).`,
    },
    {
      id: 'obj-qaqc-sigs',
      objective: 'Trazabilidad QA/QC, SIAHO y Liberaciones (Firmas I–IV)',
      category: 'Aseguramiento Calidad',
      target: '100% firmas en OT cerradas',
      actual: `${allSignaturesPct}% (${allSignaturesSigned}/${allSignaturesTotal} firmas)`,
      progressPct: allSignaturesPct,
      status: resolveObjectiveStatus(
        allSignaturesPct,
        85,
        allSignaturesSigned > 0
      ),
      notes: `Niveles I–IV (Residente, SIAHO, QA/QC, Supervisor de Frente).`,
    },
    {
      id: 'obj-risk-ctrl',
      objective: 'Control de Desviaciones Críticas de HH y Plazos (<48h)',
      category: 'Control de Riesgo',
      target: '0 alertas críticas activas',
      actual: `${criticalDeviationsCount} críticas · ${warningDeviationsCount} desvíos · ${expiring48hCount} <48h`,
      progressPct: criticalDeviationsCount === 0 ? 100 : Math.max(0, 100 - criticalDeviationsCount * 15),
      status: !isProgramStarted
        ? 'En Espera'
        : criticalDeviationsCount > 0 || expiring48hCount > 0
          ? 'Atención'
          : warningDeviationsCount > 0
            ? 'En Progreso'
            : 'Cumplido',
      notes: !isProgramStarted
        ? 'Programa sin iniciar: conteo base en 0.'
        : 'Monitoreo continuo contra ventana Fast-Tracking +14d.',
    },
  ];

  const metCount = maintenanceObjectives.filter((o) => o.status === 'Cumplido').length;
  const inProgressObjCount = maintenanceObjectives.filter((o) => o.status === 'En Progreso').length;
  const riskCount = maintenanceObjectives.filter((o) => o.status === 'Atención').length;
  const waitingCount = maintenanceObjectives.filter((o) => o.status === 'En Espera').length;

  let overallVerdict = 'En Progreso Controlado';
  if (!isProgramStarted && allCompletedCount === 0 && allInProgressCount === 0) {
    overallVerdict = 'Programa Sin Iniciar (Línea Base en 0)';
  } else if (metCount >= 6 && riskCount === 0) {
    overallVerdict = 'Cumplimiento Satisfactorio de Objetivos';
  } else if (riskCount > 0) {
    overallVerdict = `Requiere Acción Correctiva (${riskCount} objetivo(s) en atención)`;
  }

  // Realized & Active Activities List (completed + in-progress across month or campaign)
  const statusRank: Record<OrderStatus, number> = {
    Completada: 0,
    'En Ejecución': 1,
    Programada: 2,
  };
  const prioritizedMonthlyActivities = [...monthEvaluated].sort(
    (a, b) =>
      statusRank[a.status] - statusRank[b.status] ||
      a.wo.startDay - b.wo.startDay ||
      a.wo.otCode.localeCompare(b.wo.otCode)
  );

  return {
    monthKey,
    monthLabel: formatMonthKeyLabel(monthKey),
    programStartDate,
    isProgramStarted,
    monthStats: {
      totalMonthOt: monthEvaluated.length,
      completedMonth: monthCompleted,
      inProgressMonth: monthInProgress,
      scheduledMonth: monthScheduled,
      monthPlannedHh,
      monthEarnedHh,
      monthRealHh: Math.round(monthRealHh * 10) / 10,
      monthCompliancePct,
      monthStepsPct:
        monthStepsTotal > 0 ? Math.round((monthStepsChecked / monthStepsTotal) * 100) : 0,
      monthSignaturesPct:
        monthEvaluated.length > 0
          ? Math.round((monthSignatures / (monthEvaluated.length * 4)) * 100)
          : 0,
    },
    campaignStats: {
      totalOt: allEvaluated.length,
      completedAll: allCompletedCount,
      inProgressAll: allInProgressCount,
      scheduledAll: allEvaluated.length - allCompletedCount - allInProgressCount,
      allPlannedHh,
      allEarnedHh,
      allRealHh,
      campaignCompliancePct,
      hhEfficiencyPct,
      allSignaturesPct,
      criticalDeviationsCount,
      warningDeviationsCount,
    },
    perTank,
    modalityIndicators,
    maintenanceObjectives,
    objectivesSummary: {
      metCount,
      inProgressCount: inProgressObjCount,
      riskCount,
      waitingCount,
      totalCount: maintenanceObjectives.length,
      overallVerdict,
    },
    phaseStats,
    specialtyRows,
    prioritizedMonthlyActivities,
  };
}

export function generateMonthlyKpiPdfBlob(input: MonthlyKpiReportInput): Blob {
  const summary = buildMonthlyKpiReportSummary(input);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  const issuedStamp = formatIsoStampShort(new Date().toISOString());

  // Header
  const kpiLogoW = drawOfficialLogoInPdf(doc, pageWidth - marginX - 18.5, 9.5, 18.5, 12.5);
  const kpiHeaderW = contentWidth - (kpiLogoW > 0 ? kpiLogoW + 5 : 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161);
  const kpiEyebrow = doc.splitTextToSize(
    `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.sistema} · INDICADORES DE GESTIÓN`,
    kpiHeaderW
  ) as string[];
  doc.text(kpiEyebrow, marginX, 12);

  let kpiY = 12 + kpiEyebrow.length * 4 + 1.5;
  doc.setFontSize(11.2);
  doc.setTextColor(15, 23, 42);
  const kpiTitle = doc.splitTextToSize(
    `INFORME MENSUAL CONSOLIDADO DE INDICADORES DE GESTIÓN (${summary.monthLabel.toUpperCase()})`,
    kpiHeaderW
  ) as string[];
  doc.text(kpiTitle, marginX, kpiY);

  kpiY += kpiTitle.length * 4.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  const kpiSub = doc.splitTextToSize(
    `Período: ${summary.monthLabel} (${summary.monthKey}) · Estado: ${
      summary.isProgramStarted ? `Activo desde ${summary.programStartDate}` : `Sin Iniciar (Base ${summary.programStartDate})`
    } · Planificadora Principal: ${INSTITUTIONAL_META.planificador} · Ing. Residente: ${INSTITUTIONAL_META.residente} · Emisión: ${issuedStamp}`,
    kpiHeaderW
  ) as string[];
  doc.text(kpiSub, marginX, kpiY);

  // Executive Period vs Campaign Strip
  autoTable(doc, {
    startY: Math.max(27, kpiY + kpiSub.length * 3.8 + 2),
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 7.1,
      cellPadding: 1.6,
      halign: 'center',
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 6.7 },
    columnStyles: {
      0: { cellWidth: contentWidth - 160, halign: 'left', fontStyle: 'bold' },
      1: { cellWidth: 17 },
      2: { cellWidth: 20 },
      3: { cellWidth: 18 },
      4: { cellWidth: 18 },
      5: { cellWidth: 18 },
      6: { cellWidth: 23 },
      7: { cellWidth: 23 },
      8: { cellWidth: 23 },
    },
    head: [
      [
        'Alcance / Corte',
        'OT Activas',
        'Realizadas (100%)',
        'En Ejecución',
        'Programadas',
        '% Cumpl. OT',
        'HH Planificadas',
        'HH Ganadas (EV)',
        'HH Reales Reg.',
      ],
    ],
    body: [
      [
        `Mes (${summary.monthKey})`,
        `${summary.monthStats.totalMonthOt}`,
        `${summary.monthStats.completedMonth}`,
        `${summary.monthStats.inProgressMonth}`,
        `${summary.monthStats.scheduledMonth}`,
        `${summary.monthStats.monthCompliancePct}%`,
        `${summary.monthStats.monthPlannedHh.toLocaleString('es-VE')}`,
        `${summary.monthStats.monthEarnedHh.toLocaleString('es-VE')}`,
        `${summary.monthStats.monthRealHh.toLocaleString('es-VE')}`,
      ],
      [
        'Campaña Completa',
        `${summary.campaignStats.totalOt}`,
        `${summary.campaignStats.completedAll}`,
        `${summary.campaignStats.inProgressAll}`,
        `${summary.campaignStats.scheduledAll}`,
        `${summary.campaignStats.campaignCompliancePct}%`,
        `${summary.campaignStats.allPlannedHh.toLocaleString('es-VE')}`,
        `${summary.campaignStats.allEarnedHh.toLocaleString('es-VE')}`,
        `${summary.campaignStats.allRealHh.toLocaleString('es-VE')}`,
      ],
    ],
  });

  // 1. Comparative Statistics: Preventive / Predictive / Corrective
  let modY = (doc.lastAutoTable?.finalY ?? 48) + 5;
  if (modY > pageHeight - 48) {
    doc.addPage();
    modY = 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const modHeading = doc.splitTextToSize(
    '1. ESTADÍSTICAS COMPARATIVAS POR MODALIDAD (PREVENTIVO · PREDICTIVO · CORRECTIVO)',
    contentWidth
  ) as string[];
  doc.text(modHeading, marginX, modY);

  autoTable(doc, {
    startY: modY + modHeading.length * 4 + 1,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 6.7,
      cellPadding: 1.4,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontSize: 6.4 },
    columnStyles: {
      0: { cellWidth: 19, fontStyle: 'bold' },
      1: { cellWidth: 15, halign: 'center' },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 13, halign: 'right' },
      4: { cellWidth: 17, halign: 'right' },
      5: { cellWidth: 17, halign: 'right' },
      6: { cellWidth: 17, halign: 'right' },
      7: { cellWidth: 17, halign: 'right' },
      8: { cellWidth: 14, halign: 'right' },
      9: { cellWidth: 14, halign: 'right' },
      10: { cellWidth: contentWidth - 159 },
    },
    head: [
      [
        'Modalidad',
        'OT Mes / Tot',
        'Realiz. (Mes/Tot)',
        '% Carga HH',
        'HH Plan. Mes',
        'HH Plan. Tot',
        'HH Gan. (EV)',
        'HH Reales',
        '% Cumpl. OT',
        'Firmas I–IV',
        'Estado Comparativo',
      ],
    ],
    body: summary.modalityIndicators.map((m) => [
      m.modality,
      `${m.monthOt} / ${m.totalOt}`,
      `${m.monthCompletedMod} / ${m.completedAll}`,
      `${m.hhSharePct}%`,
      `${m.monthPlannedModHh.toLocaleString('es-VE')}`,
      `${m.plannedHh.toLocaleString('es-VE')}`,
      `${m.earnedHh.toLocaleString('es-VE')}`,
      `${m.realHh.toLocaleString('es-VE')}`,
      `${m.compliancePct}%`,
      `${m.sigPct}%`,
      m.indicatorStatus,
    ]),
  });

  // Compact vector comparative bar chart for Preventivo / Predictivo / Correctivo
  let barBoxY = (doc.lastAutoTable?.finalY ?? 85) + 3;
  if (barBoxY + 23 > pageHeight - 20) {
    doc.addPage();
    barBoxY = 16;
  }
  const boxW = contentWidth;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(marginX, barBoxY, boxW, 20.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(51, 65, 85);
  doc.text(
    'Comparativa Visual: Distribución de Carga HH vs. Cumplimiento Físico por Modalidad',
    marginX + 3,
    barBoxY + 4.5,
    { maxWidth: boxW - 6 }
  );

  const modalityColors: Record<Modality, [number, number, number]> = {
    Preventivo: [3, 105, 161],
    Predictivo: [79, 70, 229],
    Correctivo: [217, 119, 6],
  };

  summary.modalityIndicators.forEach((m, idx) => {
    const rowY = barBoxY + 7.5 + idx * 4.2;
    const [r, g, b] = modalityColors[m.modality];
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    doc.text(m.modality, marginX + 3, rowY + 2.3, { maxWidth: 20 });

    // Bar 1: HH Share (carga HH) — strictly within left half
    const shareTrackX = marginX + 24;
    const trackW = 36;
    doc.setFillColor(226, 232, 240);
    doc.rect(shareTrackX, rowY, trackW, 2.5, 'F');
    doc.setFillColor(r, g, b);
    doc.rect(shareTrackX, rowY, (trackW * Math.min(100, m.hhSharePct)) / 100, 2.5, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Carga ${m.hhSharePct}% (${m.plannedHh.toLocaleString('es-VE')} HH)`,
      shareTrackX + trackW + 2,
      rowY + 2.2,
      { maxWidth: 34 }
    );

    // Bar 2: Compliance % — strictly inside marginX + boxW - 3
    const compTrackX = marginX + 98;
    const compTrackW = 36;
    doc.setFillColor(226, 232, 240);
    doc.rect(compTrackX, rowY, compTrackW, 2.5, 'F');
    doc.setFillColor(5, 150, 105);
    doc.rect(compTrackX, rowY, (compTrackW * Math.min(100, m.compliancePct)) / 100, 2.5, 'F');
    doc.text(
      `Avance ${m.compliancePct}% (${m.completedAll}/${m.totalOt} OT)`,
      compTrackX + compTrackW + 2,
      rowY + 2.2,
      { maxWidth: boxW - 139 }
    );
  });

  // 2. Breakdown of Man-Hours per Tank (8 Guatire Tanks)
  let tankY = barBoxY + 25;
  if (tankY > pageHeight - 48) {
    doc.addPage();
    tankY = 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const tankHeading = doc.splitTextToSize(
    `2. DESGLOSE DE HORAS-HOMBRE POR TANQUE (${INSTITUTIONAL_META.tanques.join(' · ')})`,
    contentWidth
  ) as string[];
  doc.text(tankHeading, marginX, tankY);

  autoTable(doc, {
    startY: tankY + tankHeading.length * 4 + 1,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 6.8,
      cellPadding: 1.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [3, 105, 161], textColor: [255, 255, 255], fontSize: 6.5 },
    columnStyles: {
      0: { cellWidth: 15, fontStyle: 'bold' },
      1: { cellWidth: 31 },
      2: { cellWidth: 17, halign: 'center' },
      3: { cellWidth: 17, halign: 'right' },
      4: { cellWidth: 17, halign: 'right' },
      5: { cellWidth: 17, halign: 'right' },
      6: { cellWidth: 17, halign: 'right' },
      7: { cellWidth: 17, halign: 'right' },
      8: { cellWidth: 13, halign: 'right' },
      9: { cellWidth: contentWidth - 161, halign: 'center' },
    },
    head: [
      [
        'Tanque',
        'Ventana Frente',
        'OT Mes / Tot',
        'HH Plan. Mes',
        'HH Real Mes',
        'HH Plan. Tot',
        'HH Gan. (EV)',
        'HH Reales Tot',
        'Δ HH',
        'Cumpl. Físico',
      ],
    ],
    body: [
      ...summary.perTank.map((t) => [
        t.tank,
        `${t.ventanaInicio} → ${t.ventanaFin}`,
        `${t.monthOt} / ${t.totalOt}`,
        `${t.monthPlannedTankHh.toLocaleString('es-VE')}`,
        `${t.monthRealTankHh.toLocaleString('es-VE')}`,
        `${t.plannedHhTotal.toLocaleString('es-VE')}`,
        `${t.earnedHhTotal.toLocaleString('es-VE')}`,
        `${t.realHhTotal.toLocaleString('es-VE')}`,
        `${t.deltaHh > 0 ? `+${t.deltaHh}` : t.deltaHh}`,
        `${t.compliancePct}% (${t.hhProgressPct}% HH)`,
      ]),
      [
        { content: 'TOTAL CONSOLIDADO', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        { content: `Campaña ${INSTITUTIONAL_META.tanques.length} Tanques`, styles: { fillColor: [241, 245, 249] } },
        {
          content: `${summary.monthStats.totalMonthOt} / ${summary.campaignStats.totalOt}`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
        },
        {
          content: `${summary.monthStats.monthPlannedHh.toLocaleString('es-VE')}`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
        },
        {
          content: `${summary.monthStats.monthRealHh.toLocaleString('es-VE')}`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
        },
        {
          content: `${summary.campaignStats.allPlannedHh.toLocaleString('es-VE')}`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
        },
        {
          content: `${summary.campaignStats.allEarnedHh.toLocaleString('es-VE')}`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
        },
        {
          content: `${summary.campaignStats.allRealHh.toLocaleString('es-VE')}`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
        },
        {
          content: `${
            Math.round((summary.campaignStats.allRealHh - summary.campaignStats.allEarnedHh) * 10) / 10
          }`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
        },
        {
          content: `${summary.campaignStats.campaignCompliancePct}%`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
        },
      ],
    ],
  });

  // 3. Maintenance Objectives Compliance Summary
  let objY = (doc.lastAutoTable?.finalY ?? 145) + 5;
  if (objY > pageHeight - 48) {
    doc.addPage();
    objY = 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const objHeading = doc.splitTextToSize(
    `3. RESUMEN DE CUMPLIMIENTO DE OBJETIVOS DE MANTENIMIENTO (${summary.objectivesSummary.metCount}/${summary.objectivesSummary.totalCount} EN META)`,
    contentWidth
  ) as string[];
  doc.text(objHeading, marginX, objY);

  objY += objHeading.length * 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(71, 85, 105);
  const objSub = doc.splitTextToSize(
    `Dictamen del Período: ${summary.objectivesSummary.overallVerdict} · Cumplidos: ${summary.objectivesSummary.metCount} · En Progreso: ${summary.objectivesSummary.inProgressCount} · Atención: ${summary.objectivesSummary.riskCount} · En Espera: ${summary.objectivesSummary.waitingCount}`,
    contentWidth
  ) as string[];
  doc.text(objSub, marginX, objY);

  autoTable(doc, {
    startY: objY + objSub.length * 3.6 + 1.5,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 6.9,
      cellPadding: 1.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 6.8 },
    columnStyles: {
      0: { cellWidth: 44, fontStyle: 'bold' },
      1: { cellWidth: 31 },
      2: { cellWidth: 34 },
      3: { cellWidth: 22, fontStyle: 'bold' },
      4: { cellWidth: contentWidth - 131 },
    },
    head: [['Objetivo de Mantenimiento', 'Meta / Estándar', 'Resultado Medido', 'Estado', 'Observación Técnica']],
    body: summary.maintenanceObjectives.map((obj) => [
      obj.objective,
      obj.target,
      obj.actual,
      obj.status,
      obj.notes,
    ]),
  });

  // 4. Statistical Summary by EDT Phase & Specialties
  const phaseY = (doc.lastAutoTable?.finalY ?? 195) + 5;
  const safePhaseY = phaseY > pageHeight - 50 ? (() => { doc.addPage(); return 16; })() : phaseY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const phaseHeading = doc.splitTextToSize(
    '4. RESUMEN ESTADÍSTICO POR FASES EDT Y ESPECIALIDADES',
    contentWidth
  ) as string[];
  doc.text(phaseHeading, marginX, safePhaseY);

  autoTable(doc, {
    startY: safePhaseY + phaseHeading.length * 4 + 1,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 6.9,
      cellPadding: 1.4,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 6.7 },
    columnStyles: {
      0: { cellWidth: 21, fontStyle: 'bold' },
      1: { cellWidth: contentWidth - 143 },
      2: { cellWidth: 14, halign: 'center' },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 18, halign: 'center' },
      5: { cellWidth: 16, halign: 'center' },
      6: { cellWidth: 21, halign: 'right' },
      7: { cellWidth: 22, halign: 'right' },
      8: { cellWidth: 17, halign: 'right', fontStyle: 'bold' },
    },
    head: [['EDT', 'Fase Operativa', 'OT Mes', 'OT Tot.', 'Realizadas', 'En Ejec.', 'HH Plan.', 'HH Ganadas', '% Avance']],
    body: summary.phaseStats.map((p) => [
      p.edt,
      p.title,
      `${p.monthOt}`,
      `${p.totalOt}`,
      `${p.completedAll}`,
      `${p.inProgressAll}`,
      `${p.plannedHhAll.toLocaleString('es-VE')}`,
      `${p.earnedHhAll.toLocaleString('es-VE')}`,
      `${p.pct}%`,
    ]),
  });

  // 5. Consolidated Table of Activities in the Selected Month
  const actsY = (doc.lastAutoTable?.finalY ?? 220) + 5;
  const safeActsY = actsY > pageHeight - 45 ? (() => { doc.addPage(); return 16; })() : actsY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const actsHeading = doc.splitTextToSize(
    `5. DETALLE CONSOLIDADO DE ACTIVIDADES DEL PERÍODO (${summary.prioritizedMonthlyActivities.length} OT)`,
    contentWidth
  ) as string[];
  doc.text(actsHeading, marginX, safeActsY);

  autoTable(doc, {
    startY: safeActsY + actsHeading.length * 4 + 1,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      fontSize: 6.6,
      cellPadding: 1.4,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [3, 105, 161], textColor: [255, 255, 255], fontSize: 6.5 },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold' },
      1: { cellWidth: 14 },
      2: { cellWidth: 12 },
      3: { cellWidth: contentWidth - 145 },
      4: { cellWidth: 20 },
      5: { cellWidth: 14, halign: 'right' },
      6: { cellWidth: 14, halign: 'right' },
      7: { cellWidth: 14, halign: 'right' },
      8: { cellWidth: 13, halign: 'center' },
      9: { cellWidth: 22 },
    },
    head: [['Código OT', 'Tanque', 'EDT', 'Actividad', 'Modalidad', 'HH Plan', 'HH Real', 'Avance', 'Firmas', 'Estado']],
    body:
      summary.prioritizedMonthlyActivities.length > 0
        ? summary.prioritizedMonthlyActivities.map((item) => [
            item.wo.otCode,
            item.wo.tank,
            item.wo.edt,
            item.arch?.shortName ?? item.wo.name,
            item.wo.modality,
            `${item.wo.hh}`,
            `${item.realHh}`,
            `${item.dev.actualProgressPct}%`,
            `${item.prog.signatures}/4`,
            item.status,
          ])
        : [
            [
              {
                content: `Sin actividades programadas o actualizadas dentro del mes ${summary.monthLabel}.`,
                colSpan: 10,
                styles: { halign: 'center', textColor: [71, 85, 105] },
              },
            ],
          ],
  });

  // Signature Footer
  let sigY = (doc.lastAutoTable?.finalY ?? 220) + 10;
  if (sigY > pageHeight - 36) {
    doc.addPage();
    sigY = 22;
  }
  const colW = contentWidth / 3;
  [
    `${INSTITUTIONAL_META.residente} — Ing. Residente`,
    `${INSTITUTIONAL_META.planificador} — Planificadora Principal`,
    `Aseguramiento QA/QC (${INSTITUTIONAL_META.selloCodigo})`,
  ].forEach((label, idx) => {
    const x = marginX + idx * colW;
    doc.setDrawColor(148, 163, 184);
    doc.line(x + 2, sigY + 8, x + colW - 4, sigY + 8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(15, 23, 42);
    const sigLines = doc.splitTextToSize(label, colW - 6) as string[];
    doc.text(sigLines, x + 2, sigY + 12);
  });

  addPageFooters(doc, `Reporte Mensual KPIs (${summary.monthLabel})`, marginX);
  return doc.output('blob');
}

export function generateMonthlyKpiPrintHtml(input: MonthlyKpiReportInput): string {
  const summary = buildMonthlyKpiReportSummary(input);
  const issuedStamp = formatIsoStampShort(new Date().toISOString());

  const modalityRowsHtml = summary.modalityIndicators
    .map(
      (m) => `<tr>
        <td class="font-bold">${escapeHtml(m.modality)}</td>
        <td class="text-center font-mono">${m.monthOt} / ${m.totalOt}</td>
        <td class="text-center font-mono">${m.monthCompletedMod} / ${m.completedAll}</td>
        <td class="text-center font-mono">${m.hhSharePct}%</td>
        <td class="text-right font-mono">${m.monthPlannedModHh.toLocaleString('es-VE')} HH</td>
        <td class="text-right font-mono">${m.plannedHh.toLocaleString('es-VE')} HH</td>
        <td class="text-right font-mono">${m.earnedHh.toLocaleString('es-VE')} HH</td>
        <td class="text-right font-mono font-bold">${m.realHh.toLocaleString('es-VE')} HH</td>
        <td class="text-center font-mono font-bold">${m.compliancePct}%</td>
        <td class="text-center font-mono">${m.sigPct}%</td>
        <td class="font-bold">${escapeHtml(m.indicatorStatus)}</td>
      </tr>`
    )
    .join('');

  const tankRowsHtml = summary.perTank
    .map(
      (t) => `<tr>
        <td class="font-mono font-bold">${escapeHtml(t.tank)}</td>
        <td class="font-mono">${escapeHtml(t.ventanaInicio)} → ${escapeHtml(t.ventanaFin)}</td>
        <td class="text-center font-mono">${t.monthOt} / ${t.totalOt}</td>
        <td class="text-right font-mono">${t.monthPlannedTankHh.toLocaleString('es-VE')} HH</td>
        <td class="text-right font-mono">${t.monthRealTankHh.toLocaleString('es-VE')} HH</td>
        <td class="text-right font-mono">${t.plannedHhTotal.toLocaleString('es-VE')} HH</td>
        <td class="text-right font-mono">${t.earnedHhTotal.toLocaleString('es-VE')} HH</td>
        <td class="text-right font-mono font-bold">${t.realHhTotal.toLocaleString('es-VE')} HH</td>
        <td class="text-center font-mono">${t.compliancePct}% (${t.hhProgressPct}% HH)</td>
      </tr>`
    )
    .join('');

  const objectivesRowsHtml = summary.maintenanceObjectives
    .map(
      (o) => `<tr>
        <td class="font-bold">${escapeHtml(o.objective)}</td>
        <td>${escapeHtml(o.target)}</td>
        <td class="font-mono font-bold">${escapeHtml(o.actual)}</td>
        <td class="font-bold">${escapeHtml(o.status)}</td>
        <td>${escapeHtml(o.notes)}</td>
      </tr>`
    )
    .join('');

  const phaseRowsHtml = summary.phaseStats
    .map(
      (p) => `<tr>
        <td class="font-mono font-bold">${escapeHtml(p.edt)}</td>
        <td>${escapeHtml(p.title)}</td>
        <td class="text-center font-mono">${p.monthOt}</td>
        <td class="text-center font-mono">${p.totalOt}</td>
        <td class="text-center font-mono">${p.completedAll}</td>
        <td class="text-center font-mono">${p.inProgressAll}</td>
        <td class="text-right font-mono">${p.plannedHhAll.toLocaleString('es-VE')} HH</td>
        <td class="text-right font-mono">${p.earnedHhAll.toLocaleString('es-VE')} HH</td>
        <td class="text-center font-mono font-bold">${p.pct}%</td>
      </tr>`
    )
    .join('');

  const activityRowsHtml =
    summary.prioritizedMonthlyActivities.length > 0
      ? summary.prioritizedMonthlyActivities
          .map(
            (item) => `<tr>
              <td class="font-mono font-bold">${escapeHtml(item.wo.otCode)}</td>
              <td class="font-mono">${escapeHtml(item.wo.tank)}</td>
              <td class="font-mono">${escapeHtml(item.wo.edt)}</td>
              <td>${escapeHtml(item.arch?.shortName ?? item.wo.name)}</td>
              <td>${escapeHtml(item.wo.modality)}</td>
              <td class="text-right font-mono">${item.wo.hh}</td>
              <td class="text-right font-mono">${item.realHh}</td>
              <td class="text-center font-mono">${item.dev.actualProgressPct}%</td>
              <td class="text-center font-mono">${item.prog.signatures}/4</td>
              <td>${escapeHtml(item.status)}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="10" style="text-align:center;padding:14px;">Sin actividades dentro del período ${escapeHtml(
          summary.monthLabel
        )}.</td></tr>`;

  return generateStatusReportPrintHtml(
    `
    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#0369a1;">${escapeHtml(
            INSTITUTIONAL_META.empresa
          )} · ${escapeHtml(INSTITUTIONAL_META.sistema)} · INDICADORES DE GESTIÓN</div>
          <h1 style="margin:4px 0;font-size:16px;">INFORME MENSUAL CONSOLIDADO DE INDICADORES — ${escapeHtml(
            summary.monthLabel.toUpperCase()
          )}</h1>
          <div style="font-size:11px;color:#475569;">
            Período: <strong>${escapeHtml(summary.monthLabel)} (${escapeHtml(
          summary.monthKey
        )})</strong> · Estado: <strong>${
          summary.isProgramStarted ? `Activo (${escapeHtml(summary.programStartDate)})` : `Sin iniciar (Base ${escapeHtml(summary.programStartDate)})`
        }</strong> · Emisión: ${escapeHtml(issuedStamp)} · Planificadora Principal: <strong>${escapeHtml(
          INSTITUTIONAL_META.planificador
        )}</strong> · Ing. Residente: ${escapeHtml(INSTITUTIONAL_META.residente)}
          </div>
        </div>
        <img src="${escapeHtml(getOfficialLogoDataUrl() ?? INSTITUTIONAL_META.officialLogoPath)}" alt="${escapeHtml(INSTITUTIONAL_META.empresa)}" style="height:38px;max-height:38px;width:auto;background:#fff;border:1px solid #cbd5e1;border-radius:5px;padding:3px 5px;flex-shrink:0;" />
      </div>

      <div class="grid grid-cols-2 md:grid-cols-4" style="margin-bottom:12px;">
        <div style="border:1px solid #cbd5e1;padding:8px;"><div style="font-size:10px;color:#475569;">OT Activas Mes / Campaña</div><div class="font-mono font-bold">${
          summary.monthStats.totalMonthOt
        } / ${summary.campaignStats.totalOt} OT</div></div>
        <div style="border:1px solid #cbd5e1;padding:8px;"><div style="font-size:10px;color:#065f46;">Realizadas (Completadas)</div><div class="font-mono font-bold">${
          summary.monthStats.completedMonth
        } Mes · ${summary.campaignStats.completedAll} Global</div></div>
        <div style="border:1px solid #cbd5e1;padding:8px;"><div style="font-size:10px;color:#0369a1;">HH Ganadas / Reales Global</div><div class="font-mono font-bold">${summary.campaignStats.allEarnedHh.toLocaleString(
          'es-VE'
        )} / ${summary.campaignStats.allRealHh.toLocaleString('es-VE')} HH</div></div>
        <div style="border:1px solid #cbd5e1;padding:8px;"><div style="font-size:10px;color:#475569;">Objetivos en Meta</div><div class="font-mono font-bold">${
          summary.objectivesSummary.metCount
        } / ${summary.objectivesSummary.totalCount} · ${escapeHtml(summary.objectivesSummary.overallVerdict)}</div></div>
      </div>

      <h3 style="margin:12px 0 6px;font-size:12px;text-transform:uppercase;">1. Estadísticas Comparativas: Preventivo, Predictivo y Correctivo</h3>
      <div class="overflow-x-auto">
        <table>
          <thead><tr><th>Modalidad</th><th>OT Mes/Tot</th><th>Realiz. (Mes/Tot)</th><th>% Carga HH</th><th>HH Plan. Mes</th><th>HH Plan. Tot</th><th>HH Gan.</th><th>HH Reales</th><th>% Cumpl.</th><th>Firmas</th><th>Estado</th></tr></thead>
          <tbody>${modalityRowsHtml}</tbody>
        </table>
      </div>

      <h3 style="margin:14px 0 6px;font-size:12px;text-transform:uppercase;">2. Desglose de Horas-Hombre por Tanque (${INSTITUTIONAL_META.tanques.join(' · ')})</h3>
      <div class="overflow-x-auto">
        <table>
          <thead><tr><th>Tanque</th><th>Ventana Frente</th><th>OT Mes/Tot</th><th>HH Plan. Mes</th><th>HH Real Mes</th><th>HH Plan. Tot</th><th>HH Gan.</th><th>HH Reales Tot</th><th>Cumplimiento</th></tr></thead>
          <tbody>${tankRowsHtml}</tbody>
        </table>
      </div>

      <h3 style="margin:14px 0 6px;font-size:12px;text-transform:uppercase;">3. Resumen de Cumplimiento de Objetivos de Mantenimiento (${summary.objectivesSummary.metCount}/${summary.objectivesSummary.totalCount} En Meta)</h3>
      <div class="overflow-x-auto">
        <table>
          <thead><tr><th>Objetivo de Mantenimiento</th><th>Meta / Estándar</th><th>Resultado Medido</th><th>Estado</th><th>Observación Técnica</th></tr></thead>
          <tbody>${objectivesRowsHtml}</tbody>
        </table>
      </div>

      <h3 style="margin:14px 0 6px;font-size:12px;text-transform:uppercase;">4. Resumen Estadístico por Fases EDT</h3>
      <div class="overflow-x-auto">
        <table>
          <thead><tr><th>EDT</th><th>Fase</th><th>OT Mes</th><th>OT Tot.</th><th>Realizadas</th><th>En Ejec.</th><th>HH Plan.</th><th>HH Ganadas</th><th>% Avance</th></tr></thead>
          <tbody>${phaseRowsHtml}</tbody>
        </table>
      </div>

      <h3 style="margin:14px 0 6px;font-size:12px;text-transform:uppercase;">5. Detalle de Actividades del Período (${summary.prioritizedMonthlyActivities.length} OT)</h3>
      <div class="overflow-x-auto">
        <table>
          <thead><tr><th>OT</th><th>Tanque</th><th>EDT</th><th>Actividad</th><th>Modalidad</th><th>HH Plan</th><th>HH Real</th><th>Avance</th><th>Firmas</th><th>Estado</th></tr></thead>
          <tbody>${activityRowsHtml}</tbody>
        </table>
      </div>
    </div>
    `,
    `Reporte Mensual KPIs — ${summary.monthLabel}`
  );
}

export function generateMonthlyKpiCsv(input: MonthlyKpiReportInput): string {
  const summary = buildMonthlyKpiReportSummary(input);
  const csvEscape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const lines: string[] = [
    [
      'Seccion',
      'Referencia',
      'Descripcion',
      'OT_Totales',
      'OT_Realizadas',
      'OT_En_Ejecucion',
      'HH_Planificadas',
      'HH_Ganadas_EV',
      'HH_Reales',
      'Cumplimiento_Pct',
      'Estado_o_Nota',
    ]
      .map(csvEscape)
      .join(','),
  ];

  summary.modalityIndicators.forEach((m) => {
    lines.push(
      [
        'Comparativa_Modalidad',
        m.modality,
        `Mes: ${m.monthOt} OT · Carga HH: ${m.hhSharePct}% · Firmas I-IV: ${m.sigPct}%`,
        m.totalOt,
        m.completedAll,
        m.inProgressAll,
        m.plannedHh,
        m.earnedHh,
        m.realHh,
        m.compliancePct,
        m.indicatorStatus,
      ]
        .map(csvEscape)
        .join(',')
    );
  });

  summary.perTank.forEach((t) => {
    lines.push(
      [
        'HH_Por_Tanque',
        t.tank,
        `${t.ventanaInicio} a ${t.ventanaFin} · Mes: ${t.monthOt} OT (${t.monthPlannedTankHh} HH plan)`,
        t.totalOt,
        t.completedAll,
        t.inProgressAll,
        t.plannedHhTotal,
        t.earnedHhTotal,
        t.realHhTotal,
        t.compliancePct,
        `Real Mes: ${t.monthRealTankHh} HH`,
      ]
        .map(csvEscape)
        .join(',')
    );
  });

  summary.maintenanceObjectives.forEach((o) => {
    lines.push(
      [
        'Cumplimiento_Objetivos',
        o.objective,
        `Meta: ${o.target} | Medido: ${o.actual}`,
        0,
        0,
        0,
        0,
        0,
        0,
        o.progressPct,
        `${o.status} | ${o.notes}`,
      ]
        .map(csvEscape)
        .join(',')
    );
  });

  summary.prioritizedMonthlyActivities.forEach((item) => {
    lines.push(
      [
        'Actividad_Periodo',
        item.wo.otCode,
        `${item.wo.tank} · ${item.wo.edt} · ${item.arch?.shortName ?? item.wo.name}`,
        1,
        item.status === 'Completada' ? 1 : 0,
        item.status === 'En Ejecución' ? 1 : 0,
        item.wo.hh,
        item.dev.earnedHh,
        item.realHh,
        item.dev.actualProgressPct,
        `${item.wo.modality} | ${item.status} | Firmas ${item.prog.signatures}/4`,
      ]
        .map(csvEscape)
        .join(',')
    );
  });

  return `\uFEFF${lines.join('\r\n')}`;
}




