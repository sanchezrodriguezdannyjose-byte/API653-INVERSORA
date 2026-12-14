import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TANK_INFO,
  TankId,
  WorkOrder,
  buildLevelsForArchetype,
} from '../data/activitiesData';
import { resolveMm001Binding } from '../data/mmMantApi001Catalog';
import {
  TankApi653EvaluationRecord,
  buildApi653ReportTableRows,
  resolveApi653LinkForArchetype,
} from './api653SystemIntegration';
import {
  EMPTY_ORDER_STATE,
  OrderFieldState,
  SignatureRole,
  SignatureStampMetadata,
  getOrderProgress,
  getOrderStatus,
} from '../types/fieldState';
import { QaPhotoEvidenceItem } from './evidenceStorage';
import { emitLocalStoreChanged } from './cloudSyncBus';
import { drawOfficialLogoInPdf, getOfficialLogoDataUrl } from './officialLogoAsset';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

export interface QaLevelSignatureEntry {
  levelRoman: 'Nivel I' | 'Nivel II' | 'Nivel III' | 'Nivel IV';
  role: SignatureRole;
  roleTitle: string;
  signerName: string;
  scopeControl: string;
  certId: string;
  signed: boolean;
  signedAt: string | null;
  verificationCode: string;
}

export interface QaQualityReportRecord {
  id: string;
  reportCode: string;
  otCode: string;
  tank: TankId;
  archetypeCode: string;
  otName: string;
  edt: string;
  norma: string;
  formatoNormativo: string;
  modality: string;
  generatedAt: string;
  triggerType: 'auto_completion' | 'manual';
  stepsChecked: number;
  stepsTotal: number;
  estimatedHh: number;
  executedHh: number;
  criterioQaQc: string;
  notes: string;
  witnessCount: number;
  signatures: QaLevelSignatureEntry[];
}

export const QA_SIGNATURE_ROLE_CATALOG: {
  levelRoman: 'Nivel I' | 'Nivel II' | 'Nivel III' | 'Nivel IV';
  role: SignatureRole;
  roleTitle: string;
  defaultSigner: string;
  scopeControl: string;
  defaultCertId: string;
}[] = [
  {
    levelRoman: 'Nivel I',
    role: 'residente',
    roleTitle: 'Nivel I · Ingeniero Residente',
    defaultSigner: INSTITUTIONAL_META.residente,
    scopeControl: 'Dirección Técnica y Aprobación API 653',
    defaultCertId: 'API-653-RES-01',
  },
  {
    levelRoman: 'Nivel II',
    role: 'siaho',
    roleTitle: 'Nivel II · Supervisor SIAHO',
    defaultSigner: 'Supervisor SIAHO · Control Atmosférico',
    scopeControl: 'Permiso de Trabajo, ART y Monitoreo LEL/O₂',
    defaultCertId: 'SIAHO-PT-02',
  },
  {
    levelRoman: 'Nivel III',
    role: 'qaqc',
    roleTitle: 'Nivel III · Inspector QA/QC',
    defaultSigner: 'Inspector QA/QC · NDT Nivel II/III',
    scopeControl: 'Testificación, Hold Points y Dossier de Calidad',
    defaultCertId: 'ASNT-NDT-03',
  },
  {
    levelRoman: 'Nivel IV',
    role: 'frente',
    roleTitle: 'Nivel IV · Supervisor de Frente',
    defaultSigner: 'Supervisor Mecánico / Líder de Frente',
    scopeControl: 'Ejecución en Campo, Torque y Conteo FME',
    defaultCertId: 'SUP-FRT-04',
  },
];

export const QA_REPORTS_STORAGE_KEY = 'sgm_api653_qa_reports_v1';

export function buildSignatureVerificationCode(
  otCode: string,
  role: SignatureRole,
  signedAtIso: string
): string {
  const seed = `${otCode}:${role}:${signedAtIso}:${INSTITUTIONAL_META.selloCodigo}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const roleTag = role.slice(0, 3).toUpperCase();
  return `${roleTag}-${hash.toString(16).toUpperCase().padStart(6, '0')}`;
}

export function createSignatureStampMetadata(
  otCode: string,
  role: SignatureRole,
  customSignerName?: string
): SignatureStampMetadata {
  const def = QA_SIGNATURE_ROLE_CATALOG.find((r) => r.role === role) ?? QA_SIGNATURE_ROLE_CATALOG[0];
  const signedAt = new Date().toISOString();
  return {
    signedAt,
    signerName: customSignerName?.trim() || def.defaultSigner,
    roleTitle: def.roleTitle,
    certId: def.defaultCertId,
    verificationCode: buildSignatureVerificationCode(otCode, role, signedAt),
  };
}

export function loadQaQualityReports(): QaQualityReportRecord[] {
  try {
    const raw = window.localStorage.getItem(QA_REPORTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as QaQualityReportRecord[];
  } catch {
    return [];
  }
}

export function saveQaQualityReports(reports: QaQualityReportRecord[]): void {
  try {
    window.localStorage.setItem(QA_REPORTS_STORAGE_KEY, JSON.stringify(reports));
    emitLocalStoreChanged('qa_reports');
  } catch {
    // Ignore storage quota errors
  }
}

export function resetQaQualityReportsToZero(): QaQualityReportRecord[] {
  saveQaQualityReports([]);
  return [];
}

function formatShortStamp(iso?: string | null): string {
  if (!iso) return 'Pendiente';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Date(ms).toLocaleString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildQaSignatureEntries(
  workOrder: WorkOrder,
  orderState: OrderFieldState
): QaLevelSignatureEntry[] {
  return QA_SIGNATURE_ROLE_CATALOG.map((def) => {
    const isSigned = Boolean(orderState.signatures[def.role]);
    const detail = orderState.signatureDetails?.[def.role];
    const fallbackIso = orderState.statusChangedAt ?? orderState.updatedAt ?? new Date().toISOString();
    return {
      levelRoman: def.levelRoman,
      role: def.role,
      roleTitle: def.roleTitle,
      signerName: detail?.signerName ?? def.defaultSigner,
      scopeControl: def.scopeControl,
      certId: detail?.certId ?? def.defaultCertId,
      signed: isSigned,
      signedAt: isSigned ? detail?.signedAt ?? fallbackIso : null,
      verificationCode: isSigned
        ? detail?.verificationCode ??
          buildSignatureVerificationCode(workOrder.otCode, def.role, detail?.signedAt ?? fallbackIso)
        : 'SIN FIRMA',
    };
  });
}

export function buildQaQualityReportRecord(params: {
  workOrder: WorkOrder;
  archetype: ActivityArchetype;
  orderState: OrderFieldState;
  triggerType: 'auto_completion' | 'manual';
  witnessCount?: number;
  existingSequence?: number;
}): QaQualityReportRecord {
  const {
    workOrder,
    archetype,
    orderState,
    triggerType,
    witnessCount = 0,
    existingSequence = 1,
  } = params;
  const prog = getOrderProgress(archetype, orderState);
  const nowIso = new Date().toISOString();
  const seqStr = String(Math.max(1, existingSequence)).padStart(3, '0');
  const cleanCode = workOrder.otCode.replace(/^OT-/, '');
  const executedHh =
    typeof orderState.executedHh === 'number' && Number.isFinite(orderState.executedHh)
      ? Math.round(orderState.executedHh * 10) / 10
      : getOrderStatus(orderState) === 'Completada'
        ? workOrder.hh
        : 0;

  return {
    id: `qa-${workOrder.otCode}-${Date.now()}`,
    reportCode: `RPT-QA-${cleanCode}-${seqStr}`,
    otCode: workOrder.otCode,
    tank: workOrder.tank,
    archetypeCode: workOrder.archetypeCode,
    otName: workOrder.name,
    edt: workOrder.edt,
    norma: workOrder.norma,
    formatoNormativo: archetype.formatoNormativo,
    modality: workOrder.modality,
    generatedAt: nowIso,
    triggerType,
    stepsChecked: prog.checked,
    stepsTotal: prog.total,
    estimatedHh: workOrder.hh,
    executedHh,
    criterioQaQc: archetype.criterioQaQc,
    notes: orderState.notes.trim(),
    witnessCount,
    signatures: buildQaSignatureEntries(workOrder, orderState),
  };
}

export function upsertQaQualityReport(
  existingReports: QaQualityReportRecord[],
  nextRecord: QaQualityReportRecord
): QaQualityReportRecord[] {
  const filtered = existingReports.filter((r) => r.otCode !== nextRecord.otCode);
  return [nextRecord, ...filtered].slice(0, 120);
}

export interface QaReportPdfInput {
  workOrder: WorkOrder;
  archetype: ActivityArchetype;
  orderState: OrderFieldState;
  reportRecord?: QaQualityReportRecord | null;
  witnessCount?: number;
  photoEvidences?: QaPhotoEvidenceItem[];
  tankApi653Record?: TankApi653EvaluationRecord;
}

export function generateQaQualityReportPdfBlob(input: QaReportPdfInput): Blob {
  const {
    workOrder,
    archetype,
    orderState,
    reportRecord,
    witnessCount = 0,
    photoEvidences = [],
    tankApi653Record,
  } = input;
  const api653Link = resolveApi653LinkForArchetype(archetype);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 13;
  const contentWidth = pageWidth - marginX * 2;
  const effectiveWitnessCount = Math.max(witnessCount, photoEvidences.length);

  const state = orderState ?? EMPTY_ORDER_STATE;
  const status = getOrderStatus(state);
  const progress = getOrderProgress(archetype, state);
  const levels = buildLevelsForArchetype(archetype);
  const mmBinding = resolveMm001Binding(archetype.code, {
    phaseId: archetype.phaseId,
    modality: archetype.modality,
    name: archetype.name,
    mmSystemGroup: archetype.mmSystemGroup,
    mmProgramCodes: archetype.mmProgramCodes,
    mmFrequencyCode: archetype.mmFrequencyCode,
  });

  const resolvedRecord =
    reportRecord ??
    buildQaQualityReportRecord({
      workOrder,
      archetype,
      orderState: state,
      triggerType: status === 'Completada' ? 'auto_completion' : 'manual',
      witnessCount: effectiveWitnessCount,
    });

  const signatures = buildQaSignatureEntries(workOrder, state);
  const signedCount = signatures.filter((s) => s.signed).length;
  const allSigned = signedCount === 4;

  const bannerTextWidth = contentWidth - 36;

  // Institutional Top Banner (dynamically wrapped inside bannerTextWidth)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const headerTopLines = doc.splitTextToSize(
    `${INSTITUTIONAL_META.empresa.toUpperCase()} · ${INSTITUTIONAL_META.sistema} · ASEGURAMIENTO QA/QC`,
    bannerTextWidth
  ) as string[];
  doc.setFontSize(11.5);
  const bannerTitleLines = doc.splitTextToSize(
    `REPORTE ESTRUCTURADO DE CONTROL DE CALIDAD QA/QC — ${workOrder.otCode}`,
    bannerTextWidth
  ) as string[];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  const bannerSubLines = doc.splitTextToSize(
    `Código Reporte: ${resolvedRecord.reportCode} · Emisión: ${formatShortStamp(
      resolvedRecord.generatedAt
    )} · Flujo: ${
      resolvedRecord.triggerType === 'auto_completion'
        ? 'Generación Automática al Completar OT (4/4 Firmas)'
        : 'Emisión Manual Auditada'
    }`,
    bannerTextWidth
  ) as string[];

  const bannerHeight = Math.max(
    22,
    6 +
      headerTopLines.length * 3.8 +
      bannerTitleLines.length * 4.8 +
      bannerSubLines.length * 3.6 +
      3
  );

  doc.setFillColor(15, 23, 42);
  doc.rect(marginX, 11, contentWidth, bannerHeight, 'F');
  drawOfficialLogoInPdf(doc, marginX + contentWidth - 22.5, 14, 18.5, 12.5);

  let cursorY = 15.8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(56, 189, 248);
  doc.text(headerTopLines, marginX + 4, cursorY);
  cursorY += headerTopLines.length * 3.8 + 1.2;

  doc.setFontSize(11.5);
  doc.setTextColor(255, 255, 255);
  doc.text(bannerTitleLines, marginX + 4, cursorY);
  cursorY += bannerTitleLines.length * 4.8 + 0.6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(226, 232, 240);
  doc.text(bannerSubLines, marginX + 4, cursorY);

  // Status Verdict Strip (dynamically sized)
  const stripY = 11 + bannerHeight + 2.5;
  const verdictText = allSigned
    ? `DICTAMEN QA/QC: APROBADO Y LIBERADO · 4/4 FIRMAS NIVELES I–IV VALIDADAS · SELLO ${INSTITUTIONAL_META.selloCodigo}`
    : `DICTAMEN QA/QC: EN PROCESO DE LIBERACIÓN (${signedCount}/4 FIRMAS NIVELES I–IV) · ESTADO: ${status.toUpperCase()}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  const verdictLines = doc.splitTextToSize(verdictText, contentWidth - 7) as string[];
  const stripH = Math.max(9.5, verdictLines.length * 4.1 + 4.2);

  doc.setFillColor(allSigned ? 236 : 254, allSigned ? 253 : 243, allSigned ? 245 : 199);
  doc.setDrawColor(allSigned ? 5 : 217, allSigned ? 150 : 119, allSigned ? 105 : 6);
  doc.rect(marginX, stripY, contentWidth, stripH, 'FD');

  doc.setTextColor(allSigned ? 6 : 146, allSigned ? 95 : 64, allSigned ? 70 : 14);
  doc.text(verdictLines, marginX + 3.5, stripY + 5.2);

  const overrideRow: [string, string][] = state.api653ClosureOverride
    ? [
        [
          'Excepción Técnica API 653',
          `${
            state.api653ClosureOverride.mode === 'reparacion_previa'
              ? `Reparación Previa (${state.api653ClosureOverride.repairRefOtOrCert ?? 'Ref.'})`
              : 'Justificación Técnica FFS/API 653'
          }: ${state.api653ClosureOverride.justification} · Aprobado por: ${
            state.api653ClosureOverride.approvedBy
          } (${formatShortStamp(state.api653ClosureOverride.recordedAt)})`,
        ],
      ]
    : [];

  // 1. Order & Normative Identification Table
  autoTable(doc, {
    startY: stripY + stripH + 3,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 7.7,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [3, 105, 161],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    head: [['1. Identificación Técnica y Trazabilidad de la Orden de Trabajo', 'Especificación / Medición']],
    columnStyles: {
      0: { cellWidth: 64, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: contentWidth - 64 },
    },
    body: [
      ['Orden de Trabajo / Tanque', `${workOrder.otCode} · ${workOrder.tank} (${TANK_INFO[workOrder.tank].label})`],
      ['Actividad EDT / Fase', `${workOrder.edt} · ${workOrder.name} (${workOrder.phaseLabel})`],
      ['Normativa y Formato Control', `${workOrder.norma} · ${archetype.formatoNormativo} (${archetype.formatoDescripcion})`],
      ['Manual Maestro MM-MANT-API-001', `${mmBinding.mmProgramCodes.join(' / ')} · ${mmBinding.mmSystemLabel} · ${mmBinding.mmSopSection}`],
      ['Modalidad / Prioridad / Ventana', `${workOrder.modality} · Prioridad ${workOrder.priority} · ${workOrder.startDate} → ${workOrder.endDate} (${workOrder.days} días)`],
      ['Permiso SIAHO y Cuadrilla', `${workOrder.permisoSiaho} (${workOrder.permitType}) · ${workOrder.cuadrilla}`],
      [
        'Esfuerzo HH y Avance Pasos',
        `HH Programadas: ${workOrder.hh} HH · HH Ejecutadas Registradas: ${resolvedRecord.executedHh} HH · Lista Verificación Niveles I–V: ${progress.checked}/${progress.total} pasos (${
          progress.total > 0 ? Math.round((progress.checked / progress.total) * 100) : 0
        }%)`,
      ],
      [
        'Testigos Fotográficos Nivel IV',
        `${effectiveWitnessCount} testigo(s) registrados (${photoEvidences.length} fotografía(s) anexas al cierre Nivel IV)`,
      ],
      ...overrideRow,
    ],
  });

  // 2. Acceptance Criteria & Field Notes
  const yAfterMeta = (doc.lastAutoTable?.finalY ?? 100) + 4.5;
  autoTable(doc, {
    startY: yAfterMeta,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 7.7,
      cellPadding: 2.1,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: contentWidth },
    },
    head: [['2. Criterio de Aceptación QA/QC, Límites SIAHO y Bitácora Técnica']],
    body: [
      [`Criterio QA/QC (${workOrder.norma}): ${archetype.criterioQaQc}`],
      [`Control Atmosférico SIAHO y Regla MM-001: ${archetype.limitesSiaho} | ${mmBinding.siahoMmRule}`],
      [
        `Bitácora y Observaciones de Campo: ${
          state.notes.trim() || 'Ejecutada conforme a especificación API 653/650 y procedimientos de calidad vigentes sin desviaciones abiertas.'
        }`,
      ],
    ],
  });

  // 3. Summary of Field Verification Checklists (Niveles I-V)
  const yAfterQa = (doc.lastAutoTable?.finalY ?? 145) + 4.5;
  autoTable(doc, {
    startY: yAfterQa,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 7.5,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
    },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold' },
      1: { cellWidth: contentWidth - 78 },
      2: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
    },
    head: [['3. Nivel Operativo', 'Alcance del Procedimiento Verificado', 'Pasos Cumplidos', 'Estado']],
    body: levels.map((lvl, lIdx) => {
      const done = lvl.steps.filter((_, sIdx) => Boolean(state.checkedSteps[`${lIdx}-${sIdx}`])).length;
      const tot = lvl.steps.length;
      const pct = tot > 0 ? Math.round((done / tot) * 100) : 0;
      return [
        lvl.levelNum,
        `${lvl.levelTitle} — ${lvl.scopeNote}`,
        `${done} / ${tot} (${pct}%)`,
        done === tot && tot > 0 ? 'VERIFICADO' : done > 0 ? 'PARCIAL' : 'PENDIENTE',
      ];
    }),
  });

  // 4. Structured Level I–IV Signatures Matrix (exact column sum <= contentWidth 189.9mm)
  let yAfterSteps = (doc.lastAutoTable?.finalY ?? 195) + 5;
  if (yAfterSteps > pageHeight - 68) {
    doc.addPage();
    yAfterSteps = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(3, 105, 161);
  doc.text(
    `4. MATRIZ DE FIRMAS Y LIBERACIÓN JERÁRQUICA NIVELES I–IV (${signedCount}/4 FIRMADAS)`,
    marginX,
    yAfterSteps
  );

  autoTable(doc, {
    startY: yAfterSteps + 2.5,
    margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 7.3,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.4,
    },
    columnStyles: {
      0: { cellWidth: 33, fontStyle: 'bold' },
      1: { cellWidth: 40 },
      2: { cellWidth: 44 },
      3: { cellWidth: 27, halign: 'center' },
      4: { cellWidth: 27, halign: 'center' },
      5: { cellWidth: Math.max(18, contentWidth - 171), halign: 'center', fontStyle: 'bold' },
    },
    head: [
      [
        'Nivel / Rol',
        'Firmante Responsable',
        'Alcance de Control QA/QC',
        'Cert. / Código',
        'Fecha y Hora Firma',
        'Estado',
      ],
    ],
    body: signatures.map((sig) => [
      sig.roleTitle,
      sig.signerName,
      sig.scopeControl,
      `${sig.certId}\n${sig.verificationCode}`,
      sig.signed ? formatShortStamp(sig.signedAt) : 'Pendiente',
      {
        content: sig.signed ? 'FIRMADO' : 'PENDIENTE',
        styles: {
          textColor: sig.signed ? [6, 95, 70] : [180, 83, 9],
          fillColor: sig.signed ? [236, 253, 245] : [254, 243, 199],
        },
      },
    ]),
  });

  // 5. Normative Annex API 653 (if applicable)
  if (api653Link.isApplicable) {
    let yAnnex = (doc.lastAutoTable?.finalY ?? 230) + 5;
    if (yAnnex > pageHeight - 55) {
      doc.addPage();
      yAnnex = 16;
    }
    const apiRows: [string, string][] = tankApi653Record
      ? buildApi653ReportTableRows(tankApi653Record, api653Link)
      : [
          ['Tanque / Cláusula API 653', `${workOrder.tank} · ${api653Link.normativeClause}`],
          ['Parámetros Aplicables', `${api653Link.stepLabels.join(', ') || 'API 653'} — ${api653Link.scopeNote}`],
          [
            'Estado de Evaluación',
            'Pendiente de sincronización de mediciones UT en Calculadora API 653 del tanque.',
          ],
        ];
    autoTable(doc, {
      startY: yAnnex,
      margin: { top: 14, left: marginX, right: marginX, bottom: 18 },
      theme: 'grid',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: {
        fontSize: 7.4,
        cellPadding: 1.9,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [3, 105, 161],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8,
      },
      columnStyles: {
        0: { cellWidth: 54, fontStyle: 'bold', fillColor: [248, 250, 252] },
        1: { cellWidth: contentWidth - 54 },
      },
      head: [
        [
          `5. Anexo Técnico · Evaluación API 653 (${workOrder.tank})`,
          `Normativa: ${api653Link.normativeClause}`,
        ],
      ],
      body: apiRows,
    });
  }

  // 6. Embedded Photographic Evidence Grid (Mandatory Level IV Technical Closure Evidence)
  let currentY = (doc.lastAutoTable?.finalY ?? 230) + 6;
  if (photoEvidences.length > 0) {
    if (currentY > pageHeight - 82) {
      doc.addPage();
      currentY = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(3, 105, 161);
    doc.text(
      `6. EVIDENCIA FOTOGRÁFICA DE CIERRE TÉCNICO NIVEL IV (${photoEvidences.length} FOTOGRAFÍA${
        photoEvidences.length === 1 ? '' : 'S'
      })`,
      marginX,
      currentY
    );
    currentY += 3.5;

    const colGap = 5;
    const cardW = (contentWidth - colGap) / 2;
    const imgBoxW = cardW - 4;
    const imgBoxH = 44;
    const cardH = imgBoxH + 17;

    for (let idx = 0; idx < photoEvidences.length; idx += 2) {
      if (currentY + cardH > pageHeight - 22) {
        doc.addPage();
        currentY = 16;
      }

      for (let col = 0; col < 2; col += 1) {
        const photo = photoEvidences[idx + col];
        if (!photo) break;
        const cardX = marginX + col * (cardW + colGap);

        doc.setDrawColor(203, 213, 225);
        doc.setFillColor(248, 250, 252);
        doc.rect(cardX, currentY, cardW, cardH, 'FD');

        // Maintain aspect ratio centered inside imgBoxW x imgBoxH
        const ratio = Math.min(
          imgBoxW / Math.max(1, photo.width),
          imgBoxH / Math.max(1, photo.height)
        );
        const drawW = Math.max(10, photo.width * ratio);
        const drawH = Math.max(10, photo.height * ratio);
        const drawX = cardX + 2 + (imgBoxW - drawW) / 2;
        const drawY = currentY + 2 + (imgBoxH - drawH) / 2;

        try {
          const imgFormat = photo.dataUrl.startsWith('data:image/png')
            ? 'PNG'
            : photo.dataUrl.startsWith('data:image/webp')
              ? 'WEBP'
              : 'JPEG';
          doc.addImage(photo.dataUrl, imgFormat, drawX, drawY, drawW, drawH, undefined, 'FAST');
        } catch {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(7.2);
          doc.setTextColor(100, 116, 139);
          doc.text('Imagen registrada en expediente', cardX + 4, currentY + imgBoxH / 2);
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(15, 23, 42);
        const titleLine = (doc.splitTextToSize(photo.title, cardW - 5) as string[])[0] ?? photo.title;
        doc.text(titleLine, cardX + 2.5, currentY + imgBoxH + 6);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.6);
        doc.setTextColor(71, 85, 105);
        const metaText = `${formatShortStamp(photo.createdAt)} · ${
          photo.notes || 'Evidencia cierre técnico Nivel IV'
        }`;
        const metaLines = (doc.splitTextToSize(metaText, cardW - 5) as string[]).slice(0, 2);
        doc.text(metaLines, cardX + 2.5, currentY + imgBoxH + 10);
      }

      currentY += cardH + 4;
    }
  }

  // Institutional Stamp (always rendered safely within page bounds above footer divider)
  let stampY = currentY + 2;
  if (stampY + 16 > pageHeight - 20) {
    doc.addPage();
    stampY = 18;
  }
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(248, 250, 252);
  doc.rect(marginX, stampY, contentWidth, 15, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `CERTIFICACIÓN DIGITAL DE DOSSIER QA/QC · ${INSTITUTIONAL_META.selloCodigo}`,
    marginX + 4,
    stampY + 5.5
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(71, 85, 105);
  const stampSubLines = doc.splitTextToSize(
    `Documento generado por flujo auditado de cierre de OT (${workOrder.otCode}) · Conservación obligatoria en Dossier API 653 / ISO 9001:2026.`,
    contentWidth - 8
  ) as string[];
  doc.text(stampSubLines, marginX + 4, stampY + 10.2);

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 12.5, pageWidth - marginX, pageHeight - 12.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${INSTITUTIONAL_META.empresa} · ${resolvedRecord.reportCode} · Control QA/QC`,
      marginX,
      pageHeight - 8,
      { maxWidth: contentWidth - 34 }
    );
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

  return doc.output('blob');
}

export function generateQaQualityReportPrintHtml(input: QaReportPdfInput): string {
  const {
    workOrder,
    archetype,
    orderState,
    reportRecord,
    witnessCount = 0,
    photoEvidences = [],
    tankApi653Record,
  } = input;
  const state = orderState ?? EMPTY_ORDER_STATE;
  const status = getOrderStatus(state);
  const progress = getOrderProgress(archetype, state);
  const levels = buildLevelsForArchetype(archetype);
  const api653Link = resolveApi653LinkForArchetype(archetype);
  const effectiveWitnessCount = Math.max(witnessCount, photoEvidences.length);

  const api653AnnexHtml = api653Link.isApplicable
    ? `
    <h2>5. Anexo Técnico · Evaluación API 653 (${escapeHtml(workOrder.tank)} · ${escapeHtml(api653Link.normativeClause)})</h2>
    <table>
      ${(tankApi653Record
        ? buildApi653ReportTableRows(tankApi653Record, api653Link)
        : [
            ['Cláusula API 653', api653Link.normativeClause],
            ['Alcance Normativo', `${api653Link.stepLabels.join(', ') || 'API 653'} — ${api653Link.scopeNote}`],
            ['Estado Evaluación UT', 'Pendiente de sincronización de espesores desde Calculadora API 653.'],
          ]
      )
        .map(([k, v]) => `<tr><th style="width:32%">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
        .join('')}
    </table>`
    : '';

  const photosHtml =
    photoEvidences.length > 0
      ? `
    <h2>6. Evidencia Fotográfica de Cierre Técnico Nivel IV (${photoEvidences.length})</h2>
    <div class="photo-grid">
      ${photoEvidences
        .map(
          (p) => `
        <figure class="photo-card">
          <img src="${p.dataUrl}" alt="${escapeHtml(p.title)}" />
          <figcaption>
            <strong>${escapeHtml(p.title)}</strong>
            <div>${escapeHtml(formatShortStamp(p.createdAt))} · ${escapeHtml(
            p.notes || 'Evidencia cierre técnico Nivel IV'
          )}</div>
          </figcaption>
        </figure>`
        )
        .join('')}
    </div>`
      : '';

  const resolvedRecord =
    reportRecord ??
    buildQaQualityReportRecord({
      workOrder,
      archetype,
      orderState: state,
      triggerType: status === 'Completada' ? 'auto_completion' : 'manual',
      witnessCount: effectiveWitnessCount,
    });
  const signatures = buildQaSignatureEntries(workOrder, state);
  const signedCount = signatures.filter((s) => s.signed).length;
  const allSigned = signedCount === 4;

  const sigRowsHtml = signatures
    .map(
      (sig) => `
      <tr class="${sig.signed ? 'signed-row' : 'pending-row'}">
        <td><strong>${escapeHtml(sig.roleTitle)}</strong></td>
        <td>${escapeHtml(sig.signerName)}</td>
        <td>${escapeHtml(sig.scopeControl)}</td>
        <td class="mono">${escapeHtml(sig.certId)}<br/><small>${escapeHtml(sig.verificationCode)}</small></td>
        <td class="mono">${escapeHtml(sig.signed ? formatShortStamp(sig.signedAt) : 'Pendiente')}</td>
        <td class="status-cell"><strong>${sig.signed ? 'FIRMADO ✓' : 'PENDIENTE'}</strong></td>
      </tr>`
    )
    .join('');

  const levelRowsHtml = levels
    .map((lvl, lIdx) => {
      const done = lvl.steps.filter((_, sIdx) => Boolean(state.checkedSteps[`${lIdx}-${sIdx}`])).length;
      const tot = lvl.steps.length;
      const pct = tot > 0 ? Math.round((done / tot) * 100) : 0;
      return `<tr>
        <td><strong>${escapeHtml(lvl.levelNum)}</strong></td>
        <td>${escapeHtml(lvl.levelTitle)} — <small>${escapeHtml(lvl.scopeNote)}</small></td>
        <td class="mono text-center">${done}/${tot} (${pct}%)</td>
        <td class="text-center"><strong>${done === tot && tot > 0 ? 'VERIFICADO' : done > 0 ? 'PARCIAL' : 'PENDIENTE'}</strong></td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Reporte QA/QC ${escapeHtml(workOrder.otCode)} — SGM API 653</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; font-size: 12px; line-height: 1.45; }
  .toolbar { position: sticky; top: 0; z-index: 20; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; background: #0f172a; color: #fff; padding: 12px 16px; }
  .btn-print { background: #059669; color: #fff; border: 0; border-radius: 6px; padding: 8px 14px; font-size: 12px; font-weight: 700; cursor: pointer; }
  .sheet { max-width: 920px; margin: 16px auto; background: #fff; border: 1px solid #cbd5e1; padding: 20px; }
  .banner { background: #0f172a; color: #fff; padding: 14px 16px; border-radius: 6px; break-inside: avoid; }
  .banner small { color: #38bdf8; font-weight: 700; text-transform: uppercase; display: block; }
  .banner h1 { margin: 4px 0; font-size: 16px; }
  .verdict { margin: 12px 0; padding: 9px 12px; border-radius: 5px; font-weight: 700; font-size: 11px; border: 1px solid ${allSigned ? '#059669' : '#d97706'}; background: ${allSigned ? '#ecfdf5' : '#fef3c7'}; color: ${allSigned ? '#065f46' : '#92400e'}; break-inside: avoid; }
  h2 { font-size: 12px; text-transform: uppercase; color: #0369a1; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin: 16px 0 8px; page-break-after: avoid; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; table-layout: fixed; }
  thead { display: table-header-group; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: middle; font-size: 11px; overflow-wrap: anywhere; word-break: break-word; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th { background: #f1f5f9; font-weight: 700; }
  .mono { font-family: ui-monospace, SFMono-Regular, monospace; }
  .text-center { text-align: center; }
  .signed-row .status-cell { background: #ecfdf5; color: #065f46; text-align: center; }
  .pending-row .status-cell { background: #fef3c7; color: #92400e; text-align: center; }
  .photo-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
  .photo-card { margin: 0; border: 1px solid #cbd5e1; border-radius: 5px; background: #f8fafc; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
  .photo-card img { width: 100%; height: 170px; object-fit: cover; display: block; background: #0f172a; }
  .photo-card figcaption { padding: 6px 8px; font-size: 10.5px; color: #334155; }
  .photo-card figcaption strong { display: block; color: #0f172a; margin-bottom: 2px; }
  .credit { margin-top: 14px; padding-top: 8px; border-top: 1px solid #fde68a; text-align: right; font-size: 10px; font-weight: 700; color: #b8860b; }
  @media print { @page { size: letter portrait; margin: 12mm 14mm; } body { background: #fff; } .toolbar { display: none !important; } .sheet { border: 0; margin: 0; padding: 0; max-width: none; } }
</style>
</head>
<body>
  <div class="toolbar">
    <div><strong>Reporte Control de Calidad QA/QC · ${escapeHtml(resolvedRecord.reportCode)}</strong></div>
    <button type="button" class="btn-print" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>
  <div class="sheet">
    <div class="banner" style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
      <div style="min-width:0;flex:1;">
        <small>${escapeHtml(INSTITUTIONAL_META.empresa)} · ${escapeHtml(INSTITUTIONAL_META.sistema)}</small>
        <h1>REPORTE ESTRUCTURADO DE CONTROL DE CALIDAD QA/QC — ${escapeHtml(workOrder.otCode)}</h1>
        <div>Código: ${escapeHtml(resolvedRecord.reportCode)} · Emisión: ${escapeHtml(formatShortStamp(resolvedRecord.generatedAt))}</div>
      </div>
      <img src="${escapeHtml(getOfficialLogoDataUrl() ?? INSTITUTIONAL_META.officialLogoPath)}" alt="${escapeHtml(INSTITUTIONAL_META.empresa)}" style="height:40px;max-height:40px;width:auto;background:#fff;border:1px solid #cbd5e1;border-radius:5px;padding:3px 5px;flex-shrink:0;" />
    </div>
    <div class="verdict">
      ${allSigned ? `DICTAMEN QA/QC: APROBADO Y LIBERADO · 4/4 FIRMAS NIVELES I–IV VALIDADAS · SELLO ${escapeHtml(INSTITUTIONAL_META.selloCodigo)}` : `DICTAMEN QA/QC: EN LIBERACIÓN (${signedCount}/4 FIRMAS) · ESTADO: ${escapeHtml(status.toUpperCase())}`}
    </div>
    <h2>1. Trazabilidad Técnica y Ejecución</h2>
    <table>
      <tr><th style="width:28%">Orden / Tanque</th><td>${escapeHtml(workOrder.otCode)} · ${escapeHtml(workOrder.tank)} (${escapeHtml(TANK_INFO[workOrder.tank].label)})</td></tr>
      <tr><th>Actividad / Norma</th><td>${escapeHtml(workOrder.edt)} · ${escapeHtml(workOrder.name)} (${escapeHtml(workOrder.norma)} · ${escapeHtml(archetype.formatoNormativo)})</td></tr>
      <tr><th>Ventana / HH</th><td>${escapeHtml(workOrder.startDate)} → ${escapeHtml(workOrder.endDate)} · ${workOrder.hh} HH prog. / ${resolvedRecord.executedHh} HH ejec. · Pasos: ${progress.checked}/${progress.total}</td></tr>
      <tr><th>Criterio QA/QC</th><td>${escapeHtml(archetype.criterioQaQc)}</td></tr>
      <tr><th>Observaciones / Testigos</th><td>${escapeHtml(state.notes.trim() || 'Ejecutada sin desviaciones abiertas.')} (${effectiveWitnessCount} testigo(s), ${photoEvidences.length} foto(s) Nivel IV)</td></tr>
      ${state.api653ClosureOverride ? `<tr><th>Excepción API 653</th><td>${escapeHtml(state.api653ClosureOverride.justification)} (${escapeHtml(state.api653ClosureOverride.approvedBy)})</td></tr>` : ''}
    </table>
    <h2>2. Verificación Operativa Niveles I–V</h2>
    <table>
      <thead><tr><th style="width:16%">Nivel</th><th style="width:48%">Alcance</th><th style="width:18%">Pasos</th><th style="width:18%">Estado</th></tr></thead>
      <tbody>${levelRowsHtml}</tbody>
    </table>
    <h2>3. Matriz Estructurada de Firmas Niveles I–IV (${signedCount}/4)</h2>
    <table>
      <thead><tr><th>Nivel / Rol</th><th>Firmante</th><th>Alcance de Control</th><th>Certificación / Código</th><th>Fecha Firma</th><th>Estado</th></tr></thead>
      <tbody>${sigRowsHtml}</tbody>
    </table>
    ${api653AnnexHtml}
    ${photosHtml}
    <div class="credit">Sistema diseñado por: Ingeniero Sánchez Danny</div>
  </div>
</body>
</html>`;
}
