import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CatalogEquipmentItem,
  ConsolidatedBomLine,
} from '../data/valvesFlangesCatalogData';

export interface RequisitionSelectionMap {
  [codigo: string]: { included: boolean; qty: number; nota?: string };
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
}

export async function exportSolicitudComprasExcel(params: {
  items: CatalogEquipmentItem[];
  selectionMap: RequisitionSelectionMap;
  bomLines: ConsolidatedBomLine[];
  generalNote?: string;
}): Promise<string> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SGM API 653 — TK 23-01';
  wb.created = new Date();

  const includedItems = params.items.filter((it) => {
    const sel = params.selectionMap[it.codigo];
    return sel ? sel.included && sel.qty > 0 : it.cantidadComputo > 0;
  });

  // Sheet 1: Solicitud por Partida
  const ws1 = wb.addWorksheet('Solicitud_Partidas');
  ws1.columns = [
    { header: 'Código', key: 'codigo', width: 10 },
    { header: 'Cap.', key: 'cap', width: 8 },
    { header: 'Equipo / Partida', key: 'nombre', width: 38 },
    { header: 'NPS / Clase', key: 'clase', width: 22 },
    { header: 'Cant. Cómputo', key: 'qtyComp', width: 13 },
    { header: 'Cant. Solicitud', key: 'qtyReq', width: 13 },
    { header: 'Unidad', key: 'unidad', width: 9 },
    { header: 'Normas', key: 'normas', width: 26 },
    { header: 'Medidas Principales', key: 'medidas', width: 36 },
    { header: 'Especificación de Compra (RFQ)', key: 'rfq', width: 52 },
    { header: 'Certificados', key: 'cert', width: 34 },
    { header: 'Alerta / Observación', key: 'alerta', width: 38 },
  ];

  const headerRow1 = ws1.getRow(1);
  headerRow1.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  headerRow1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3D56' } };
  headerRow1.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  headerRow1.height = 28;

  includedItems.forEach((item) => {
    const sel = params.selectionMap[item.codigo];
    const qtyReq = sel ? sel.qty : item.cantidadComputo;
    const medidas = item.dimensiones
      .slice(0, 3)
      .map((d) => `${d.label}: ${d.valorIn} (${d.valorMm})`)
      .join(' | ');
    const alertaTxt = [
      item.alertaTecnica ? `[${item.alertaTecnica.nivel.toUpperCase()}] ${item.alertaTecnica.titulo}` : '',
      sel?.nota?.trim() ? `Nota comprador: ${sel.nota.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const row = ws1.addRow({
      codigo: item.codigo,
      cap: item.capitulo,
      nombre: item.nombre,
      clase: `${item.nps} · ${item.clase}`,
      qtyComp: item.cantidadComputo,
      qtyReq,
      unidad: item.unidad,
      normas: item.normas.join(', '),
      medidas,
      rfq: item.recomendacionCompra,
      cert: item.certificados.join(' / '),
      alerta: alertaTxt,
    });
    row.alignment = { vertical: 'top', wrapText: true };
    if (item.alertaTecnica?.nivel === 'alta') {
      row.getCell('alerta').fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFEF3C7' },
      };
    }
  });

  if (params.generalNote?.trim()) {
    ws1.addRow([]);
    const noteRow = ws1.addRow({
      codigo: 'NOTA',
      nombre: `Observación general: ${params.generalNote.trim()}`,
    });
    noteRow.font = { italic: true };
  }

  ws1.views = [{ state: 'frozen', ySplit: 1 }];
  ws1.autoFilter = 'A1:L1';

  // Sheet 2: Despiece Consolidado de Subcomponentes (BOM)
  const ws2 = wb.addWorksheet('Despiece_BOM');
  ws2.columns = [
    { header: 'Categoría', key: 'categoria', width: 22 },
    { header: 'Subcomponente', key: 'nombre', width: 42 },
    { header: 'Especificación Técnica', key: 'spec', width: 40 },
    { header: 'Material', key: 'material', width: 28 },
    { header: 'Cant. Total', key: 'total', width: 12 },
    { header: 'Unidad', key: 'unidad', width: 10 },
    { header: 'Partidas Origen', key: 'origen', width: 24 },
  ];

  const headerRow2 = ws2.getRow(1);
  headerRow2.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  headerRow2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3D56' } };
  headerRow2.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  headerRow2.height = 28;

  params.bomLines.forEach((line) => {
    const r = ws2.addRow({
      categoria: line.categoria,
      nombre: line.nombre,
      spec: line.especificacion,
      material: line.material,
      total: line.cantidadTotal,
      unidad: line.unidad,
      origen: line.origenCodigos.join(', '),
    });
    r.alignment = { vertical: 'top', wrapText: true };
  });

  ws2.views = [{ state: 'frozen', ySplit: 1 }];
  ws2.autoFilter = 'A1:G1';

  const buffer = await wb.xlsx.writeBuffer();
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `Solicitud_Compras_Bridas_Valvulas_Disco_${dateStr}.xlsx`;
  downloadBlob(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename
  );
  return filename;
}

export function exportSolicitudComprasPdf(params: {
  items: CatalogEquipmentItem[];
  selectionMap: RequisitionSelectionMap;
  bomLines: ConsolidatedBomLine[];
  generalNote?: string;
}): string {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const includedItems = params.items.filter((it) => {
    const sel = params.selectionMap[it.codigo];
    return sel ? sel.included && sel.qty > 0 : it.cantidadComputo > 0;
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 61, 86);
  doc.text('Solicitud de Compras y Especificaciones Técnicas — TK 23-01', 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Capítulos 6.3–6.7 · Juntas Bridadas, Aislamiento Catódico, Válvulas y Disco de Ruptura · Emisión: ${new Date().toLocaleDateString('es-VE')}`,
    14,
    20.5
  );

  autoTable(doc, {
    startY: 25,
    head: [['Cód.', 'Equipo / Partida', 'NPS / Clase', 'Cant.', 'Unid.', 'Medidas clave', 'Alerta / Nota']],
    body: includedItems.map((it) => {
      const sel = params.selectionMap[it.codigo];
      const qtyReq = sel ? sel.qty : it.cantidadComputo;
      const medidas = it.dimensiones
        .slice(0, 2)
        .map((d) => `${d.label}: ${d.valorIn}`)
        .join(' · ');
      const note = [it.alertaTecnica?.titulo ?? '', sel?.nota?.trim() ?? '']
        .filter(Boolean)
        .join(' | ');
      return [
        it.codigo,
        it.nombre,
        `${it.nps} · ${it.clase}`,
        String(qtyReq),
        it.unidad,
        medidas,
        note || '—',
      ];
    }),
    styles: { fontSize: 7.2, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 61, 86], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center' },
      1: { cellWidth: 56 },
      2: { cellWidth: 36 },
      3: { cellWidth: 12, halign: 'right' },
      4: { cellWidth: 12, halign: 'center' },
      5: { cellWidth: 62 },
      6: { cellWidth: 58 },
    },
    margin: { left: 14, right: 14 },
  });

  doc.addPage('letter', 'landscape');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 61, 86);
  doc.text('Despiece Consolidado de Subcomponentes (BOM para Compras)', 14, 15);

  autoTable(doc, {
    startY: 21,
    head: [['Categoría', 'Subcomponente', 'Especificación', 'Material', 'Total', 'Unid.', 'Origen']],
    body: params.bomLines.map((l) => [
      l.categoria,
      l.nombre,
      l.especificacion,
      l.material,
      String(l.cantidadTotal),
      l.unidad,
      l.origenCodigos.join(', '),
    ]),
    styles: { fontSize: 7.2, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 61, 86], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 34 },
      1: { cellWidth: 60 },
      2: { cellWidth: 56 },
      3: { cellWidth: 38 },
      4: { cellWidth: 14, halign: 'right' },
      5: { cellWidth: 14, halign: 'center' },
      6: { cellWidth: 34 },
    },
    margin: { left: 14, right: 14 },
  });

  if (params.generalNote?.trim()) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 180;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(`Nota general: ${params.generalNote.trim()}`, 14, Math.min(200, finalY + 8));
  }

  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `Solicitud_Compras_Bridas_Valvulas_Disco_${dateStr}.pdf`;
  downloadBlob(doc.output('blob'), filename);
  return filename;
}

export function exportSolicitudComprasCsv(
  bomLines: ConsolidatedBomLine[]
): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [
    ['Categoria', 'Subcomponente', 'Especificacion', 'Material', 'Cantidad_Total', 'Unidad', 'Partidas_Origen']
      .map(esc)
      .join(','),
    ...bomLines.map((l) =>
      [l.categoria, l.nombre, l.especificacion, l.material, l.cantidadTotal, l.unidad, l.origenCodigos.join(' / ')]
        .map(esc)
        .join(',')
    ),
  ];
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `BOM_Bridas_Valvulas_Disco_${dateStr}.csv`;
  downloadBlob(new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' }), filename);
  return filename;
}
