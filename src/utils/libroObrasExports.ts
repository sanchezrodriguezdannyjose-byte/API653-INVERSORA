import {
  AlignmentType,
  BorderStyle,
  Document,
  Header,
  HorizontalPositionRelativeFrom,
  ISectionOptions,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  SectionType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalPositionRelativeFrom,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import {
  LIBRO_OBRAS_TOTAL_BODY_ROWS,
  LibroObrasCellLayoutConfig,
  LibroObrasRecord,
  LibroObrasWatermarksConfig,
  buildCorrelativeDateSequence,
  computeLibroObrasCellLayoutMetrics,
  createBlankLibroObrasRecord,
  createPage68PhotoSampleFields,
  formatLibroDateBox,
  imageDataUrlToPngBytes,
  loadLibroObrasManuscritoDefault,
  rasterizeLibroObrasWatermarkToPng,
  splitIsoDateParts,
  wrapTextLinesByWidth,
} from './libroObrasData';

export type LibroObrasRangeContentMode = 'saved' | 'template' | 'blank';

const BORDER_DARK = '111827';
const BORDER_RULE = '6B7280';
const HANDWRITTEN_INK_HEX = '1E2430';
const HANDWRITTEN_INK_CSS = '#1e2430';
const HANDWRITTEN_FONT_FAMILY = '"Kalam", "Caveat", cursive';

const PDF_HEADER_FILL_RGB: [number, number, number] = [255, 255, 255];
const PDF_BORDER_DARK_RGB: [number, number, number] = [17, 24, 39];
const PDF_RULE_GRAY_RGB: [number, number, number] = [107, 114, 128];

let handwrittenFontsReadyPromise: Promise<void> | null = null;
function ensureHandwrittenFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return Promise.resolve();
  }
  if (!handwrittenFontsReadyPromise) {
    handwrittenFontsReadyPromise = Promise.all([
      document.fonts.load('400 24px "Kalam"').catch(() => []),
      document.fonts.load('500 24px "Caveat"').catch(() => []),
    ])
      .then(() => undefined)
      .catch(() => undefined);
  }
  return handwrittenFontsReadyPromise;
}

/**
 * Draws a single line of handwritten ballpoint ink text onto a jsPDF page using
 * an offscreen transparent canvas at ~305 DPI so the real Kalam cursive font
 * sits crisply over the dual watermarks without any background box.
 */
function drawHandwrittenLineIntoPdf(
  doc: jsPDF,
  text: string,
  xMm: number,
  baselineYMm: number,
  fontSizePt: number,
  options?: {
    align?: 'left' | 'center' | 'right';
    maxWidthMm?: number;
    tiltDeg?: number;
  }
): boolean {
  const clean = text.trimEnd();
  if (!clean || typeof document === 'undefined') return false;
  const pxPerMm = 12;
  const mmPerPt = 0.352778;
  const fontPx = Math.max(10, fontSizePt * mmPerPt * pxPerMm * 1.24);
  const padX = Math.ceil(fontPx * 0.3);
  const padY = Math.ceil(fontPx * 0.16);
  const ascentPx = Math.ceil(fontPx * 1.08) + padY;
  const descentPx = Math.ceil(fontPx * 0.45) + padY;
  const canvasH = ascentPx + descentPx;

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  if (!measureCtx) return false;
  measureCtx.font = `400 ${fontPx}px ${HANDWRITTEN_FONT_FAMILY}`;
  const rawTextW = Math.ceil(measureCtx.measureText(clean).width);
  if (rawTextW <= 0) return false;

  const maxWPx = options?.maxWidthMm ? options.maxWidthMm * pxPerMm : Infinity;
  const scaleX = rawTextW > maxWPx ? Math.max(0.55, maxWPx / rawTextW) : 1;
  const canvasW = Math.ceil(rawTextW * scaleX) + padX * 2;

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.font = `400 ${fontPx}px ${HANDWRITTEN_FONT_FAMILY}`;
  ctx.fillStyle = HANDWRITTEN_INK_CSS;
  ctx.textBaseline = 'alphabetic';
  const tiltRad = ((options?.tiltDeg ?? 0) * Math.PI) / 180;
  ctx.translate(padX, ascentPx);
  if (tiltRad !== 0) ctx.rotate(tiltRad);
  if (scaleX < 1) ctx.scale(scaleX, 1);
  ctx.fillText(clean, 0, 0);
  ctx.restore();

  const wMm = canvasW / pxPerMm;
  const hMm = canvasH / pxPerMm;
  const ascentMm = ascentPx / pxPerMm;
  const padXMm = padX / pxPerMm;
  const align = options?.align ?? 'left';
  const drawX =
    align === 'center'
      ? xMm - wMm / 2
      : align === 'right'
        ? xMm - wMm + padXMm
        : xMm - padXMm;
  const drawY = baselineYMm - ascentMm;

  const dataUrl = canvas.toDataURL('image/png');
  doc.addImage(dataUrl, 'PNG', drawX, drawY, wMm, hMm);
  return true;
}

/** Wraps arbitrary text into lines matching a target width in jsPDF. */
function wrapTextForPdf(
  doc: jsPDF,
  text: string,
  maxWidthMm: number,
  maxLines: number
): string[] {
  const clean = (text || '').replace(/\r\n/g, '\n').trimEnd();
  if (!clean) return [];
  const rawParagraphs = clean.split('\n');
  const result: string[] = [];
  for (const para of rawParagraphs) {
    if (!para.trim()) {
      result.push('');
      continue;
    }
    const splitLines = doc.splitTextToSize(para, maxWidthMm) as string[];
    for (const line of splitLines) {
      result.push(line);
      if (result.length >= maxLines) return result;
    }
  }
  return result.slice(0, maxLines);
}

/**
 * Generates an exact 1-page Letter Landscape PDF replica of
 * "XVI. CONTROL DIARIO DE OBRA" (Libro de Obras), including the vertical folio number,
 * exact gray-shaded headers, 16 ruled body rows, split right-hand control panel,
 * Resumen de Actividades por Partida, 3 signature boxes, top/bottom Fecha boxes,
 * and dual CIV + Fundación Juan José Aguerrevere watermarks behind the entire table.
 */
async function renderLibroObrasPageIntoDoc(
  doc: jsPDF,
  record: LibroObrasRecord,
  watermarksConfig?: LibroObrasWatermarksConfig,
  watermarkCache?: Map<number, string>,
  cellLayout?: LibroObrasCellLayoutConfig
): Promise<void> {

  // Letter Landscape = 279.4mm x 215.9mm
  const pageW = 279.4;
  const pageH = 215.9;

  const metrics = computeLibroObrasCellLayoutMetrics(cellLayout);

  // Left margin accommodates vertical rotated folio number ("32")
  const tableX = 16.5;
  const tableW = pageW - tableX - 10.5; // 252.4mm
  const titleY = 12.2;
  const tableY = 16.8;

  // Dynamic column widths from user layout (default 28.5% / 37.5% / 34.0%)
  const col1W = tableW * metrics.col1Ratio;
  const col2W = tableW * metrics.col2Ratio;
  const col3W = tableW * metrics.col3Ratio;
  const col3HalfW = col3W / 2;

  const col1X = tableX;
  const col2X = col1X + col1W;
  const col3X = col2X + col2W;
  const col3MidX = col3X + col3HalfW;

  // Vertical layout inside the main table driven by user cell heights (scaled safely if taller than 1 page)
  const rawTotalH = metrics.totalTableHeightMm;
  const vScale = rawTotalH > 195 ? 195 / rawTotalH : 1;
  const headerH = metrics.layout.headerHeightMm * vScale;
  const rowH = metrics.layout.bodyRowHeightMm * vScale;
  const bodyEndY = tableY + headerH + LIBRO_OBRAS_TOTAL_BODY_ROWS * rowH;
  const resumenHeaderH = metrics.layout.resumenHeaderHeightMm * vScale;
  const resumenBodyH = metrics.layout.resumenBodyHeightMm * vScale;
  const resumenEndY = resumenHeaderH + resumenBodyH;
  const sigTopY = bodyEndY + resumenEndY;
  const sigTotalH = metrics.layout.signatureHeightMm * vScale;
  const tableH = sigTopY + sigTotalH - tableY;
  const tableBottomY = tableY + tableH;

  // White paper base
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Keep all header/subheader boxes completely white (no fill color) to match the printed sheet
  doc.setFillColor(...PDF_HEADER_FILL_RGB);

  // ------------------------------------------------------------------
  // 2. DUAL INSTITUTIONAL WATERMARKS (CIV + Fundación Juan José Aguerrevere)
  // ------------------------------------------------------------------
  if (record.mostrarMarcasDeAgua) {
    try {
      const opacityKey = Math.round((record.opacidadMarcaAgua || 0.25) * 1000);
      let wmDataUrl = watermarkCache?.get(opacityKey);
      if (!wmDataUrl) {
        const wm = await rasterizeLibroObrasWatermarkToPng(
          record.opacidadMarcaAgua || 0.25,
          2200,
          1496,
          watermarksConfig
        );
        wmDataUrl = wm.dataUrl;
        watermarkCache?.set(opacityKey, wmDataUrl);
      }
      doc.addImage(
        wmDataUrl,
        'PNG',
        tableX + 1,
        tableY + headerH * 0.35,
        tableW - 2,
        tableH - sigTotalH + 2
      );
    } catch {
      // Proceed gracefully if canvas rasterization fails in restricted environments
    }
  }

  // ------------------------------------------------------------------
  // 3. OUTER HEADER ROW (Title + Top Fecha Box) & LEFT VERTICAL FOLIO
  // ------------------------------------------------------------------
  doc.setTextColor(17, 24, 39);
  doc.setFont('times', 'bold');
  doc.setFontSize(13.5);
  doc.text('XVI. CONTROL DIARIO DE OBRA', tableX, titleY);

  // Top Fecha box with solid hard offset drop-shadow (matches printed Libro de Obras photo)
  const fechaBoxW = 46;
  const fechaBoxH = 7.4;
  const fechaBoxX = tableX + tableW - fechaBoxW - 1.4;
  const fechaBoxY = titleY - 5.6;
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.text('Fecha:', fechaBoxX - 3, titleY - 0.3, { align: 'right' });

  // Solid dark offset shadow peeking right and bottom
  doc.setFillColor(30, 41, 59);
  doc.rect(fechaBoxX + 1.4, fechaBoxY + 1.35, fechaBoxW, fechaBoxH, 'F');
  // Crisp white bordered foreground box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...PDF_BORDER_DARK_RGB);
  doc.setLineWidth(0.55);
  doc.rect(fechaBoxX, fechaBoxY, fechaBoxW, fechaBoxH, 'FD');
  const isHandwritten = record.estiloManuscrito ?? loadLibroObrasManuscritoDefault();
  const hasAnyFilledText = Boolean(
    record.fechaObra.trim() ||
      record.movimientoPersonal.trim() ||
      record.personalInspeccion.trim() ||
      record.maquinariaEquipo.trim() ||
      record.descripcionLabor.trim() ||
      record.observaciones.trim() ||
      record.estadoTiempo.trim() ||
      record.horasTrabajadas.trim() ||
      record.controlCalidad.trim() ||
      record.revisadoPor.trim() ||
      record.resumenPartida.trim() ||
      record.contratistaNombre.trim() ||
      record.inspectorNombre.trim() ||
      record.residenteNombre.trim()
  );
  if (isHandwritten && hasAnyFilledText) {
    await ensureHandwrittenFontsReady();
  }

  const topDateStr = formatLibroDateBox(record.fechaObra);
  const topDateParts = splitIsoDateParts(record.fechaObra);
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  if (topDateStr && topDateParts) {
    // Always keep the printed "/" slashes crisp in Times New Roman
    doc.setTextColor(107, 114, 128);
    doc.text('/', fechaBoxX + fechaBoxW * 0.31, fechaBoxY + 5.0, { align: 'center' });
    doc.text('/', fechaBoxX + fechaBoxW * 0.61, fechaBoxY + 5.0, { align: 'center' });
    doc.setTextColor(17, 24, 39);
    if (isHandwritten) {
      drawHandwrittenLineIntoPdf(doc, topDateParts.day, fechaBoxX + fechaBoxW * 0.16, fechaBoxY + 5.3, 10.6, { align: 'center' });
      drawHandwrittenLineIntoPdf(doc, topDateParts.month, fechaBoxX + fechaBoxW * 0.46, fechaBoxY + 5.3, 10.6, { align: 'center' });
      drawHandwrittenLineIntoPdf(doc, topDateParts.year, fechaBoxX + fechaBoxW * 0.8, fechaBoxY + 5.3, 10.2, { align: 'center' });
    } else {
      doc.text(topDateParts.day, fechaBoxX + fechaBoxW * 0.16, fechaBoxY + 5.1, { align: 'center' });
      doc.text(topDateParts.month, fechaBoxX + fechaBoxW * 0.46, fechaBoxY + 5.1, { align: 'center' });
      doc.text(topDateParts.year, fechaBoxX + fechaBoxW * 0.8, fechaBoxY + 5.1, { align: 'center' });
    }
  } else if (topDateStr) {
    if (isHandwritten) {
      drawHandwrittenLineIntoPdf(doc, topDateStr, fechaBoxX + fechaBoxW / 2, fechaBoxY + 5.3, 10.5, { align: 'center', maxWidthMm: fechaBoxW - 3 });
    } else {
      doc.text(topDateStr, fechaBoxX + fechaBoxW / 2, fechaBoxY + 5.1, { align: 'center' });
    }
  } else {
    doc.setTextColor(107, 114, 128);
    doc.text('/', fechaBoxX + fechaBoxW * 0.31, fechaBoxY + 5.0, { align: 'center' });
    doc.text('/', fechaBoxX + fechaBoxW * 0.61, fechaBoxY + 5.0, { align: 'center' });
    doc.setTextColor(17, 24, 39);
  }

  // Left vertical rotated folio number (rotated 90° clockwise like the photo: angle -90 in jsPDF)
  const folioText = (record.folioNumero || '').trim();
  if (folioText) {
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text(folioText, 8.8, tableY + tableH * 0.56, {
      angle: -90,
      align: 'center',
    });
  }

  // ------------------------------------------------------------------
  // 4. GRID BORDERS & RULED LINES
  // ------------------------------------------------------------------
  // Thin horizontal ruled lines across all 16 body rows
  doc.setDrawColor(...PDF_RULE_GRAY_RGB);
  doc.setLineWidth(0.24);
  for (let i = 1; i < LIBRO_OBRAS_TOTAL_BODY_ROWS; i += 1) {
    const y = tableY + headerH + i * rowH;
    // Skip horizontal line inside Col 1 at i = 10 (inside 2-row merged "Movimiento de Maquinaria y Equipo")
    if (i === 10) {
      doc.line(col2X, y, tableX + tableW, y);
    } else {
      doc.line(tableX, y, tableX + tableW, y);
    }
  }

  // Extra faint horizontal rule lines inside Col 3 alongside Resumen de Actividades por Partida
  const rightExtraRowY = bodyEndY + (resumenEndY * 0.5);
  doc.line(col3X, rightExtraRowY, tableX + tableW, rightExtraRowY);

  // Stronger structural horizontal borders
  doc.setDrawColor(...PDF_BORDER_DARK_RGB);
  doc.setLineWidth(0.45);
  // Under header row
  doc.line(tableX, tableY + headerH, tableX + tableW, tableY + headerH);
  // Above and below Personal de Inspección (row index 4)
  doc.line(col1X, tableY + headerH + 4 * rowH, col1X + col1W, tableY + headerH + 4 * rowH);
  doc.line(col1X, tableY + headerH + 5 * rowH, col1X + col1W, tableY + headerH + 5 * rowH);
  // Above and below Movimiento de Maquinaria y Equipo (rows 9..10)
  doc.line(col1X, tableY + headerH + 9 * rowH, col1X + col1W, tableY + headerH + 9 * rowH);
  doc.line(col1X, tableY + headerH + 11 * rowH, col1X + col1W, tableY + headerH + 11 * rowH);
  // Above Estado del Tiempo / Horas / Control de Calidad / Revisado Por
  doc.line(col3X, tableY + headerH + 9 * rowH, tableX + tableW, tableY + headerH + 9 * rowH);
  doc.line(col3X, tableY + headerH + 10 * rowH, tableX + tableW, tableY + headerH + 10 * rowH);
  doc.line(col3X, tableY + headerH + 11 * rowH, tableX + tableW, tableY + headerH + 11 * rowH);
  doc.line(col3X, tableY + headerH + 12 * rowH, tableX + tableW, tableY + headerH + 12 * rowH);

  // Resumen de Actividades por Partida top & bottom of header (Col 1 + Col 2)
  doc.setLineWidth(0.55);
  doc.line(col1X, bodyEndY, col3X, bodyEndY);
  doc.setLineWidth(0.35);
  doc.line(col1X, bodyEndY + resumenHeaderH, col3X, bodyEndY + resumenHeaderH);
  // Horizontal divider splitting the Resumen de Actividades por Partida body cell into two equal halves
  doc.setDrawColor(...PDF_RULE_GRAY_RGB);
  doc.setLineWidth(0.24);
  doc.line(col1X, bodyEndY + resumenHeaderH + resumenBodyH / 2, col3X, bodyEndY + resumenHeaderH + resumenBodyH / 2);
  doc.setDrawColor(...PDF_BORDER_DARK_RGB);

  // Above signature boxes (full width across all 3 columns)
  doc.setLineWidth(0.55);
  doc.line(tableX, sigTopY, tableX + tableW, sigTopY);

  // Divider between Inspector & Residente signature rows (Col 3 only)
  const sigMidY = sigTopY + sigTotalH / 2;
  doc.setLineWidth(0.3);
  doc.line(col3X, sigMidY, tableX + tableW, sigMidY);

  // Vertical structural dividers
  doc.setLineWidth(0.55);
  // Between Col 1 and Col 2 (stops at bodyEndY above Resumen de Actividades por Partida)
  doc.line(col2X, tableY, col2X, bodyEndY);
  // Between Col 2 and Col 3 (runs ALL the way down to bottom outer border)
  doc.line(col3X, tableY, col3X, tableBottomY);

  // Internal vertical split in Col 3 (from row 10 "Estado del Tiempo" down to sigTopY)
  doc.setLineWidth(0.35);
  doc.line(col3MidX, tableY + headerH + 9 * rowH, col3MidX, sigTopY);

  // Outer thick border around the entire table
  doc.setDrawColor(...PDF_BORDER_DARK_RGB);
  doc.setLineWidth(0.7);
  doc.rect(tableX, tableY, tableW, tableH, 'S');

  // ------------------------------------------------------------------
  // 5. STATIC PRINTED LABELS (EXACT SERIF TYPOGRAPHY)
  // ------------------------------------------------------------------
  doc.setTextColor(17, 24, 39);
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text('Movimiento de Personal', col1X + col1W / 2, tableY + 6.9, { align: 'center' });
  doc.text('Descripción de la Labor Diaria', col2X + col2W / 2, tableY + 6.9, { align: 'center' });
  doc.text('Observaciones', col3X + col3W / 2, tableY + 6.9, { align: 'center' });

  doc.setFontSize(8.5);
  doc.text(
    'Personal de Inspección',
    col1X + col1W / 2,
    tableY + headerH + 4 * rowH + 4.9,
    { align: 'center' }
  );

  doc.text(
    'Movimiento de',
    col1X + col1W / 2,
    tableY + headerH + 9 * rowH + 6.3,
    { align: 'center' }
  );
  doc.text(
    'Maquinaria y Equipo',
    col1X + col1W / 2,
    tableY + headerH + 9 * rowH + 10.6,
    { align: 'center' }
  );

  // Col 3 mid labels
  doc.text('Estado del Tiempo:', col3X + 3.0, tableY + headerH + 9 * rowH + 4.9);
  doc.text('Horas Trabajadas:', col3X + 3.0, tableY + headerH + 10 * rowH + 4.9);
  doc.text(
    'Control de Calidad',
    col3X + col3HalfW / 2,
    tableY + headerH + 11 * rowH + 4.9,
    { align: 'center' }
  );
  doc.text(
    'Revisado Por:',
    col3MidX + col3HalfW / 2,
    tableY + headerH + 11 * rowH + 4.9,
    { align: 'center' }
  );

  // Resumen header
  doc.setFontSize(8.8);
  doc.text(
    'Resumen de Actividades por Partida',
    col1X + (col1W + col2W) / 2,
    bodyEndY + 4.3,
    { align: 'center' }
  );

  // Signature box labels (exact wording & capitalization from the photo)
  doc.setFontSize(7.8);
  doc.text('Firma del Contratista C.I. Nº', col1X + 3.0, sigTopY + 4.3);
  doc.text(
    'Firma del Profesional Inspector C.I.V. N°',
    col3X + col3W / 2,
    sigTopY + 4.1,
    { align: 'center' }
  );
  doc.text(
    'Firma del Profesional Residente C.I.V. N°',
    col3X + col3W / 2,
    sigMidY + 4.0,
    { align: 'center' }
  );

  // ------------------------------------------------------------------
  // 6. USER-FILLED CONTENT (handwritten ballpoint ink when enabled, or Times New Roman)
  // ------------------------------------------------------------------
  doc.setFont('times', 'normal');
  doc.setFontSize(9.0);
  doc.setTextColor(isHandwritten ? 27 : 15, isHandwritten ? 38 : 23, isHandwritten ? 59 : 42);

  const folioSeed = parseInt((record.folioNumero || '32').replace(/\D/g, ''), 10) || 32;
  let hwLineCounter = 0;
  const nextTilt = () => {
    hwLineCounter += 1;
    const hash = Math.sin(folioSeed * 12.9898 + hwLineCounter * 78.233) * 43758.5453;
    const frac = hash - Math.floor(hash);
    return (frac - 0.5) * 0.65; // subtle ±0.32° organic pen tilt
  };

  const drawContentText = (
    text: string,
    x: number,
    baselineY: number,
    fontSize: number,
    opts?: { align?: 'left' | 'center' | 'right'; maxWidthMm?: number }
  ) => {
    if (!text) return;
    if (isHandwritten) {
      drawHandwrittenLineIntoPdf(doc, text, x, baselineY + 0.15, fontSize, {
        ...opts,
        tiltDeg: nextTilt(),
      });
    } else {
      doc.setFontSize(fontSize);
      doc.text(text, x, baselineY, {
        align: opts?.align ?? 'left',
        maxWidth: opts?.maxWidthMm,
      });
    }
  };

  const drawRuledLines = (
    text: string,
    x: number,
    startRowIdx: number,
    maxWidthMm: number,
    maxRows: number,
    fontSize = 8.9
  ) => {
    doc.setFontSize(fontSize);
    const lines = wrapTextForPdf(doc, text, maxWidthMm - 3.6, maxRows);
    lines.forEach((line, idx) => {
      if (!line) return;
      const baselineY = isHandwritten
        ? tableY + headerH + (startRowIdx + idx + 1) * rowH - 1.35
        : tableY + headerH + (startRowIdx + idx) * rowH + 5.1;
      drawContentText(line, x + 1.9, baselineY, fontSize, { maxWidthMm: maxWidthMm - 3.2 });
    });
  };

  // Col 1
  drawRuledLines(record.movimientoPersonal, col1X, 0, col1W, 4, 8.3);
  drawRuledLines(record.personalInspeccion, col1X, 5, col1W, 4, 8.4);
  drawRuledLines(record.maquinariaEquipo, col1X, 11, col1W, 5, 8.2);

  // Col 2 (Descripción de la Labor Diaria — never truncate/abbreviate full text)
  {
    const col2TopY = tableY + headerH;
    const col2AvailH = LIBRO_OBRAS_TOTAL_BODY_ROWS * rowH;
    const baseMaxW = col2W - 3.6;
    let laborFont = 8.6;
    doc.setFontSize(laborFont);
    let laborWrapped = wrapTextForPdf(doc, record.descripcionLabor, baseMaxW, 999);
    if (laborWrapped.length > LIBRO_OBRAS_TOTAL_BODY_ROWS) {
      // Dynamically step down font size so 100% of the complete text fits cleanly inside Col 2
      const candidates = [8.0, 7.4, 6.9, 6.4, 5.9, 5.4, 5.0, 4.6, 4.2];
      for (const fs of candidates) {
        doc.setFontSize(fs);
        const testLines = wrapTextForPdf(doc, record.descripcionLabor, baseMaxW, 999);
        const neededH = testLines.length * (fs * 0.42 + 0.55);
        laborFont = fs;
        laborWrapped = testLines;
        if (neededH <= col2AvailH - 2.0) break;
      }
      const lineStepMm = Math.min(rowH, (col2AvailH - 2.4) / Math.max(1, laborWrapped.length));
      doc.setFontSize(laborFont);
      laborWrapped.forEach((line, idx) => {
        if (!line) return;
        const baselineY = col2TopY + 1.4 + laborFont * 0.35 + idx * lineStepMm;
        drawContentText(line, col2X + 1.9, baselineY, laborFont, { maxWidthMm: baseMaxW });
      });
    } else {
      drawRuledLines(record.descripcionLabor, col2X, 0, col2W, LIBRO_OBRAS_TOTAL_BODY_ROWS, laborFont);
    }
  }

  // Col 3 top (Observaciones)
  drawRuledLines(record.observaciones, col3X, 0, col3W, 9, 8.6);

  // Col 3 Estado del Tiempo / Horas Trabajadas (centered nicely)
  if (record.estadoTiempo.trim()) {
    drawContentText(
      record.estadoTiempo.trim(),
      col3MidX + col3HalfW / 2,
      tableY + headerH + 9 * rowH + 5.0,
      9.2,
      { align: 'center', maxWidthMm: col3HalfW - 3 }
    );
  }
  if (record.horasTrabajadas.trim()) {
    drawContentText(
      record.horasTrabajadas.trim(),
      col3MidX + col3HalfW / 2,
      tableY + headerH + 10 * rowH + 5.0,
      9.2,
      { align: 'center', maxWidthMm: col3HalfW - 3 }
    );
  }

  // Col 3 Control de Calidad / Revisado Por (rows 12..15 + 2 extra lines alongside Resumen)
  drawRuledLines(record.controlCalidad, col3X, 12, col3HalfW, 4, 8.4);
  drawRuledLines(record.revisadoPor, col3MidX, 12, col3HalfW, 4, 8.4);

  // Resumen de Actividades por Partida body (split across top and bottom halves)
  if (record.resumenPartida.trim()) {
    const rawCount = record.resumenPartida.split(/\r?\n/).filter((l) => l.trim()).length;
    const summaryFontSize = rawCount > 4 ? 7.6 : isHandwritten ? 10.2 : 8.8;
    doc.setFontSize(summaryFontSize);
    const summaryLines = wrapTextForPdf(
      doc,
      record.resumenPartida,
      col1W + col2W - 5,
      4
    );
    const splitIdx = summaryLines.length > 1 ? Math.ceil(summaryLines.length / 2) : summaryLines.length;
    const topHalfLines = summaryLines.slice(0, splitIdx);
    const botHalfLines = summaryLines.slice(splitIdx);
    const halfH = resumenBodyH / 2;
    const topStartY = bodyEndY + resumenHeaderH;
    const botStartY = topStartY + halfH;
    const lineStepMm = Math.min(3.3, Math.max(2.4, (halfH - 1.2) / Math.max(1, topHalfLines.length)));
    topHalfLines.forEach((line, idx) => {
      const yPos = topHalfLines.length === 1
        ? topStartY + halfH * 0.65
        : topStartY + 2.6 + idx * lineStepMm;
      drawContentText(line, col1X + 2.5, yPos, summaryFontSize, { maxWidthMm: col1W + col2W - 5 });
    });
    const botStepMm = Math.min(3.3, Math.max(2.4, (halfH - 1.2) / Math.max(1, botHalfLines.length)));
    botHalfLines.forEach((line, idx) => {
      const yPos = botHalfLines.length === 1
        ? botStartY + halfH * 0.65
        : botStartY + 2.6 + idx * botStepMm;
      drawContentText(line, col1X + 2.5, yPos, summaryFontSize, { maxWidthMm: col1W + col2W - 5 });
    });
  }

  // Signature images + text metadata
  if (record.contratistaFirmaDataUrl) {
    const img = await imageDataUrlToPngBytes(record.contratistaFirmaDataUrl, 480, 140);
    if (img) {
      const targetH = 14.5;
      const targetW = Math.min(58, (img.width / img.height) * targetH);
      doc.addImage(
        record.contratistaFirmaDataUrl,
        'PNG',
        col1X + 12,
        sigTopY + 6.5,
        targetW,
        targetH
      );
    }
  }
  const contratistaMeta = [
    record.contratistaNombre.trim(),
    record.contratistaCi.trim() ? `C.I. ${record.contratistaCi.trim()}` : '',
  ]
    .filter(Boolean)
    .join('  —  ');
  if (contratistaMeta) {
    drawContentText(contratistaMeta, col1X + 3.0, tableBottomY - 3.0, 8.4, {
      maxWidthMm: col1W + col2W - 6,
    });
  }

  if (record.inspectorFirmaDataUrl) {
    const img = await imageDataUrlToPngBytes(record.inspectorFirmaDataUrl, 420, 100);
    if (img) {
      const targetH = 7.4;
      const targetW = Math.min(44, (img.width / img.height) * targetH);
      doc.addImage(
        record.inspectorFirmaDataUrl,
        'PNG',
        col3X + (col3W - targetW) / 2,
        sigTopY + 4.6,
        targetW,
        targetH
      );
    }
  }
  const inspectorMeta = [
    record.inspectorNombre.trim(),
    record.inspectorCiv.trim() ? `C.I.V. ${record.inspectorCiv.trim()}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (inspectorMeta) {
    drawContentText(inspectorMeta, col3X + col3W / 2, sigMidY - 1.4, 7.6, {
      align: 'center',
      maxWidthMm: col3W - 4,
    });
  }

  if (record.residenteFirmaDataUrl) {
    const img = await imageDataUrlToPngBytes(record.residenteFirmaDataUrl, 420, 100);
    if (img) {
      const targetH = 7.4;
      const targetW = Math.min(44, (img.width / img.height) * targetH);
      doc.addImage(
        record.residenteFirmaDataUrl,
        'PNG',
        col3X + (col3W - targetW) / 2,
        sigMidY + 4.6,
        targetW,
        targetH
      );
    }
  }
  const residenteMeta = [
    record.residenteNombre.trim(),
    record.residenteCiv.trim() ? `C.I.V. ${record.residenteCiv.trim()}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (residenteMeta) {
    drawContentText(residenteMeta, col3X + col3W / 2, tableBottomY - 1.4, 7.6, {
      align: 'center',
      maxWidthMm: col3W - 4,
    });
  }
}

export async function buildLibroObrasPdfBlob(
  record: LibroObrasRecord,
  watermarksConfig?: LibroObrasWatermarksConfig,
  cellLayout?: LibroObrasCellLayoutConfig
): Promise<Blob> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
    compress: true,
  });
  await renderLibroObrasPageIntoDoc(doc, record, watermarksConfig, undefined, cellLayout);
  return doc.output('blob');
}

function resolveRangePageRecord(
  records: LibroObrasRecord[],
  pageNum: number,
  contentMode: LibroObrasRangeContentMode,
  wmDefaults?: { mostrarMarcasDeAgua?: boolean; opacidadMarcaAgua?: number },
  overrideDate?: string
): LibroObrasRecord {
  const folioStr = String(pageNum);
  const blankBase = createBlankLibroObrasRecord(folioStr, wmDefaults);
  if (contentMode === 'blank') {
    return {
      ...blankBase,
      fechaObra: '',
      fechaFirma: '',
      estiloManuscrito: false,
    };
  }

  const matched = records.find(
    (r) => (r.folioNumero || '').trim() === folioStr
  );

  const hasTextContent = (rec?: LibroObrasRecord | null) =>
    Boolean(
      rec &&
        (rec.movimientoPersonal.trim() ||
          rec.personalInspeccion.trim() ||
          rec.maquinariaEquipo.trim() ||
          rec.descripcionLabor.trim() ||
          rec.observaciones.trim() ||
          rec.estadoTiempo.trim() ||
          rec.horasTrabajadas.trim() ||
          rec.resumenPartida.trim())
    );

  if (contentMode === 'saved') {
    if (matched) {
      return {
        ...blankBase,
        ...matched,
        folioNumero: folioStr,
        fechaObra: overrideDate || matched.fechaObra || '',
        mostrarMarcasDeAgua: wmDefaults?.mostrarMarcasDeAgua ?? matched.mostrarMarcasDeAgua,
        opacidadMarcaAgua: wmDefaults?.opacidadMarcaAgua ?? matched.opacidadMarcaAgua,
        estiloManuscrito: matched.estiloManuscrito ?? loadLibroObrasManuscritoDefault(),
      };
    }
    return {
      ...blankBase,
      fechaObra: overrideDate || '',
      fechaFirma: '',
      estiloManuscrito: loadLibroObrasManuscritoDefault(),
    };
  }

  // contentMode === 'template': repeat matched/active page content (or exact Image 29 handwritten template)
  const activeTemplate = records.find((r) => hasTextContent(r));
  const fallbackPhoto = createPage68PhotoSampleFields();
  const baseContent: Partial<LibroObrasRecord> = activeTemplate
    ? {
        tanqueRef: activeTemplate.tanqueRef,
        movimientoPersonal: activeTemplate.movimientoPersonal,
        personalInspeccion: activeTemplate.personalInspeccion,
        maquinariaEquipo: activeTemplate.maquinariaEquipo,
        descripcionLabor: activeTemplate.descripcionLabor,
        observaciones: activeTemplate.observaciones,
        estadoTiempo: activeTemplate.estadoTiempo,
        horasTrabajadas: activeTemplate.horasTrabajadas,
        controlCalidad: activeTemplate.controlCalidad,
        revisadoPor: activeTemplate.revisadoPor,
        resumenPartida: activeTemplate.resumenPartida,
        contratistaNombre: activeTemplate.contratistaNombre,
        contratistaCi: activeTemplate.contratistaCi,
        inspectorNombre: activeTemplate.inspectorNombre,
        inspectorCiv: activeTemplate.inspectorCiv,
        residenteNombre: activeTemplate.residenteNombre,
        residenteCiv: activeTemplate.residenteCiv,
        fechaObra: activeTemplate.fechaObra || '',
      }
    : {
        ...fallbackPhoto,
        // Keep date box ready with crisp "/" slashes across batch pages 32–44 unless explicitly set
        fechaObra: '',
      };

  return {
    ...blankBase,
    ...baseContent,
    folioNumero: folioStr,
    fechaObra: overrideDate !== undefined ? overrideDate : baseContent.fechaObra || '',
    fechaFirma: '',
    mostrarMarcasDeAgua: wmDefaults?.mostrarMarcasDeAgua ?? blankBase.mostrarMarcasDeAgua,
    opacidadMarcaAgua: wmDefaults?.opacidadMarcaAgua ?? blankBase.opacidadMarcaAgua,
    estiloManuscrito: true,
  };
}

/**
 * Generates a single multi-page Letter Landscape PDF numbered sequentially
 * from `fromPage` through `toPage` (inclusive, e.g. 32 to 44).
 * Supports handwritten saved pages (`'saved'`), repeating the handwritten
 * template matching Image 29 (`'template'`), or blank sheets (`'blank'`),
 * with optional correlative dates starting from `dateRange.startDate`.
 */
export async function buildLibroObrasRangePdfBlob(
  records: LibroObrasRecord[],
  fromPage: number,
  toPage: number,
  watermarksConfig?: LibroObrasWatermarksConfig,
  wmDefaults?: { mostrarMarcasDeAgua?: boolean; opacidadMarcaAgua?: number },
  cellLayout?: LibroObrasCellLayoutConfig,
  contentMode: LibroObrasRangeContentMode = 'template',
  dateRange?: { startDate?: string; skipWeekends?: boolean }
): Promise<Blob> {
  const start = Math.max(1, Math.min(Math.round(fromPage), Math.round(toPage)));
  const end = Math.max(start, Math.min(start + 100, Math.round(Math.max(fromPage, toPage))));
  const totalPages = end - start + 1;
  const correlativeDates =
    contentMode !== 'blank' && dateRange?.startDate
      ? buildCorrelativeDateSequence(
          dateRange.startDate,
          totalPages,
          dateRange.skipWeekends ?? true
        )
      : [];

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
    compress: true,
  });

  const watermarkCache = new Map<number, string>();
  for (let pageNum = start; pageNum <= end; pageNum += 1) {
    if (pageNum > start) {
      doc.addPage('letter', 'landscape');
    }
    const pageIdx = pageNum - start;
    const overrideDate = correlativeDates[pageIdx];
    const pageRecord = resolveRangePageRecord(
      records,
      pageNum,
      contentMode,
      wmDefaults,
      overrideDate
    );
    await renderLibroObrasPageIntoDoc(doc, pageRecord, watermarksConfig, watermarkCache, cellLayout);
  }

  return doc.output('blob');
}

/**
 * Builds one editable Letter Landscape Word section for
 * "XVI. CONTROL DIARIO DE OBRA" (Libro de Obras), embedding the equalized dual
 * CIV + Fundación Juan José Aguerrevere watermarks behind the table and the
 * vertical rotated folio number on the far left margin.
 */
async function buildLibroObrasDocxSection(
  record: LibroObrasRecord,
  watermarksConfig?: LibroObrasWatermarksConfig,
  watermarkCache?: Map<number, Uint8Array>,
  isSubsequentSection = false,
  cellLayout?: LibroObrasCellLayoutConfig
): Promise<ISectionOptions> {
  // Letter Landscape in twips (11in x 8.5in = 15840 x 12240 twips)
  const marginLeft = 720; // 0.5 in
  const marginRight = 540; // 0.375 in
  const marginTop = 440;
  const marginBottom = 380;
  const contentWidthTwips = 15840 - marginLeft - marginRight; // 14580 twips

  const metrics = computeLibroObrasCellLayoutMetrics(cellLayout);

  // 4-column underlying grid driven by user cell widths: Col1 | Col2 | Col3a | Col3b
  const w1 = Math.round(contentWidthTwips * metrics.col1Ratio);
  const w2 = Math.round(contentWidthTwips * metrics.col2Ratio);
  const w3Total = contentWidthTwips - w1 - w2;
  const w3a = Math.floor(w3Total / 2);
  const w3b = w3Total - w3a;

  // Map mm heights cleanly into Word twips (keeping default 189.8mm ≈ 10020 twips on 1 Letter Landscape page)
  const baseTwipsPerMm = 52.8;
  const rawTotalTwips = metrics.totalTableHeightMm * baseTwipsPerMm;
  const twipsPerMm = rawTotalTwips > 10350 ? 10350 / metrics.totalTableHeightMm : baseTwipsPerMm;
  const headerHeightTwips = Math.round(metrics.layout.headerHeightMm * twipsPerMm);
  const bodyRowHeightTwips = Math.round(metrics.layout.bodyRowHeightMm * twipsPerMm);
  const resumenHeaderHeightTwips = Math.round(metrics.layout.resumenHeaderHeightMm * twipsPerMm);
  const resumenBodyHeightTwips = Math.round(metrics.layout.resumenBodyHeightMm * twipsPerMm);
  const sigRowHeightTwips = Math.round((metrics.layout.signatureHeightMm * twipsPerMm) / 2);

  const darkBorder = (size = 8) => ({ style: BorderStyle.SINGLE, size, color: BORDER_DARK });
  const thinRule = { style: BorderStyle.SINGLE, size: 4, color: BORDER_RULE };
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

  // Pre-build optional floating watermark + folio in Word header so it sits behind the whole table
  const headerChildren: Paragraph[] = [];
  if (record.mostrarMarcasDeAgua) {
    try {
      const opacityKey = Math.round((record.opacidadMarcaAgua || 0.25) * 1000);
      let wmBytes = watermarkCache?.get(opacityKey);
      if (!wmBytes) {
        const wm = await rasterizeLibroObrasWatermarkToPng(
          record.opacidadMarcaAgua || 0.25,
          1920,
          1305,
          watermarksConfig
        );
        wmBytes = wm.bytes;
        watermarkCache?.set(opacityKey, wmBytes);
      }
      headerChildren.push(
        new Paragraph({
          spacing: { before: 0, after: 0 },
          children: [
            new ImageRun({
              type: 'png',
              data: wmBytes,
              transformation: {
                width: 960,
                height: 615,
              },
              floating: {
                horizontalPosition: {
                  relative: HorizontalPositionRelativeFrom.MARGIN,
                  offset: 40000,
                },
                verticalPosition: {
                  relative: VerticalPositionRelativeFrom.MARGIN,
                  offset: 560000,
                },
                behindDocument: true,
                allowOverlap: true,
              },
            }),
          ],
        })
      );
    } catch {
      // Ignore if canvas rasterization fails
    }
  }

  // Folio number rendered vertically on the far left margin via compact image canvas for crisp 90° rotation
  const folioText = (record.folioNumero || '').trim();
  if (folioText && typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 60;
      canvas.height = 180;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(30, 90);
        ctx.rotate(Math.PI / 2);
        ctx.font = 'bold 34px "Times New Roman", Times, serif';
        ctx.fillStyle = '#111827';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(folioText, 0, 0);
        ctx.restore();
        const dataUrl = canvas.toDataURL('image/png');
        const imgObj = await imageDataUrlToPngBytes(dataUrl, 60, 180);
        if (imgObj) {
          headerChildren.push(
            new Paragraph({
              spacing: { before: 0, after: 0 },
              children: [
                new ImageRun({
                  type: 'png',
                  data: imgObj.bytes,
                  transformation: { width: 22, height: 66 },
                  floating: {
                    horizontalPosition: {
                      relative: HorizontalPositionRelativeFrom.PAGE,
                      offset: 230000,
                    },
                    verticalPosition: {
                      relative: VerticalPositionRelativeFrom.PAGE,
                      offset: 3600000,
                    },
                    behindDocument: false,
                    allowOverlap: true,
                  },
                }),
              ],
            })
          );
        }
      }
    } catch {
      // Skip rotated folio image if canvas unavailable
    }
  }

  // Signature images helper
  const buildSignatureImageRun = async (dataUrl: string | null, maxH: number) => {
    if (!dataUrl) return null;
    const img = await imageDataUrlToPngBytes(dataUrl, 400, 120);
    if (!img) return null;
    const w = Math.min(180, Math.round((img.width / img.height) * maxH));
    return new ImageRun({
      type: 'png',
      data: img.bytes,
      transformation: { width: w, height: maxH },
    });
  };

  const [contratistaSigRun, inspectorSigRun, residenteSigRun] = await Promise.all([
    buildSignatureImageRun(record.contratistaFirmaDataUrl, 46),
    buildSignatureImageRun(record.inspectorFirmaDataUrl, 28),
    buildSignatureImageRun(record.residenteFirmaDataUrl, 28),
  ]);

  const isHandwritten = record.estiloManuscrito ?? loadLibroObrasManuscritoDefault();

  const serifText = (text: string, opts?: { bold?: boolean; size?: number; color?: string }) =>
    new TextRun({
      text,
      font: 'Times New Roman',
      bold: opts?.bold ?? false,
      size: opts?.size ?? 18, // 9pt
      color: opts?.color ?? BORDER_DARK,
    });

  const makeLineParagraph = (
    text: string,
    opts?: {
      bold?: boolean;
      size?: number;
      align?: (typeof AlignmentType)[keyof typeof AlignmentType];
      spaceBefore?: number;
      spaceAfter?: number;
    }
  ) =>
    new Paragraph({
      alignment: opts?.align ?? AlignmentType.LEFT,
      spacing: { before: opts?.spaceBefore ?? 10, after: opts?.spaceAfter ?? 10, line: 220 },
      children: [serifText(text, { bold: opts?.bold, size: opts?.size ?? 17 })],
    });

  const makeContentParagraph = (
    text: string,
    opts?: {
      size?: number;
      align?: (typeof AlignmentType)[keyof typeof AlignmentType];
      spaceBefore?: number;
      spaceAfter?: number;
    }
  ) =>
    new Paragraph({
      alignment: opts?.align ?? AlignmentType.LEFT,
      spacing: { before: opts?.spaceBefore ?? 10, after: opts?.spaceAfter ?? 10, line: 220 },
      children: [
        new TextRun({
          text,
          font: isHandwritten ? 'Kalam' : 'Times New Roman',
          size: opts?.size ?? (isHandwritten ? 18 : 17),
          color: isHandwritten ? HANDWRITTEN_INK_HEX : BORDER_DARK,
        }),
      ],
    });

  // Top Header Table (Title left, Fecha: [box] right)
  const topDateStr = formatLibroDateBox(record.fechaObra);
  const topDateParts = splitIsoDateParts(record.fechaObra);
  const topHeaderTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [contentWidthTwips - 3600, 900, 2700],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: contentWidthTwips - 3600, type: WidthType.DXA },
            borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
            verticalAlign: VerticalAlign.BOTTOM,
            children: [
              makeLineParagraph('XVI. CONTROL DIARIO DE OBRA', {
                bold: true,
                size: 26,
                spaceBefore: 0,
                spaceAfter: 40,
              }),
            ],
          }),
          new TableCell({
            width: { size: 900, type: WidthType.DXA },
            borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
            verticalAlign: VerticalAlign.CENTER,
            children: [
              makeLineParagraph('Fecha:', {
                bold: true,
                size: 20,
                align: AlignmentType.RIGHT,
                spaceBefore: 0,
                spaceAfter: 40,
              }),
            ],
          }),
          new TableCell({
            width: { size: 2700, type: WidthType.DXA },
            borders: {
              top: darkBorder(8),
              left: darkBorder(8),
              bottom: darkBorder(22),
              right: darkBorder(22),
            },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 40, bottom: 40, left: 80, right: 80 },
            children: [
              topDateStr && topDateParts
                ? new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0, line: 220 },
                    children: [
                      new TextRun({
                        text: topDateParts.day,
                        font: isHandwritten ? 'Kalam' : 'Times New Roman',
                        size: 20,
                        color: isHandwritten ? HANDWRITTEN_INK_HEX : BORDER_DARK,
                      }),
                      new TextRun({ text: '  /  ', font: 'Times New Roman', size: 20, color: '6B7280' }),
                      new TextRun({
                        text: topDateParts.month,
                        font: isHandwritten ? 'Kalam' : 'Times New Roman',
                        size: 20,
                        color: isHandwritten ? HANDWRITTEN_INK_HEX : BORDER_DARK,
                      }),
                      new TextRun({ text: '  /  ', font: 'Times New Roman', size: 20, color: '6B7280' }),
                      new TextRun({
                        text: topDateParts.year,
                        font: isHandwritten ? 'Kalam' : 'Times New Roman',
                        size: 20,
                        color: isHandwritten ? HANDWRITTEN_INK_HEX : BORDER_DARK,
                      }),
                    ],
                  })
                : topDateStr
                  ? makeContentParagraph(topDateStr, {
                      size: 20,
                      align: AlignmentType.CENTER,
                      spaceBefore: 0,
                      spaceAfter: 0,
                    })
                  : new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0, line: 220 },
                      children: [
                        new TextRun({
                          text: '      /      /      ',
                          font: 'Times New Roman',
                          size: 20,
                          color: '9CA3AF',
                        }),
                      ],
                    }),
            ],
          }),
        ],
      }),
    ],
  });

  // Prepare line arrays for each body section (word-wrapped cleanly with NO abbreviation)
  const persLines = wrapTextLinesByWidth(record.movimientoPersonal, 36);
  const inspLines = wrapTextLinesByWidth(record.personalInspeccion, 36);
  const maqLines = wrapTextLinesByWidth(record.maquinariaEquipo, 36);
  const laborWrapStandard = wrapTextLinesByWidth(record.descripcionLabor, 50);
  const laborOverflow = laborWrapStandard.length > LIBRO_OBRAS_TOTAL_BODY_ROWS;
  const laborLines = laborOverflow
    ? wrapTextLinesByWidth(record.descripcionLabor, 62)
    : laborWrapStandard;
  const obsLines = wrapTextLinesByWidth(record.observaciones, 46);
  const ccLines = wrapTextLinesByWidth(record.controlCalidad, 21);
  const revLines = wrapTextLinesByWidth(record.revisadoPor, 21);

  const rows: TableRow[] = [];

  // Header Row inside main table
  rows.push(
    new TableRow({
      height: { value: headerHeightTwips, rule: 'exact' },
      children: [
        new TableCell({
          width: { size: w1, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { top: darkBorder(12), left: darkBorder(12), right: darkBorder(8), bottom: darkBorder(8) },
          children: [makeLineParagraph('Movimiento de Personal', { bold: true, size: 19, align: AlignmentType.CENTER })],
        }),
        new TableCell({
          width: { size: w2, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { top: darkBorder(12), left: darkBorder(8), right: darkBorder(8), bottom: darkBorder(8) },
          children: [
            makeLineParagraph('Descripción de la Labor Diaria', {
              bold: true,
              size: 19,
              align: AlignmentType.CENTER,
            }),
          ],
        }),
        new TableCell({
          columnSpan: 2,
          width: { size: w3Total, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { top: darkBorder(12), left: darkBorder(8), right: darkBorder(12), bottom: darkBorder(8) },
          children: [makeLineParagraph('Observaciones', { bold: true, size: 19, align: AlignmentType.CENTER })],
        }),
      ],
    })
  );

  // Build 16 ruled rows
  for (let i = 0; i < LIBRO_OBRAS_TOTAL_BODY_ROWS; i += 1) {
    const rowCells: TableCell[] = [];

    // COL 1
    if (i < 4) {
      rowCells.push(
        new TableCell({
          width: { size: w1, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 90, right: 60, top: 10, bottom: 10 },
          borders: {
            left: darkBorder(12),
            right: darkBorder(8),
            top: i === 0 ? darkBorder(8) : thinRule,
            bottom: i === 3 ? darkBorder(8) : thinRule,
          },
          children: [makeContentParagraph(persLines[i] || '', { size: isHandwritten ? 18 : 17 })],
        })
      );
    } else if (i === 4) {
      rowCells.push(
        new TableCell({
          width: { size: w1, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { left: darkBorder(12), right: darkBorder(8), top: darkBorder(8), bottom: darkBorder(8) },
          children: [
            makeLineParagraph('Personal de Inspección', {
              bold: true,
              size: 17,
              align: AlignmentType.CENTER,
            }),
          ],
        })
      );
    } else if (i >= 5 && i <= 8) {
      rowCells.push(
        new TableCell({
          width: { size: w1, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 90, right: 60, top: 10, bottom: 10 },
          borders: {
            left: darkBorder(12),
            right: darkBorder(8),
            top: i === 5 ? darkBorder(8) : thinRule,
            bottom: i === 8 ? darkBorder(8) : thinRule,
          },
          children: [makeContentParagraph(inspLines[i - 5] || '', { size: isHandwritten ? 18 : 17 })],
        })
      );
    } else if (i === 9) {
      rowCells.push(
        new TableCell({
          rowSpan: 2,
          width: { size: w1, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { left: darkBorder(12), right: darkBorder(8), top: darkBorder(8), bottom: darkBorder(8) },
          children: [
            makeLineParagraph('Movimiento de', {
              bold: true,
              size: 17,
              align: AlignmentType.CENTER,
              spaceBefore: 10,
              spaceAfter: 0,
            }),
            makeLineParagraph('Maquinaria y Equipo', {
              bold: true,
              size: 17,
              align: AlignmentType.CENTER,
              spaceBefore: 0,
              spaceAfter: 10,
            }),
          ],
        })
      );
    } else if (i >= 11) {
      rowCells.push(
        new TableCell({
          width: { size: w1, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 90, right: 60, top: 10, bottom: 10 },
          borders: {
            left: darkBorder(12),
            right: darkBorder(8),
            top: i === 11 ? darkBorder(8) : thinRule,
            bottom: i === 15 ? darkBorder(10) : thinRule,
          },
          children: [makeContentParagraph(maqLines[i - 11] || '', { size: isHandwritten ? 18 : 17 })],
        })
      );
    }

    // COL 2 (when full text exceeds 16 rows, render in a rowSpan=16 cell so zero lines are dropped)
    if (!laborOverflow) {
      rowCells.push(
        new TableCell({
          width: { size: w2, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 90, right: 60, top: 10, bottom: 10 },
          borders: {
            left: darkBorder(8),
            right: darkBorder(8),
            top: i === 0 ? darkBorder(8) : thinRule,
            bottom: i === 15 ? darkBorder(10) : thinRule,
          },
          children: [makeContentParagraph(laborLines[i] || '', { size: isHandwritten ? 18 : 17 })],
        })
      );
    } else if (i === 0) {
      rowCells.push(
        new TableCell({
          rowSpan: LIBRO_OBRAS_TOTAL_BODY_ROWS,
          width: { size: w2, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: { left: 80, right: 60, top: 30, bottom: 20 },
          borders: {
            left: darkBorder(8),
            right: darkBorder(8),
            top: darkBorder(8),
            bottom: darkBorder(10),
          },
          children: laborLines.map((line) =>
            makeContentParagraph(line, {
              size: laborLines.length > 26 ? 13 : 14,
              spaceBefore: 2,
              spaceAfter: 2,
            })
          ),
        })
      );
    }

    // COL 3
    if (i <= 8) {
      rowCells.push(
        new TableCell({
          columnSpan: 2,
          width: { size: w3Total, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 90, right: 60, top: 10, bottom: 10 },
          borders: {
            left: darkBorder(8),
            right: darkBorder(12),
            top: i === 0 ? darkBorder(8) : thinRule,
            bottom: i === 8 ? darkBorder(8) : thinRule,
          },
          children: [makeContentParagraph(obsLines[i] || '', { size: isHandwritten ? 18 : 17 })],
        })
      );
    } else if (i === 9) {
      rowCells.push(
        new TableCell({
          width: { size: w3a, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 90, right: 40, top: 10, bottom: 10 },
          borders: { left: darkBorder(8), right: darkBorder(6), top: darkBorder(8), bottom: darkBorder(6) },
          children: [makeLineParagraph('Estado del Tiempo:', { bold: true, size: 17 })],
        }),
        new TableCell({
          width: { size: w3b, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 60, right: 60, top: 10, bottom: 10 },
          borders: { left: darkBorder(6), right: darkBorder(12), top: darkBorder(8), bottom: darkBorder(6) },
          children: [
            makeContentParagraph(record.estadoTiempo.trim(), {
              size: isHandwritten ? 19 : 18,
              align: AlignmentType.CENTER,
            }),
          ],
        })
      );
    } else if (i === 10) {
      rowCells.push(
        new TableCell({
          width: { size: w3a, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 90, right: 40, top: 10, bottom: 10 },
          borders: { left: darkBorder(8), right: darkBorder(6), top: darkBorder(6), bottom: darkBorder(6) },
          children: [makeLineParagraph('Horas Trabajadas:', { bold: true, size: 17 })],
        }),
        new TableCell({
          width: { size: w3b, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 60, right: 60, top: 10, bottom: 10 },
          borders: { left: darkBorder(6), right: darkBorder(12), top: darkBorder(6), bottom: darkBorder(6) },
          children: [
            makeContentParagraph(record.horasTrabajadas.trim(), {
              size: isHandwritten ? 19 : 18,
              align: AlignmentType.CENTER,
            }),
          ],
        })
      );
    } else if (i === 11) {
      rowCells.push(
        new TableCell({
          width: { size: w3a, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { left: darkBorder(8), right: darkBorder(6), top: darkBorder(6), bottom: darkBorder(6) },
          children: [
            makeLineParagraph('Control de Calidad', {
              bold: true,
              size: 17,
              align: AlignmentType.CENTER,
            }),
          ],
        }),
        new TableCell({
          width: { size: w3b, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { left: darkBorder(6), right: darkBorder(12), top: darkBorder(6), bottom: darkBorder(6) },
          children: [
            makeLineParagraph('Revisado Por:', {
              bold: true,
              size: 17,
              align: AlignmentType.CENTER,
            }),
          ],
        })
      );
    } else {
      const idx = i - 12;
      rowCells.push(
        new TableCell({
          width: { size: w3a, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 80, right: 60, top: 10, bottom: 10 },
          borders: {
            left: darkBorder(8),
            right: darkBorder(6),
            top: idx === 0 ? darkBorder(6) : thinRule,
            bottom: thinRule,
          },
          children: [makeContentParagraph(ccLines[idx] || '', { size: isHandwritten ? 17 : 16 })],
        }),
        new TableCell({
          width: { size: w3b, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 80, right: 60, top: 10, bottom: 10 },
          borders: {
            left: darkBorder(6),
            right: darkBorder(12),
            top: idx === 0 ? darkBorder(6) : thinRule,
            bottom: thinRule,
          },
          children: [makeContentParagraph(revLines[idx] || '', { size: isHandwritten ? 17 : 16 })],
        })
      );
    }

    rows.push(
      new TableRow({
        height: { value: bodyRowHeightTwips, rule: 'exact' },
        children: rowCells,
      })
    );
  }

  // Row 17: Resumen de Actividades por Partida Header + Col 3 blank split row
  rows.push(
    new TableRow({
      height: { value: resumenHeaderHeightTwips, rule: 'exact' },
      children: [
        new TableCell({
          columnSpan: 2,
          width: { size: w1 + w2, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { left: darkBorder(12), right: darkBorder(8), top: darkBorder(10), bottom: darkBorder(6) },
          children: [
            makeLineParagraph('Resumen de Actividades por Partida', {
              bold: true,
              size: 18,
              align: AlignmentType.CENTER,
            }),
          ],
        }),
        new TableCell({
          width: { size: w3a, type: WidthType.DXA },
          borders: { left: darkBorder(8), right: darkBorder(6), top: thinRule, bottom: thinRule },
          children: [makeLineParagraph('', { size: 16 })],
        }),
        new TableCell({
          width: { size: w3b, type: WidthType.DXA },
          borders: { left: darkBorder(6), right: darkBorder(12), top: thinRule, bottom: thinRule },
          children: [makeLineParagraph('', { size: 16 })],
        }),
      ],
    })
  );

  // Rows 18a & 18b: Resumen body box divided horizontally into two equal rows + Col 3 blank split cells
  const resumenRawCount = (record.resumenPartida || '').split(/\r?\n/).filter((l) => l.trim()).length;
  const resumenWrappedLines = (record.resumenPartida || '').trim()
    ? wrapTextLinesByWidth(record.resumenPartida, resumenRawCount > 4 ? 94 : 86).slice(0, 6)
    : [];
  const resumenSplitIdx =
    resumenWrappedLines.length > 1
      ? Math.ceil(resumenWrappedLines.length / 2)
      : resumenWrappedLines.length;
  const resumenTopLines = resumenWrappedLines.slice(0, resumenSplitIdx);
  const resumenBottomLines = resumenWrappedLines.slice(resumenSplitIdx);
  const resumenHalfHeightTwips = Math.round(resumenBodyHeightTwips / 2);
  rows.push(
    new TableRow({
      height: { value: resumenHalfHeightTwips, rule: 'exact' },
      children: [
        new TableCell({
          columnSpan: 2,
          width: { size: w1 + w2, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 100, right: 80, top: 20, bottom: 15 },
          borders: { left: darkBorder(12), right: darkBorder(8), top: darkBorder(6), bottom: thinRule },
          children:
            resumenTopLines.length > 0
              ? resumenTopLines.map((line) =>
                  makeContentParagraph(line, {
                    size: resumenRawCount > 4 ? 15 : 17,
                    spaceBefore: 2,
                    spaceAfter: 2,
                  })
                )
              : [makeContentParagraph('', { size: 15 })],
        }),
        new TableCell({
          rowSpan: 2,
          width: { size: w3a, type: WidthType.DXA },
          borders: { left: darkBorder(8), right: darkBorder(6), top: thinRule, bottom: darkBorder(10) },
          children: [makeLineParagraph('', { size: 16 })],
        }),
        new TableCell({
          rowSpan: 2,
          width: { size: w3b, type: WidthType.DXA },
          borders: { left: darkBorder(6), right: darkBorder(12), top: thinRule, bottom: darkBorder(10) },
          children: [makeLineParagraph('', { size: 16 })],
        }),
      ],
    }),
    new TableRow({
      height: { value: resumenBodyHeightTwips - resumenHalfHeightTwips, rule: 'exact' },
      children: [
        new TableCell({
          columnSpan: 2,
          width: { size: w1 + w2, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { left: 100, right: 80, top: 20, bottom: 15 },
          borders: { left: darkBorder(12), right: darkBorder(8), top: thinRule, bottom: darkBorder(10) },
          children:
            resumenBottomLines.length > 0
              ? resumenBottomLines.map((line) =>
                  makeContentParagraph(line, {
                    size: resumenRawCount > 4 ? 15 : 17,
                    spaceBefore: 2,
                    spaceAfter: 2,
                  })
                )
              : [makeContentParagraph('', { size: 15 })],
        }),
      ],
    })
  );

  // Bottom Signature Block (Row 19 + Row 20: Contratista rowSpans 2 on left; Inspector & Residente stacked on right)
  const contratistaChildren: Paragraph[] = [
    makeLineParagraph('Firma del Contratista C.I. Nº', {
      bold: true,
      size: 16,
      spaceBefore: 20,
      spaceAfter: 20,
    }),
  ];
  if (contratistaSigRun) {
    contratistaChildren.push(
      new Paragraph({
        spacing: { before: 40, after: 20 },
        children: [contratistaSigRun],
      })
    );
  }
  const contratistaMeta = [
    record.contratistaNombre.trim(),
    record.contratistaCi.trim() ? `C.I. ${record.contratistaCi.trim()}` : '',
  ]
    .filter(Boolean)
    .join('  —  ');
  if (contratistaMeta) {
    contratistaChildren.push(makeContentParagraph(contratistaMeta, { size: 16 }));
  }

  const inspectorChildren: Paragraph[] = [
    makeLineParagraph('Firma del Profesional Inspector C.I.V. N°', {
      bold: true,
      size: 16,
      align: AlignmentType.CENTER,
      spaceBefore: 10,
      spaceAfter: 10,
    }),
  ];
  if (inspectorSigRun) {
    inspectorChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 10, after: 0 },
        children: [inspectorSigRun],
      })
    );
  }
  const inspectorMeta = [
    record.inspectorNombre.trim(),
    record.inspectorCiv.trim() ? `C.I.V. ${record.inspectorCiv.trim()}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (inspectorMeta) {
    inspectorChildren.push(
      makeContentParagraph(inspectorMeta, { size: 15, align: AlignmentType.CENTER })
    );
  }

  const residenteChildren: Paragraph[] = [
    makeLineParagraph('Firma del Profesional Residente C.I.V. N°', {
      bold: true,
      size: 16,
      align: AlignmentType.CENTER,
      spaceBefore: 10,
      spaceAfter: 10,
    }),
  ];
  if (residenteSigRun) {
    residenteChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 10, after: 0 },
        children: [residenteSigRun],
      })
    );
  }
  const residenteMeta = [
    record.residenteNombre.trim(),
    record.residenteCiv.trim() ? `C.I.V. ${record.residenteCiv.trim()}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (residenteMeta) {
    residenteChildren.push(
      makeContentParagraph(residenteMeta, { size: 15, align: AlignmentType.CENTER })
    );
  }

  rows.push(
    new TableRow({
      height: { value: sigRowHeightTwips, rule: 'exact' },
      children: [
        new TableCell({
          columnSpan: 2,
          rowSpan: 2,
          width: { size: w1 + w2, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: { left: 100, right: 80, top: 40, bottom: 40 },
          borders: { left: darkBorder(12), right: darkBorder(8), top: darkBorder(10), bottom: darkBorder(12) },
          children: contratistaChildren,
        }),
        new TableCell({
          columnSpan: 2,
          width: { size: w3Total, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: { left: 60, right: 60, top: 30, bottom: 20 },
          borders: { left: darkBorder(8), right: darkBorder(12), top: darkBorder(10), bottom: darkBorder(6) },
          children: inspectorChildren,
        }),
      ],
    }),
    new TableRow({
      height: { value: sigRowHeightTwips, rule: 'exact' },
      children: [
        new TableCell({
          columnSpan: 2,
          width: { size: w3Total, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          margins: { left: 60, right: 60, top: 30, bottom: 20 },
          borders: { left: darkBorder(8), right: darkBorder(12), top: darkBorder(6), bottom: darkBorder(12) },
          children: residenteChildren,
        }),
      ],
    })
  );

  const mainTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [w1, w2, w3a, w3b],
    rows,
  });

  return {
    properties: {
      ...(isSubsequentSection ? { type: SectionType.NEXT_PAGE } : {}),
      page: {
        size: {
          width: 12240,
          height: 15840,
          orientation: PageOrientation.LANDSCAPE,
        },
        margin: {
          top: marginTop,
          right: marginRight,
          bottom: marginBottom,
          left: marginLeft,
          header: 180,
          footer: 180,
        },
      },
    },
    headers: {
      default: new Header({
        children: headerChildren.length > 0 ? headerChildren : [new Paragraph('')],
      }),
    },
    children: [
      topHeaderTable,
      new Paragraph({
        spacing: { before: 30, after: 30, line: 80 },
        children: [new TextRun({ text: '', size: 4 })],
      }),
      mainTable,
    ],
  };
}

/**
 * Generates an editable Microsoft Word (.docx) replica of
 * "XVI. CONTROL DIARIO DE OBRA" (Libro de Obras), Letter Landscape,
 * embedding the equalized dual CIV + Fundación Juan José Aguerrevere watermarks
 * as a behind-document floating image anchored right behind the table.
 */
export async function buildLibroObrasDocxBlob(
  record: LibroObrasRecord,
  watermarksConfig?: LibroObrasWatermarksConfig,
  cellLayout?: LibroObrasCellLayoutConfig
): Promise<Blob> {
  const section = await buildLibroObrasDocxSection(record, watermarksConfig, undefined, false, cellLayout);
  const doc = new Document({
    title: `Libro de Obras — XVI. Control Diario de Obra (Página ${record.folioNumero || 'S/N'})`,
    sections: [section],
  });
  return Packer.toBlob(doc);
}

/**
 * Generates a single multi-page editable Microsoft Word (.docx) document
 * numbered sequentially from `fromPage` through `toPage` (inclusive, e.g. 32 to 44).
 * Supports handwritten saved pages (`'saved'`), repeating the handwritten
 * template matching Image 29 (`'template'`), or blank sheets (`'blank'`).
 */
export async function buildLibroObrasRangeDocxBlob(
  records: LibroObrasRecord[],
  fromPage: number,
  toPage: number,
  watermarksConfig?: LibroObrasWatermarksConfig,
  wmDefaults?: { mostrarMarcasDeAgua?: boolean; opacidadMarcaAgua?: number },
  cellLayout?: LibroObrasCellLayoutConfig,
  contentMode: LibroObrasRangeContentMode = 'template',
  dateRange?: { startDate?: string; skipWeekends?: boolean }
): Promise<Blob> {
  const start = Math.max(1, Math.min(Math.round(fromPage), Math.round(toPage)));
  const end = Math.max(start, Math.min(start + 100, Math.round(Math.max(fromPage, toPage))));
  const totalPages = end - start + 1;
  const correlativeDates =
    contentMode !== 'blank' && dateRange?.startDate
      ? buildCorrelativeDateSequence(
          dateRange.startDate,
          totalPages,
          dateRange.skipWeekends ?? true
        )
      : [];

  const watermarkCache = new Map<number, Uint8Array>();
  const sections: ISectionOptions[] = [];

  for (let pageNum = start; pageNum <= end; pageNum += 1) {
    const pageIdx = pageNum - start;
    const overrideDate = correlativeDates[pageIdx];
    const pageRecord = resolveRangePageRecord(
      records,
      pageNum,
      contentMode,
      wmDefaults,
      overrideDate
    );
    const section = await buildLibroObrasDocxSection(
      pageRecord,
      watermarksConfig,
      watermarkCache,
      pageNum > start,
      cellLayout
    );
    sections.push(section);
  }

  const labelSuffix =
    contentMode === 'blank' ? 'En blanco' : 'Manuscrito';
  const doc = new Document({
    title: `Libro de Obras — Páginas ${start} al ${end} (${labelSuffix})`,
    sections,
  });

  return Packer.toBlob(doc);
}
