import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { WpsPqrRecord, computeComplianceScore } from '../data/wpsPqrApi653Data';
import {
  cleanControlledText,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { addOfficialLogoToExcelWorksheet } from './officialLogoAsset';

const DOC_CODE = 'FMT-SGM-ING-653-WPS';
const DOC_REV = '00';

function todayEsLabel(): string {
  const d = new Date();
  return d.toLocaleDateString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

/**
 * Exports either the full WPS/PQR Master Registry or a single detailed WPS/PQR sheet
 * using the official SGM API 653 controlled-document PDF format.
 */
export function exportWpsPqrPdf(
  records: WpsPqrRecord[],
  focusSingle?: WpsPqrRecord
): void {
  const isSingle = Boolean(focusSingle);
  const doc = new jsPDF({
    orientation: isSingle ? 'portrait' : 'landscape',
    unit: 'mm',
    format: 'letter',
  });

  const issueDate = todayEsLabel();
  const docCode = isSingle ? `${DOC_CODE}-${focusSingle!.wpsNumber}` : DOC_CODE;
  const docRev = isSingle ? focusSingle!.revision : DOC_REV;
  const title = isSingle
    ? `Especificacion de Procedimiento de Soldadura (${focusSingle!.wpsNumber})`
    : 'Registro Maestro de Procedimientos de Soldadura (WPS / PQR)';
  const subtitle = isSingle
    ? `Respaldo ${focusSingle!.pqrNumber} · Rev. ${focusSingle!.revision} · API 653 Seccion 7 / ASME IX`
    : `Control Normativo API 653 Seccion 7 · ASME BPVC Seccion IX · ${INSTITUTIONAL_META.planta}`;

  const renderHeader = (pageText?: string) =>
    drawControlledDocHeader(doc, {
      title,
      subtitle,
      documentCode: docCode,
      revision: docRev,
      issueDateLabel: issueDate,
      pageText,
      compact: !isSingle,
    });

  const geo = renderHeader();
  let y = geo.contentTopY;

  if (isSingle && focusSingle) {
    const r = focusSingle;
    const comp = computeComplianceScore(r.compliance);

    y = drawControlledCalloutBox(
      doc,
      y,
      geo.marginX,
      geo.usableW,
      cleanControlledText(`ALCANCE: ${r.title}`),
      cleanControlledText(
        `Zona: ${r.zone}  |  Estado: ${r.status}  |  Cumplimiento Sec. 7: ${comp.passed}/${comp.total} (${comp.pct}%)  |  Tanques: ${r.applicableTanks.join(', ') || 'Todos'}`
      ),
      comp.pct === 100 ? 'emerald' : 'amber'
    );
    y += 4;

    y = drawControlledSectionHeading(
      doc,
      y,
      '1. Identificacion y Referencias Normativas',
      geo.marginX,
      geo.usableW
    );
    autoTable(doc, {
      startY: y,
      margin: { left: geo.marginX, right: geo.marginX, top: geo.contentTopY },
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.5 },
      head: [['Parametro', 'Valor / Especificacion', 'Parametro', 'Valor / Especificacion']],
      body: [
        ['Nro. WPS / Rev.', `${r.wpsNumber} (Rev. ${r.revision})`, 'Nro. PQR Respaldo', r.pqrNumber],
        ['Proceso', `${r.process} (${r.processType})`, 'Norma API 653', cleanControlledText(r.api653SectionRef)],
        ['Ref. ASME IX', cleanControlledText(r.asmeSectionRef), 'Estado', r.status],
        ['Metal Base 1', `${r.baseMetalSpec1} (${r.pNumber1})`, 'Metal Base 2', `${r.baseMetalSpec2} (${r.pNumber2})`],
        ['Rango Espesor', `${r.thicknessMinMm} - ${r.thicknessMaxMm} mm`, 'Rango Diametro', cleanControlledText(r.diameterRange)],
      ],
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderHeader();
      },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 6;

    y = drawControlledSectionHeading(
      doc,
      y,
      '2. Variables Esenciales, Junta y Parametros Electricos',
      geo.marginX,
      geo.usableW
    );
    autoTable(doc, {
      startY: y,
      margin: { left: geo.marginX, right: geo.marginX, top: geo.contentTopY },
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.5 },
      head: [['Variable Tecnica', 'Rango / Descripcion']],
      body: [
        ['Diseno de Junta / Bisel', `${cleanControlledText(r.jointType)} · ${cleanControlledText(r.grooveAngleDeg)}`],
        ['Respaldo / Purga', cleanControlledText(r.backing)],
        ['Posiciones Calificadas', cleanControlledText(r.positions)],
        ['Material de Aporte (AWS)', `${cleanControlledText(r.fillerSpecAws)} · ${r.fNumber} / ${r.aNumber}`],
        ['Diametros de Electrodo/Varilla', cleanControlledText(r.electrodeDiametersMm)],
        ['Gas de Proteccion', cleanControlledText(r.shieldingGas)],
        ['Corriente / Polaridad', cleanControlledText(r.currentPolarity)],
        ['Amperaje / Voltaje', `${cleanControlledText(r.amperageRange)}  |  ${cleanControlledText(r.voltageRange)}`],
        ['Velocidad Avance / Aporte Termico', `${cleanControlledText(r.travelSpeedMmMin)}  |  Max. ${r.maxHeatInputKjMm} kJ/mm`],
        ['Precalentamiento / Interpase', `Min. ${r.preheatMinC} °C  |  Max. ${r.interpassMaxC} °C  |  MDMT ${r.mdmtC} °C`],
        ['PWHT', `${r.pwhtRequired ? 'REQUERIDO' : 'NO REQUERIDO'} - ${cleanControlledText(r.pwhtNotes)}`],
      ],
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderHeader();
      },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 6;

    y = drawControlledSectionHeading(
      doc,
      y,
      '3. Resultados de Calificacion PQR y Requisitos END (NDT)',
      geo.marginX,
      geo.usableW
    );
    autoTable(doc, {
      startY: y,
      margin: { left: geo.marginX, right: geo.marginX, top: geo.contentTopY },
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.5 },
      head: [['Ensayo / Control', 'Resultado Registrado']],
      body: [
        ['Laboratorio / Fecha PQR', `${cleanControlledText(r.pqrLabName)} · ${r.pqrTestDate}`],
        ['Traccion (MPa)', r.pqrTensileMpa > 0 ? `${r.pqrTensileMpa} MPa` : 'En ensayo / Pendiente'],
        ['Doblez Guiado', cleanControlledText(r.pqrBendResult)],
        ['Impacto Charpy V-Notch', cleanControlledText(r.pqrCharpyJ)],
        ['Macroataque', cleanControlledText(r.pqrMacroEtch)],
        ['END Exigido en Obra', cleanControlledText(r.ndtRequired)],
        ['Observaciones', cleanControlledText(r.notes || 'Sin observaciones adicionales.')],
      ],
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderHeader();
      },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 6;

    if (r.welders.length > 0) {
      y = drawControlledSectionHeading(
        doc,
        y,
        `4. Soldadores Calificados (WPQ) Asociados (${r.welders.length})`,
        geo.marginX,
        geo.usableW
      );
      autoTable(doc, {
        startY: y,
        margin: { left: geo.marginX, right: geo.marginX, top: geo.contentTopY },
        theme: 'grid',
        styles: { fontSize: 7.2, cellPadding: 1.8, textColor: [30, 41, 59] },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 7.2 },
        head: [['Estampa', 'Nombre / Frente', 'Cert. WPQ', 'Posiciones', 'Espesor (mm)', 'Vence', 'Estado']],
        body: r.welders.map((w) => [
          w.stampId,
          cleanControlledText(w.fullName),
          w.certNumber,
          w.positionsQualified,
          w.thicknessRangeMm,
          w.expirationDate,
          w.continuityStatus,
        ]),
        didDrawPage: (data) => {
          if (data.pageNumber > 1) renderHeader();
        },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 8;
    }

    if (y > geo.pageH - 46) {
      doc.addPage();
      renderHeader();
      y = geo.contentTopY + 4;
    }
    drawControlledSignatureStrip(doc, y, geo.marginX, geo.usableW, [
      {
        label: 'ELABORADO POR',
        name: 'Ingenieria de Soldadura',
        role: 'Ing. Especialista ASME IX',
        organization: INSTITUTIONAL_META.empresa,
      },
      {
        label: 'REVISADO POR',
        name: 'Inspector QA/QC API 653',
        role: 'Control de Calidad NDT',
        organization: INSTITUTIONAL_META.empresa,
      },
      {
        label: 'VERIFICADO POR',
        name: cleanControlledText(INSTITUTIONAL_META.planificador),
        role: 'Planificacion',
        organization: INSTITUTIONAL_META.empresa,
      },
      {
        label: 'APROBADO POR',
        name: cleanControlledText(INSTITUTIONAL_META.residente),
        role: 'Ing. Residente API 653',
        organization: INSTITUTIONAL_META.empresa,
      },
    ]);
  } else {
    const approvedCount = records.filter((r) => r.status === 'Aprobado').length;
    const totalWelders = records.reduce((s, r) => s + r.welders.length, 0);
    y = drawControlledCalloutBox(
      doc,
      y,
      geo.marginX,
      geo.usableW,
      cleanControlledText(
        `RESUMEN DE CONTROL: ${records.length} Procedimientos WPS/PQR  |  ${approvedCount} Aprobados  |  ${totalWelders} Calificaciones WPQ vinculadas`
      ),
      cleanControlledText(
        'Base normativa: API Standard 653 Seccion 7 (Materials & Welding) · API 650 Seccion 7 · ASME BPVC Seccion IX'
      ),
      'slate'
    );
    y += 4;

    autoTable(doc, {
      startY: y,
      margin: { left: geo.marginX, right: geo.marginX, top: geo.contentTopY },
      theme: 'grid',
      styles: { fontSize: 6.8, cellPadding: 1.8, textColor: [30, 41, 59], valign: 'middle' },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 6.8, halign: 'center' },
      head: [
        [
          'WPS',
          'Rev',
          'PQR',
          'Proceso',
          'Zona',
          'Metal Base (P-No)',
          'Aporte AWS (F-No)',
          'Espesor (mm)',
          'Posic.',
          'END / NDT',
          'Sec. 7',
          'WPQ',
          'Estado',
        ],
      ],
      body: records.map((r) => {
        const comp = computeComplianceScore(r.compliance);
        return [
          r.wpsNumber,
          r.revision,
          r.pqrNumber,
          r.process,
          cleanControlledText(r.zone),
          cleanControlledText(`${r.baseMetalSpec1} (${r.pNumber1})`),
          cleanControlledText(`${r.fillerSpecAws} (${r.fNumber})`),
          `${r.thicknessMinMm}-${r.thicknessMaxMm}`,
          cleanControlledText(r.positions),
          cleanControlledText(r.ndtRequired),
          `${comp.pct}%`,
          String(r.welders.length),
          r.status,
        ];
      }),
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderHeader();
      },
    });
    const lastY =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 8;
    if (lastY <= geo.pageH - 42) {
      drawControlledSignatureStrip(doc, lastY, geo.marginX, geo.usableW, [
        {
          label: 'ELABORADO POR',
          name: 'Ingenieria de Soldadura',
          role: 'Control WPS / PQR',
          organization: INSTITUTIONAL_META.empresa,
        },
        {
          label: 'REVISADO POR',
          name: 'Inspector QA/QC',
          role: 'API 653 / NDT',
          organization: INSTITUTIONAL_META.empresa,
        },
        {
          label: 'VERIFICADO POR',
          name: cleanControlledText(INSTITUTIONAL_META.planificador),
          role: 'Planificacion',
          organization: INSTITUTIONAL_META.empresa,
        },
        {
          label: 'APROBADO POR',
          name: cleanControlledText(INSTITUTIONAL_META.residente),
          role: 'Ing. Residente API 653',
          organization: INSTITUTIONAL_META.empresa,
        },
      ]);
    }
  }

  stampControlledDocPaginationAndFooter(doc, {
    geom: geo,
    documentCode: docCode,
    revision: docRev,
    dateLabel: issueDate,
  });

  const fileName = isSingle
    ? `${focusSingle!.wpsNumber}_Rev${focusSingle!.revision}_API653.pdf`
    : `Registro_Maestro_WPS_PQR_API653_${issueDate.replace(/\//g, '-')}.pdf`;
  doc.save(fileName);
}

/**
 * Exports the WPS/PQR Master Registry + Welder Qualifications (WPQ) workbook (.xlsx)
 * with corporate logo banner, frozen headers, autoFilters, and totals.
 */
export async function exportWpsPqrExcel(records: WpsPqrRecord[]): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = INSTITUTIONAL_META.empresa;
  wb.created = new Date();

  const issueDate = todayEsLabel();

  // Sheet 1: Registro_WPS_PQR
  const ws = wb.addWorksheet('Registro_WPS_PQR', {
    views: [{ state: 'frozen', ySplit: 5 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 1 as ExcelJS.PaperSize,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '5:5',
    },
  });

  const headers = [
    'WPS',
    'Rev.',
    'PQR Respaldo',
    'Estado',
    'Titulo / Aplicacion',
    'Proceso',
    'Zona del Tanque',
    'Tanques Aplicables',
    'Metal Base 1',
    'P-No.',
    'Aporte AWS',
    'F-No.',
    'Esp. Min (mm)',
    'Esp. Max (mm)',
    'Posiciones',
    'Precal. Min (°C)',
    'Interpase Max (°C)',
    'PWHT',
    'Aporte Termico (kJ/mm)',
    'Traccion PQR (MPa)',
    'Doblez PQR',
    'Cumpl. Sec. 7 (%)',
    'WPQ Vinc.',
    'END / NDT',
    'Venc. Revision',
  ];

  ws.mergeCells(1, 3, 1, headers.length);
  ws.mergeCells(2, 3, 2, headers.length);
  ws.mergeCells(3, 3, 3, headers.length);
  ws.mergeCells(1, 1, 3, 2);

  addOfficialLogoToExcelWorksheet(wb, ws, {
    tlCol: 0.1,
    tlRow: 0.1,
    heightPx: 58,
  });

  ws.getCell(1, 3).value = `${INSTITUTIONAL_META.empresa} · RIF ${INSTITUTIONAL_META.rif}`;
  ws.getCell(1, 3).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  ws.getCell(1, 3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  ws.getCell(1, 3).alignment = { vertical: 'middle', horizontal: 'left' };

  ws.getCell(2, 3).value =
    'REGISTRO Y CONTROL DE PROCEDIMIENTOS DE SOLDADURA (WPS / PQR) — API 653 SECCION 7 / ASME IX';
  ws.getCell(2, 3).font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
  ws.getCell(2, 3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  ws.getCell(2, 3).alignment = { vertical: 'middle', horizontal: 'left' };

  ws.getCell(3, 3).value = `Codigo: ${DOC_CODE} · Rev. ${DOC_REV} · Emision: ${issueDate} · ${INSTITUTIONAL_META.planta}`;
  ws.getCell(3, 3).font = { italic: true, size: 9, color: { argb: 'FF1E293B' } };
  ws.getCell(3, 3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  ws.getCell(3, 3).alignment = { vertical: 'middle', horizontal: 'left' };

  ws.getRow(1).height = 24;
  ws.getRow(2).height = 22;
  ws.getRow(3).height = 18;
  ws.getRow(4).height = 8;

  const headerRow = ws.getRow(5);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });
  headerRow.height = 28;

  records.forEach((r, idx) => {
    const comp = computeComplianceScore(r.compliance);
    const row = ws.getRow(6 + idx);
    row.values = [
      r.wpsNumber,
      r.revision,
      r.pqrNumber,
      r.status,
      r.title,
      r.process,
      r.zone,
      r.applicableTanks.join(', '),
      r.baseMetalSpec1,
      r.pNumber1,
      r.fillerSpecAws,
      r.fNumber,
      r.thicknessMinMm,
      r.thicknessMaxMm,
      r.positions,
      r.preheatMinC,
      r.interpassMaxC,
      r.pwhtRequired ? 'SI' : 'NO',
      r.maxHeatInputKjMm,
      r.pqrTensileMpa || '',
      r.pqrBendResult,
      comp.pct,
      r.welders.length,
      r.ndtRequired,
      r.reviewDueDate,
    ];
    row.height = 26;
    row.eachCell((cell, colNum) => {
      cell.font = { size: 8.5, color: { argb: 'FF0F172A' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 5 || colNum === 8 || colNum === 24 ? 'left' : 'center',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });
    const statusCell = row.getCell(4);
    statusCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb:
          r.status === 'Aprobado'
            ? 'FFD1FAE5'
            : r.status === 'En Calificación'
              ? 'FFE0F2FE'
              : r.status === 'Pendiente Firma'
                ? 'FFFEF3C7'
                : 'FFFEE2E2',
      },
    };
  });

  ws.autoFilter = {
    from: { row: 5, column: 1 },
    to: { row: Math.max(5, 5 + records.length), column: headers.length },
  };
  ws.columns.forEach((col, i) => {
    const widths = [17, 6, 15, 16, 36, 13, 18, 22, 22, 12, 26, 10, 11, 11, 18, 12, 12, 8, 13, 12, 16, 12, 10, 30, 13];
    col.width = widths[i] ?? 15;
  });

  // Sheet 2: Calificacion_Soldadores_WPQ
  const wsWpq = wb.addWorksheet('Soldadores_WPQ', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsWpq.mergeCells(1, 3, 1, 8);
  wsWpq.mergeCells(2, 3, 2, 8);
  wsWpq.mergeCells(3, 3, 3, 8);
  wsWpq.mergeCells(1, 1, 3, 2);

  addOfficialLogoToExcelWorksheet(wb, wsWpq, {
    tlCol: 0.1,
    tlRow: 0.1,
    heightPx: 54,
  });

  wsWpq.getCell(1, 3).value = `${INSTITUTIONAL_META.empresa} · RIF ${INSTITUTIONAL_META.rif}`;
  wsWpq.getCell(1, 3).font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
  wsWpq.getCell(1, 3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  wsWpq.getCell(2, 3).value = 'REGISTRO DE SOLDADORES CALIFICADOS (WPQ) VINCULADOS A WPS — API 653 SECCION 7';
  wsWpq.getCell(2, 3).font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
  wsWpq.getCell(2, 3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  wsWpq.getCell(3, 3).value = `Codigo: ${DOC_CODE} · Rev. ${DOC_REV} · Emision: ${issueDate}`;
  wsWpq.getCell(3, 3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };

  const wpqHeaders = ['WPS Asociado', 'Estampa', 'Nombre / Frente', 'Certificado WPQ', 'Proceso', 'Posiciones', 'Rango Espesor', 'Vencimiento / Estado'];
  const wpqHeadRow = wsWpq.getRow(5);
  wpqHeaders.forEach((h, i) => {
    const c = wpqHeadRow.getCell(i + 1);
    c.value = h;
    c.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  let wpqIdx = 6;
  records.forEach((r) => {
    r.welders.forEach((w) => {
      const row = wsWpq.getRow(wpqIdx++);
      row.values = [
        r.wpsNumber,
        w.stampId,
        w.fullName,
        w.certNumber,
        w.process,
        w.positionsQualified,
        w.thicknessRangeMm,
        `${w.expirationDate} (${w.continuityStatus})`,
      ];
      row.eachCell((cell) => {
        cell.font = { size: 8.5 };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      });
    });
  });
  wsWpq.columns.forEach((col, i) => {
    const widths = [18, 10, 34, 18, 14, 20, 16, 22];
    col.width = widths[i] ?? 16;
  });

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `Registro_WPS_PQR_API653_${issueDate.replace(/\//g, '-')}.xlsx`
  );
}
