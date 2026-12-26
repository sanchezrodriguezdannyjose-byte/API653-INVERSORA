import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import {
  ContractualDiscrepancy,
  LiveValuationDiscrepancy,
  T2301_DISCREPANCIAS_CONTRACTUALES,
  T2301_EETT_DOC_META,
  ValuationPeriodSummary,
  detectLiveValuationDiscrepancies,
} from '../data/t2301EettValuacionesData';
import {
  ControlledSignatureSlot,
  cleanControlledText,
  computeControlledHeaderGeometry,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { OFFICIAL_LOGO_ASPECT_RATIO, OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';
import { dataUrlToUint8Array } from './testigosValuacionData';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY?: number };
};

const PAGE_W_MM = 215.9; // Portrait Letter
const PAGE_H_MM = 279.4;
const MARGIN_X_MM = 12;
const USABLE_W_MM = PAGE_W_MM - MARGIN_X_MM * 2;

const NAVY: [number, number, number] = [15, 55, 95];
const DARK: [number, number, number] = [30, 41, 59];
const CRIMSON: [number, number, number] = [153, 27, 27];
const EMERALD: [number, number, number] = [6, 95, 70];
const AMBER: [number, number, number] = [146, 64, 14];
const SLATE_TEXT: [number, number, number] = [15, 23, 42];
const SLATE_MUTED: [number, number, number] = [71, 85, 105];

const HEX_NAVY = '0F375F';
const HEX_DARK = '1E293B';
const HEX_CRIMSON = '991B1B';
const HEX_RED_BG = 'FEF2F2';
const HEX_AMBER_TEXT = '92400E';
const HEX_AMBER_BG = 'FFFBEB';
const HEX_GREEN_TEXT = '065F46';
const HEX_GREEN_BG = 'ECFDF5';
const HEX_SKY_BG = 'F0F9FF';
const HEX_SOFT = 'F8FAFC';
const HEX_SUB = 'E2E8F0';
const HEX_BORDER = 'CBD5E1';
const HEX_TEXT = '0F172A';
const HEX_MUTED = '475569';

interface DiscrepancyReportDataset {
  docCode: string;
  dateLabel: string;
  liveIssues: LiveValuationDiscrepancy[];
  resolvedSet: Set<string>;
  contractualItems: Array<{
    item: ContractualDiscrepancy;
    isResolved: boolean;
  }>;
  altaCount: number;
  mediaCount: number;
  controlCount: number;
  autoFixableCount: number;
  resolvedCount: number;
  pendingTotal: number;
  totalFindings: number;
  roadmapRows: Array<{
    prioridad: string;
    accion: string;
    responsable: string;
    respaldo: string;
    plazo: string;
  }>;
  signatureSlots: ControlledSignatureSlot[];
}

function buildLiveSolutionText(issue: LiveValuationDiscrepancy): string {
  if (issue.autoFixable) {
    return `${issue.autoFixLabel}. Al aplicar la corrección automática en el módulo Valuaciones T23-01, el sistema actualiza los datos del período y deja constancia en las observaciones.`;
  }
  return `${issue.autoFixLabel}. Este caso requiere intervención manual para cargar el precio unitario contractual real (o importar el archivo CSV de precios) antes de emitir la factura.`;
}

function buildReportDataset(summary: ValuationPeriodSummary): DiscrepancyReportDataset {
  const { period } = summary;
  const docCode = `INF-DISC-${period.codigoDocumento}`;
  const dateLabel = formatControlledDateSlash(period.fechaCorte);
  const liveIssues = detectLiveValuationDiscrepancies(summary);
  const resolvedSet = new Set(period.resolvedDiscrepancies ?? []);
  const contractualItems = T2301_DISCREPANCIAS_CONTRACTUALES.map((item) => ({
    item,
    isResolved: resolvedSet.has(item.id),
  }));

  const altaCount =
    liveIssues.filter((i) => i.severidad === 'ALTA').length +
    contractualItems.filter((c) => !c.isResolved && c.item.severidad === 'ALTA').length;
  const mediaCount =
    liveIssues.filter((i) => i.severidad === 'MEDIA').length +
    contractualItems.filter((c) => !c.isResolved && c.item.severidad === 'MEDIA').length;
  const controlCount =
    liveIssues.filter((i) => i.severidad === 'CONTROL').length +
    contractualItems.filter((c) => !c.isResolved && c.item.severidad === 'CONTROL').length;

  const resolvedCount = contractualItems.filter((c) => c.isResolved).length;
  const autoFixableCount =
    liveIssues.filter((i) => i.autoFixable).length +
    contractualItems.filter((c) => !c.isResolved).length;
  const pendingTotal =
    liveIssues.length + contractualItems.filter((c) => !c.isResolved).length;
  const totalFindings = liveIssues.length + contractualItems.length;

  const roadmapRows: DiscrepancyReportDataset['roadmapRows'] = [];

  liveIssues.forEach((issue) => {
    roadmapRows.push({
      prioridad: issue.severidad,
      accion: `[En vivo] ${issue.titulo} — ${issue.autoFixLabel}`,
      responsable:
        issue.kind === 'missing_unit_price'
          ? 'Estimación de Costos / Contratista'
          : issue.kind === 'missing_soportes'
            ? 'QA/QC / Inspección'
            : issue.kind.startsWith('missing_precondition')
              ? 'Ingeniero Residente'
              : 'Administración de Contrato',
      respaldo:
        issue.kind === 'exceed_contractual'
          ? 'Autorización escrita previa (Secc. 8) o ajuste al tope'
          : issue.kind === 'missing_unit_price'
            ? 'Lista oficial de P.U. contractuales / CSV'
            : issue.kind === 'missing_soportes'
              ? 'Protocolos, actas, fotos y testigos firmados'
              : 'Constancia en expediente de valuación',
      plazo: issue.severidad === 'ALTA' ? 'Inmediato (antes de envío)' : 'Pre-corte',
    });
  });

  contractualItems
    .filter((c) => !c.isResolved)
    .sort((a, b) => {
      const rank = { ALTA: 0, MEDIA: 1, CONTROL: 2 };
      return rank[a.item.severidad] - rank[b.item.severidad];
    })
    .forEach(({ item }) => {
      roadmapRows.push({
        prioridad: item.severidad,
        accion: `[EETT] ${item.titulo} — ${item.accionRecomendada}`,
        responsable:
          item.severidad === 'ALTA'
            ? 'PDVSA Inspección + Ing. Residente'
            : item.severidad === 'MEDIA'
              ? 'QA/QC + Administración'
              : 'Supervisor de Campo / QA-QC',
        respaldo:
          item.id === 'disc-653'
            ? 'Acta de conteo físico en campo (válvulas 2")'
            : item.id === 'disc-amb-vbox'
              ? 'Desglose de GG/PU o trámite Secc. 8'
              : item.id === 'disc-627'
                ? 'Levantamiento geométrico firmado (m² reales)'
                : item.id === 'disc-espesores'
                  ? 'Certificados de colada ASTM A-36 por espesor'
                  : 'Nota de trazabilidad Rev. 4 en observaciones',
        plazo:
          item.severidad === 'ALTA'
            ? 'Antes de emitir valuación'
            : item.severidad === 'MEDIA'
              ? 'Durante revisión del corte'
              : 'En cierre técnico',
      });
    });

  if (roadmapRows.length === 0) {
    roadmapRows.push({
      prioridad: 'OK',
      accion: 'No existen discrepancias pendientes por subsanar. Mantener control documental en el próximo corte.',
      responsable: 'Ingeniero Residente / QA-QC',
      respaldo: 'Expediente completo y firmas I-IV',
      plazo: 'Continuo',
    });
  }

  const signatureSlots: ControlledSignatureSlot[] = period.signatures.map((slot) => ({
    label: slot.label,
    name: slot.name || '______________________',
    role: slot.role,
    organization: slot.organization,
    signatureDataUrl: slot.signature?.dataUrl,
    signatureWidth: slot.signature?.width,
    signatureHeight: slot.signature?.height,
    signatureSignedAt: slot.signature?.signedAt,
  }));

  return {
    docCode,
    dateLabel,
    liveIssues,
    resolvedSet,
    contractualItems,
    altaCount,
    mediaCount,
    controlCount,
    autoFixableCount,
    resolvedCount,
    pendingTotal,
    totalFindings,
    roadmapRows,
    signatureSlots,
  };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1800);
}

// =====================================================================
// PDF EXPORT (Portrait Letter — Corporate Controlled Report Format)
// =====================================================================
export function buildDiscrepanciasReportPdfBlob(summary: ValuationPeriodSummary): Blob {
  const { period } = summary;
  const ds = buildReportDataset(summary);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  }) as JsPdfWithAutoTable;

  const headerOpts = {
    title: 'INFORME DE ANÁLISIS DE DISCREPANCIAS Y PLAN DE SOLUCIÓN',
    subtitle: `Valuación N° ${String(period.numero).padStart(2, '0')} (${period.codigoDocumento}) · Tanque ${T2301_EETT_DOC_META.tanque} · Base: ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}`,
    documentCode: ds.docCode,
    revision: period.revision,
    issueDateLabel: ds.dateLabel,
    marginX: MARGIN_X_MM,
  };

  const geom = computeControlledHeaderGeometry(doc, headerOpts);
  const topLimitY = geom.contentTopY;
  const bottomLimitY = PAGE_H_MM - 17;
  let y = topLimitY;

  const addNewPage = () => {
    doc.addPage();
    drawControlledDocHeader(doc, headerOpts);
    y = topLimitY;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimitY) {
      addNewPage();
    }
  };

  drawControlledDocHeader(doc, headerOpts);

  // 1. Resumen Ejecutivo e Identificación
  y = drawControlledSectionHeading(
    doc,
    y,
    '1. IDENTIFICACIÓN Y RESUMEN EJECUTIVO DE AUDITORÍA',
    MARGIN_X_MM,
    USABLE_W_MM
  );

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 17 },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2, textColor: SLATE_TEXT },
    body: [
      [
        'Valuación Analizada:',
        `${period.codigoDocumento} (N° ${String(period.numero).padStart(2, '0')})`,
        'Fecha de Corte:',
        ds.dateLabel,
      ],
      [
        'Período de Ejecución:',
        `${formatControlledDateSlash(period.periodoDesde)} al ${formatControlledDateSlash(period.periodoHasta)}`,
        'Estado / Moneda:',
        `${period.estado} · ${period.moneda}`,
      ],
      [
        'Base Contractual:',
        `${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} (Sello ${T2301_EETT_DOC_META.fechaSelloComision})`,
        'Ubicación / Activo:',
        `${T2301_EETT_DOC_META.tanque} · ${T2301_EETT_DOC_META.ubicacion}`,
      ],
      [
        'Informe Ejec. >= 2 d.:',
        period.informeEjecucionEntregado2Dias ? 'CUMPLIDO' : 'PENDIENTE',
        'Evaluación Actuación:',
        period.evaluacionActuacionAdjunta ? 'CUMPLIDO' : 'PENDIENTE',
      ],
      [
        'Condición de Trámite:',
        summary.readyForSubmission ? 'APTA PARA ENVÍO' : 'POR SUBSANAR ANTES DE PAGO',
        'Total Hallazgos:',
        `${ds.totalFindings} (${ds.pendingTotal} pend. / ${ds.resolvedCount} correg.)`,
      ],
    ],
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 37 },
      1: { cellWidth: 62 },
      2: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 35 },
      3: { cellWidth: USABLE_W_MM - 134, fontStyle: 'bold' },
    },
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 34) + 4;

  // KPI strip table
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 17 },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.2, halign: 'center', textColor: SLATE_TEXT },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold', fontSize: 6.9 },
    head: [
      [
        'En Vivo (Valuación)',
        'Contractuales Pend.',
        'Corregidas (EETT)',
        'Severidad ALTA',
        'Severidad MEDIA / CTRL',
        'Autocorregibles',
      ],
    ],
    body: [
      [
        String(ds.liveIssues.length),
        String(ds.contractualItems.filter((c) => !c.isResolved).length),
        `${ds.resolvedCount} / ${ds.contractualItems.length}`,
        String(ds.altaCount),
        `${ds.mediaCount} / ${ds.controlCount}`,
        String(ds.autoFixableCount),
      ],
    ],
    didParseCell: (data) => {
      if (data.section === 'body') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fontSize = 10;
        if (data.column.index === 0) {
          data.cell.styles.textColor = ds.liveIssues.length > 0 ? CRIMSON : EMERALD;
        } else if (data.column.index === 1) {
          data.cell.styles.textColor =
            ds.contractualItems.some((c) => !c.isResolved) ? AMBER : EMERALD;
        } else if (data.column.index === 2) {
          data.cell.styles.textColor = EMERALD;
        } else if (data.column.index === 3) {
          data.cell.styles.textColor = ds.altaCount > 0 ? CRIMSON : EMERALD;
        } else if (data.column.index === 5) {
          data.cell.styles.textColor = NAVY;
        }
      }
    },
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 18) + 4;

  y = drawControlledCalloutBox(
    doc,
    y,
    MARGIN_X_MM,
    USABLE_W_MM,
    'Propósito del Informe:',
    cleanControlledText(
      `Presentar de forma clara todas las discrepancias detectadas en la valuación ${period.codigoDocumento} (hallazgos en vivo y observaciones contractuales de ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}), explicando en lenguaje sencillo qué significa cada una, su impacto en pago o control técnico y la solución recomendada para prevenir devoluciones o reclamos.`
    ),
    ds.pendingTotal === 0 ? 'emerald' : 'amber'
  );
  y += 5;

  // 2. Matriz Consolidada
  ensureSpace(45);
  y = drawControlledSectionHeading(
    doc,
    y,
    `2. MATRIZ CONSOLIDADA DE DISCREPANCIAS (${ds.totalFindings} HALLAZGOS)`,
    MARGIN_X_MM,
    USABLE_W_MM
  );

  const matrixBody: string[][] = [];
  let rowNum = 1;
  ds.liveIssues.forEach((issue) => {
    matrixBody.push([
      String(rowNum++),
      'En vivo',
      issue.severidad,
      'PENDIENTE',
      cleanControlledText(issue.codigoPartida ?? 'Global'),
      cleanControlledText(issue.titulo),
      issue.autoFixable ? 'Auto-corregible' : 'Manual (P.U.)',
    ]);
  });
  ds.contractualItems.forEach(({ item, isResolved }) => {
    matrixBody.push([
      String(rowNum++),
      'EETT',
      item.severidad,
      isResolved ? 'CORREGIDA' : 'PENDIENTE',
      cleanControlledText(item.affectedCodes.join(', ')),
      cleanControlledText(item.titulo),
      isResolved ? 'Normalizada' : 'Auto-corregible',
    ]);
  });

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 17 },
    theme: 'grid',
    styles: { fontSize: 6.7, cellPadding: 1.6, valign: 'middle', textColor: SLATE_TEXT },
    headStyles: { fillColor: DARK, textColor: 255, fontStyle: 'bold', fontSize: 6.8 },
    head: [['#', 'Origen', 'Sev.', 'Estado', 'Partida(s)', 'Hallazgo', 'Solución']],
    body: matrixBody,
    columnStyles: {
      0: { cellWidth: 7, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 14, halign: 'center' },
      2: { cellWidth: 15, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 25, halign: 'center' },
      5: { cellWidth: 'auto' },
      6: { cellWidth: 24, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        if (data.column.index === 2) {
          const val = String(data.cell.raw);
          if (val === 'ALTA') {
            data.cell.styles.fillColor = [254, 242, 242];
            data.cell.styles.textColor = CRIMSON;
          } else if (val === 'MEDIA') {
            data.cell.styles.fillColor = [255, 251, 235];
            data.cell.styles.textColor = AMBER;
          } else {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.textColor = DARK;
          }
        }
        if (data.column.index === 3) {
          const val = String(data.cell.raw);
          if (val === 'CORREGIDA') {
            data.cell.styles.fillColor = [236, 253, 245];
            data.cell.styles.textColor = EMERALD;
          } else {
            data.cell.styles.fillColor = [255, 251, 235];
            data.cell.styles.textColor = AMBER;
          }
        }
      }
    },
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 60) + 6;

  // 3. Sección A — Detalle y Solución de Discrepancias en Vivo
  ensureSpace(34);
  y = drawControlledSectionHeading(
    doc,
    y,
    `3. ANÁLISIS DETALLADO — DISCREPANCIAS EN VIVO (${ds.liveIssues.length})`,
    MARGIN_X_MM,
    USABLE_W_MM
  );

  if (ds.liveIssues.length === 0) {
    y = drawControlledCalloutBox(
      doc,
      y,
      MARGIN_X_MM,
      USABLE_W_MM,
      'Sin alertas activas en vivo:',
      'No se detectaron excesos sobre cantidad contratada, desalineación de hitos, soportes incompletos, precios unitarios faltantes ni prerrequisitos pendientes en la valuación actual.',
      'emerald'
    );
    y += 5;
  } else {
    ds.liveIssues.forEach((issue, idx) => {
      ensureSpace(36);
      autoTable(doc, {
        startY: y,
        margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 17 },
        theme: 'grid',
        styles: { fontSize: 7.2, cellPadding: 1.9, textColor: SLATE_TEXT, valign: 'top' },
        headStyles: {
          fillColor: issue.severidad === 'ALTA' ? CRIMSON : issue.severidad === 'MEDIA' ? AMBER : DARK,
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7.5,
        },
        head: [
          [
            {
              content: cleanControlledText(
                `A.${idx + 1} [${issue.severidad}] ${issue.titulo}${issue.codigoPartida ? ` (Partida ${issue.codigoPartida})` : ''}`
              ),
              colSpan: 2,
            },
          ],
        ],
        body: [
          ['¿Qué significa?\n(Explicación sencilla)', cleanControlledText(issue.explicacionSencilla)],
          ['Detalle técnico / Evidencia', cleanControlledText(issue.detalleTecnico)],
          ['Posible solución\n(Corrección recomendada)', cleanControlledText(buildLiveSolutionText(issue))],
        ],
        columnStyles: {
          0: { cellWidth: 40, fontStyle: 'bold', fillColor: [248, 250, 252] },
          1: { cellWidth: USABLE_W_MM - 40 },
        },
        didDrawPage: () => {
          drawControlledDocHeader(doc, headerOpts);
        },
      });
      y = (doc.lastAutoTable?.finalY ?? y + 28) + 3.5;
    });
  }

  // 4. Sección B — Detalle y Solución de las 7 Discrepancias Contractuales EETT
  ensureSpace(40);
  y = drawControlledSectionHeading(
    doc,
    y,
    `4. ANÁLISIS DETALLADO — DISCREPANCIAS CONTRACTUALES EETT (${ds.contractualItems.length})`,
    MARGIN_X_MM,
    USABLE_W_MM
  );

  ds.contractualItems.forEach(({ item, isResolved }, idx) => {
    ensureSpace(46);
    const statusLabel = isResolved ? 'CORREGIDA / NORMALIZADA' : 'PENDIENTE';
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 17 },
      theme: 'grid',
      styles: { fontSize: 7.1, cellPadding: 1.85, textColor: SLATE_TEXT, valign: 'top' },
      headStyles: {
        fillColor: isResolved ? EMERALD : item.severidad === 'ALTA' ? CRIMSON : NAVY,
        textColor: 255,
        fontStyle: 'bold',
        fontSize: 7.4,
      },
      head: [
        [
          {
            content: cleanControlledText(
              `B.${idx + 1} [${item.severidad}] ${item.titulo} — Estado: ${statusLabel}`
            ),
            colSpan: 2,
          },
        ],
      ],
      body: [
        [
          'Referencia / Partidas',
          cleanControlledText(`${item.referencia}  |  Partidas afectadas: ${item.affectedCodes.join(', ')}`),
        ],
        ['Hallazgo técnico', cleanControlledText(item.detalle)],
        ['¿Qué significa?\n(Explicación sencilla)', cleanControlledText(item.explicacionSencilla)],
        ['Impacto en valuación', cleanControlledText(item.impactoValuacion)],
        ['Posible solución\n(Acción recomendada)', cleanControlledText(item.accionRecomendada)],
        [
          'Corrección automática',
          cleanControlledText(`${item.autoFixLabel}: ${item.autoFixSummary}`),
        ],
      ],
      columnStyles: {
        0: { cellWidth: 39, fontStyle: 'bold', fillColor: [248, 250, 252] },
        1: { cellWidth: USABLE_W_MM - 39 },
      },
      didDrawPage: () => {
        drawControlledDocHeader(doc, headerOpts);
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y + 38) + 4;
  });

  // 5. Plan de Acción y Mitigación Priorizado
  ensureSpace(46);
  y = drawControlledSectionHeading(
    doc,
    y,
    '5. PLAN DE ACCIÓN Y MITIGACIÓN PRIORIZADO',
    MARGIN_X_MM,
    USABLE_W_MM
  );

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X_MM, right: MARGIN_X_MM, top: topLimitY, bottom: 17 },
    theme: 'grid',
    styles: { fontSize: 6.7, cellPadding: 1.7, valign: 'top', textColor: SLATE_TEXT },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold', fontSize: 6.8 },
    head: [['Prior.', 'Acción / Solución Propuesta', 'Responsable Sugerido', 'Respaldo Documental', 'Plazo']],
    body: ds.roadmapRows.map((row) => [
      row.prioridad,
      cleanControlledText(row.accion),
      cleanControlledText(row.responsable),
      cleanControlledText(row.respaldo),
      cleanControlledText(row.plazo),
    ]),
    columnStyles: {
      0: { cellWidth: 15, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 34 },
      3: { cellWidth: 39 },
      4: { cellWidth: 25, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 0) {
        const val = String(data.cell.raw);
        if (val === 'ALTA') {
          data.cell.styles.fillColor = [254, 242, 242];
          data.cell.styles.textColor = CRIMSON;
        } else if (val === 'MEDIA') {
          data.cell.styles.fillColor = [255, 251, 235];
          data.cell.styles.textColor = AMBER;
        } else if (val === 'OK') {
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.textColor = EMERALD;
        }
      }
    },
    didDrawPage: () => {
      drawControlledDocHeader(doc, headerOpts);
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 36) + 5;

  // 6. Observaciones y Firmas Oficiales
  if (period.observaciones.trim()) {
    ensureSpace(26);
    y = drawControlledSectionHeading(
      doc,
      y,
      '6. OBSERVACIONES Y CONSTANCIAS DE LA VALUACIÓN',
      MARGIN_X_MM,
      USABLE_W_MM
    );
    y = drawControlledCalloutBox(
      doc,
      y,
      MARGIN_X_MM,
      USABLE_W_MM,
      'Notas registradas:',
      cleanControlledText(period.observaciones.trim()),
      'slate'
    );
    y += 6;
  }

  ensureSpace(44);
  y = drawControlledSectionHeading(
    doc,
    y,
    period.observaciones.trim()
      ? '7. REVISIÓN, CONFORMIDAD Y FIRMAS OFICIALES'
      : '6. REVISIÓN, CONFORMIDAD Y FIRMAS OFICIALES',
    MARGIN_X_MM,
    USABLE_W_MM
  );
  drawControlledSignatureStrip(doc, y, MARGIN_X_MM, USABLE_W_MM, ds.signatureSlots, { boxH: 34 });

  // Dynamic Pagination & Footer on every page
  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: ds.docCode,
    revision: period.revision,
    dateLabel: ds.dateLabel,
    extraNote: `Ref.: ${period.codigoDocumento} / ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}`,
  });

  return doc.output('blob');
}

export function exportDiscrepanciasReportPdf(summary: ValuationPeriodSummary): void {
  const ds = buildReportDataset(summary);
  const blob = buildDiscrepanciasReportPdfBlob(summary);
  triggerDownload(blob, `${ds.docCode}_TK23-01_${summary.period.fechaCorte}.pdf`);
}

// =====================================================================
// WORD (.docx) EXPORT (Portrait Letter — Corporate Controlled Format)
// =====================================================================
function makeBorder(color = HEX_BORDER) {
  const side = { style: BorderStyle.SINGLE, size: 4, color };
  return { top: side, bottom: side, left: side, right: side };
}

function makeDocxCell(
  text: string,
  opts: {
    bold?: boolean;
    bg?: string;
    color?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    size?: number;
    colSpan?: number;
    widthPct?: number;
    vAlign?: typeof VerticalAlign.TOP | typeof VerticalAlign.CENTER | typeof VerticalAlign.BOTTOM;
  } = {}
): TableCell {
  return new TableCell({
    columnSpan: opts.colSpan,
    width: opts.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    verticalAlign: opts.vAlign ?? VerticalAlign.CENTER,
    shading: opts.bg ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.bg } : undefined,
    margins: { top: 75, bottom: 75, left: 95, right: 95 },
    children: [
      new Paragraph({
        alignment: opts.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text,
            bold: opts.bold,
            color: opts.color ?? HEX_TEXT,
            size: opts.size ?? 17,
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });
}

function makeSectionParagraph(title: string, spaceBefore = 200): Paragraph {
  return new Paragraph({
    spacing: { before: spaceBefore, after: 80 },
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: HEX_NAVY },
    indent: { left: 100, right: 100 },
    children: [
      new TextRun({
        text: title,
        bold: true,
        size: 19,
        color: 'FFFFFF',
        font: 'Calibri',
      }),
    ],
  });
}

export async function exportDiscrepanciasReportDocx(
  summary: ValuationPeriodSummary
): Promise<void> {
  const { period } = summary;
  const ds = buildReportDataset(summary);
  const logoBytes = dataUrlToUint8Array(`data:image/png;base64,${OFFICIAL_LOGO_PNG_BASE64}`);
  const borderThin = makeBorder(HEX_BORDER);

  const children: Array<Paragraph | Table> = [];

  // 1. Identificación y Resumen Ejecutivo
  children.push(makeSectionParagraph('1. IDENTIFICACIÓN Y RESUMEN EJECUTIVO DE AUDITORÍA', 120));

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: borderThin,
      rows: [
        new TableRow({
          children: [
            makeDocxCell('Valuación Analizada:', { bold: true, bg: HEX_SUB, widthPct: 22, size: 16 }),
            makeDocxCell(`${period.codigoDocumento} (N° ${String(period.numero).padStart(2, '0')})`, { widthPct: 30, size: 16 }),
            makeDocxCell('Fecha de Corte:', { bold: true, bg: HEX_SUB, widthPct: 20, size: 16 }),
            makeDocxCell(ds.dateLabel, { bold: true, widthPct: 28, size: 16 }),
          ],
        }),
        new TableRow({
          children: [
            makeDocxCell('Período Evaluado:', { bold: true, bg: HEX_SUB, size: 16 }),
            makeDocxCell(`${formatControlledDateSlash(period.periodoDesde)} al ${formatControlledDateSlash(period.periodoHasta)}`, { size: 16 }),
            makeDocxCell('Estado / Moneda:', { bold: true, bg: HEX_SUB, size: 16 }),
            makeDocxCell(`${period.estado} · ${period.moneda}`, { size: 16 }),
          ],
        }),
        new TableRow({
          children: [
            makeDocxCell('Base Contractual:', { bold: true, bg: HEX_SUB, size: 16 }),
            makeDocxCell(`${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision} (Sello ${T2301_EETT_DOC_META.fechaSelloComision})`, { size: 16 }),
            makeDocxCell('Activo / Ubicación:', { bold: true, bg: HEX_SUB, size: 16 }),
            makeDocxCell(`${T2301_EETT_DOC_META.tanque} · ${T2301_EETT_DOC_META.ubicacion}`, { size: 16 }),
          ],
        }),
        new TableRow({
          children: [
            makeDocxCell('Informe Ejec. ≥ 2 d.:', { bold: true, bg: HEX_SUB, size: 16 }),
            makeDocxCell(period.informeEjecucionEntregado2Dias ? 'CUMPLIDO' : 'PENDIENTE', {
              bold: true,
              color: period.informeEjecucionEntregado2Dias ? HEX_GREEN_TEXT : HEX_AMBER_TEXT,
              bg: period.informeEjecucionEntregado2Dias ? HEX_GREEN_BG : HEX_AMBER_BG,
              size: 16,
            }),
            makeDocxCell('Evaluación Actuación:', { bold: true, bg: HEX_SUB, size: 16 }),
            makeDocxCell(period.evaluacionActuacionAdjunta ? 'CUMPLIDO' : 'PENDIENTE', {
              bold: true,
              color: period.evaluacionActuacionAdjunta ? HEX_GREEN_TEXT : HEX_AMBER_TEXT,
              bg: period.evaluacionActuacionAdjunta ? HEX_GREEN_BG : HEX_AMBER_BG,
              size: 16,
            }),
          ],
        }),
        new TableRow({
          children: [
            makeDocxCell('Condición de Trámite:', { bold: true, bg: HEX_SUB, size: 16 }),
            makeDocxCell(summary.readyForSubmission ? 'APTA PARA ENVÍO' : 'POR SUBSANAR ANTES DE PAGO', {
              bold: true,
              color: summary.readyForSubmission ? HEX_GREEN_TEXT : HEX_CRIMSON,
              bg: summary.readyForSubmission ? HEX_GREEN_BG : HEX_RED_BG,
              size: 16,
            }),
            makeDocxCell('Total Hallazgos:', { bold: true, bg: HEX_SUB, size: 16 }),
            makeDocxCell(`${ds.totalFindings} (${ds.pendingTotal} pend. / ${ds.resolvedCount} correg.)`, {
              bold: true,
              size: 16,
            }),
          ],
        }),
      ],
    })
  );

  children.push(new Paragraph({ spacing: { after: 80 }, children: [] }));

  // KPI strip
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: borderThin,
      rows: [
        new TableRow({
          children: [
            makeDocxCell('En Vivo', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15 }),
            makeDocxCell('EETT Pend.', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15 }),
            makeDocxCell('Corregidas', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15 }),
            makeDocxCell('Sev. ALTA', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15 }),
            makeDocxCell('Media / Ctrl.', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15 }),
            makeDocxCell('Autocorreg.', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15 }),
          ],
        }),
        new TableRow({
          children: [
            makeDocxCell(String(ds.liveIssues.length), { bold: true, align: AlignmentType.CENTER, size: 22, color: ds.liveIssues.length > 0 ? HEX_CRIMSON : HEX_GREEN_TEXT }),
            makeDocxCell(String(ds.contractualItems.filter((c) => !c.isResolved).length), { bold: true, align: AlignmentType.CENTER, size: 22, color: ds.contractualItems.some((c) => !c.isResolved) ? HEX_AMBER_TEXT : HEX_GREEN_TEXT }),
            makeDocxCell(`${ds.resolvedCount}/${ds.contractualItems.length}`, { bold: true, align: AlignmentType.CENTER, size: 22, color: HEX_GREEN_TEXT }),
            makeDocxCell(String(ds.altaCount), { bold: true, align: AlignmentType.CENTER, size: 22, color: ds.altaCount > 0 ? HEX_CRIMSON : HEX_GREEN_TEXT }),
            makeDocxCell(`${ds.mediaCount}/${ds.controlCount}`, { bold: true, align: AlignmentType.CENTER, size: 22, color: HEX_NAVY }),
            makeDocxCell(String(ds.autoFixableCount), { bold: true, align: AlignmentType.CENTER, size: 22, color: HEX_NAVY }),
          ],
        }),
      ],
    })
  );

  // Executive callout
  children.push(new Paragraph({ spacing: { before: 100, after: 40 }, children: [] }));
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: makeBorder(ds.pendingTotal === 0 ? HEX_GREEN_TEXT : 'D97706'),
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: {
                type: ShadingType.CLEAR,
                color: 'auto',
                fill: ds.pendingTotal === 0 ? HEX_GREEN_BG : HEX_AMBER_BG,
              },
              margins: { top: 90, bottom: 90, left: 130, right: 130 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: 'Propósito del Informe: ',
                      bold: true,
                      size: 16,
                      color: ds.pendingTotal === 0 ? HEX_GREEN_TEXT : HEX_AMBER_TEXT,
                      font: 'Calibri',
                    }),
                    new TextRun({
                      text: `Consolidar todas las discrepancias detectadas en la valuación ${period.codigoDocumento} (hallazgos en vivo y observaciones contractuales de ${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}), explicando en lenguaje sencillo qué significa cada una, su impacto y la posible solución recomendada para evitar devoluciones o reclamos.`,
                      size: 16,
                      color: HEX_TEXT,
                      font: 'Calibri',
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  // 2. Matriz Consolidada
  children.push(makeSectionParagraph(`2. MATRIZ CONSOLIDADA DE DISCREPANCIAS (${ds.totalFindings} HALLAZGOS)`));

  const matrixRows: TableRow[] = [
    new TableRow({
      children: [
        makeDocxCell('#', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15, widthPct: 5 }),
        makeDocxCell('Origen', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15, widthPct: 9 }),
        makeDocxCell('Sev.', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15, widthPct: 10 }),
        makeDocxCell('Estado', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15, widthPct: 12 }),
        makeDocxCell('Partida(s)', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15, widthPct: 15 }),
        makeDocxCell('Hallazgo', { bold: true, bg: HEX_DARK, color: 'FFFFFF', size: 15, widthPct: 35 }),
        makeDocxCell('Solución', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15, widthPct: 14 }),
      ],
    }),
  ];

  let mNum = 1;
  ds.liveIssues.forEach((issue) => {
    matrixRows.push(
      new TableRow({
        children: [
          makeDocxCell(String(mNum++), { bold: true, align: AlignmentType.CENTER, size: 15 }),
          makeDocxCell('En vivo', { align: AlignmentType.CENTER, size: 15 }),
          makeDocxCell(issue.severidad, {
            bold: true,
            align: AlignmentType.CENTER,
            size: 15,
            bg: issue.severidad === 'ALTA' ? HEX_RED_BG : HEX_AMBER_BG,
            color: issue.severidad === 'ALTA' ? HEX_CRIMSON : HEX_AMBER_TEXT,
          }),
          makeDocxCell('PENDIENTE', { bold: true, align: AlignmentType.CENTER, size: 15, bg: HEX_AMBER_BG, color: HEX_AMBER_TEXT }),
          makeDocxCell(issue.codigoPartida ?? 'Global', { align: AlignmentType.CENTER, size: 15 }),
          makeDocxCell(issue.titulo, { size: 15 }),
          makeDocxCell(issue.autoFixable ? 'Auto-correg.' : 'Manual P.U.', { align: AlignmentType.CENTER, size: 14 }),
        ],
      })
    );
  });

  ds.contractualItems.forEach(({ item, isResolved }) => {
    matrixRows.push(
      new TableRow({
        children: [
          makeDocxCell(String(mNum++), { bold: true, align: AlignmentType.CENTER, size: 15 }),
          makeDocxCell('EETT', { align: AlignmentType.CENTER, size: 15 }),
          makeDocxCell(item.severidad, {
            bold: true,
            align: AlignmentType.CENTER,
            size: 15,
            bg: item.severidad === 'ALTA' ? HEX_RED_BG : item.severidad === 'MEDIA' ? HEX_AMBER_BG : HEX_SUB,
            color: item.severidad === 'ALTA' ? HEX_CRIMSON : item.severidad === 'MEDIA' ? HEX_AMBER_TEXT : HEX_DARK,
          }),
          makeDocxCell(isResolved ? 'CORREGIDA' : 'PENDIENTE', {
            bold: true,
            align: AlignmentType.CENTER,
            size: 15,
            bg: isResolved ? HEX_GREEN_BG : HEX_AMBER_BG,
            color: isResolved ? HEX_GREEN_TEXT : HEX_AMBER_TEXT,
          }),
          makeDocxCell(item.affectedCodes.join(', '), { align: AlignmentType.CENTER, size: 14 }),
          makeDocxCell(item.titulo, { size: 15 }),
          makeDocxCell(isResolved ? 'Normalizada' : 'Auto-correg.', { align: AlignmentType.CENTER, size: 14 }),
        ],
      })
    );
  });

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: borderThin,
      rows: matrixRows,
    })
  );

  // 3. Análisis Detallado — Discrepancias en Vivo
  children.push(makeSectionParagraph(`3. ANÁLISIS DETALLADO — DISCREPANCIAS EN VIVO (${ds.liveIssues.length})`));

  if (ds.liveIssues.length === 0) {
    children.push(
      new Paragraph({
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: HEX_GREEN_BG },
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: '✓ Sin discrepancias en vivo activas: cantidades, hitos, soportes, precios unitarios y prerrequisitos se encuentran al día.',
            bold: true,
            size: 16,
            color: HEX_GREEN_TEXT,
            font: 'Calibri',
          }),
        ],
      })
    );
  } else {
    ds.liveIssues.forEach((issue, idx) => {
      const headBg = issue.severidad === 'ALTA' ? HEX_CRIMSON : issue.severidad === 'MEDIA' ? HEX_AMBER_TEXT : HEX_DARK;
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          layout: TableLayoutType.FIXED,
          borders: borderThin,
          rows: [
            new TableRow({
              children: [
                makeDocxCell(
                  `A.${idx + 1} [${issue.severidad}] ${issue.titulo}${issue.codigoPartida ? ` (Partida ${issue.codigoPartida})` : ''}`,
                  { bold: true, bg: headBg, color: 'FFFFFF', colSpan: 2, size: 16 }
                ),
              ],
            }),
            new TableRow({
              children: [
                makeDocxCell('¿Qué significa?\n(Explicación sencilla)', { bold: true, bg: HEX_SOFT, widthPct: 26, size: 15, vAlign: VerticalAlign.TOP }),
                makeDocxCell(issue.explicacionSencilla, { widthPct: 74, size: 15, vAlign: VerticalAlign.TOP }),
              ],
            }),
            new TableRow({
              children: [
                makeDocxCell('Detalle técnico / Evidencia', { bold: true, bg: HEX_SOFT, size: 15, vAlign: VerticalAlign.TOP }),
                makeDocxCell(issue.detalleTecnico, { size: 15, vAlign: VerticalAlign.TOP }),
              ],
            }),
            new TableRow({
              children: [
                makeDocxCell('Posible solución', { bold: true, bg: HEX_SKY_BG, color: HEX_NAVY, size: 15, vAlign: VerticalAlign.TOP }),
                makeDocxCell(buildLiveSolutionText(issue), { bg: HEX_SKY_BG, size: 15, vAlign: VerticalAlign.TOP }),
              ],
            }),
          ],
        })
      );
      children.push(new Paragraph({ spacing: { after: 90 }, children: [] }));
    });
  }

  // 4. Análisis Detallado — 7 Discrepancias Contractuales EETT
  children.push(makeSectionParagraph(`4. ANÁLISIS DETALLADO — DISCREPANCIAS CONTRACTUALES EETT (${ds.contractualItems.length})`));

  ds.contractualItems.forEach(({ item, isResolved }, idx) => {
    const headBg = isResolved ? HEX_GREEN_TEXT : item.severidad === 'ALTA' ? HEX_CRIMSON : HEX_NAVY;
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        layout: TableLayoutType.FIXED,
        borders: borderThin,
        rows: [
          new TableRow({
            children: [
              makeDocxCell(
                `B.${idx + 1} [${item.severidad}] ${item.titulo} — ${isResolved ? 'CORREGIDA / NORMALIZADA' : 'PENDIENTE'}`,
                { bold: true, bg: headBg, color: 'FFFFFF', colSpan: 2, size: 16 }
              ),
            ],
          }),
          new TableRow({
            children: [
              makeDocxCell('Referencia / Partidas', { bold: true, bg: HEX_SOFT, widthPct: 26, size: 15 }),
              makeDocxCell(`${item.referencia}  |  Partidas afectadas: ${item.affectedCodes.join(', ')}`, { widthPct: 74, size: 15 }),
            ],
          }),
          new TableRow({
            children: [
              makeDocxCell('Hallazgo técnico', { bold: true, bg: HEX_SOFT, size: 15, vAlign: VerticalAlign.TOP }),
              makeDocxCell(item.detalle, { size: 15, vAlign: VerticalAlign.TOP }),
            ],
          }),
          new TableRow({
            children: [
              makeDocxCell('¿Qué significa?\n(Explicación sencilla)', { bold: true, bg: HEX_AMBER_BG, color: HEX_AMBER_TEXT, size: 15, vAlign: VerticalAlign.TOP }),
              makeDocxCell(item.explicacionSencilla, { bg: HEX_AMBER_BG, size: 15, vAlign: VerticalAlign.TOP }),
            ],
          }),
          new TableRow({
            children: [
              makeDocxCell('Impacto en valuación', { bold: true, bg: HEX_SOFT, size: 15, vAlign: VerticalAlign.TOP }),
              makeDocxCell(item.impactoValuacion, { size: 15, vAlign: VerticalAlign.TOP }),
            ],
          }),
          new TableRow({
            children: [
              makeDocxCell('Posible solución\n(Acción recomendada)', { bold: true, bg: HEX_SKY_BG, color: HEX_NAVY, size: 15, vAlign: VerticalAlign.TOP }),
              makeDocxCell(item.accionRecomendada, { bg: HEX_SKY_BG, size: 15, vAlign: VerticalAlign.TOP }),
            ],
          }),
          new TableRow({
            children: [
              makeDocxCell('Corrección automática', { bold: true, bg: HEX_GREEN_BG, color: HEX_GREEN_TEXT, size: 15, vAlign: VerticalAlign.TOP }),
              makeDocxCell(`${item.autoFixLabel}: ${item.autoFixSummary}`, { bg: HEX_GREEN_BG, size: 15, vAlign: VerticalAlign.TOP }),
            ],
          }),
        ],
      })
    );
    children.push(new Paragraph({ spacing: { after: 95 }, children: [] }));
  });

  // 5. Plan de Acción Priorizado
  children.push(makeSectionParagraph('5. PLAN DE ACCIÓN Y MITIGACIÓN PRIORIZADO'));
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: borderThin,
      rows: [
        new TableRow({
          children: [
            makeDocxCell('Prior.', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15, widthPct: 10 }),
            makeDocxCell('Acción / Solución Propuesta', { bold: true, bg: HEX_DARK, color: 'FFFFFF', size: 15, widthPct: 37 }),
            makeDocxCell('Responsable Sugerido', { bold: true, bg: HEX_DARK, color: 'FFFFFF', size: 15, widthPct: 19 }),
            makeDocxCell('Respaldo Documental', { bold: true, bg: HEX_DARK, color: 'FFFFFF', size: 15, widthPct: 21 }),
            makeDocxCell('Plazo', { bold: true, bg: HEX_DARK, color: 'FFFFFF', align: AlignmentType.CENTER, size: 15, widthPct: 13 }),
          ],
        }),
        ...ds.roadmapRows.map(
          (r) =>
            new TableRow({
              children: [
                makeDocxCell(r.prioridad, {
                  bold: true,
                  align: AlignmentType.CENTER,
                  size: 14,
                  bg: r.prioridad === 'ALTA' ? HEX_RED_BG : r.prioridad === 'MEDIA' ? HEX_AMBER_BG : r.prioridad === 'OK' ? HEX_GREEN_BG : HEX_SUB,
                  color: r.prioridad === 'ALTA' ? HEX_CRIMSON : r.prioridad === 'MEDIA' ? HEX_AMBER_TEXT : r.prioridad === 'OK' ? HEX_GREEN_TEXT : HEX_DARK,
                }),
                makeDocxCell(r.accion, { size: 14, vAlign: VerticalAlign.TOP }),
                makeDocxCell(r.responsable, { size: 14, vAlign: VerticalAlign.TOP }),
                makeDocxCell(r.respaldo, { size: 14, vAlign: VerticalAlign.TOP }),
                makeDocxCell(r.plazo, { align: AlignmentType.CENTER, size: 14 }),
              ],
            })
        ),
      ],
    })
  );

  // 6. Observaciones
  if (period.observaciones.trim()) {
    children.push(makeSectionParagraph('6. OBSERVACIONES Y CONSTANCIAS DE LA VALUACIÓN'));
    children.push(
      new Paragraph({
        spacing: { after: 100 },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: HEX_SOFT },
        children: [
          new TextRun({
            text: period.observaciones.trim(),
            size: 15,
            color: HEX_TEXT,
            font: 'Calibri',
          }),
        ],
      })
    );
  }

  // 7. Firmas Oficiales
  children.push(
    makeSectionParagraph(
      period.observaciones.trim()
        ? '7. REVISIÓN, CONFORMIDAD Y FIRMAS OFICIALES'
        : '6. REVISIÓN, CONFORMIDAD Y FIRMAS OFICIALES'
    )
  );

  const sigCells = ds.signatureSlots.slice(0, 4).map((slot) => {
    const slotChildren: Paragraph[] = [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 180 },
        children: [
          new TextRun({ text: slot.label, bold: true, size: 14, color: HEX_MUTED, font: 'Calibri' }),
        ],
      }),
    ];

    if (slot.signatureDataUrl && slot.signatureWidth && slot.signatureHeight) {
      try {
        const sigBytes = dataUrlToUint8Array(slot.signatureDataUrl);
        const ratio = slot.signatureWidth / Math.max(1, slot.signatureHeight);
        const w = 96;
        const h = Math.max(24, Math.min(40, Math.round(w / ratio)));
        slotChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new ImageRun({ type: 'png', data: sigBytes, transformation: { width: w, height: h } }),
            ],
          })
        );
      } catch {
        // Fallback to blank signature line
      }
    } else {
      slotChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: '______________________', size: 14, color: '94A3B8', font: 'Calibri' })],
        })
      );
    }

    slotChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: slot.name, bold: true, size: 15, color: HEX_TEXT, font: 'Calibri' })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: slot.role, size: 13, color: HEX_MUTED, font: 'Calibri' })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: slot.organization, size: 12, color: '64748B', font: 'Calibri' })],
      })
    );

    return new TableCell({
      width: { size: 25, type: WidthType.PERCENTAGE },
      verticalAlign: VerticalAlign.BOTTOM,
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: HEX_SOFT },
      margins: { top: 80, bottom: 80, left: 60, right: 60 },
      children: slotChildren,
    });
  });

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: borderThin,
      rows: [new TableRow({ children: sigCells })],
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: { margin: { top: 1050, bottom: 900, left: 720, right: 720 } },
        },
        headers: {
          default: new Header({
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                layout: TableLayoutType.FIXED,
                borders: borderThin,
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({
                        width: { size: 18, type: WidthType.PERCENTAGE },
                        verticalAlign: VerticalAlign.CENTER,
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new ImageRun({
                                type: 'png',
                                data: logoBytes,
                                transformation: {
                                  width: 68,
                                  height: Math.round(68 / OFFICIAL_LOGO_ASPECT_RATIO),
                                },
                              }),
                            ],
                          }),
                        ],
                      }),
                      new TableCell({
                        width: { size: 54, type: WidthType.PERCENTAGE },
                        verticalAlign: VerticalAlign.CENTER,
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new TextRun({
                                text: 'INFORME DE ANÁLISIS DE DISCREPANCIAS',
                                bold: true,
                                size: 20,
                                color: HEX_NAVY,
                                font: 'Calibri',
                              }),
                            ],
                          }),
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new TextRun({
                                text: `Valuación N° ${String(period.numero).padStart(2, '0')} (${period.codigoDocumento}) · ${T2301_EETT_DOC_META.tanque} · PD Guatire`,
                                size: 15,
                                color: HEX_MUTED,
                                font: 'Calibri',
                              }),
                            ],
                          }),
                        ],
                      }),
                      new TableCell({
                        width: { size: 28, type: WidthType.PERCENTAGE },
                        verticalAlign: VerticalAlign.CENTER,
                        children: [
                          new Paragraph({
                            children: [
                              new TextRun({ text: `Código: ${ds.docCode}`, bold: true, size: 14, color: HEX_NAVY, font: 'Calibri' }),
                            ],
                          }),
                          new Paragraph({
                            children: [
                              new TextRun({ text: `Rev.: ${period.revision} | Corte: ${ds.dateLabel}`, size: 14, font: 'Calibri' }),
                            ],
                          }),
                          new Paragraph({
                            children: [
                              new TextRun({ text: `${T2301_EETT_DOC_META.codigoDocumento} ${T2301_EETT_DOC_META.revision}`, size: 13, color: HEX_MUTED, font: 'Calibri' }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${INSTITUTIONAL_META.empresa} · ${ds.docCode} (Rev. ${period.revision}) · Página `,
                    size: 14,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 14, color: '64748B', font: 'Calibri' }),
                  new TextRun({ text: ' de ', size: 14, color: '64748B', font: 'Calibri' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 14, color: '64748B', font: 'Calibri' }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${ds.docCode}_TK23-01_${period.fechaCorte}.docx`);
}
