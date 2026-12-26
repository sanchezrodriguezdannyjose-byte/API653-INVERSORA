import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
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
import {
  ALL_MEASUREMENT_DIAGRAM_CATALOG,
  MeasurementDiagramCase,
  getMeasurementDiagramMeta,
} from '../components/Api653MeasurementDiagram';
import {
  API653_BRITTLE_FRACTURE_STEPS,
  API653_CHECKLISTS_DATA,
  API653_DOC_FORMATS,
  API653_FORMULAS_DATA,
  API653_GLOSSARY_DATA,
  API653_NDT_MATRIX,
  API653_PROCEDURES_DATA,
  API653_REFERENCE_CODES,
  API653_SECTIONS_DATA,
  API653_TABLE_4_1_STRESS,
  API653_TABLE_4_2_EFFICIENCY,
} from '../data/api653MasterReferenceData';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { CONTRACT_META } from '../data/inicioApi653Data';
import { UnitSystem } from './api653CalculatorEngine';
import {
  ControlledSignatureSlot,
  cleanControlledMultiline,
  cleanControlledText,
  drawControlledCalloutBox,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { OFFICIAL_LOGO_ASPECT_RATIO, OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';

const MARGIN_X = 14;
const PAGE_W = 215.9;
const PAGE_H = 279.4;
const USABLE_W = PAGE_W - MARGIN_X * 2;
const HEAD_BG: [number, number, number] = [23, 23, 23];
const BORDER_RGB: [number, number, number] = [203, 213, 225];
const SOFT_RGB: [number, number, number] = [248, 250, 252];
const SLATE_800: [number, number, number] = [30, 41, 59];
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_600: [number, number, number] = [71, 85, 105];

const NAVY_HEX = '0F375F';
const HEAD_HEX = '171717';
const SOFT_HEX = 'F8FAFC';
const MUTED_HEX = 'F1F5F9';
const BORDER_HEX = 'CBD5E1';
const USABLE_W_TWIPS = 10460; // Letter width minus 0.6in margins
const FONT_FAMILY = 'Calibri';

const MASTER_DOC_CODE = 'FMT-SGM-COMP-653';
const MASTER_DOC_REV = '00';

export interface RasterizedDiagram {
  variant: MeasurementDiagramCase;
  dataUrl: string;
  width: number;
  height: number;
}

export type ChecklistExportGroup = 'C1' | 'C2' | 'DOSSIER';

function getTodayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const anyDoc = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return typeof anyDoc.lastAutoTable?.finalY === 'number' ? anyDoc.lastAutoTable.finalY : fallback;
}

function ensureSpace(
  doc: jsPDF,
  y: number,
  needed: number,
  headerOpts: Parameters<typeof drawControlledDocHeader>[1],
  headerGeom: ReturnType<typeof drawControlledDocHeader>
): number {
  if (y + needed <= PAGE_H - 22) return y;
  doc.addPage();
  drawControlledDocHeader(doc, headerOpts, headerGeom);
  return headerGeom.contentTopY;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function base64DataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function fitSize(
  w: number,
  h: number,
  maxW: number,
  maxH: number
): { width: number; height: number } {
  const ratio = Math.max(1, w) / Math.max(1, h);
  let outW = maxW;
  let outH = maxW / ratio;
  if (outH > maxH) {
    outH = maxH;
    outW = maxH * ratio;
  }
  return { width: outW, height: outH };
}

function getDefaultCompanyName(): string {
  return CONTRACT_META.company || INSTITUTIONAL_META.empresa;
}

function getDefaultCompanyRif(): string {
  return CONTRACT_META.rif || INSTITUTIONAL_META.rif;
}

function getDefaultSignatureSlots(): ControlledSignatureSlot[] {
  return [
    {
      label: 'ELABORÓ / COMPILÓ',
      name: 'Inspector Autorizado API 653',
      role: 'Ingeniería de Integridad',
      organization: getDefaultCompanyName(),
    },
    {
      label: 'REVISÓ QA/QC',
      name: 'Coordinador de Calidad / NDT',
      role: 'Aseguramiento de Calidad',
      organization: getDefaultCompanyName(),
    },
    {
      label: 'APROBÓ / CLIENTE',
      name: 'Gerencia de Mantenimiento',
      role: 'Propietario / Operador',
      organization: 'Instalación Industrial',
    },
  ];
}

/**
 * Converts a live SVG DOM element to a crisp high-resolution PNG data URL on white background,
 * preserving the entire padded viewBox without cropping.
 */
export async function rasterizeSvgElementToPng(
  svgEl: SVGSVGElement,
  scale = 2
): Promise<{ dataUrl: string; width: number; height: number }> {
  const vbAttr = svgEl.getAttribute('viewBox') || '0 0 600 240';
  const parts = vbAttr.trim().split(/\s+/).map(Number);
  const vbW = parts.length === 4 && Number.isFinite(parts[2]) && parts[2] > 0 ? parts[2] : 600;
  const vbH = parts.length === 4 && Number.isFinite(parts[3]) && parts[3] > 0 ? parts[3] : 240;

  const targetW = Math.round(vbW * scale);
  const targetH = Math.round(vbH * scale);

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(targetW));
  clone.setAttribute('height', String(targetH));
  clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  clone.removeAttribute('class');

  // Ensure crisp readable typography outside DOM stylesheet context
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent =
    'text { font-family: Helvetica, Arial, sans-serif; } svg { background: #ffffff; }';
  clone.insertBefore(styleEl, clone.firstChild);

  const xml = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = (err) => reject(err);
      i.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: targetW,
      height: targetH,
    };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

/**
 * Rasterizes all API 653 diagram SVGs found inside a container element keyed by `data-diagram-variant`.
 */
export async function rasterizeDiagramsFromContainer(
  container: HTMLElement
): Promise<RasterizedDiagram[]> {
  const results: RasterizedDiagram[] = [];
  for (const entry of ALL_MEASUREMENT_DIAGRAM_CATALOG) {
    const svgEl = container.querySelector(
      `svg[data-diagram-variant="${entry.variant}"]`
    ) as SVGSVGElement | null;
    if (!svgEl) continue;
    try {
      const png = await rasterizeSvgElementToPng(svgEl, 2);
      results.push({ variant: entry.variant, ...png });
    } catch {
      // Skip diagram cleanly if rasterization fails
    }
  }
  return results;
}

// ============================================================================
// PDF EXPORTS (OFFICIAL CONTROLLED DOCUMENT FORMAT)
// ============================================================================

export function exportApi653MasterPdf(opts: {
  unitSystem: UnitSystem;
  diagrams: RasterizedDiagram[];
  checkedItems: string[];
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const dateYmd = getTodayYmd();
  const dateSlash = formatControlledDateSlash(dateYmd);
  const companyName = getDefaultCompanyName();
  const companyRif = getDefaultCompanyRif();

  const headerOpts = {
    title: 'COMPENDIO TÉCNICO MAESTRO — API STANDARD 653',
    subtitle: `Secciones 1–13 · Anexos B, C, D, F, G · Fórmulas (${opts.unitSystem}) · Esquemas Técnicos · Tablas y Checklists`,
    documentCode: MASTER_DOC_CODE,
    revision: MASTER_DOC_REV,
    issueDateLabel: dateSlash,
    companyName,
    companyRif,
  };
  const geom = drawControlledDocHeader(doc, headerOpts);
  let y = geom.contentTopY;

  y = drawControlledCalloutBox(
    doc,
    y,
    MARGIN_X,
    USABLE_W,
    'ALCANCE Y CONTROL DOCUMENTAL:',
    'Documento de referencia técnica integral basado en API Standard 653 (Inspección, Reparación, Alteración y Reconstrucción de Tanques Atmosféricos). Incluye criterios normativos, catálogo de ecuaciones US/SI, esquemas técnicos acotados, procedimientos de campo por etapas, tablas de esfuerzos/eficiencias, matriz NDT y listas de verificación controladas.',
    'slate'
  );
  y += 5;

  // 1. Metadata table
  y = drawControlledSectionHeading(doc, y, '1. DATOS GENERALES DEL DOCUMENTO', MARGIN_X, USABLE_W);
  const c1Done = API653_CHECKLISTS_DATA.filter((i) => i.group === 'C1' && opts.checkedItems.includes(i.id)).length;
  const c1Total = API653_CHECKLISTS_DATA.filter((i) => i.group === 'C1').length;
  const c2Done = API653_CHECKLISTS_DATA.filter((i) => i.group === 'C2' && opts.checkedItems.includes(i.id)).length;
  const c2Total = API653_CHECKLISTS_DATA.filter((i) => i.group === 'C2').length;
  const dDone = API653_CHECKLISTS_DATA.filter((i) => i.group === 'DOSSIER' && opts.checkedItems.includes(i.id)).length;
  const dTotal = API653_CHECKLISTS_DATA.filter((i) => i.group === 'DOSSIER').length;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    tableWidth: USABLE_W,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2.0, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold', fillColor: SOFT_RGB, textColor: SLATE_900 },
      1: { cellWidth: 57 },
      2: { cellWidth: 36, fontStyle: 'bold', fillColor: SOFT_RGB, textColor: SLATE_900 },
      3: { cellWidth: USABLE_W - 129 },
    },
    body: [
      ['Código:', MASTER_DOC_CODE, 'Revisión / Fecha:', `Rev. ${MASTER_DOC_REV} · ${dateSlash}`],
      ['Norma Principal:', 'API Standard 653 / API 650', 'Sistema Unidades:', opts.unitSystem === 'US' ? 'US Customary (in, ft, psi)' : 'SI Métrico (mm, m, MPa)'],
      ['Esquemas Incluidos:', `${opts.diagrams.length} láminas técnicas`, 'Secciones / Anexos:', `${API653_SECTIONS_DATA.length} módulos normativos`],
      ['Checklists Avance:', `C.1: ${c1Done}/${c1Total} · C.2: ${c2Done}/${c2Total}`, 'Dossier Sec. 13.2:', `${dDone}/${dTotal} ítems verificados`],
    ].map((row) => row.map((c) => cleanControlledText(c))),
  });
  y = getLastTableY(doc, y) + 6;

  // 2. Secciones 1-13 y Anexos
  y = ensureSpace(doc, y, 40, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '2. RESUMEN NORMATIVO: SECCIONES 1–13 Y ANEXOS B, C, D, F, G', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.3, fontStyle: 'bold' },
    styles: { fontSize: 6.9, cellPadding: 1.9, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 21, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 42, fontStyle: 'bold', textColor: SLATE_900 },
      2: { cellWidth: 67 },
      3: { cellWidth: USABLE_W - 130 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Módulo', 'Título y Alcance', 'Resumen Técnico', 'Criterio Clave']],
    body: API653_SECTIONS_DATA.map((s) => [
      cleanControlledText(s.code),
      cleanControlledText(`${s.title}\n(${s.scopeTag})`),
      cleanControlledMultiline(`${s.summary}\n- ${s.technicalDetails.slice(0, 3).join('\n- ')}`),
      cleanControlledText(s.keyCriteria),
    ]),
  });
  y = getLastTableY(doc, y) + 6;

  // 3. Fórmulas
  y = ensureSpace(doc, y, 40, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '3. CATÁLOGO OFICIAL DE FÓRMULAS Y ECUACIONES (US / SI)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold' },
    styles: { fontSize: 6.8, cellPadding: 1.8, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 48 },
      2: { cellWidth: 48 },
      3: { cellWidth: USABLE_W - 130 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Cálculo / Secc.', 'Ecuación US (in, ft, psi)', 'Ecuación SI (mm, m, MPa)', 'Notas Técnicas']],
    body: API653_FORMULAS_DATA.map((f) => [
      cleanControlledText(`${f.title}\n(${f.sectionRef})`),
      cleanControlledText(f.equationUs),
      cleanControlledText(f.equationSi),
      cleanControlledText(f.notes),
    ]),
  });
  y = getLastTableY(doc, y) + 6;

  // 4. Esquemas Técnicos de Medición (high-res unclipped PNG embeds)
  if (opts.diagrams.length > 0) {
    doc.addPage();
    drawControlledDocHeader(doc, headerOpts, geom);
    y = geom.contentTopY;
    y = drawControlledSectionHeading(
      doc,
      y,
      `4. ESQUEMAS TÉCNICOS DE MEDICIÓN API 653 (${opts.diagrams.length} LÁMINAS ACOTADAS)`,
      MARGIN_X,
      USABLE_W
    );

    for (let i = 0; i < opts.diagrams.length; i += 1) {
      const diag = opts.diagrams[i];
      const meta = getMeasurementDiagramMeta(diag.variant, opts.unitSystem);
      const fit = fitSize(diag.width, diag.height, USABLE_W - 8, 78);
      const blockH = fit.height + 24;

      if (y + blockH > PAGE_H - 22) {
        doc.addPage();
        drawControlledDocHeader(doc, headerOpts, geom);
        y = geom.contentTopY;
      }

      // Clean full-perimeter diagram frame
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...BORDER_RGB);
      doc.setLineWidth(0.3);
      doc.rect(MARGIN_X, y, USABLE_W, blockH, 'FD');

      doc.setFillColor(...SOFT_RGB);
      doc.rect(MARGIN_X, y, USABLE_W, 8.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...SLATE_900);
      doc.text(cleanControlledText(`Lámina ${i + 1}: ${meta.title}`), MARGIN_X + 3, y + 5.4, {
        maxWidth: USABLE_W - 6,
      });

      const ix = MARGIN_X + (USABLE_W - fit.width) / 2;
      const iy = y + 10.2;
      try {
        doc.addImage(diag.dataUrl, 'PNG', ix, iy, fit.width, fit.height);
      } catch {
        // Ignore single image failure gracefully
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...SLATE_600);
      const caption = cleanControlledText(`Zona: ${meta.targetZone} | Mediciones: ${meta.points}`);
      doc.text(caption, MARGIN_X + 3, y + 10.2 + fit.height + 4.8, { maxWidth: USABLE_W - 6 });

      doc.setFontSize(6.1);
      doc.text(cleanControlledText(meta.subtitle), MARGIN_X + 3, y + 10.2 + fit.height + 9.2, {
        maxWidth: USABLE_W - 6,
      });

      y += blockH + 4.5;
    }
  }

  // 5. Procedimientos 8 etapas
  doc.addPage();
  drawControlledDocHeader(doc, headerOpts, geom);
  y = geom.contentTopY;
  y = drawControlledSectionHeading(doc, y, '5. PROCEDIMIENTOS INTEGRALES DE INSPECCIÓN Y REPARACIÓN (8 ETAPAS)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold' },
    styles: { fontSize: 6.7, cellPadding: 1.8, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 74 },
      2: { cellWidth: 42 },
      3: { cellWidth: USABLE_W - 148 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Etapa / Norma', 'Pasos Principales', 'Personal / Criterio', 'Entregables']],
    body: API653_PROCEDURES_DATA.map((st) => [
      cleanControlledText(`${st.stageNum}: ${st.title}\n(${st.normaRefs})`),
      cleanControlledMultiline(st.steps.map((p, idx) => `${idx + 1}. ${p}`).join('\n')),
      cleanControlledMultiline(`${st.requiredPersonnel}\nCriterio: ${st.acceptanceCriteria}`),
      cleanControlledText(st.deliverables),
    ]),
  });
  y = getLastTableY(doc, y) + 6;

  // 6. Tablas Normativas: 4.1, 4.2, NDT, Referencias
  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '6. TABLA 4.1 — ESFUERZOS ADMISIBLES POR MATERIAL (S)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold' },
    styles: { fontSize: 6.9, cellPadding: 1.8, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Material', 'Norma', 'Fluencia (psi)', 'S (psi)', 'S (MPa)', 'Notas']],
    body: API653_TABLE_4_1_STRESS.map((r) => [
      cleanControlledText(r.material),
      cleanControlledText(r.standard),
      cleanControlledText(r.yieldPsi),
      r.allowableSPsi.toLocaleString('en-US'),
      String(r.allowableSMpa),
      cleanControlledText(r.notes),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '7. TABLA 4.2 — EFICIENCIA DE JUNTA (E)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold' },
    styles: { fontSize: 6.9, cellPadding: 1.8, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Edición / Época', 'Tipo de Construcción / Junta', 'Factor E', 'Notas']],
    body: API653_TABLE_4_2_EFFICIENCY.map((r) => [
      cleanControlledText(r.standardPeriod),
      cleanControlledText(r.constructionType),
      r.jointEfficiencyE.toFixed(2),
      cleanControlledText(r.notes),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '8. MATRIZ NDT / ENSAYOS NO DESTRUCTIVOS (SECC. 12 Y ANEXO F)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold' },
    styles: { fontSize: 6.7, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Componente', 'Junta / Zona', 'Sección', 'Métodos', 'Extensión', 'Criterio Aceptación']],
    body: API653_NDT_MATRIX.map((r) => [
      cleanControlledText(r.component),
      cleanControlledText(r.weldOrArea),
      cleanControlledText(r.sectionRef),
      cleanControlledText(r.methods),
      cleanControlledText(r.extent),
      cleanControlledText(r.acceptanceBasis),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '9. ÁRBOL DE DECISIÓN DE FRACTURA FRÁGIL (SECC. 5 · FIG. 5.1)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold' },
    styles: { fontSize: 6.7, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Paso', 'Pregunta de Evaluación', 'Criterio', 'Resultado Sí / No']],
    body: API653_BRITTLE_FRACTURE_STEPS.map((b) => [
      String(b.stepNum),
      cleanControlledText(b.question),
      cleanControlledText(b.criteria),
      cleanControlledMultiline(`Sí: ${b.yesOutcome}\nNo: ${b.noOutcome}`),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '10. NORMAS Y CÓDIGOS DE REFERENCIA COMPLEMENTARIOS', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.1, fontStyle: 'bold' },
    styles: { fontSize: 6.7, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Código', 'Org.', 'Título', 'Aplicación en API 653', 'Secciones']],
    body: API653_REFERENCE_CODES.map((r) => [
      cleanControlledText(r.code),
      cleanControlledText(r.org),
      cleanControlledText(r.title),
      cleanControlledText(r.usageInApi653),
      cleanControlledText(r.mandatorySections),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  // 11. Checklists C.1, C.2, Dossier y Formatos FMT-SGM
  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '11. LISTAS DE VERIFICACIÓN (ANEXO C.1, C.2 Y DOSSIER SECC. 13.2)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.1, fontStyle: 'bold' },
    styles: { fontSize: 6.6, cellPadding: 1.6, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 20, fontStyle: 'bold' },
      2: { cellWidth: 26 },
      3: { cellWidth: 70 },
      4: { cellWidth: USABLE_W - 134 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Estado', 'Ref.', 'Grupo / Cat.', 'Descripción', 'Acción de Verificación']],
    body: API653_CHECKLISTS_DATA.map((item) => [
      opts.checkedItems.includes(item.id) ? 'VERIFICADO' : 'PENDIENTE',
      cleanControlledText(item.codeRef),
      cleanControlledText(`${item.group} · ${item.category}`),
      cleanControlledText(item.description),
      cleanControlledText(item.verifyAction),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '12. CATÁLOGO DE FORMATOS OFICIALES FMT-SGM', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.1, fontStyle: 'bold' },
    styles: { fontSize: 6.7, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Código FMT', 'Documento', 'Disciplina', 'Normativa', 'Propósito']],
    body: API653_DOC_FORMATS.map((f) => [
      cleanControlledText(f.code),
      cleanControlledText(f.title),
      cleanControlledText(f.discipline),
      cleanControlledText(f.normaRef),
      cleanControlledText(f.purpose),
    ]),
  });
  y = getLastTableY(doc, y) + 5;

  // 13. Glosario
  y = ensureSpace(doc, y, 42, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '13. GLOSARIO TÉCNICO API 653 (SECC. 3)', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.1, fontStyle: 'bold' },
    styles: { fontSize: 6.7, cellPadding: 1.7, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Término / Sigla', 'Categoría', 'Ref.', 'Definición Técnica']],
    body: API653_GLOSSARY_DATA.map((g) => [
      cleanControlledText(g.abbr ? `${g.term} (${g.abbr})` : g.term),
      cleanControlledText(g.category),
      cleanControlledText(g.sectionRef),
      cleanControlledText(g.definition),
    ]),
  });
  y = getLastTableY(doc, y) + 6;

  // 14. Signatures
  y = ensureSpace(doc, y, 46, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '14. CONTROL DE EMISIÓN Y FIRMAS DE APROBACIÓN', MARGIN_X, USABLE_W);
  drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, getDefaultSignatureSlots());

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: MASTER_DOC_CODE,
    revision: MASTER_DOC_REV,
    dateLabel: dateSlash,
    companyName,
    companyRif,
    extraNote: `Compendio Maestro API 653 (${opts.unitSystem})`,
  });

  doc.save(`COMPENDIO_MAESTRO_API653_${MASTER_DOC_CODE}_${dateYmd}.pdf`);
}

export function exportApi653ChecklistPdf(opts: {
  group: ChecklistExportGroup;
  checkedItems: string[];
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const dateYmd = getTodayYmd();
  const dateSlash = formatControlledDateSlash(dateYmd);
  const companyName = getDefaultCompanyName();
  const companyRif = getDefaultCompanyRif();

  const label =
    opts.group === 'C1'
      ? 'ANEXO C.1 — INSPECCIÓN EN SERVICIO'
      : opts.group === 'C2'
      ? 'ANEXO C.2 — INSPECCIÓN FUERA DE SERVICIO'
      : 'SECCIÓN 13.2 — DOSSIER PERMANENTE AS-BUILT';
  const docCode = `FMT-SGM-CHK-${opts.group}`;
  const rows = API653_CHECKLISTS_DATA.filter((i) => i.group === opts.group);
  const doneCount = rows.filter((i) => opts.checkedItems.includes(i.id)).length;

  const headerOpts = {
    title: `LISTA DE VERIFICACIÓN API 653 — ${label}`,
    subtitle: `Avance registrado: ${doneCount} / ${rows.length} ítems verificados · Control Oficial de Campo`,
    documentCode: docCode,
    revision: MASTER_DOC_REV,
    issueDateLabel: dateSlash,
    companyName,
    companyRif,
  };
  const geom = drawControlledDocHeader(doc, headerOpts);
  let y = geom.contentTopY;

  y = drawControlledSectionHeading(doc, y, '1. ÍTEMS DE INSPECCIÓN Y VERIFICACIÓN', MARGIN_X, USABLE_W);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: geom.contentTopY, bottom: 20 },
    tableWidth: USABLE_W,
    theme: 'grid',
    headStyles: { fillColor: HEAD_BG, textColor: [255, 255, 255], fontSize: 7.4, fontStyle: 'bold' },
    styles: { fontSize: 7.2, cellPadding: 2.0, lineColor: BORDER_RGB, lineWidth: 0.25, textColor: SLATE_800 },
    columnStyles: {
      0: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 22, fontStyle: 'bold' },
      2: { cellWidth: 30 },
      3: { cellWidth: 62 },
      4: { cellWidth: USABLE_W - 136 },
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) drawControlledDocHeader(doc, headerOpts, geom);
    },
    head: [['Estado', 'Ref. API', 'Categoría', 'Requisito / Punto de Control', 'Acción de Verificación']],
    body: rows.map((r) => [
      opts.checkedItems.includes(r.id) ? 'VERIFICADO' : 'PENDIENTE',
      cleanControlledText(r.codeRef),
      cleanControlledText(r.category),
      cleanControlledText(r.description),
      cleanControlledText(r.verifyAction),
    ]),
  });
  y = getLastTableY(doc, y) + 7;

  y = ensureSpace(doc, y, 46, headerOpts, geom);
  y = drawControlledSectionHeading(doc, y, '2. CONFORMIDAD Y FIRMAS DE INSPECCIÓN', MARGIN_X, USABLE_W);
  drawControlledSignatureStrip(doc, y, MARGIN_X, USABLE_W, getDefaultSignatureSlots());

  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: docCode,
    revision: MASTER_DOC_REV,
    dateLabel: dateSlash,
    companyName,
    companyRif,
  });

  doc.save(`CHECKLIST_API653_${opts.group}_${dateYmd}.pdf`);
}

// ============================================================================
// WORD (.DOCX) EXPORTS (OFFICIAL 3-COLUMN HEADER + UNCLIPPED DIAGRAMS)
// ============================================================================

const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX };
const cellBorders = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };

function txtCell(
  text: string,
  opts?: {
    bold?: boolean;
    fill?: string;
    color?: string;
    size?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    width?: number;
  }
): TableCell {
  const lines = cleanControlledMultiline(text).split('\n');
  return new TableCell({
    width: opts?.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    borders: cellBorders,
    shading: opts?.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill } : undefined,
    margins: { top: 65, bottom: 65, left: 90, right: 90 },
    children: lines.map(
      (line) =>
        new Paragraph({
          alignment: opts?.align ?? AlignmentType.LEFT,
          spacing: { before: 0, after: 15 },
          children: [
            new TextRun({
              text: line,
              font: FONT_FAMILY,
              size: opts?.size ?? 15,
              bold: opts?.bold ?? false,
              color: opts?.color ?? '1E293B',
            }),
          ],
        })
    ),
  });
}

function buildWordHeader(
  title: string,
  subtitle: string,
  code: string,
  revision: string,
  dateSlash: string
): Table {
  const companyName = getDefaultCompanyName();
  const companyRif = getDefaultCompanyRif();
  const logoW = 1900;
  const ctrlW = 2850;
  const midW = USABLE_W_TWIPS - logoW - ctrlW;
  const logoH = Math.round(78 / OFFICIAL_LOGO_ASPECT_RATIO);
  let logoBytes: Uint8Array | null = null;
  try {
    logoBytes = base64DataUrlToBytes(OFFICIAL_LOGO_PNG_BASE64);
  } catch {
    logoBytes = null;
  }

  const ctrlRow = (k: string, v: string | TextRun[]) =>
    new TableRow({
      children: [
        txtCell(k, { bold: true, fill: MUTED_HEX, size: 13, width: 960 }),
        typeof v === 'string'
          ? txtCell(v, { bold: k === 'Código:', size: 13, width: ctrlW - 960 })
          : new TableCell({
              width: { size: ctrlW - 960, type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: cellBorders,
              margins: { top: 65, bottom: 65, left: 90, right: 90 },
              children: [new Paragraph({ spacing: { before: 0, after: 0 }, children: v })],
            }),
      ],
    });

  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [logoW, midW, ctrlW],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: logoW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: cellBorders,
            margins: { top: 60, bottom: 60, left: 60, right: 60 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: logoBytes
                  ? [
                      new ImageRun({
                        type: 'png',
                        data: logoBytes,
                        transformation: { width: 78, height: logoH },
                      }),
                    ]
                  : [new TextRun({ text: 'ILE', bold: true, size: 22, color: NAVY_HEX })],
              }),
            ],
          }),
          new TableCell({
            width: { size: midW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: cellBorders,
            margins: { top: 80, bottom: 80, left: 130, right: 130 },
            children: [
              new Paragraph({
                spacing: { after: 30 },
                children: [
                  new TextRun({
                    text: `${companyName.toUpperCase()} | ${companyRif}`,
                    font: FONT_FAMILY,
                    size: 14,
                    bold: true,
                    color: 'B91C1C',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 30 },
                children: [
                  new TextRun({
                    text: title.toUpperCase(),
                    font: FONT_FAMILY,
                    size: 19,
                    bold: true,
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({ text: subtitle, font: FONT_FAMILY, size: 13, color: '475569' }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: ctrlW, type: WidthType.DXA },
            borders: cellBorders,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            children: [
              new Table({
                width: { size: ctrlW, type: WidthType.DXA },
                layout: TableLayoutType.FIXED,
                columnWidths: [960, ctrlW - 960],
                rows: [
                  ctrlRow('Código:', code),
                  ctrlRow('Revisión:', revision),
                  ctrlRow('Emisión:', dateSlash),
                  ctrlRow('Página:', [
                    new TextRun({ children: [PageNumber.CURRENT], font: FONT_FAMILY, size: 13 }),
                    new TextRun({ text: ' de ', font: FONT_FAMILY, size: 13 }),
                    new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_FAMILY, size: 13 }),
                  ]),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function sectionTitle(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 190, after: 80 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' } },
    children: [
      new TextRun({ text, font: FONT_FAMILY, size: 18, bold: true, color: '0F172A' }),
    ],
  });
}

function buildWordSignatureStrip(slots: ControlledSignatureSlot[]): Table {
  const cols = Math.max(1, slots.length);
  const w = Math.floor(USABLE_W_TWIPS / cols);
  const widths = slots.map((_, i) => (i === cols - 1 ? USABLE_W_TWIPS - w * (cols - 1) : w));
  return new Table({
    width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    rows: [
      new TableRow({
        cantSplit: true,
        children: slots.map(
          (sig, i) =>
            new TableCell({
              width: { size: widths[i], type: WidthType.DXA },
              borders: cellBorders,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: SOFT_HEX },
              margins: { top: 80, bottom: 80, left: 70, right: 70 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 360 },
                  children: [
                    new TextRun({
                      text: sig.label,
                      font: FONT_FAMILY,
                      size: 13,
                      bold: true,
                      color: '475569',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  border: { top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' } },
                  children: [
                    new TextRun({
                      text: sig.name,
                      font: FONT_FAMILY,
                      size: 15,
                      bold: true,
                      color: '0F172A',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: sig.role, font: FONT_FAMILY, size: 13, color: '475569' }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: sig.organization,
                      font: FONT_FAMILY,
                      size: 12,
                      color: '64748B',
                    }),
                  ],
                }),
              ],
            })
        ),
      }),
    ],
  });
}

function wrapWordDoc(
  code: string,
  rev: string,
  dateSlash: string,
  children: (Paragraph | Table)[]
): Document {
  const companyName = getDefaultCompanyName();
  const companyRif = getDefaultCompanyRif();
  return new Document({
    sections: [
      {
        properties: {
          page: { margin: { top: 680, right: 680, bottom: 680, left: 680 } },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX } },
                children: [
                  new TextRun({
                    text: `${companyName.toUpperCase()} · ${companyRif} · ${code} · Rev. ${rev} · ${dateSlash} · Página `,
                    font: FONT_FAMILY,
                    size: 13,
                    color: '64748B',
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_FAMILY, size: 13, bold: true, color: '334155' }),
                  new TextRun({ text: ' de ', font: FONT_FAMILY, size: 13, color: '64748B' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_FAMILY, size: 13, bold: true, color: '334155' }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

export async function exportApi653MasterDocx(opts: {
  unitSystem: UnitSystem;
  diagrams: RasterizedDiagram[];
  checkedItems: string[];
}): Promise<void> {
  const dateYmd = getTodayYmd();
  const dateSlash = formatControlledDateSlash(dateYmd);

  const children: (Paragraph | Table)[] = [
    buildWordHeader(
      'COMPENDIO TÉCNICO MAESTRO — API STANDARD 653',
      `Secciones 1–13 · Anexos B, C, D, F, G · Fórmulas (${opts.unitSystem}) · Esquemas Técnicos · Tablas y Checklists`,
      MASTER_DOC_CODE,
      MASTER_DOC_REV,
      dateSlash
    ),
    new Paragraph({ spacing: { before: 120, after: 80 }, children: [] }),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [USABLE_W_TWIPS],
      rows: [
        new TableRow({
          children: [
            txtCell(
              'ALCANCE Y CONTROL DOCUMENTAL: Documento de referencia técnica integral basado en API Standard 653 (Inspección, Reparación, Alteración y Reconstrucción de Tanques Atmosféricos). Incluye criterios normativos, catálogo de ecuaciones US/SI, esquemas técnicos acotados sin recorte, procedimientos paso a paso, tablas de esfuerzos/eficiencias, matriz NDT y listas de verificación controladas.',
              { fill: SOFT_HEX, color: '1E293B', size: 14, width: USABLE_W_TWIPS }
            ),
          ],
        }),
      ],
    }),
    sectionTitle('1. RESUMEN NORMATIVO: SECCIONES 1–13 Y ANEXOS B, C, D, F, G'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [1200, 2400, 4260, 2600],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Módulo', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, width: 1200 }),
            txtCell('Título y Alcance', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, width: 2400 }),
            txtCell('Resumen Técnico', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, width: 4260 }),
            txtCell('Criterio Clave', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, width: 2600 }),
          ],
        }),
        ...API653_SECTIONS_DATA.map(
          (s) =>
            new TableRow({
              children: [
                txtCell(s.code, { bold: true, fill: SOFT_HEX, size: 13, width: 1200 }),
                txtCell(`${s.title}\n(${s.scopeTag})`, { bold: true, size: 13, width: 2400 }),
                txtCell(
                  `${s.summary}\n• ${s.technicalDetails.slice(0, 3).join('\n• ')}`,
                  { size: 12, width: 4260 }
                ),
                txtCell(s.keyCriteria, { size: 12, width: 2600 }),
              ],
            })
        ),
      ],
    }),
    sectionTitle('2. CATÁLOGO OFICIAL DE FÓRMULAS Y ECUACIONES (US / SI)'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [2200, 2800, 2800, 2660],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Cálculo / Secc.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, width: 2200 }),
            txtCell('Ecuación US (in, ft, psi)', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, width: 2800 }),
            txtCell('Ecuación SI (mm, m, MPa)', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, width: 2800 }),
            txtCell('Notas Técnicas', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 14, width: 2660 }),
          ],
        }),
        ...API653_FORMULAS_DATA.map(
          (f) =>
            new TableRow({
              children: [
                txtCell(`${f.title}\n(${f.sectionRef})`, { bold: true, fill: SOFT_HEX, size: 12, width: 2200 }),
                txtCell(f.equationUs, { size: 12, width: 2800 }),
                txtCell(f.equationSi, { size: 12, width: 2800 }),
                txtCell(f.notes, { size: 12, width: 2660 }),
              ],
            })
        ),
      ],
    }),
  ];

  // 3. Embedded technical diagrams (complete unclipped PNG renders)
  if (opts.diagrams.length > 0) {
    children.push(
      new Paragraph({
        pageBreakBefore: true,
        spacing: { before: 60, after: 80 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' } },
        children: [
          new TextRun({
            text: `3. ESQUEMAS TÉCNICOS DE MEDICIÓN API 653 (${opts.diagrams.length} LÁMINAS ACOTADAS)`,
            font: FONT_FAMILY,
            size: 18,
            bold: true,
            color: '0F172A',
          }),
        ],
      })
    );

    opts.diagrams.forEach((diag, idx) => {
      const meta = getMeasurementDiagramMeta(diag.variant, opts.unitSystem);
      const fit = fitSize(diag.width, diag.height, 610, 275);
      let imgBytes: Uint8Array | null = null;
      try {
        imgBytes = base64DataUrlToBytes(diag.dataUrl);
      } catch {
        imgBytes = null;
      }

      children.push(
        new Paragraph({ spacing: { before: 80, after: 40 }, children: [] }),
        new Table({
          width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
          layout: TableLayoutType.FIXED,
          columnWidths: [USABLE_W_TWIPS],
          rows: [
            new TableRow({
              cantSplit: true,
              children: [
                txtCell(`Lámina ${idx + 1}: ${meta.title}`, {
                  bold: true,
                  fill: SOFT_HEX,
                  color: '0F172A',
                  size: 14,
                  width: USABLE_W_TWIPS,
                }),
              ],
            }),
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
                  borders: cellBorders,
                  margins: { top: 80, bottom: 80, left: 80, right: 80 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: imgBytes
                        ? [
                            new ImageRun({
                              type: 'png',
                              data: imgBytes,
                              transformation: {
                                width: Math.round(fit.width),
                                height: Math.round(fit.height),
                              },
                            }),
                          ]
                        : [new TextRun({ text: meta.title, font: FONT_FAMILY, size: 14 })],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              cantSplit: true,
              children: [
                txtCell(
                  `Zona del tanque: ${meta.targetZone} | Mediciones: ${meta.points}\n${meta.subtitle}`,
                  { color: '475569', size: 12, width: USABLE_W_TWIPS }
                ),
              ],
            }),
          ],
        })
      );
    });
  }

  // 4. Procedimientos
  children.push(
    sectionTitle('4. PROCEDIMIENTOS INTEGRALES DE INSPECCIÓN Y REPARACIÓN (8 ETAPAS)'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [2000, 4260, 2400, 1800],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Etapa / Norma', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 2000 }),
            txtCell('Pasos de Ejecución', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 4260 }),
            txtCell('Personal / Criterio', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 2400 }),
            txtCell('Entregables', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 1800 }),
          ],
        }),
        ...API653_PROCEDURES_DATA.map(
          (st) =>
            new TableRow({
              children: [
                txtCell(`${st.stageNum}: ${st.title}\n(${st.normaRefs})`, { bold: true, fill: SOFT_HEX, size: 12, width: 2000 }),
                txtCell(st.steps.map((p, i) => `${i + 1}. ${p}`).join('\n'), { size: 11, width: 4260 }),
                txtCell(`${st.requiredPersonnel}\nCriterio: ${st.acceptanceCriteria}`, { size: 11, width: 2400 }),
                txtCell(st.deliverables, { size: 11, width: 1800 }),
              ],
            })
        ),
      ],
    }),

    // 5. Tabla 4.1
    sectionTitle('5. TABLA 4.1 — ESFUERZOS ADMISIBLES POR MATERIAL (S)'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [2200, 1700, 1500, 1100, 1100, 2860],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Material', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 2200 }),
            txtCell('Norma', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 1700 }),
            txtCell('Fluencia', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 1500 }),
            txtCell('S (psi)', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 1100 }),
            txtCell('S (MPa)', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 1100 }),
            txtCell('Notas', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 2860 }),
          ],
        }),
        ...API653_TABLE_4_1_STRESS.map(
          (r) =>
            new TableRow({
              children: [
                txtCell(r.material, { bold: true, size: 12, width: 2200 }),
                txtCell(r.standard, { size: 12, width: 1700 }),
                txtCell(r.yieldPsi, { size: 12, width: 1500 }),
                txtCell(r.allowableSPsi.toLocaleString('en-US'), { bold: true, size: 12, align: AlignmentType.RIGHT, width: 1100 }),
                txtCell(String(r.allowableSMpa), { size: 12, align: AlignmentType.RIGHT, width: 1100 }),
                txtCell(r.notes, { size: 11, width: 2860 }),
              ],
            })
        ),
      ],
    }),

    // 6. Tabla 4.2
    sectionTitle('6. TABLA 4.2 — EFICIENCIA DE JUNTA (E)'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [2000, 3800, 1100, 3560],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Edición / Época', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 2000 }),
            txtCell('Tipo de Construcción / Junta', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 3800 }),
            txtCell('Factor E', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 1100 }),
            txtCell('Notas', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 3560 }),
          ],
        }),
        ...API653_TABLE_4_2_EFFICIENCY.map(
          (r) =>
            new TableRow({
              children: [
                txtCell(r.standardPeriod, { bold: true, size: 12, width: 2000 }),
                txtCell(r.constructionType, { size: 12, width: 3800 }),
                txtCell(r.jointEfficiencyE.toFixed(2), { bold: true, size: 12, align: AlignmentType.RIGHT, width: 1100 }),
                txtCell(r.notes, { size: 11, width: 3560 }),
              ],
            })
        ),
      ],
    }),

    // 7. Matriz NDT
    sectionTitle('7. MATRIZ NDT / ENSAYOS NO DESTRUCTIVOS (SECC. 12 Y ANEXO F)'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [1600, 2000, 1200, 1400, 2000, 2260],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Componente', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1600 }),
            txtCell('Junta / Zona', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2000 }),
            txtCell('Sección', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1200 }),
            txtCell('Métodos', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1400 }),
            txtCell('Extensión', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2000 }),
            txtCell('Criterio', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2260 }),
          ],
        }),
        ...API653_NDT_MATRIX.map(
          (r) =>
            new TableRow({
              children: [
                txtCell(r.component, { bold: true, size: 11, width: 1600 }),
                txtCell(r.weldOrArea, { size: 11, width: 2000 }),
                txtCell(r.sectionRef, { size: 11, width: 1200 }),
                txtCell(r.methods, { bold: true, size: 11, width: 1400 }),
                txtCell(r.extent, { size: 11, width: 2000 }),
                txtCell(r.acceptanceBasis, { size: 11, width: 2260 }),
              ],
            })
        ),
      ],
    }),

    // 8. Checklists
    sectionTitle('8. LISTAS DE VERIFICACIÓN (ANEXO C.1, C.2 Y DOSSIER SECC. 13.2)'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [1200, 1200, 1800, 3460, 2800],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Estado', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, align: AlignmentType.CENTER, width: 1200 }),
            txtCell('Ref.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1200 }),
            txtCell('Grupo / Cat.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1800 }),
            txtCell('Descripción', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 3460 }),
            txtCell('Acción de Verificación', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2800 }),
          ],
        }),
        ...API653_CHECKLISTS_DATA.map(
          (item) =>
            new TableRow({
              children: [
                txtCell(opts.checkedItems.includes(item.id) ? 'VERIFICADO' : 'PENDIENTE', {
                  bold: true,
                  color: opts.checkedItems.includes(item.id) ? '047857' : '64748B',
                  size: 11,
                  align: AlignmentType.CENTER,
                  width: 1200,
                }),
                txtCell(item.codeRef, { bold: true, size: 11, width: 1200 }),
                txtCell(`${item.group} · ${item.category}`, { size: 11, width: 1800 }),
                txtCell(item.description, { size: 11, width: 3460 }),
                txtCell(item.verifyAction, { size: 11, width: 2800 }),
              ],
            })
        ),
      ],
    }),

    // 9. Formatos FMT-SGM
    sectionTitle('9. CATÁLOGO DE FORMATOS OFICIALES FMT-SGM'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [1800, 2600, 1700, 1500, 2860],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Código FMT', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1800 }),
            txtCell('Documento', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2600 }),
            txtCell('Disciplina', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1700 }),
            txtCell('Normativa', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1500 }),
            txtCell('Propósito', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2860 }),
          ],
        }),
        ...API653_DOC_FORMATS.map(
          (f) =>
            new TableRow({
              children: [
                txtCell(f.code, { bold: true, size: 11, width: 1800 }),
                txtCell(f.title, { bold: true, size: 11, width: 2600 }),
                txtCell(f.discipline, { size: 11, width: 1700 }),
                txtCell(f.normaRef, { size: 11, width: 1500 }),
                txtCell(f.purpose, { size: 11, width: 2860 }),
              ],
            })
        ),
      ],
    }),

    // 10. Glosario
    sectionTitle('10. GLOSARIO TÉCNICO API 653 (SECC. 3)'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [2400, 1400, 1200, 5460],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Término / Sigla', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 2400 }),
            txtCell('Categoría', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1400 }),
            txtCell('Ref.', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 1200 }),
            txtCell('Definición', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 12, width: 5460 }),
          ],
        }),
        ...API653_GLOSSARY_DATA.map(
          (g) =>
            new TableRow({
              children: [
                txtCell(g.abbr ? `${g.term} (${g.abbr})` : g.term, { bold: true, size: 11, width: 2400 }),
                txtCell(g.category, { size: 11, width: 1400 }),
                txtCell(g.sectionRef, { size: 11, width: 1200 }),
                txtCell(g.definition, { size: 11, width: 5460 }),
              ],
            })
        ),
      ],
    }),

    sectionTitle('11. CONTROL DE EMISIÓN Y FIRMAS DE APROBACIÓN'),
    buildWordSignatureStrip(getDefaultSignatureSlots())
  );

  const doc = wrapWordDoc(MASTER_DOC_CODE, MASTER_DOC_REV, dateSlash, children);
  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `COMPENDIO_MAESTRO_API653_${MASTER_DOC_CODE}_${dateYmd}.docx`);
}

export async function exportApi653ChecklistDocx(opts: {
  group: ChecklistExportGroup;
  checkedItems: string[];
}): Promise<void> {
  const dateYmd = getTodayYmd();
  const dateSlash = formatControlledDateSlash(dateYmd);
  const label =
    opts.group === 'C1'
      ? 'ANEXO C.1 — INSPECCIÓN EN SERVICIO'
      : opts.group === 'C2'
      ? 'ANEXO C.2 — INSPECCIÓN FUERA DE SERVICIO'
      : 'SECCIÓN 13.2 — DOSSIER PERMANENTE AS-BUILT';
  const docCode = `FMT-SGM-CHK-${opts.group}`;
  const rows = API653_CHECKLISTS_DATA.filter((i) => i.group === opts.group);
  const doneCount = rows.filter((i) => opts.checkedItems.includes(i.id)).length;

  const doc = wrapWordDoc(docCode, MASTER_DOC_REV, dateSlash, [
    buildWordHeader(
      `LISTA DE VERIFICACIÓN API 653 — ${label}`,
      `Avance registrado: ${doneCount} / ${rows.length} ítems verificados · Control Oficial de Campo`,
      docCode,
      MASTER_DOC_REV,
      dateSlash
    ),
    sectionTitle('1. ÍTEMS DE INSPECCIÓN Y VERIFICACIÓN'),
    new Table({
      width: { size: USABLE_W_TWIPS, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [1300, 1200, 1800, 3360, 2800],
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            txtCell('Estado', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, align: AlignmentType.CENTER, width: 1300 }),
            txtCell('Ref. API', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 1200 }),
            txtCell('Categoría', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 1800 }),
            txtCell('Requisito / Punto de Control', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 3360 }),
            txtCell('Acción de Verificación', { bold: true, fill: HEAD_HEX, color: 'FFFFFF', size: 13, width: 2800 }),
          ],
        }),
        ...rows.map(
          (r) =>
            new TableRow({
              children: [
                txtCell(opts.checkedItems.includes(r.id) ? 'VERIFICADO' : 'PENDIENTE', {
                  bold: true,
                  color: opts.checkedItems.includes(r.id) ? '047857' : '64748B',
                  size: 12,
                  align: AlignmentType.CENTER,
                  width: 1300,
                }),
                txtCell(r.codeRef, { bold: true, size: 12, width: 1200 }),
                txtCell(r.category, { size: 12, width: 1800 }),
                txtCell(r.description, { size: 12, width: 3360 }),
                txtCell(r.verifyAction, { size: 12, width: 2800 }),
              ],
            })
        ),
      ],
    }),
    sectionTitle('2. CONFORMIDAD Y FIRMAS DE INSPECCIÓN'),
    buildWordSignatureStrip(getDefaultSignatureSlots()),
  ]);

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `CHECKLIST_API653_${opts.group}_${dateYmd}.docx`);
}
