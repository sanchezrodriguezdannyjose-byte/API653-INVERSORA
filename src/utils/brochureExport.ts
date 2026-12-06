import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  PageOrientation,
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
import { OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';
import {
  BrochureActivitySection,
  BrochureProfileConfig,
  getBrochureFontConfig,
  getBrochurePalette,
  loadImageForExport,
} from './brochureDataAndStorage';

export interface BrochureExportPayload {
  profile: BrochureProfileConfig;
  activities: BrochureActivitySection[];
  resolvedImages: Record<string, string>; // activityId -> url or custom dataUrl, plus optional 'cover_hero'
  resolvedSecondaryImages?: Record<string, string>; // optional 2nd photo per slotId
}

export type LoadedExportImg = Awaited<ReturnType<typeof loadImageForExport>>;

function fitSize(
  srcW: number,
  srcH: number,
  maxW: number,
  maxH: number
): { width: number; height: number } {
  if (!srcW || !srcH) return { width: maxW, height: maxH };
  const ratio = Math.min(maxW / srcW, maxH / srcH);
  return {
    width: Math.max(10, Math.round(srcW * ratio)),
    height: Math.max(10, Math.round(srcH * ratio)),
  };
}

function drawAspectFitImagePdf(
  doc: jsPDF,
  dataUrl: string,
  srcW: number,
  srcH: number,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
): void {
  const ratio = Math.min(boxW / Math.max(1, srcW), boxH / Math.max(1, srcH));
  const drawW = srcW * ratio;
  const drawH = srcH * ratio;
  const x = boxX + (boxW - drawW) / 2;
  const y = boxY + (boxH - drawH) / 2;
  doc.addImage(dataUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
}

function drawDualOrSinglePhotoPdf(
  doc: jsPDF,
  primary: LoadedExportImg | undefined | null,
  secondary: LoadedExportImg | undefined | null,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  gapMm = 2.5
): void {
  if (!primary && !secondary) return;
  if (primary && secondary) {
    const halfW = (boxW - gapMm) / 2;
    drawAspectFitImagePdf(
      doc,
      primary.jpegDataUrl,
      primary.width,
      primary.height,
      boxX,
      boxY,
      halfW,
      boxH
    );
    drawAspectFitImagePdf(
      doc,
      secondary.jpegDataUrl,
      secondary.width,
      secondary.height,
      boxX + halfW + gapMm,
      boxY,
      halfW,
      boxH
    );
    return;
  }
  const active = primary ?? secondary;
  if (active) {
    drawAspectFitImagePdf(
      doc,
      active.jpegDataUrl,
      active.width,
      active.height,
      boxX,
      boxY,
      boxW,
      boxH
    );
  }
}

function buildDualOrSingleDocxRuns(
  primary: LoadedExportImg | undefined | null,
  secondary: LoadedExportImg | undefined | null,
  singleMaxW: number,
  singleMaxH: number,
  dualMaxW: number,
  dualMaxH: number
): (ImageRun | TextRun)[] {
  if (primary && secondary) {
    const f1 = fitSize(primary.width, primary.height, dualMaxW, dualMaxH);
    const f2 = fitSize(secondary.width, secondary.height, dualMaxW, dualMaxH);
    return [
      new ImageRun({ type: 'png', data: primary.pngBytes, transformation: f1 }),
      new TextRun({ text: '  ' }),
      new ImageRun({ type: 'png', data: secondary.pngBytes, transformation: f2 }),
    ];
  }
  const active = primary ?? secondary;
  if (!active) return [];
  const f = fitSize(active.width, active.height, singleMaxW, singleMaxH);
  return [new ImageRun({ type: 'png', data: active.pngBytes, transformation: f })];
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Generates a bright, high-level light-palette Corporate Brochure PDF
 * structured after the official 6-page editorial dossier model.
 */
export async function generateCompanyBrochurePdfBlob(
  payload: BrochureExportPayload
): Promise<Blob> {
  const { profile, activities, resolvedImages, resolvedSecondaryImages = {} } = payload;
  const pal = getBrochurePalette(profile.stylePaletteId);
  const fontCfg = getBrochureFontConfig(profile.fontFamilyId);
  const isSimple = profile.layoutDensity === 'simple';

  // US Letter Portrait (215.9 x 279.4 mm) matching the clean corporate dossier model
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
    compress: true,
  });

  const pageW = 215.9;
  const pageH = 279.4;
  const margin = 18;
  const innerW = pageW - margin * 2;

  const logoUrl = `data:image/png;base64,${OFFICIAL_LOGO_PNG_BASE64}`;
  const loadedLogo = await loadImageForExport(logoUrl);

  const loadedImages: Record<string, LoadedExportImg> = {};
  const loadedSecondaryImages: Record<string, LoadedExportImg> = {};
  await Promise.all(
    activities.map(async (act) => {
      const url = resolvedImages[act.id] || act.defaultImageUrl;
      loadedImages[act.id] = await loadImageForExport(url);
      if (resolvedSecondaryImages[act.id]) {
        loadedSecondaryImages[act.id] = await loadImageForExport(
          resolvedSecondaryImages[act.id]
        );
      }
    })
  );

  const coverHeroUrl =
    resolvedImages.cover_hero ||
    resolvedImages[activities[0]?.id] ||
    activities[0]?.defaultImageUrl;
  const loadedCoverHero = coverHeroUrl ? await loadImageForExport(coverHeroUrl) : null;
  const loadedCoverSecondary = resolvedSecondaryImages.cover_hero
    ? await loadImageForExport(resolvedSecondaryImages.cover_hero)
    : null;

  const totalPages = 6;
  const drawPageChrome = (pageNum: number) => {
    doc.setFillColor(...pal.primaryRgb);
    doc.rect(margin, 10, innerW, 1.8, 'F');
    doc.setFillColor(...pal.accentRgb);
    doc.rect(margin, 12.2, innerW, 0.5, 'F');

    // Footer line
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(margin, pageH - 16, pageW - margin, pageH - 16);

    doc.setFont(fontCfg.pdfFont, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${profile.companyName} · ${profile.rif} · Ingeniería, Saneamiento y Telemetría`,
      margin,
      pageH - 10.5
    );
    doc.text(`Página ${pageNum} de ${totalPages}`, pageW - margin, pageH - 10.5, {
      align: 'right',
    });
  };

  // =========================================================================
  // PÁGINA 1: PORTADA EDITORIAL & QUIÉNES SOMOS (FONDO BLANCO LIMPIO)
  // =========================================================================
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawPageChrome(1);

  // Header Logo + Brand Identity
  if (loadedLogo) {
    drawAspectFitImagePdf(
      doc,
      loadedLogo.jpegDataUrl,
      loadedLogo.width,
      loadedLogo.height,
      margin,
      17,
      36,
      16
    );
  }

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...pal.accentDarkRgb);
  doc.text(
    'BROCHURE CORPORATIVO · SANEAMIENTO, SANDBLASTING, API 653 & TELEMETRÍA',
    margin + 40,
    21
  );

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(16.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text(profile.companyName.toUpperCase(), margin + 40, 28.5);

  doc.setFont(fontCfg.pdfFont, 'italic');
  doc.setFontSize(9.2);
  doc.setTextColor(71, 85, 105);
  const tagLines = doc.splitTextToSize(profile.tagline, innerW - 40) as string[];
  doc.text(tagLines, margin + 40, 34);

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `${profile.rif}  |  República Bolivariana de Venezuela  |  Sector Petrolero, Petroquímico e Industrial`,
    margin,
    44
  );

  doc.setDrawColor(...pal.accentRgb);
  doc.setLineWidth(0.5);
  doc.line(margin, 47.5, pageW - margin, 47.5);
  doc.setLineWidth(0.2);

  // QUIÉNES SOMOS & PROPUESTA DE VALOR
  let p1y = 56;
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('QUIÉNES SOMOS & PROPUESTA DE VALOR', margin, p1y);
  p1y += 6.5;

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  const heroTitleLines = doc.splitTextToSize(profile.heroTitle, innerW) as string[];
  doc.text(heroTitleLines, margin, p1y);
  p1y += heroTitleLines.length * 4.8 + 4;

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const heroSummaryLines = doc.splitTextToSize(profile.heroSummary, innerW) as string[];
  doc.text(heroSummaryLines, margin, p1y);
  p1y += heroSummaryLines.length * 4.6 + 8;

  // Centered Framed Strategic Hero Photo(s) + Italic Centered Caption Underneath (Model pattern)
  const heroFrameH = Math.min(104, pageH - p1y - 34);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, p1y, innerW, heroFrameH, 2, 2, 'FD');
  drawDualOrSinglePhotoPdf(
    doc,
    loadedCoverHero,
    loadedCoverSecondary,
    margin + 2.5,
    p1y + 2.5,
    innerW - 5,
    heroFrameH - 5
  );
  doc.setFont(fontCfg.pdfFont, 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const coverCaption = doc.splitTextToSize(
    profile.coverCaption,
    innerW - 12
  ) as string[];
  doc.text(coverCaption, pageW / 2, p1y + heroFrameH + 5.5, { align: 'center' });

  // =========================================================================
  // PÁGINA 2: DIRECCIONAMIENTO ESTRATÉGICO, SIAHO Y SERVICIOS 01–02
  // =========================================================================
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawPageChrome(2);

  let p2y = 22;
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('DIRECCIONAMIENTO ESTRATÉGICO', margin, p2y);
  p2y += 4.5;

  // Header Institutional Table
  const lblW2 = 42;
  const valW2 = innerW - lblW2;
  doc.setFillColor(...pal.primaryRgb);
  doc.rect(margin, p2y, innerW, 8.5, 'F');
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(255, 255, 255);
  doc.text('PILAR', margin + 3.5, p2y + 5.8);
  doc.text('DECLARACIÓN CORPORATIVA', margin + lblW2 + 3.5, p2y + 5.8);
  p2y += 8.5;

  const strategicRows: [string, string][] = [
    ['Misión', profile.missionText],
    ['Visión', profile.visionText],
    ['Valores Corporativos', profile.valuesText],
  ];

  strategicRows.forEach(([pillar, desc]) => {
    const dLines = doc.splitTextToSize(desc, valW2 - 7) as string[];
    const rh = Math.max(12, dLines.length * 4.2 + 5.5);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, p2y, lblW2, rh, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(margin + lblW2, p2y, valW2, rh, 'FD');

    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(30, 41, 59);
    const pLines = doc.splitTextToSize(pillar, lblW2 - 6) as string[];
    doc.text(pLines, margin + 3.5, p2y + 6);

    doc.setFont(fontCfg.pdfFont, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(dLines, margin + lblW2 + 3.5, p2y + 6);
    p2y += rh;
  });

  p2y += 6;
  // Accent SIAHO Callout Box (Model style, light tint)
  const siahoText = profile.siahoPolicyText;
  const siahoLines = doc.splitTextToSize(siahoText, innerW - 12) as string[];
  const siahoH = 11 + siahoLines.length * 4.2 + 3;
  doc.setFillColor(...pal.accentSoftBgRgb);
  doc.setDrawColor(...pal.accentSoftBorderRgb);
  doc.roundedRect(margin, p2y, innerW, siahoH, 1.5, 1.5, 'FD');
  doc.setFillColor(...pal.accentRgb);
  doc.rect(margin, p2y, 1.8, siahoH, 'F');

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...pal.accentDarkRgb);
  doc.text('POLÍTICA INTEGRADA DE CALIDAD, SEGURIDAD Y AMBIENTE (SIAHO)', margin + 5.5, p2y + 6.5);
  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(51, 65, 85);
  doc.text(siahoLines, margin + 5.5, p2y + 12);
  p2y += siahoH + 8;

  // PORTAFOLIO DE SERVICIOS ESPECIALIZADOS (01 & 02)
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('PORTAFOLIO DE SERVICIOS ESPECIALIZADOS', margin, p2y);
  p2y += 7;

  const drawEditorialServiceBlock = (
    act: BrochureActivitySection,
    startY: number
  ): number => {
    let cy = startY;
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...pal.primaryDarkRgb);
    doc.text(`${act.orderNumber}. ${act.title}`, margin, cy);
    cy += 4.5;

    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...pal.accentDarkRgb);
    doc.text(
      isSimple
        ? act.subtitle
        : `${act.categoryLabel.toUpperCase()} · ${act.normativeTags}`,
      margin,
      cy
    );
    cy += 4.5;

    doc.setFont(fontCfg.pdfFont, 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(51, 65, 85);
    const dLines = doc.splitTextToSize(act.description, innerW) as string[];
    doc.text(dLines, margin, cy);
    cy += dLines.length * 4 + 2;

    if (!isSimple) {
      act.highlights.forEach((hl) => {
        doc.setFillColor(...pal.accentRgb);
        doc.circle(margin + 2.5, cy - 1, 0.8, 'F');
        doc.setFont(fontCfg.pdfFont, 'normal');
        doc.setFontSize(8.4);
        doc.setTextColor(30, 41, 59);
        const hLines = doc.splitTextToSize(hl, innerW - 7) as string[];
        doc.text(hLines, margin + 5.5, cy);
        cy += hLines.length * 3.9 + 1.4;
      });
    }
    return cy + (isSimple ? 7 : 3.5);
  };

  activities.slice(0, 2).forEach((act) => {
    p2y = drawEditorialServiceBlock(act, p2y);
  });

  // =========================================================================
  // PÁGINA 3: SERVICIOS 03–05 & MARCO NORMATIVO
  // =========================================================================
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawPageChrome(3);

  let p3y = 22;
  activities.slice(2, 5).forEach((act) => {
    p3y = drawEditorialServiceBlock(act, p3y);
  });

  if (!isSimple) {
    p3y += 2;
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...pal.primaryDarkRgb);
    doc.text('MARCO NORMATIVO Y ESTÁNDARES APLICADOS', margin, p3y);
    p3y += 5;

    const normCol1 = 44;
    const normCol2 = innerW - normCol1;
    doc.setFillColor(...pal.primaryRgb);
    doc.rect(margin, p3y, innerW, 8, 'F');
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text('CÓDIGO / NORMA', margin + 3.5, p3y + 5.4);
    doc.text('ALCANCE DE APLICACIÓN EN PROYECTOS', margin + normCol1 + 3.5, p3y + 5.4);
    p3y += 8;

    const norms: [string, string][] = [
      ['API 653 / API 650', 'Inspección, reemplazo de pisos, envolventes y pruebas hidrostáticas de tanques.'],
      ['ASME Sec. IX / B31.3', 'Calificación de procedimientos y soldadores (WPS/PQR/WPQ) en piso y tuberías.'],
      ['SSPC-SP10 / NACE', 'Limpieza abrasiva con sandblasting a metal casi blanco y recubrimientos (DFT/Holiday).'],
      ['SIHO-A / RACDA', 'Saneamiento ambiental de fosas y acarreo seguro de crudo en camiones Vacuum.'],
      ['ISA-5.1 / HART / SCADA', 'Instrumentación de campo, lazos 4-20 mA y telemetría remota con empresa aliada.'],
    ];

    norms.forEach(([code, desc]) => {
      const nLines = doc.splitTextToSize(desc, normCol2 - 7) as string[];
      const rh = Math.max(10, nLines.length * 4 + 4.5);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, p3y, normCol1, rh, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(margin + normCol1, p3y, normCol2, rh, 'FD');

      doc.setFont(fontCfg.pdfFont, 'bold');
      doc.setFontSize(8.1);
      doc.setTextColor(...pal.primaryDarkRgb);
      doc.text(code, margin + 3.5, p3y + 5.8);

      doc.setFont(fontCfg.pdfFont, 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(51, 65, 85);
      doc.text(nLines, margin + normCol1 + 3.5, p3y + 5.8);
      p3y += rh;
    });
  }

  // =========================================================================
  // PÁGINA 4: EVIDENCIA OPERATIVA EN CAMPO (2x2 FOTOS LADO A LADO ENMARCADAS)
  // =========================================================================
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawPageChrome(4);

  let p4y = 22;
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('EVIDENCIA OPERATIVA EN CAMPO', margin, p4y);
  p4y += 5.5;

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Galería estratégica de nuestras actividades ejecutadas en planta con personal certificado y flota propia:',
    margin,
    p4y
  );
  p4y += 7;

  // 2x2 Framed Side-by-Side Photo Cards for Activities 01, 02, 04, 05
  const galleryIds = ['saneamiento_fosas', 'vacuum_crudo', 'sandblasting', 'soldadura_piso'];
  const galleryActs = galleryIds
    .map((id) => activities.find((a) => a.id === id))
    .filter((a): a is BrochureActivitySection => Boolean(a));

  const cardGap4 = 7;
  const cardW4 = (innerW - cardGap4) / 2;
  const cardH4 = 104;
  const photoH4 = 62;

  galleryActs.forEach((act, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = margin + col * (cardW4 + cardGap4);
    const cy = p4y + row * (cardH4 + 8);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(cx, cy, cardW4, cardH4, 1.5, 1.5, 'FD');

    doc.setFillColor(248, 250, 252);
    doc.rect(cx + 2, cy + 2, cardW4 - 4, photoH4, 'F');
    drawDualOrSinglePhotoPdf(
      doc,
      loadedImages[act.id],
      loadedSecondaryImages[act.id],
      cx + 2,
      cy + 2,
      cardW4 - 4,
      photoH4,
      2
    );

    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...pal.primaryDarkRgb);
    const tLines = doc.splitTextToSize(`${act.orderNumber}. ${act.title}`, cardW4 - 8) as string[];
    doc.text(tLines.slice(0, 2), cx + 4, cy + photoH4 + 7.5);

    const descY = cy + photoH4 + 7.5 + Math.min(2, tLines.length) * 4.2 + 1.5;
    doc.setFont(fontCfg.pdfFont, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    const dLines = doc.splitTextToSize(act.description, cardW4 - 8) as string[];
    doc.text(dLines.slice(0, 4), cx + 4, descY);
  });

  // =========================================================================
  // PÁGINA 5: ALQUILER DE EQUIPOS + ALIANZA TECNOLÓGICA (TELEMETRÍA) & VENTAJAS
  // =========================================================================
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawPageChrome(5);

  let p5y = 22;
  const equipAct = activities.find((a) => a.id === 'alquiler_equipos') ?? activities[2];
  const techAct =
    activities.find((a) => a.isTechAlliance) ?? activities[activities.length - 1];

  // Top 2-column showcase: Alquiler de Equipos & Instrumentación y Telemetría (bright framed cards)
  const featGap = 7;
  const featW = (innerW - featGap) / 2;
  const featH = 82;
  [equipAct, techAct].forEach((act, idx) => {
    const fx = margin + idx * (featW + featGap);
    if (idx === 1) {
      doc.setFillColor(...pal.softBgRgb);
      doc.setDrawColor(...pal.softBorderRgb);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
    }
    doc.roundedRect(fx, p5y, featW, featH, 1.5, 1.5, 'FD');

    drawDualOrSinglePhotoPdf(
      doc,
      loadedImages[act.id],
      loadedSecondaryImages[act.id],
      fx + 2.5,
      p5y + 2.5,
      featW - 5,
      49,
      2
    );
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...pal.primaryDarkRgb);
    const titleLines = doc.splitTextToSize(`${act.orderNumber}. ${act.title}`, featW - 8) as string[];
    doc.text(titleLines.slice(0, 2), fx + 4, p5y + 57);

    doc.setFont(fontCfg.pdfFont, 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const subLines = doc.splitTextToSize(act.subtitle, featW - 8) as string[];
    doc.text(subLines.slice(0, 2), fx + 4, p5y + 66);
  });

  p5y += featH + 8;

  // Tech Alliance Summary Banner
  doc.setFillColor(...pal.softBgRgb);
  doc.setDrawColor(...pal.softBorderRgb);
  doc.roundedRect(margin, p5y, innerW, 28, 1.5, 1.5, 'FD');
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...pal.primaryRgb);
  doc.text(`ALIANZA TECNOLÓGICA · ${profile.allyCompanyName.toUpperCase()}`, margin + 5, p5y + 6.5);
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text(profile.allyFocusHeadline, margin + 5, p5y + 12.2);
  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const allyDesc = doc.splitTextToSize(techAct.description || profile.allySummary, innerW - 10) as string[];
  doc.text(allyDesc.slice(0, 2), margin + 5, p5y + 17.5);

  p5y += 35;

  // Ventajas Competitivas & Alcance Telemetría Table (Layout Detallado)
  if (!isSimple) {
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...pal.primaryDarkRgb);
    doc.text('VENTAJAS COMPETITIVAS Y CAPACIDAD OPERATIVA', margin, p5y);
    p5y += 4.5;

    const vCol1 = 48;
    const vCol2 = innerW - vCol1;
    doc.setFillColor(...pal.primaryRgb);
    doc.rect(margin, p5y, innerW, 8, 'F');
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text('FACTOR DIFERENCIADOR', margin + 3.5, p5y + 5.4);
    doc.text('BENEFICIO DIRECTO Y TECNOLOGÍA APLICADA', margin + vCol1 + 3.5, p5y + 5.4);
    p5y += 8;

    const advantages: [string, string][] = [
      ['Saneamiento & Vacuum Propio', 'Limpieza de fosas, extracción de lodos y transporte certificado en unidades Vacuum de alto caudal.'],
      ['Alquiler de Maquinaria', 'Compresores rotativos, tolvas de sandblasting, máquinas de soldar, generadores y grúas certificadas.'],
      ['Protección & Soldadura API 653', 'Preparación abrasiva SSPC-SP10, esquemas epóxicos y soldadura de piso certificada ASME IX.'],
      ['Instrumentación & Telemetría', 'Medición radar de nivel, lazos 4-20 mA / HART, transmisión LoRaWAN/LTE y supervisión SCADA 24/7.'],
      ['Trazabilidad Documental', 'Entrega de dossier de calidad completo: registros NDT, certificados de espesores DFT y pruebas PTS.'],
    ];

    advantages.forEach(([factor, benefit]) => {
      const bLines = doc.splitTextToSize(benefit, vCol2 - 7) as string[];
      const rh = Math.max(11, bLines.length * 4 + 4.5);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, p5y, vCol1, rh, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(margin + vCol1, p5y, vCol2, rh, 'FD');

      doc.setFont(fontCfg.pdfFont, 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      const fLines = doc.splitTextToSize(factor, vCol1 - 6) as string[];
      doc.text(fLines, margin + 3.5, p5y + 5.5);

      doc.setFont(fontCfg.pdfFont, 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(51, 65, 85);
      doc.text(bLines, margin + vCol1 + 3.5, p5y + 5.5);
      p5y += rh;
    });
  }

  // =========================================================================
  // PÁGINA 6: INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL (MODELO OFICIAL)
  // =========================================================================
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawPageChrome(6);

  if (loadedLogo) {
    drawAspectFitImagePdf(
      doc,
      loadedLogo.jpegDataUrl,
      loadedLogo.width,
      loadedLogo.height,
      pageW - margin - 40,
      18,
      40,
      17
    );
  }

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...pal.accentDarkRgb);
  doc.text('DOSSIER CORPORATIVO · FICHA INSTITUCIONAL Y PROCURA', margin, 23);

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  const cTitleLines = doc.splitTextToSize(
    'INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL',
    innerW - 44
  ) as string[];
  doc.text(cTitleLines, margin, 30);

  let p6y = 30 + cTitleLines.length * 6 + 3;
  doc.setDrawColor(...pal.accentRgb);
  doc.setLineWidth(0.5);
  doc.line(margin, p6y, pageW - margin, p6y);
  doc.setLineWidth(0.2);
  p6y += 7;

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const introLines = doc.splitTextToSize(profile.commercialContactIntro, innerW) as string[];
  doc.text(introLines, margin, p6y);
  p6y += introLines.length * 4.8 + 7;

  const labelColW6 = 58;
  const valColW6 = innerW - labelColW6;

  profile.commercialContactRows.forEach((row) => {
    const valLines = doc.splitTextToSize(row.value || '—', valColW6 - 8) as string[];
    const lblLines = doc.splitTextToSize(row.label || '—', labelColW6 - 6) as string[];
    const rowH = Math.max(11.5, Math.max(valLines.length, lblLines.length) * 4.8 + 6);

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, p6y, labelColW6, rowH, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(margin + labelColW6, p6y, valColW6, rowH, 'FD');

    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(30, 41, 59);
    doc.text(lblLines, margin + 4, p6y + 6.8);

    const emphasize =
      row.label.toUpperCase().includes('CONTACTO') ||
      row.label.toUpperCase().includes('TELÉFONO') ||
      row.label.toUpperCase().includes('WHATSAPP');
    doc.setFont(fontCfg.pdfFont, emphasize ? 'bold' : 'normal');
    doc.setFontSize(9.4);
    doc.setTextColor(15, 23, 42);
    doc.text(valLines, margin + labelColW6 + 4.5, p6y + 6.8);

    p6y += rowH;
  });

  // Clean Light Corporate Contact Summary Box below table
  p6y += 10;
  doc.setFillColor(...pal.softBgRgb);
  doc.setDrawColor(...pal.softBorderRgb);
  doc.roundedRect(margin, p6y, innerW, 28, 1.5, 1.5, 'FD');
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('ATENCIÓN COMERCIAL Y VISITAS TÉCNICAS EN PLANTA', margin + 5, p6y + 7.5);
  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(30, 41, 59);
  doc.text(`Correo Corporativo: ${profile.contactEmail}   ·   Teléfono: ${profile.contactPhone}`, margin + 5, p6y + 14.5);
  doc.text(`Sede y Cobertura: ${profile.contactAddress}`, margin + 5, p6y + 21);

  return doc.output('blob');
}

/**
 * Generates an editable Microsoft Word (.docx) Corporate Brochure
 * following the light editorial corporate model (white canvas, corporate blue accents,
 * framed operational photos with italic captions, and full editable contact table).
 */
export async function generateCompanyBrochureDocxBlob(
  payload: BrochureExportPayload
): Promise<Blob> {
  const { profile, activities, resolvedImages, resolvedSecondaryImages = {} } = payload;
  const pal = getBrochurePalette(profile.stylePaletteId);
  const fontCfg = getBrochureFontConfig(profile.fontFamilyId);
  const isSimple = profile.layoutDensity === 'simple';

  const logoUrl = `data:image/png;base64,${OFFICIAL_LOGO_PNG_BASE64}`;
  const loadedLogo = await loadImageForExport(logoUrl);

  const loadedImages: Record<string, LoadedExportImg> = {};
  const loadedSecondaryImages: Record<string, LoadedExportImg> = {};
  await Promise.all(
    activities.map(async (act) => {
      const url = resolvedImages[act.id] || act.defaultImageUrl;
      loadedImages[act.id] = await loadImageForExport(url);
      if (resolvedSecondaryImages[act.id]) {
        loadedSecondaryImages[act.id] = await loadImageForExport(
          resolvedSecondaryImages[act.id]
        );
      }
    })
  );

  const coverHeroUrl =
    resolvedImages.cover_hero ||
    resolvedImages[activities[0]?.id] ||
    activities[0]?.defaultImageUrl;
  const loadedCoverHero = coverHeroUrl ? await loadImageForExport(coverHeroUrl) : null;
  const loadedCoverSecondary = resolvedSecondaryImages.cover_hero
    ? await loadImageForExport(resolvedSecondaryImages.cover_hero)
    : null;

  // Universal safe printable width (9900 twips = 6.875 in) so mobile/desktop Word never clips right edges
  const contentWidthTwips = 9900;

  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } as const;
  const thinSlateBorder = { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' } as const;
  const amberLeftBorder = { style: BorderStyle.SINGLE, size: 24, color: pal.accentHex } as const;
  const allNoBorders = {
    top: noBorder,
    bottom: noBorder,
    left: noBorder,
    right: noBorder,
  };
  const allCardBorders = {
    top: thinSlateBorder,
    bottom: thinSlateBorder,
    left: thinSlateBorder,
    right: thinSlateBorder,
  };

  const logoFit = loadedLogo ? fitSize(loadedLogo.width, loadedLogo.height, 128, 52) : null;
  const coverPhotoRuns = buildDualOrSingleDocxRuns(
    loadedCoverHero,
    loadedCoverSecondary,
    520,
    260,
    250,
    185
  );

  // PÁGINA 1: PORTADA CLARA EDITORIAL + FOTO CENTRADA CON PIE DE FOTO
  const bannerLogoW = 2400;
  const bannerInfoW = contentWidthTwips - bannerLogoW;
  const headerBanner = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [bannerLogoW, bannerInfoW],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: bannerLogoW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: allNoBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 80, bottom: 80, left: 60, right: 120 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children:
                  loadedLogo && logoFit
                    ? [
                        new ImageRun({
                          type: 'png',
                          data: loadedLogo.pngBytes,
                          transformation: logoFit,
                        }),
                      ]
                    : [new TextRun({ text: profile.companyName, bold: true, size: 20, color: pal.primaryDarkHex })],
              }),
            ],
          }),
          new TableCell({
            width: { size: bannerInfoW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: allNoBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.softBgHex },
            margins: { top: 140, bottom: 140, left: 180, right: 180 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: 'BROCHURE CORPORATIVO · SERVICIOS PETROLEROS Y TELEMETRÍA',
                    font: fontCfg.docxFont,
                    size: 16,
                    bold: true,
                    color: pal.accentDarkHex,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: profile.companyName.toUpperCase(),
                    font: fontCfg.docxFont,
                    size: 28,
                    bold: true,
                    color: pal.primaryDarkHex,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `${profile.rif}  ·  ${profile.tagline}`,
                    font: fontCfg.docxFont,
                    size: 18,
                    italics: true,
                    color: '334155',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const page1Nodes: (Paragraph | Table)[] = [
    headerBanner,
    new Paragraph({
      spacing: { before: 240, after: 80 },
      children: [
        new TextRun({
          text: 'QUIÉNES SOMOS & PROPUESTA DE VALOR',
          font: fontCfg.docxFont,
          size: 24,
          bold: true,
          color: pal.primaryDarkHex,
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 100 },
      children: [
        new TextRun({
          text: profile.heroTitle,
          font: fontCfg.docxFont,
          size: 22,
          bold: true,
          color: '1E293B',
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 200, line: 260 },
      children: [
        new TextRun({
          text: profile.heroSummary,
          font: fontCfg.docxFont,
          size: 20,
          color: '334155',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 80 },
      children: coverPhotoRuns,
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 40, after: 160 },
      children: [
        new TextRun({
          text: profile.coverCaption,
          font: fontCfg.docxFont,
          size: 17,
          italics: true,
          color: '475569',
        }),
      ],
    }),
  ];

  // PÁGINA 2: DIRECCIONAMIENTO ESTRATÉGICO + SIAHO + SERVICIOS 01–05
  const siahoBox = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [contentWidthTwips],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: contentWidthTwips, type: WidthType.DXA },
            borders: {
              top: thinSlateBorder,
              bottom: thinSlateBorder,
              right: thinSlateBorder,
              left: amberLeftBorder,
            },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.accentSoftBgHex },
            margins: { top: 140, bottom: 140, left: 180, right: 160 },
            children: [
              new Paragraph({
                spacing: { after: 50 },
                children: [
                  new TextRun({
                    text: 'POLÍTICA INTEGRADA DE CALIDAD, SEGURIDAD Y AMBIENTE (SIAHO)',
                    font: fontCfg.docxFont,
                    size: 18,
                    bold: true,
                    color: pal.accentDarkHex,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 0, line: 240 },
                children: [
                  new TextRun({
                    text: profile.siahoPolicyText,
                    font: fontCfg.docxFont,
                    size: 18,
                    color: '334155',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // Side-by-side Framed Field Evidence Gallery (2 columns per row)
  const galleryColW = contentWidthTwips / 2;
  const galleryPairs: BrochureActivitySection[][] = [];
  for (let i = 0; i < activities.length; i += 2) {
    galleryPairs.push(activities.slice(i, i + 2));
  }

  const galleryRows = galleryPairs.map((pair) => {
    const cells = pair.map((act) => {
      const photoRuns = buildDualOrSingleDocxRuns(
        loadedImages[act.id],
        loadedSecondaryImages[act.id],
        220,
        140,
        106,
        92
      );
      return new TableCell({
        width: { size: galleryColW, type: WidthType.DXA },
        verticalAlign: VerticalAlign.TOP,
        borders: allCardBorders,
        shading: {
          type: ShadingType.CLEAR,
          color: 'auto',
          fill: act.isTechAlliance ? pal.softBgHex : 'FFFFFF',
        },
        margins: { top: 130, bottom: 130, left: 140, right: 140 },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: photoRuns,
          }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: `${act.orderNumber}. ${act.title}`,
                font: fontCfg.docxFont,
                size: 20,
                bold: true,
                color: pal.primaryDarkHex,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 50 },
            children: [
              new TextRun({
                text: act.subtitle,
                font: fontCfg.docxFont,
                size: 16,
                italics: true,
                bold: true,
                color: pal.accentDarkHex,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 60, line: 230 },
            children: [
              new TextRun({
                text: act.description,
                font: fontCfg.docxFont,
                size: 17,
                color: '334155',
              }),
            ],
          }),
          ...(isSimple
            ? []
            : act.highlights.map(
                (hl) =>
                  new Paragraph({
                    spacing: { after: 25 },
                    children: [
                      new TextRun({
                        text: `• ${hl}`,
                        font: fontCfg.docxFont,
                        size: 16,
                        color: '1E293B',
                      }),
                    ],
                  })
              )),
          ...(isSimple
            ? []
            : [
                new Paragraph({
                  spacing: { before: 60 },
                  children: [
                    new TextRun({
                      text: `Normas: ${act.normativeTags}`,
                      font: fontCfg.docxFont,
                      size: 15,
                      bold: true,
                      color: pal.primaryHex,
                    }),
                  ],
                }),
              ]),
        ],
      });
    });

    while (cells.length < 2) {
      cells.push(
        new TableCell({
          width: { size: galleryColW, type: WidthType.DXA },
          borders: allCardBorders,
          children: [new Paragraph({ children: [] })],
        })
      );
    }

    return new TableRow({ cantSplit: true, children: cells });
  });

  const galleryNodes: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    siahoBox,
    new Paragraph({
      spacing: { before: 220, after: 60 },
      children: [
        new TextRun({
          text: 'PORTAFOLIO DE SERVICIOS Y EVIDENCIA OPERATIVA EN CAMPO',
          font: fontCfg.docxFont,
          size: 24,
          bold: true,
          color: pal.primaryDarkHex,
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 140 },
      children: [
        new TextRun({
          text: 'Distribución visual de nuestras 6 líneas operativas y alianza tecnológica en instrumentación y telemetría:',
          font: fontCfg.docxFont,
          size: 18,
          color: '475569',
        }),
      ],
    }),
    new Table({
      width: { size: contentWidthTwips, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [galleryColW, galleryColW],
      rows: galleryRows,
    }),
  ];

  // ALIANZA TECNOLÓGICA LIGHT CALLOUT
  const techAllianceCard = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [contentWidthTwips],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: contentWidthTwips, type: WidthType.DXA },
            borders: allCardBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.softBgHex },
            margins: { top: 150, bottom: 150, left: 180, right: 180 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: 'ALIANZA TECNOLÓGICA EN INSTRUMENTACIÓN Y TELEMETRÍA',
                    font: fontCfg.docxFont,
                    size: 18,
                    bold: true,
                    color: pal.primaryHex,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 50 },
                children: [
                  new TextRun({
                    text: `${profile.allyCompanyName} — ${profile.allyFocusHeadline}`,
                    font: fontCfg.docxFont,
                    size: 21,
                    bold: true,
                    color: pal.primaryDarkHex,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0, line: 240 },
                children: [
                  new TextRun({
                    text: profile.allySummary,
                    font: fontCfg.docxFont,
                    size: 18,
                    color: '334155',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // CLOSING PAGE: INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL (MODELO OFICIAL)
  const commercialHeaderParagraphs = [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      spacing: { before: 60, after: 40 },
      children: [
        new TextRun({
          text: 'DOSSIER CORPORATIVO · FICHA INSTITUCIONAL Y PROCURA',
          font: fontCfg.docxFont,
          size: 17,
          bold: true,
          color: pal.accentDarkHex,
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 80 },
      children: [
        new TextRun({
          text: 'INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL',
          font: fontCfg.docxFont,
          size: 28,
          bold: true,
          color: pal.primaryDarkHex,
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 160, line: 260 },
      children: [
        new TextRun({
          text: profile.commercialContactIntro,
          font: fontCfg.docxFont,
          size: 20,
          color: '334155',
        }),
      ],
    }),
  ];

  const labelCellW = 3200;
  const valCellW = contentWidthTwips - labelCellW;
  const commercialContactTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [labelCellW, valCellW],
    rows: profile.commercialContactRows.map((row) => {
      const emphasizeVal =
        row.label.toUpperCase().includes('CONTACTO') ||
        row.label.toUpperCase().includes('TELÉFONO') ||
        row.label.toUpperCase().includes('WHATSAPP');
      return new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: labelCellW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: allCardBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
            margins: { top: 120, bottom: 120, left: 150, right: 150 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: row.label,
                    font: fontCfg.docxFont,
                    size: 19,
                    bold: true,
                    color: '1E293B',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: valCellW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: allCardBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 120, bottom: 120, left: 150, right: 150 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0, line: 240 },
                children: [
                  new TextRun({
                    text: row.value,
                    font: fontCfg.docxFont,
                    size: 20,
                    bold: emphasizeVal,
                    color: '0F172A',
                  }),
                ],
              }),
            ],
          }),
        ],
      });
    }),
  });

  const closingFooterParagraph = new Paragraph({
    spacing: { before: 220, after: 0 },
    children: [
      new TextRun({
        text: `${profile.companyName} · ${profile.rif} · ${profile.contactAddress} · ${profile.contactEmail}`,
        font: fontCfg.docxFont,
        size: 17,
        color: '64748B',
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.PORTRAIT,
              width: 11906,
              height: 15840,
            },
            margin: {
              top: 720,
              bottom: 720,
              left: 1003,
              right: 1003, // 11906 - 2006 = 9900 twips exact
            },
          },
        },
        children: [
          ...page1Nodes,
          ...galleryNodes,
          new Paragraph({ spacing: { before: 160, after: 0 }, children: [] }),
          techAllianceCard,
          ...commercialHeaderParagraphs,
          commercialContactTable,
          closingFooterParagraph,
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}
