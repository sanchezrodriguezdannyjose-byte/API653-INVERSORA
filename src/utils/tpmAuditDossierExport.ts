import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { ActivityArchetype, INSTITUTIONAL_META, WorkOrder } from '../data/activitiesData';
import { FieldStateMap } from '../types/fieldState';
import {
  drawControlledDocHeader,
  drawControlledSignatureStrip,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import {
  TpmAuditEvaluation,
  TpmAuditState,
  diffDaysFromToday,
  getOtAuditMetrics,
  getTodayYmd,
} from './tpmAuditStorage';

function getLastAutoTableY(doc: jsPDF, fallback: number): number {
  const rec = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return typeof rec.lastAutoTable?.finalY === 'number' ? rec.lastAutoTable.finalY : fallback;
}

export function generateTpmAuditDossierPdfBlob(params: {
  state: TpmAuditState;
  evaluation: TpmAuditEvaluation;
  workOrders: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
}): Blob {
  const { state, evaluation, workOrders, archetypes = [], fieldStateMap } = params;
  const archetypeByCode = new Map(archetypes.map((a) => [a.code, a]));
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const todayYmd = getTodayYmd();

  const tpmHeaderOpts = {
    title: 'DOSSIER UNIFICADO DE AUDITORÍA TPM - 7 PRUEBAS OBLIGATORIAS',
    subtitle: `${state.plantName} | Norma: ${state.standardRef}`,
    documentCode: 'SGM-TPM-AUD-001',
    revision: '00',
    issueDateLabel: formatControlledDateSlash(todayYmd),
    marginX: 12,
    headerY: 9,
    compact: true,
  };
  let tpmGeom = drawControlledDocHeader(doc, tpmHeaderOpts);
  const drawPageHeader = (sectionTitle: string) => {
    tpmGeom = drawControlledDocHeader(doc, {
      ...tpmHeaderOpts,
      subtitle: `${state.plantName} | ${sectionTitle}`,
    });
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('RESUMEN EJECUTIVO DE PREPARACIÓN PARA AUDITORÍA', 12, tpmGeom.contentTopY + 3.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    `Índice Global de Preparación: ${evaluation.overallReadinessPct}%   |   MTBF Actual: ${evaluation.liveKpis.mtbfHours} h   |   Cumplimiento Plan: ${evaluation.liveKpis.planCompliancePct}%   |   Disponibilidad: ${evaluation.liveKpis.availabilityPct}%`,
    12,
    tpmGeom.contentTopY + 8.5
  );

  autoTable(doc, {
    startY: tpmGeom.contentTopY + 11.5,
    margin: { left: 12, right: 12 },
    head: [['Carpeta', 'Requisito del Auditor', 'Prueba Exigida', 'Avance', 'Estado', 'Brechas Detectadas']],
    body: evaluation.folders.map((f) => [
      `0${f.proofNumber}`,
      f.auditorPrompt,
      f.requiredProof,
      `${f.scorePct}%`,
      f.status,
      f.gaps.length > 0 ? f.gaps.join(' ') : 'Sin brechas — Evidencia completa',
    ]),
    styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 38 },
      2: { cellWidth: 42 },
      3: { cellWidth: 15, halign: 'center' },
      4: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 63 },
    },
  });

  const afterFoldersY = getLastAutoTableY(doc, 115) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('LAS 5 REGLAS DE ORO DE AUDITORÍA ("NADA DE HOJA SUELTA")', 12, afterFoldersY);

  autoTable(doc, {
    startY: afterFoldersY + 3,
    margin: { left: 12, right: 12 },
    head: [['Regla', 'Cumplimiento', 'Verificación Automática']],
    body: evaluation.goldenRules.map((g) => [
      g.title,
      g.passed ? 'CUMPLE' : 'PENDIENTE',
      g.detail,
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 65, fontStyle: 'bold' },
      1: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
      2: { cellWidth: 103 },
    },
  });

  // Page 2: Carpeta 01 & Carpeta 02
  doc.addPage();
  drawPageHeader('CARPETA 01 (EQUIPOS CRÍTICOS) & CARPETA 02 (REFACCIONES CON STOCK MÍNIMO)');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CARPETA 01 — LISTA MAESTRA DE EQUIPOS CRÍTICOS', 12, 35);
  autoTable(doc, {
    startY: 38,
    margin: { left: 12, right: 12 },
    head: [['Código', 'Equipo Crítico', 'Área', 'Criticidad', 'Estado', 'Custodio', 'Fecha / Firma']],
    body: state.criticalEquipment.map((eq) => [
      eq.code,
      eq.name,
      eq.area,
      eq.criticality,
      eq.operationalStatus,
      eq.custodian,
      `${eq.verifiedDateYmd} / ${eq.signedBy}`,
    ]),
    styles: { fontSize: 7, cellPadding: 1.8 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
  });

  const yAfterEq = getLastAutoTableY(doc, 110) + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CARPETA 02 — REFACCIONES DISPONIBLES (MÍNIMO vs CONTEO FÍSICO)', 12, yAfterEq);
  autoTable(doc, {
    startY: yAfterEq + 3,
    margin: { left: 12, right: 12 },
    head: [['Código', 'Refacción / Repuesto', 'Unid.', 'Mínimo', 'Stock Físico', 'Estado', 'Verificado']],
    body: evaluation.mergedSpares.map((sp) => [
      sp.code,
      sp.name,
      sp.unit,
      String(sp.minStock),
      String(sp.physicalStock),
      sp.physicalStock >= sp.minStock ? 'OK' : 'BAJO MÍNIMO',
      `${sp.lastCountDateYmd} (${sp.verifiedBy})`,
    ]),
    styles: { fontSize: 7, cellPadding: 1.8 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
  });

  // Page 3: Carpeta 03 & Carpeta 04
  doc.addPage();
  drawPageHeader('CARPETA 03 (PERSONAL CAPACITADO Y HERRAMIENTAS) & CARPETA 04 (CALIBRACIONES)');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CARPETA 03A — PERSONAL CAPACITADO Y CERTIFICACIONES', 12, 35);
  autoTable(doc, {
    startY: 38,
    margin: { left: 12, right: 12 },
    head: [['Nombre', 'Cargo / Rol', 'Certificaciones', 'Vigencia', 'Estado', 'Firma']],
    body: state.trainingRecords.map((tr) => [
      tr.personName,
      tr.role,
      tr.certifications,
      tr.validUntilYmd,
      tr.status,
      tr.signedBy,
    ]),
    styles: { fontSize: 7, cellPadding: 1.6 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
  });

  const yAfterTrn = getLastAutoTableY(doc, 110) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CARPETA 03B — HERRAMIENTAS Y RECURSOS DE MANTENIMIENTO', 12, yAfterTrn);
  autoTable(doc, {
    startY: yAfterTrn + 3,
    margin: { left: 12, right: 12 },
    head: [['Código', 'Herramienta / Equipo', 'Cant.', 'Condición', 'Área Asignada', 'Verificado']],
    body: state.tools.map((tl) => [
      tl.code,
      tl.name,
      String(tl.quantity),
      tl.condition,
      tl.assignedArea,
      `${tl.checkedDateYmd} (${tl.signedBy})`,
    ]),
    styles: { fontSize: 7, cellPadding: 1.6 },
    headStyles: { fillColor: [15, 118, 110], textColor: 255 },
  });

  const yAfterTool = getLastAutoTableY(doc, 165) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CARPETA 04 — CALIBRACIÓN DE INSTRUMENTOS Y MEDICIÓN', 12, yAfterTool);
  autoTable(doc, {
    startY: yAfterTool + 3,
    margin: { left: 12, right: 12 },
    head: [['Código', 'Instrumento', 'Serie / Cert.', 'Últ. Calibración', 'Vence', 'Estado', 'Firma Día']],
    body: state.calibrations.map((cal) => {
      const rem = diffDaysFromToday(cal.nextDueYmd);
      const stLabel = rem < 0 ? 'VENCIDO' : rem <= 30 ? `POR VENCER (${rem}d)` : `VIGENTE (${rem}d)`;
      return [
        cal.instrumentCode,
        cal.instrumentName,
        `${cal.serialNumber} / ${cal.certificateNo}`,
        cal.lastCalibrationYmd,
        cal.nextDueYmd,
        stLabel,
        cal.signedSameDay ? `Sí (${cal.responsible})` : 'Pendiente',
      ];
    }),
    styles: { fontSize: 7, cellPadding: 1.6 },
    headStyles: { fillColor: [180, 83, 9], textColor: 255 },
  });

  // Page 4: Carpeta 05, Carpeta 06 & Carpeta 07
  doc.addPage();
  drawPageHeader('CARPETAS 05, 06 Y 07 — INDICADORES, MINUTAS Y PREVENTIVO/PREDICTIVO FIRMADO');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CARPETA 05 — REVISIONES MENSUALES DE INDICADORES (MTBF Y CUMPLIMIENTO)', 12, 35);
  autoTable(doc, {
    startY: 38,
    margin: { left: 12, right: 12 },
    head: [['Mes', 'MTBF (h)', 'Cumplimiento (%)', 'MTTR (h)', 'Disponibilidad (%)', 'Revisado Por / Fecha', 'Firma']],
    body:
      state.monthlyReviews.length > 0
        ? state.monthlyReviews.map((r) => [
            r.monthYm,
            String(r.mtbfHours),
            `${r.planCompliancePct}%`,
            String(r.mttrHours),
            `${r.availabilityPct}%`,
            `${r.reviewedBy} (${r.reviewedDateYmd})`,
            r.signedSameDay ? 'Firmado mismo día' : 'Pendiente',
          ])
        : [
            [
              todayYmd.slice(0, 7),
              String(evaluation.liveKpis.mtbfHours),
              `${evaluation.liveKpis.planCompliancePct}%`,
              String(evaluation.liveKpis.mttrHours),
              `${evaluation.liveKpis.availabilityPct}%`,
              'Cierre mensual pendiente de firma',
              'Pendiente',
            ],
          ],
    styles: { fontSize: 7, cellPadding: 1.7 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
  });

  const yAfterKpi = getLastAutoTableY(doc, 85) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CARPETA 06 — MINUTAS DE REVISIÓN DEL PLAN Y ACCIONES CORRECTIVAS', 12, yAfterKpi);
  autoTable(doc, {
    startY: yAfterKpi + 3,
    margin: { left: 12, right: 12 },
    head: [['Minuta', 'Desviación', 'Acción Correctiva', 'Responsable', 'Compromiso', 'Estado', 'Firma Día']],
    body: state.actionMinutes.map((m) => [
      m.minuteCode,
      m.deviation,
      m.correctiveAction,
      m.responsible,
      m.dueDateYmd,
      m.status,
      `${m.signedBy} (${m.signedDateYmd})`,
    ]),
    styles: { fontSize: 7, cellPadding: 1.7 },
    headStyles: { fillColor: [126, 34, 206], textColor: 255 },
  });

  const yAfterMin = getLastAutoTableY(doc, 135) + 6;
  const prevPredOrders = workOrders
    .filter((w) => w.modality === 'Preventivo' || w.modality === 'Predictivo')
    .slice(0, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CARPETA 07 — PROGRAMA PREVENTIVO / PREDICTIVO Y ÓRDENES CERRADAS FIRMADAS', 12, yAfterMin);
  autoTable(doc, {
    startY: yAfterMin + 3,
    margin: { left: 12, right: 12 },
    head: [['OT', 'Tanque', 'Modalidad', 'Actividad', 'Avance', 'Estado / Firmas', 'Fecha Cierre']],
    body: prevPredOrders.map((wo) => {
      const m = getOtAuditMetrics(wo, fieldStateMap[wo.otCode], archetypeByCode.get(wo.archetypeCode));
      return [
        wo.otCode,
        wo.tank,
        wo.modality,
        wo.name,
        `${m.progressPct}%`,
        m.isClosedAndSigned
          ? 'Cerrada y Firmada ✓'
          : m.isCompletedMissingSignature
            ? 'Completada SIN FIRMA'
            : m.status,
        m.closureDateYmd,
      ];
    }),
    styles: { fontSize: 6.8, cellPadding: 1.5 },
    headStyles: { fillColor: [21, 128, 61], textColor: 255 },
  });

  // Page 5: Acta de Pre-Auditoría Interna
  doc.addPage();
  drawPageHeader('ACTA DE PRE-AUDITORÍA INTERNA ANTES DE AUDITORÍA OFICIAL');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('AUTO-REVISIÓN DE LAS 7 PREGUNTAS DEL AUDITOR', 12, 35);
  autoTable(doc, {
    startY: 38,
    margin: { left: 12, right: 12 },
    head: [['#', 'Pregunta del Auditor', 'Resultado', 'Hallazgo / Observación', 'Fecha / Revisor']],
    body: state.preAuditChecklist.map((item) => [
      String(item.proofNumber),
      item.auditorQuestion,
      item.selfCheckResult,
      item.findingNote || 'Sin observaciones',
      `${item.checkedDateYmd} · ${item.auditorInternal}`,
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
  });

  const signY = Math.min(232, getLastAutoTableY(doc, 160) + 12);
  drawControlledSignatureStrip(doc, signY, 12, 192, [
    {
      label: 'ELABORADO / AUDITORÍA INTERNA',
      name: state.preAuditSignedBy || INSTITUTIONAL_META.residente,
      role: 'Ingeniero Residente / Auditor Interno TPM',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      label: 'REVISADO / CALIDAD ISO 9001',
      name: 'Ing. Samuel Gill',
      role: 'Coordinación Gerencia / Calidad ISO 9001',
      organization: INSTITUTIONAL_META.empresa,
    },
  ]);

  stampControlledDocPaginationAndFooter(doc, {
    geom: tpmGeom,
    documentCode: 'SGM-TPM-AUD-001',
    revision: '00',
    dateLabel: formatControlledDateSlash(todayYmd),
    extraNote: state.plantName,
  });

  return doc.output('blob');
}

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: 'CBD5E1',
} as const;

const CELL_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
};

function makeCell(text: string, bold = false, bgHex?: string): TableCell {
  return new TableCell({
    borders: CELL_BORDERS,
    shading: bgHex ? { type: ShadingType.CLEAR, fill: bgHex, color: 'auto' } : undefined,
    margins: { top: 70, bottom: 70, left: 100, right: 100 },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text,
            bold,
            size: 18,
            color: bgHex === '0F172A' ? 'FFFFFF' : '0F172A',
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });
}

function makeTable(headers: string[], rows: string[][]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map((h) => makeCell(h, true, '0F172A')),
      }),
      ...rows.map(
        (r, idx) =>
          new TableRow({
            children: r.map((c) => makeCell(c, false, idx % 2 === 1 ? 'F8FAFC' : undefined)),
          })
      ),
    ],
  });
}

export async function generateTpmAuditDossierDocxBlob(params: {
  state: TpmAuditState;
  evaluation: TpmAuditEvaluation;
  workOrders: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
}): Promise<Blob> {
  const { state, evaluation, workOrders, archetypes = [], fieldStateMap } = params;
  const archetypeByCode = new Map(archetypes.map((a) => [a.code, a]));
  const todayYmd = getTodayYmd();

  const prevPredOrders = workOrders
    .filter((w) => w.modality === 'Preventivo' || w.modality === 'Predictivo')
    .slice(0, 35);

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: 'DOSSIER UNIFICADO DE AUDITORÍA TPM — LAS 7 PRUEBAS OBLIGATORIAS',
                bold: true,
                size: 28,
                color: '0F172A',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: `${INSTITUTIONAL_META.empresa} · ${state.plantName} · ${state.standardRef} · Fecha: ${todayYmd}`,
                size: 18,
                color: '475569',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 120, after: 80 },
            children: [
              new TextRun({
                text: `ÍNDICE DE PREPARACIÓN PARA AUDITORÍA: ${evaluation.overallReadinessPct}% | MTBF: ${evaluation.liveKpis.mtbfHours} h | Cumplimiento: ${evaluation.liveKpis.planCompliancePct}%`,
                bold: true,
                size: 20,
                color: '1E3A8A',
                font: 'Calibri',
              }),
            ],
          }),
          makeTable(
            ['Carpeta', 'Requisito', 'Avance', 'Estado', 'Brechas'],
            evaluation.folders.map((f) => [
              `Carpeta 0${f.proofNumber}`,
              f.title,
              `${f.scorePct}%`,
              f.status,
              f.gaps.length > 0 ? f.gaps.join(' ') : 'Evidencia completa',
            ])
          ),
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [new TextRun({ text: 'CARPETA 01 — EQUIPOS CRÍTICOS IDENTIFICADOS', bold: true, size: 22, font: 'Calibri' })],
          }),
          makeTable(
            ['Código', 'Equipo', 'Criticidad', 'Estado', 'Custodio', 'Fecha / Firma'],
            state.criticalEquipment.map((eq) => [
              eq.code,
              eq.name,
              eq.criticality,
              eq.operationalStatus,
              eq.custodian,
              `${eq.verifiedDateYmd} · ${eq.signedBy}`,
            ])
          ),
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [new TextRun({ text: 'CARPETA 02 — REFACCIONES DISPONIBLES (MÍNIMO vs FÍSICO)', bold: true, size: 22, font: 'Calibri' })],
          }),
          makeTable(
            ['Código', 'Descripción', 'Mínimo', 'Stock Físico', 'Estado', 'Verificado'],
            evaluation.mergedSpares.map((sp) => [
              sp.code,
              sp.name,
              `${sp.minStock} ${sp.unit}`,
              `${sp.physicalStock} ${sp.unit}`,
              sp.physicalStock >= sp.minStock ? 'OK' : 'BAJO MÍNIMO',
              `${sp.lastCountDateYmd} (${sp.verifiedBy})`,
            ])
          ),
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [new TextRun({ text: 'CARPETA 03 — PERSONAL CAPACITADO Y HERRAMIENTAS', bold: true, size: 22, font: 'Calibri' })],
          }),
          makeTable(
            ['Personal / Herramienta', 'Rol / Área', 'Certificaciones / Condición', 'Vigencia / Cant.', 'Firma'],
            [
              ...state.trainingRecords.map((tr) => [
                tr.personName,
                tr.role,
                `${tr.certifications} (${tr.status})`,
                tr.validUntilYmd,
                tr.signedBy,
              ]),
              ...state.tools.map((tl) => [
                `${tl.code} · ${tl.name}`,
                tl.assignedArea,
                tl.condition,
                `${tl.quantity} und.`,
                `${tl.checkedDateYmd} (${tl.signedBy})`,
              ]),
            ]
          ),
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [new TextRun({ text: 'CARPETA 04 — CALIBRACIONES DE EQUIPOS DE MEDICIÓN', bold: true, size: 22, font: 'Calibri' })],
          }),
          makeTable(
            ['Código', 'Instrumento', 'Certificado', 'Última', 'Vence', 'Firma Día'],
            state.calibrations.map((cal) => [
              cal.instrumentCode,
              cal.instrumentName,
              cal.certificateNo,
              cal.lastCalibrationYmd,
              cal.nextDueYmd,
              cal.signedSameDay ? `Sí (${cal.responsible})` : 'Pendiente',
            ])
          ),
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [new TextRun({ text: 'CARPETA 05 & 06 — INDICADORES MENSUALES Y MINUTAS DE ACCIÓN', bold: true, size: 22, font: 'Calibri' })],
          }),
          makeTable(
            ['Minuta', 'Desviación', 'Acción Correctiva', 'Responsable', 'Compromiso', 'Estado / Firma'],
            state.actionMinutes.map((m) => [
              m.minuteCode,
              m.deviation,
              m.correctiveAction,
              m.responsible,
              m.dueDateYmd,
              `${m.status} · ${m.signedBy} (${m.signedDateYmd})`,
            ])
          ),
          new Paragraph({
            spacing: { before: 220, after: 80 },
            children: [new TextRun({ text: 'CARPETA 07 — PROGRAMA PREVENTIVO / PREDICTIVO (ÓRDENES CERRADAS Y FIRMADAS)', bold: true, size: 22, font: 'Calibri' })],
          }),
          makeTable(
            ['OT', 'Tanque', 'Modalidad', 'Actividad', 'Avance', 'Cierre / Firmas'],
            prevPredOrders.map((wo) => {
              const m = getOtAuditMetrics(wo, fieldStateMap[wo.otCode], archetypeByCode.get(wo.archetypeCode));
              return [
                wo.otCode,
                wo.tank,
                wo.modality,
                wo.name,
                `${m.progressPct}%`,
                m.isClosedAndSigned
                  ? 'Cerrada y Firmada'
                  : m.isCompletedMissingSignature
                    ? 'Completada SIN FIRMA'
                    : m.status,
              ];
            })
          ),
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}
