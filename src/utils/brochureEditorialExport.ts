import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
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
  getBrochureFontConfig,
  getBrochurePalette,
  loadImageForExport,
} from './brochureDataAndStorage';
import type { BrochureExportPayload, LoadedExportImg } from './brochureExport';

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

export function buildContactQrPayload(payload: BrochureExportPayload): string {
  const { profile } = payload;
  const contactRow = profile.commercialContactRows.find((r) =>
    r.label.toUpperCase().includes('CONTACTO')
  );
  const phoneRow = profile.commercialContactRows.find(
    (r) =>
      r.label.toUpperCase().includes('TELÉFONO') ||
      r.label.toUpperCase().includes('WHATSAPP')
  );
  const lines = [
    profile.companyName,
    profile.rif,
    `Contacto: ${contactRow?.value || profile.directorSignatureName}`,
    `Tel/WhatsApp: ${phoneRow?.value || profile.contactPhone}`,
    `Email: ${profile.contactEmail}`,
    profile.contactAddress,
  ];
  return lines.join('\n');
}

export async function generateQrCodeAssets(
  textPayload: string,
  darkHex = '#1E3A8A'
): Promise<{
  jpegDataUrl: string;
  pngBytes: Uint8Array;
  width: number;
  height: number;
} | null> {
  try {
    const qrDataUrl = await QRCode.toDataURL(textPayload, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 280,
      color: {
        dark: darkHex,
        light: '#FFFFFF',
      },
    });
    return await loadImageForExport(qrDataUrl);
  } catch {
    return null;
  }
}

async function preloadPayloadMedia(payload: BrochureExportPayload) {
  const pal = getBrochurePalette(payload.profile.stylePaletteId);
  const logoUrl = `data:image/png;base64,${OFFICIAL_LOGO_PNG_BASE64}`;
  const loadedLogo = await loadImageForExport(logoUrl);
  const loadedQr = await generateQrCodeAssets(
    buildContactQrPayload(payload),
    `#${pal.primaryDarkHex}`
  );

  const secondaryMap = payload.resolvedSecondaryImages ?? {};
  const loadedImages: Record<string, LoadedExportImg> = {};
  const loadedSecondaryImages: Record<string, LoadedExportImg> = {};

  await Promise.all(
    payload.activities.map(async (act) => {
      const url = payload.resolvedImages[act.id] || act.defaultImageUrl;
      loadedImages[act.id] = await loadImageForExport(url);
      if (secondaryMap[act.id]) {
        loadedSecondaryImages[act.id] = await loadImageForExport(
          secondaryMap[act.id]
        );
      }
    })
  );

  const coverHeroUrl =
    payload.resolvedImages.cover_hero ||
    payload.resolvedImages[payload.activities[0]?.id] ||
    payload.activities[0]?.defaultImageUrl;
  const loadedCoverHero = coverHeroUrl
    ? await loadImageForExport(coverHeroUrl)
    : null;
  const loadedCoverSecondary = secondaryMap.cover_hero
    ? await loadImageForExport(secondaryMap.cover_hero)
    : null;

  return {
    loadedLogo,
    loadedQr,
    loadedImages,
    loadedSecondaryImages,
    loadedCoverHero,
    loadedCoverSecondary,
  };
}

// ============================================================================
// 1A. DOSSIER EDITORIAL 6 PÁGINAS — CARTA VERTICAL (MODELO WA0055 CLARO) · PDF
// ============================================================================
export async function generateLetter5PageBrochurePdfBlob(
  payload: BrochureExportPayload
): Promise<Blob> {
  const { profile, activities } = payload;
  const pal = getBrochurePalette(profile.stylePaletteId);
  const fontCfg = getBrochureFontConfig(profile.fontFamilyId);
  const isSimple = profile.layoutDensity === 'simple';
  const {
    loadedLogo,
    loadedQr,
    loadedImages,
    loadedSecondaryImages,
    loadedCoverHero,
    loadedCoverSecondary,
  } = await preloadPayloadMedia(payload);

  // US Letter Portrait: 215.9 x 279.4 mm
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
    compress: true,
  });

  const pageW = 215.9;
  const pageH = 279.4;
  const margin = 19; // ~0.75 in comfortable editorial margin
  const innerW = pageW - margin * 2;
  const totalPages = 6;

  const drawEditorialChrome = (pageNum: number) => {
    doc.setFillColor(...pal.primaryRgb);
    doc.rect(margin, 10, innerW, 1.8, 'F');
    doc.setFillColor(...pal.accentRgb);
    doc.rect(margin, 12.2, innerW, 0.5, 'F');

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(margin, pageH - 16, pageW - margin, pageH - 16);

    doc.setFont(fontCfg.pdfFont, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${profile.companyName} · ${profile.rif} · Saneamiento, Equipos, API 653 & Telemetría`,
      margin,
      pageH - 10.5
    );
    doc.text(`Página ${pageNum} de ${totalPages}`, pageW - margin, pageH - 10.5, {
      align: 'right',
    });
  };

  // -------------------------------------------------------------------------
  // PÁGINA 1: PORTADA & QUIÉNES SOMOS (FONDO BLANCO, FOTO CENTRADA CON PIE)
  // -------------------------------------------------------------------------
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawEditorialChrome(1);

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
    'DOSSIER CORPORATIVO · SANEAMIENTO, SANDBLASTING, API 653 & TELEMETRÍA',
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

  let p1Y = 56;
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('QUIÉNES SOMOS & PROPUESTA DE VALOR', margin, p1Y);
  p1Y += 6.5;

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  const coverTitleLines = doc.splitTextToSize(profile.heroTitle, innerW) as string[];
  doc.text(coverTitleLines, margin, p1Y);
  p1Y += coverTitleLines.length * 4.8 + 4;

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const coverSubLines = doc.splitTextToSize(profile.heroSummary, innerW) as string[];
  doc.text(coverSubLines, margin, p1Y);
  p1Y += coverSubLines.length * 4.6 + 8;

  const heroImgH = Math.min(104, pageH - p1Y - 34);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, p1Y, innerW, heroImgH, 2, 2, 'FD');
  drawDualOrSinglePhotoPdf(
    doc,
    loadedCoverHero,
    loadedCoverSecondary,
    margin + 2.5,
    p1Y + 2.5,
    innerW - 5,
    heroImgH - 5
  );
  doc.setFont(fontCfg.pdfFont, 'italic');
  doc.setFontSize(8.4);
  doc.setTextColor(71, 85, 105);
  const heroCapLines = doc.splitTextToSize(
    profile.coverCaption,
    innerW - 10
  ) as string[];
  doc.text(heroCapLines, pageW / 2, p1Y + heroImgH + 5.5, { align: 'center' });

  // -------------------------------------------------------------------------
  // PÁGINA 2: DIRECCIONAMIENTO ESTRATÉGICO, SIAHO & SERVICIOS 01–02
  // -------------------------------------------------------------------------
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawEditorialChrome(2);

  let p2Y = 22;
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('DIRECCIONAMIENTO ESTRATÉGICO Y PERFIL', margin, p2Y);
  p2Y += 4.5;

  const lblW2 = 42;
  const valW2 = innerW - lblW2;
  doc.setFillColor(...pal.primaryRgb);
  doc.rect(margin, p2Y, innerW, 8.5, 'F');
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(255, 255, 255);
  doc.text('PILAR', margin + 3.5, p2Y + 5.8);
  doc.text('DECLARACIÓN CORPORATIVA', margin + lblW2 + 3.5, p2Y + 5.8);
  p2Y += 8.5;

  const diffRows: [string, string][] = [
    ['Misión', profile.missionText],
    ['Visión', profile.visionText],
    ['Valores Corporativos', profile.valuesText],
  ];

  diffRows.forEach(([pillar, desc]) => {
    const dLines = doc.splitTextToSize(desc, valW2 - 7) as string[];
    const rh = Math.max(12, dLines.length * 4.2 + 5.5);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, p2Y, lblW2, rh, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(margin + lblW2, p2Y, valW2, rh, 'FD');

    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(30, 41, 59);
    const pLines = doc.splitTextToSize(pillar, lblW2 - 6) as string[];
    doc.text(pLines, margin + 3.5, p2Y + 6);

    doc.setFont(fontCfg.pdfFont, 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(51, 65, 85);
    doc.text(dLines, margin + lblW2 + 3.5, p2Y + 6);
    p2Y += rh;
  });

  p2Y += 6;
  const siahoLines = doc.splitTextToSize(profile.siahoPolicyText, innerW - 12) as string[];
  const siahoH = 11 + siahoLines.length * 4.2 + 3;
  doc.setFillColor(...pal.accentSoftBgRgb);
  doc.setDrawColor(...pal.accentSoftBorderRgb);
  doc.roundedRect(margin, p2Y, innerW, siahoH, 1.5, 1.5, 'FD');
  doc.setFillColor(...pal.accentRgb);
  doc.rect(margin, p2Y, 1.8, siahoH, 'F');

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...pal.accentDarkRgb);
  doc.text('POLÍTICA INTEGRADA DE LA CALIDAD, SEGURIDAD Y AMBIENTE (SIAHO)', margin + 5.5, p2Y + 6.5);
  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(51, 65, 85);
  doc.text(siahoLines, margin + 5.5, p2Y + 12);
  p2Y += siahoH + 8;

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('PORTAFOLIO DE SERVICIOS ESPECIALIZADOS', margin, p2Y);
  p2Y += 7;

  const drawServiceSection = (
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
    p2Y = drawServiceSection(act, p2Y);
  });

  // -------------------------------------------------------------------------
  // PÁGINA 3: SERVICIOS 03–05 & MARCO NORMATIVO
  // -------------------------------------------------------------------------
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawEditorialChrome(3);

  let p3Y = 22;
  activities.slice(2, 5).forEach((act) => {
    p3Y = drawServiceSection(act, p3Y);
  });

  if (!isSimple) {
    p3Y += 2;
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...pal.primaryDarkRgb);
    doc.text('MARCO NORMATIVO Y ESTÁNDARES APLICADOS', margin, p3Y);
    p3Y += 5;

    const normCol1 = 44;
    const normCol2 = innerW - normCol1;
    doc.setFillColor(...pal.primaryRgb);
    doc.rect(margin, p3Y, innerW, 8, 'F');
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text('CÓDIGO / NORMA', margin + 3.5, p3Y + 5.4);
    doc.text('ALCANCE DE APLICACIÓN EN PROYECTOS', margin + normCol1 + 3.5, p3Y + 5.4);
    p3Y += 8;

    const norms: [string, string][] = [
      ['API 653 / API 650', 'Inspección, reemplazo de pisos, envolventes y pruebas hidrostáticas de tanques.'],
      ['ASME Sec. IX / B31.3', 'Calificación de procedimientos y soldadores (WPS/PQR/WPQ) en piso y tuberías.'],
      ['SSPC-SP10 / NACE', 'Limpieza abrasiva con sandblasting a metal casi blanco y control DFT / Holiday.'],
      ['SIHO-A / RACDA', 'Saneamiento ambiental de fosas y acarreo seguro de crudo en camiones Vacuum.'],
      ['ISA-5.1 / HART / SCADA', 'Instrumentación de campo, lazos 4-20 mA y telemetría remota con empresa aliada.'],
    ];

    norms.forEach(([code, desc]) => {
      const nLines = doc.splitTextToSize(desc, normCol2 - 7) as string[];
      const rh = Math.max(10, nLines.length * 4 + 4.5);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, p3Y, normCol1, rh, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(margin + normCol1, p3Y, normCol2, rh, 'FD');

      doc.setFont(fontCfg.pdfFont, 'bold');
      doc.setFontSize(8.1);
      doc.setTextColor(...pal.primaryDarkRgb);
      doc.text(code, margin + 3.5, p3Y + 5.8);

      doc.setFont(fontCfg.pdfFont, 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(51, 65, 85);
      doc.text(nLines, margin + normCol1 + 3.5, p3Y + 5.8);
      p3Y += rh;
    });
  }

  // -------------------------------------------------------------------------
  // PÁGINA 4: EVIDENCIA OPERATIVA EN CAMPO (2x2 FOTOS LADO A LADO)
  // -------------------------------------------------------------------------
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawEditorialChrome(4);

  let p4Y = 22;
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('EVIDENCIA OPERATIVA EN CAMPO', margin, p4Y);
  p4Y += 5.5;

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Galería estratégica de nuestras actividades ejecutadas en campo con personal certificado y flota propia:',
    margin,
    p4Y
  );
  p4Y += 7;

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
    const cy = p4Y + row * (cardH4 + 8);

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

  // -------------------------------------------------------------------------
  // PÁGINA 5: ALQUILER DE EQUIPOS + TELEMETRÍA ALIADA + VENTAJAS COMPETITIVAS
  // -------------------------------------------------------------------------
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawEditorialChrome(5);

  let p5Y = 22;
  const equipAct = activities.find((a) => a.id === 'alquiler_equipos') ?? activities[2];
  const techAct =
    activities.find((a) => a.isTechAlliance) ?? activities[activities.length - 1];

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
    doc.roundedRect(fx, p5Y, featW, featH, 1.5, 1.5, 'FD');

    drawDualOrSinglePhotoPdf(
      doc,
      loadedImages[act.id],
      loadedSecondaryImages[act.id],
      fx + 2.5,
      p5Y + 2.5,
      featW - 5,
      49,
      2
    );
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...pal.primaryDarkRgb);
    const titleLines = doc.splitTextToSize(`${act.orderNumber}. ${act.title}`, featW - 8) as string[];
    doc.text(titleLines.slice(0, 2), fx + 4, p5Y + 57);

    doc.setFont(fontCfg.pdfFont, 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const subLines = doc.splitTextToSize(act.subtitle, featW - 8) as string[];
    doc.text(subLines.slice(0, 2), fx + 4, p5Y + 66);
  });

  p5Y += featH + 8;

  doc.setFillColor(...pal.softBgRgb);
  doc.setDrawColor(...pal.softBorderRgb);
  doc.roundedRect(margin, p5Y, innerW, 28, 1.5, 1.5, 'FD');
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...pal.primaryRgb);
  doc.text(`ALIANZA TECNOLÓGICA · ${profile.allyCompanyName.toUpperCase()}`, margin + 5, p5Y + 6.5);
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text(profile.allyFocusHeadline, margin + 5, p5Y + 12.2);
  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const allyDesc = doc.splitTextToSize(techAct.description || profile.allySummary, innerW - 10) as string[];
  doc.text(allyDesc.slice(0, 2), margin + 5, p5Y + 17.5);

  p5Y += 35;
  if (!isSimple) {
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...pal.primaryDarkRgb);
    doc.text('VENTAJAS COMPETITIVAS Y CAPACIDAD OPERATIVA', margin, p5Y);
    p5Y += 4.5;

    const vCol1 = 48;
    const vCol2 = innerW - vCol1;
    doc.setFillColor(...pal.primaryRgb);
    doc.rect(margin, p5Y, innerW, 8, 'F');
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text('FACTOR DIFERENCIADOR', margin + 3.5, p5Y + 5.4);
    doc.text('BENEFICIO DIRECTO Y TECNOLOGÍA APLICADA', margin + vCol1 + 3.5, p5Y + 5.4);
    p5Y += 8;

    const advantages: [string, string][] = [
      ['Saneamiento & Vacuum Propio', 'Limpieza de fosas, extracción de lodos y transporte certificado en unidades Vacuum de alto caudal.'],
      ['Alquiler de Maquinaria', 'Compresores rotativos, tolvas de sandblasting, máquinas de soldar, generadores y grúas certificadas.'],
      ['Protección & Soldadura API 653', 'Preparación abrasiva SSPC-SP10, esquemas epóxicos y soldadura de piso certificada ASME IX.'],
      ['Instrumentación & Telemetría', 'Medición radar de nivel, lazos 4-20 mA / HART, transmisión LoRaWAN/LTE y supervisión SCADA 24/7.'],
      ['Trazabilidad Documental', 'Entrega de dossier de calidad completo: registros NDT, espesores DFT y pruebas hidrostáticas PTS.'],
    ];

    advantages.forEach(([factor, benefit]) => {
      const bLines = doc.splitTextToSize(benefit, vCol2 - 7) as string[];
      const rh = Math.max(11, bLines.length * 4 + 4.5);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, p5Y, vCol1, rh, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(margin + vCol1, p5Y, vCol2, rh, 'FD');

      doc.setFont(fontCfg.pdfFont, 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      const fLines = doc.splitTextToSize(factor, vCol1 - 6) as string[];
      doc.text(fLines, margin + 3.5, p5Y + 5.5);

      doc.setFont(fontCfg.pdfFont, 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(51, 65, 85);
      doc.text(bLines, margin + vCol1 + 3.5, p5Y + 5.5);
      p5Y += rh;
    });
  }

  // -------------------------------------------------------------------------
  // PÁGINA 6: INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL + CÓDIGO QR
  // -------------------------------------------------------------------------
  doc.addPage('letter', 'portrait');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');
  drawEditorialChrome(6);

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

  let p6Y = 30 + cTitleLines.length * 6 + 3;
  doc.setDrawColor(...pal.accentRgb);
  doc.setLineWidth(0.5);
  doc.line(margin, p6Y, pageW - margin, p6Y);
  doc.setLineWidth(0.2);
  p6Y += 7;

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const cIntroLines = doc.splitTextToSize(profile.commercialContactIntro, innerW) as string[];
  doc.text(cIntroLines, margin, p6Y);
  p6Y += cIntroLines.length * 4.8 + 6;

  const labelW6 = 56;
  const valW6 = innerW - labelW6;

  profile.commercialContactRows.forEach((row) => {
    const valLines = doc.splitTextToSize(row.value || '—', valW6 - 8) as string[];
    const lblLines = doc.splitTextToSize(row.label || '—', labelW6 - 6) as string[];
    const rowH = Math.max(11, Math.max(valLines.length, lblLines.length) * 4.8 + 5.5);

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, p6Y, labelW6, rowH, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(margin + labelW6, p6Y, valW6, rowH, 'FD');

    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(lblLines, margin + 3.5, p6Y + 6.5);

    const isEmph =
      row.label.toUpperCase().includes('CONTACTO') ||
      row.label.toUpperCase().includes('TELÉFONO') ||
      row.label.toUpperCase().includes('WHATSAPP');
    doc.setFont(fontCfg.pdfFont, isEmph ? 'bold' : 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text(valLines, margin + labelW6 + 4, p6Y + 6.5);

    p6Y += rowH;
  });

  // Clean Light Corporate QR Closure Box
  const qrBoxY = Math.max(p6Y + 10, pageH - 64);
  doc.setFillColor(...pal.softBgRgb);
  doc.setDrawColor(...pal.softBorderRgb);
  doc.roundedRect(margin, qrBoxY, innerW, 40, 2, 2, 'FD');

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('Cierre Institucional & Atención Comercial', margin + 6, qrBoxY + 9);
  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(30, 41, 59);
  doc.text(`Correo: ${profile.contactEmail}`, margin + 6, qrBoxY + 16);
  doc.text(`Teléfono: ${profile.contactPhone}`, margin + 6, qrBoxY + 22);
  const addrWrap = doc.splitTextToSize(`Sede: ${profile.contactAddress}`, innerW - 52) as string[];
  doc.text(addrWrap.slice(0, 2), margin + 6, qrBoxY + 28);

  const qrFrameX = margin + innerW - 38;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(qrFrameX, qrBoxY + 3.5, 32, 33, 1.5, 1.5, 'FD');
  if (loadedQr) {
    drawAspectFitImagePdf(
      doc,
      loadedQr.jpegDataUrl,
      loadedQr.width,
      loadedQr.height,
      qrFrameX + 2.5,
      qrBoxY + 5,
      27,
      25
    );
  }
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('FICHA QR DIRECTA', qrFrameX + 16, qrBoxY + 34.5, { align: 'center' });

  return doc.output('blob');
}

// ============================================================================
// 1B. DOSSIER EDITORIAL 6 PÁGINAS — CARTA VERTICAL · WORD (.docx)
// ============================================================================
export async function generateLetter5PageBrochureDocxBlob(
  payload: BrochureExportPayload
): Promise<Blob> {
  const { profile, activities } = payload;
  const pal = getBrochurePalette(profile.stylePaletteId);
  const fontCfg = getBrochureFontConfig(profile.fontFamilyId);
  const isSimple = profile.layoutDensity === 'simple';
  const {
    loadedLogo,
    loadedQr,
    loadedImages,
    loadedSecondaryImages,
    loadedCoverHero,
    loadedCoverSecondary,
  } = await preloadPayloadMedia(payload);

  // Safe US Letter printable width: 10080 twips (0.75 in left/right margins)
  const contentW = 10080;
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } as const;
  const slateBorder = { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' } as const;
  const amberLeftBorder = { style: BorderStyle.SINGLE, size: 24, color: pal.accentHex } as const;
  const allNoBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
  const allCardBorders = {
    top: slateBorder,
    bottom: slateBorder,
    left: slateBorder,
    right: slateBorder,
  };

  const logoFit = loadedLogo ? fitSize(loadedLogo.width, loadedLogo.height, 130, 52) : null;
  const qrFit = loadedQr ? fitSize(loadedQr.width, loadedQr.height, 92, 92) : null;

  // PÁGINA 1: PORTADA & QUIÉNES SOMOS
  const p1Header = new Table({
    width: { size: contentW, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [2800, contentW - 2800],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 2800, type: WidthType.DXA },
            borders: allNoBorders,
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                children:
                  loadedLogo && logoFit
                    ? [new ImageRun({ type: 'png', data: loadedLogo.pngBytes, transformation: logoFit })]
                    : [new TextRun({ text: profile.companyName, bold: true, size: 22, color: pal.primaryDarkHex })],
              }),
            ],
          }),
          new TableCell({
            width: { size: contentW - 2800, type: WidthType.DXA },
            borders: allNoBorders,
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: 'DOSSIER CORPORATIVO',
                    font: fontCfg.docxFont,
                    size: 18,
                    bold: true,
                    color: pal.accentDarkHex,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: profile.companyName.toUpperCase(),
                    font: fontCfg.docxFont,
                    size: 24,
                    bold: true,
                    color: pal.primaryDarkHex,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${profile.rif} · ${profile.tagline}`,
                    font: fontCfg.docxFont,
                    size: 17,
                    italics: true,
                    color: '475569',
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
    p1Header,
    new Paragraph({
      spacing: { before: 280, after: 80 },
      children: [
        new TextRun({
          text: 'QUIÉNES SOMOS & PROPUESTA DE VALOR',
          font: fontCfg.docxFont,
          size: 26,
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
          size: 24,
          bold: true,
          color: '1E293B',
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 220, line: 270 },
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
      spacing: { before: 100, after: 80 },
      children: buildDualOrSingleDocxRuns(
        loadedCoverHero,
        loadedCoverSecondary,
        520,
        260,
        250,
        170
      ),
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

  // PÁGINA 2: DIRECCIONAMIENTO ESTRATÉGICO + SIAHO + PORTAFOLIO (01..02)
  const p2LblW = 2800;
  const p2ValW = contentW - p2LblW;
  const page2Nodes: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      spacing: { before: 60, after: 80 },
      children: [new TextRun({ text: 'DIRECCIONAMIENTO ESTRATÉGICO Y PERFIL', font: fontCfg.docxFont, size: 26, bold: true, color: pal.primaryDarkHex })],
    }),
    new Table({
      width: { size: contentW, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [p2LblW, p2ValW],
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: p2LblW, type: WidthType.DXA },
              borders: allCardBorders,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.primaryHex },
              margins: { top: 100, bottom: 100, left: 140, right: 140 },
              children: [new Paragraph({ children: [new TextRun({ text: 'PILAR', font: fontCfg.docxFont, size: 17, bold: true, color: 'FFFFFF' })] })],
            }),
            new TableCell({
              width: { size: p2ValW, type: WidthType.DXA },
              borders: allCardBorders,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.primaryHex },
              margins: { top: 100, bottom: 100, left: 140, right: 140 },
              children: [new Paragraph({ children: [new TextRun({ text: 'DECLARACIÓN CORPORATIVA', font: fontCfg.docxFont, size: 17, bold: true, color: 'FFFFFF' })] })],
            }),
          ],
        }),
        ...[
          ['Misión', profile.missionText],
          ['Visión', profile.visionText],
          ['Valores', profile.valuesText],
        ].map(
          ([k, v]) =>
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  width: { size: p2LblW, type: WidthType.DXA },
                  borders: allCardBorders,
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
                  margins: { top: 110, bottom: 110, left: 140, right: 140 },
                  children: [new Paragraph({ children: [new TextRun({ text: k, font: fontCfg.docxFont, size: 18, bold: true, color: '1E293B' })] })],
                }),
                new TableCell({
                  width: { size: p2ValW, type: WidthType.DXA },
                  borders: allCardBorders,
                  margins: { top: 110, bottom: 110, left: 140, right: 140 },
                  children: [new Paragraph({ children: [new TextRun({ text: v, font: fontCfg.docxFont, size: 18, color: '334155' })] })],
                }),
              ],
            })
        ),
      ],
    }),
    new Paragraph({ spacing: { before: 140, after: 0 }, children: [] }),
    new Table({
      width: { size: contentW, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [contentW],
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: contentW, type: WidthType.DXA },
              borders: {
                top: slateBorder,
                bottom: slateBorder,
                right: slateBorder,
                left: amberLeftBorder,
              },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.accentSoftBgHex },
              margins: { top: 140, bottom: 140, left: 180, right: 160 },
              children: [
                new Paragraph({
                  spacing: { after: 50 },
                  children: [new TextRun({ text: 'POLÍTICA INTEGRADA DE LA CALIDAD, SEGURIDAD Y AMBIENTE (SIAHO)', font: fontCfg.docxFont, size: 18, bold: true, color: pal.accentDarkHex })],
                }),
                new Paragraph({
                  children: [new TextRun({ text: profile.siahoPolicyText, font: fontCfg.docxFont, size: 18, color: '334155' })],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 200, after: 80 },
      children: [new TextRun({ text: 'PORTAFOLIO DE SERVICIOS ESPECIALIZADOS', font: fontCfg.docxFont, size: 25, bold: true, color: pal.primaryDarkHex })],
    }),
    ...activities.slice(0, 2).flatMap((act) => [
      new Paragraph({
        spacing: { before: 100, after: 30 },
        children: [new TextRun({ text: `${act.orderNumber}. ${act.title}`, font: fontCfg.docxFont, size: 21, bold: true, color: pal.primaryDarkHex })],
      }),
      new Paragraph({
        spacing: { after: 40 },
        children: [new TextRun({ text: isSimple ? act.subtitle : `${act.categoryLabel.toUpperCase()} · ${act.normativeTags}`, font: fontCfg.docxFont, size: 16, bold: true, color: pal.accentDarkHex })],
      }),
      new Paragraph({
        spacing: { after: 50 },
        children: [new TextRun({ text: act.description, font: fontCfg.docxFont, size: 18, color: '334155' })],
      }),
      ...(isSimple
        ? []
        : act.highlights.map(
            (hl) =>
              new Paragraph({
                spacing: { after: 20 },
                children: [new TextRun({ text: `• ${hl}`, font: fontCfg.docxFont, size: 17, color: '1E293B' })],
              })
          )),
    ]),
  ];

  // PÁGINA 3: SERVICIOS 03–05 + MARCO NORMATIVO
  const page3Nodes: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    ...activities.slice(2, 5).flatMap((act) => [
      new Paragraph({
        spacing: { before: 90, after: 30 },
        children: [new TextRun({ text: `${act.orderNumber}. ${act.title}`, font: fontCfg.docxFont, size: 21, bold: true, color: pal.primaryDarkHex })],
      }),
      new Paragraph({
        spacing: { after: 40 },
        children: [new TextRun({ text: isSimple ? act.subtitle : `${act.categoryLabel.toUpperCase()} · ${act.normativeTags}`, font: fontCfg.docxFont, size: 16, bold: true, color: pal.accentDarkHex })],
      }),
      new Paragraph({
        spacing: { after: 50 },
        children: [new TextRun({ text: act.description, font: fontCfg.docxFont, size: 18, color: '334155' })],
      }),
      ...(isSimple
        ? []
        : act.highlights.map(
            (hl) =>
              new Paragraph({
                spacing: { after: 20 },
                children: [new TextRun({ text: `• ${hl}`, font: fontCfg.docxFont, size: 17, color: '1E293B' })],
              })
          )),
    ]),
    ...(isSimple
      ? []
      : [
          new Paragraph({
            spacing: { before: 160, after: 80 },
            children: [new TextRun({ text: 'MARCO NORMATIVO Y ESTÁNDARES APLICADOS', font: fontCfg.docxFont, size: 23, bold: true, color: pal.primaryDarkHex })],
          }),
          new Table({
            width: { size: contentW, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [2800, contentW - 2800],
            rows: [
              ['API 653 / API 650', 'Inspección, reemplazo de pisos, envolventes y pruebas hidrostáticas de tanques.'],
              ['ASME IX / B31.3', 'Calificación de procedimientos y soldadores (WPS/PQR/WPQ) en piso y tuberías.'],
              ['SSPC-SP10 / NACE', 'Limpieza abrasiva con sandblasting a metal casi blanco y control DFT / Holiday.'],
              ['SIHO-A / RACDA / ISA', 'Saneamiento ambiental, acarreo en vacuum e instrumentación remota SCADA.'],
            ].map(
              ([code, desc]) =>
                new TableRow({
                  cantSplit: true,
                  children: [
                    new TableCell({
                      width: { size: 2800, type: WidthType.DXA },
                      borders: allCardBorders,
                      shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
                      margins: { top: 90, bottom: 90, left: 120, right: 120 },
                      children: [new Paragraph({ children: [new TextRun({ text: code, font: fontCfg.docxFont, size: 18, bold: true, color: pal.primaryDarkHex })] })],
                    }),
                    new TableCell({
                      width: { size: contentW - 2800, type: WidthType.DXA },
                      borders: allCardBorders,
                      margins: { top: 90, bottom: 90, left: 120, right: 120 },
                      children: [new Paragraph({ children: [new TextRun({ text: desc, font: fontCfg.docxFont, size: 18, color: '334155' })] })],
                    }),
                  ],
                })
            ),
          }),
        ]),
  ];

  // PÁGINA 4: EVIDENCIA OPERATIVA EN CAMPO (2x2 FOTOS ENMARCADAS)
  const galleryIds = ['saneamiento_fosas', 'vacuum_crudo', 'sandblasting', 'soldadura_piso'];
  const galleryActs = galleryIds
    .map((id) => activities.find((a) => a.id === id))
    .filter((a): a is BrochureActivitySection => Boolean(a));
  const galColW = contentW / 2;
  const galRows: TableRow[] = [];
  for (let i = 0; i < galleryActs.length; i += 2) {
    const pair = galleryActs.slice(i, i + 2);
    galRows.push(
      new TableRow({
        cantSplit: true,
        children: pair.map((act) => {
          return new TableCell({
            width: { size: galColW, type: WidthType.DXA },
            borders: allCardBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 120, bottom: 120, left: 130, right: 130 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 80 },
                children: buildDualOrSingleDocxRuns(
                  loadedImages[act.id],
                  loadedSecondaryImages[act.id],
                  225,
                  138,
                  106,
                  98
                ),
              }),
              new Paragraph({
                spacing: { after: 40 },
                children: [new TextRun({ text: `${act.orderNumber}. ${act.title}`, font: fontCfg.docxFont, size: 19, bold: true, color: pal.primaryDarkHex })],
              }),
              new Paragraph({
                children: [new TextRun({ text: act.description, font: fontCfg.docxFont, size: 16, color: '334155' })],
              }),
            ],
          });
        }),
      })
    );
  }

  const page4Nodes: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      spacing: { before: 60, after: 40 },
      children: [new TextRun({ text: 'EVIDENCIA OPERATIVA EN CAMPO', font: fontCfg.docxFont, size: 26, bold: true, color: pal.primaryDarkHex })],
    }),
    new Paragraph({
      spacing: { before: 0, after: 120 },
      children: [new TextRun({ text: 'Registro fotográfico de campo con cuadrillas certificadas y equipamiento propio:', font: fontCfg.docxFont, size: 18, color: '475569' })],
    }),
    new Table({
      width: { size: contentW, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [galColW, galColW],
      rows: galRows,
    }),
  ];

  // PÁGINA 5: ALQUILER + TELEMETRÍA ALIADA + VENTAJAS COMPETITIVAS
  const equipAct = activities.find((a) => a.id === 'alquiler_equipos') ?? activities[2];
  const techAct =
    activities.find((a) => a.isTechAlliance) ?? activities[activities.length - 1];

  const page5Nodes: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    new Table({
      width: { size: contentW, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [galColW, galColW],
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: galColW, type: WidthType.DXA },
              borders: allCardBorders,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
              margins: { top: 120, bottom: 120, left: 130, right: 130 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 80 },
                  children: buildDualOrSingleDocxRuns(
                    loadedImages[equipAct.id],
                    loadedSecondaryImages[equipAct.id],
                    225,
                    138,
                    106,
                    98
                  ),
                }),
                new Paragraph({
                  spacing: { after: 35 },
                  children: [new TextRun({ text: `${equipAct.orderNumber}. ${equipAct.title}`, font: fontCfg.docxFont, size: 19, bold: true, color: pal.primaryDarkHex })],
                }),
                new Paragraph({
                  children: [new TextRun({ text: equipAct.subtitle, font: fontCfg.docxFont, size: 16, italics: true, color: '475569' })],
                }),
              ],
            }),
            new TableCell({
              width: { size: galColW, type: WidthType.DXA },
              borders: allCardBorders,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.softBgHex },
              margins: { top: 120, bottom: 120, left: 130, right: 130 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 80 },
                  children: buildDualOrSingleDocxRuns(
                    loadedImages[techAct.id],
                    loadedSecondaryImages[techAct.id],
                    225,
                    138,
                    106,
                    98
                  ),
                }),
                new Paragraph({
                  spacing: { after: 35 },
                  children: [new TextRun({ text: `${techAct.orderNumber}. ${techAct.title}`, font: fontCfg.docxFont, size: 19, bold: true, color: pal.primaryDarkHex })],
                }),
                new Paragraph({
                  children: [new TextRun({ text: techAct.subtitle, font: fontCfg.docxFont, size: 16, italics: true, color: '475569' })],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
    ...(isSimple
      ? []
      : [
          new Paragraph({
            spacing: { before: 160, after: 80 },
            children: [new TextRun({ text: 'VENTAJAS COMPETITIVAS Y ALIANZA TECNOLÓGICA', font: fontCfg.docxFont, size: 24, bold: true, color: pal.primaryDarkHex })],
          }),
          new Table({
            width: { size: contentW, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [3000, contentW - 3000],
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  new TableCell({
                    width: { size: 3000, type: WidthType.DXA },
                    borders: allCardBorders,
                    shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.primaryHex },
                    margins: { top: 90, bottom: 90, left: 120, right: 120 },
                    children: [new Paragraph({ children: [new TextRun({ text: 'FACTOR DIFERENCIADOR', font: fontCfg.docxFont, size: 17, bold: true, color: 'FFFFFF' })] })],
                  }),
                  new TableCell({
                    width: { size: contentW - 3000, type: WidthType.DXA },
                    borders: allCardBorders,
                    shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.primaryHex },
                    margins: { top: 90, bottom: 90, left: 120, right: 120 },
                    children: [new Paragraph({ children: [new TextRun({ text: 'BENEFICIO DIRECTO Y TECNOLOGÍA APLICADA', font: fontCfg.docxFont, size: 17, bold: true, color: 'FFFFFF' })] })],
                  }),
                ],
              }),
              ...[
                ['Saneamiento & Vacuum Propio', 'Limpieza de fosas, extracción de lodos y transporte certificado en unidades Vacuum.'],
                ['Alquiler de Equipos', 'Compresores, máquinas de soldar, generadores, tolvas y grúas con mantenimiento al día.'],
                ['Sandblasting & API 653', 'Preparación abrasiva SSPC-SP10, esquemas epóxicos y soldadura de piso ASME IX.'],
                ['Instrumentación & Telemetría', `${profile.allyCompanyName}: radares de nivel, 4-20 mA / HART, LoRaWAN/LTE y SCADA 24/7.`],
                ['Trazabilidad Documental', 'Dossier de calidad completo con registros NDT, espesores DFT y pruebas hidrostáticas.'],
              ].map(
                ([f, b]) =>
                  new TableRow({
                    cantSplit: true,
                    children: [
                      new TableCell({
                        width: { size: 3000, type: WidthType.DXA },
                        borders: allCardBorders,
                        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
                        margins: { top: 90, bottom: 90, left: 120, right: 120 },
                        children: [new Paragraph({ children: [new TextRun({ text: f, font: fontCfg.docxFont, size: 17, bold: true, color: '1E293B' })] })],
                      }),
                      new TableCell({
                        width: { size: contentW - 3000, type: WidthType.DXA },
                        borders: allCardBorders,
                        margins: { top: 90, bottom: 90, left: 120, right: 120 },
                        children: [new Paragraph({ children: [new TextRun({ text: b, font: fontCfg.docxFont, size: 17, color: '334155' })] })],
                      }),
                    ],
                  })
              ),
            ],
          }),
        ]),
  ];

  // PÁGINA 6: INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL + QR
  const p6LabelW = 3200;
  const p6ValW = contentW - p6LabelW;
  const page6Nodes: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      spacing: { before: 60, after: 40 },
      children: [new TextRun({ text: 'DOSSIER CORPORATIVO · FICHA INSTITUCIONAL Y PROCURA', font: fontCfg.docxFont, size: 17, bold: true, color: pal.accentDarkHex })],
    }),
    new Paragraph({
      spacing: { before: 0, after: 90 },
      children: [new TextRun({ text: 'INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL', font: fontCfg.docxFont, size: 28, bold: true, color: pal.primaryDarkHex })],
    }),
    new Paragraph({
      spacing: { before: 0, after: 160, line: 260 },
      children: [new TextRun({ text: profile.commercialContactIntro, font: fontCfg.docxFont, size: 19, color: '334155' })],
    }),
    new Table({
      width: { size: contentW, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [p6LabelW, p6ValW],
      rows: profile.commercialContactRows.map((row) => {
        const isEmph =
          row.label.toUpperCase().includes('CONTACTO') ||
          row.label.toUpperCase().includes('TELÉFONO') ||
          row.label.toUpperCase().includes('WHATSAPP');
        return new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: p6LabelW, type: WidthType.DXA },
              borders: allCardBorders,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
              margins: { top: 120, bottom: 120, left: 140, right: 140 },
              children: [new Paragraph({ children: [new TextRun({ text: row.label, font: fontCfg.docxFont, size: 18, bold: true, color: '1E293B' })] })],
            }),
            new TableCell({
              width: { size: p6ValW, type: WidthType.DXA },
              borders: allCardBorders,
              margins: { top: 120, bottom: 120, left: 140, right: 140 },
              children: [new Paragraph({ children: [new TextRun({ text: row.value, font: fontCfg.docxFont, size: 19, bold: isEmph, color: '0F172A' })] })],
            }),
          ],
        });
      }),
    }),
    new Paragraph({ spacing: { before: 200, after: 0 }, children: [] }),
    new Table({
      width: { size: contentW, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [contentW - 2400, 2400],
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: contentW - 2400, type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: allCardBorders,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.softBgHex },
              margins: { top: 150, bottom: 150, left: 170, right: 170 },
              children: [
                new Paragraph({
                  spacing: { after: 60 },
                  children: [new TextRun({ text: 'CIERRE INSTITUCIONAL Y ATENCIÓN COMERCIAL', font: fontCfg.docxFont, size: 18, bold: true, color: pal.primaryDarkHex })],
                }),
                new Paragraph({
                  spacing: { after: 40 },
                  children: [new TextRun({ text: `Correo: ${profile.contactEmail}   ·   Tel: ${profile.contactPhone}`, font: fontCfg.docxFont, size: 18, bold: true, color: pal.primaryHex })],
                }),
                new Paragraph({
                  children: [new TextRun({ text: profile.contactAddress, font: fontCfg.docxFont, size: 17, color: '334155' })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 2400, type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: allCardBorders,
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
              margins: { top: 110, bottom: 110, left: 110, right: 110 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children:
                    loadedQr && qrFit
                      ? [new ImageRun({ type: 'png', data: loadedQr.pngBytes, transformation: qrFit })]
                      : [new TextRun({ text: 'QR CONTACTO', bold: true, size: 16 })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 40 },
                  children: [new TextRun({ text: 'FICHA QR DIRECTA', font: fontCfg.docxFont, size: 14, bold: true, color: pal.primaryDarkHex })],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  ];

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.PORTRAIT,
              width: 12240,
              height: 15840,
            },
            margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 },
          },
        },
        children: [
          ...page1Nodes,
          ...page2Nodes,
          ...page3Nodes,
          ...page4Nodes,
          ...page5Nodes,
          ...page6Nodes,
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}

// ============================================================================
// 2A. TRÍPTICO PLEGABLE (2 HOJAS CARTA HORIZONTAL · 6 CARAS CLARAS MODELO WA0056) · PDF
// ============================================================================
export async function generateTrifoldBrochurePdfBlob(
  payload: BrochureExportPayload
): Promise<Blob> {
  const { profile, activities } = payload;
  const pal = getBrochurePalette(profile.stylePaletteId);
  const fontCfg = getBrochureFontConfig(profile.fontFamilyId);
  const isSimple = profile.layoutDensity === 'simple';
  const {
    loadedLogo,
    loadedQr,
    loadedImages,
    loadedSecondaryImages,
    loadedCoverHero,
    loadedCoverSecondary,
  } = await preloadPayloadMedia(payload);

  // US Letter Landscape: 279.4 x 215.9 mm -> 3 panels of 93.13 mm
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
    compress: true,
  });

  const pageW = 279.4;
  const pageH = 215.9;
  const panelW = pageW / 3; // 93.133 mm
  const padX = 9;
  const padY = 12;
  const pInnerW = panelW - padX * 2;

  const saneamientoAct =
    activities.find((a) => a.id === 'saneamiento_fosas') ?? activities[0];
  const vacuumAct =
    activities.find((a) => a.id === 'vacuum_crudo') ?? activities[1];
  const equipAct =
    activities.find((a) => a.id === 'alquiler_equipos') ?? activities[2];
  const sandAct =
    activities.find((a) => a.id === 'sandblasting') ?? activities[3];
  const soldaduraAct =
    activities.find((a) => a.id === 'soldadura_piso') ?? activities[4];
  const techAct =
    activities.find((a) => a.isTechAlliance) ?? activities[activities.length - 1];

  const drawTrifoldFooter = (sheetLabel: string, pageNum: number) => {
    doc.setDrawColor(203, 213, 225);
    doc.line(padX, pageH - 12, pageW - padX, pageH - 12);
    doc.setFont(fontCfg.pdfFont, 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${profile.companyName} · ${profile.rif} · ${sheetLabel}`,
      padX,
      pageH - 7.5
    );
    doc.text(`Página ${pageNum} de 2`, pageW - padX, pageH - 7.5, {
      align: 'right',
    });
  };

  const drawFoldGuides = () => {
    doc.setDrawColor(203, 213, 225);
    doc.setLineDashPattern([2, 2], 0);
    doc.line(panelW, 5, panelW, pageH - 14);
    doc.line(panelW * 2, 5, panelW * 2, pageH - 14);
    doc.setLineDashPattern([], 0);
  };

  // =========================================================================
  // HOJA 1 — FRENTE (Portada Soft Ice-Blue | Quiénes Somos + Foto | Servicios Medulares)
  // Colores claros y elegantes sin fondos oscuros/negros.
  // =========================================================================
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // --- Col 1 (Izq): Portada (Soft Ice-Blue #EFF6FF + Medium Blue Accent) ---
  const c1X = padX;
  doc.setFillColor(...pal.softBgRgb); // #EFF6FF bright ice-blue
  doc.rect(4, 5, panelW - 8, pageH - 19, 'F');
  doc.setFillColor(...pal.primaryRgb); // #1D4ED8 corporate blue top strip
  doc.rect(4, 5, panelW - 8, 3, 'F');

  // Logo card
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...pal.softBorderRgb);
  doc.roundedRect(c1X, padY + 2, pInnerW, 20, 1.5, 1.5, 'FD');
  if (loadedLogo) {
    drawAspectFitImagePdf(
      doc,
      loadedLogo.jpegDataUrl,
      loadedLogo.width,
      loadedLogo.height,
      c1X + 4,
      padY + 3.5,
      pInnerW - 8,
      17
    );
  }

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...pal.accentDarkRgb);
  doc.text('DOSSIER CORPORATIVO', c1X, padY + 28.5);

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  const c1Brand = doc.splitTextToSize(profile.companyName.toUpperCase(), pInnerW) as string[];
  doc.text(c1Brand, c1X, padY + 35);

  let y1 = padY + 35 + c1Brand.length * 5.6 + 1;
  doc.setFont(fontCfg.pdfFont, 'italic');
  doc.setFontSize(7.8);
  doc.setTextColor(...pal.primaryRgb);
  const c1Tag = doc.splitTextToSize(profile.tagline, pInnerW) as string[];
  doc.text(c1Tag, c1X, y1);
  y1 += c1Tag.length * 3.8 + 4;

  doc.setDrawColor(...pal.accentRgb);
  doc.setLineWidth(0.45);
  doc.line(c1X, y1, c1X + pInnerW, y1);
  doc.setLineWidth(0.2);
  y1 += 5;

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  const c1Pitch = doc.splitTextToSize(
    'Saneamiento ambiental, acarreo en vacuum, alquiler de maquinaria, sandblasting, soldadura API 653 y telemetría SCADA.',
    pInnerW
  ) as string[];
  doc.text(c1Pitch, c1X, y1);
  y1 += c1Pitch.length * 3.8 + 5;

  // Framed Hero Photo + caption strip cleanly inside Portada
  const c1PhotoH = 54;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...pal.softBorderRgb);
  doc.roundedRect(c1X, y1, pInnerW, c1PhotoH, 1.5, 1.5, 'FD');
  drawDualOrSinglePhotoPdf(
    doc,
    loadedCoverHero,
    loadedCoverSecondary,
    c1X + 1.5,
    y1 + 1.5,
    pInnerW - 3,
    c1PhotoH - 3,
    1.8
  );
  doc.setFont(fontCfg.pdfFont, 'italic');
  doc.setFontSize(7);
  doc.setTextColor(51, 65, 85);
  const c1Cap = doc.splitTextToSize(profile.coverCaption, pInnerW) as string[];
  doc.text(c1Cap.slice(0, 2), c1X + pInnerW / 2, y1 + c1PhotoH + 4.5, { align: 'center' });

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text(`${profile.rif} · República Bolivariana de Venezuela`, c1X, pageH - 20);

  // --- Col 2 (Centro): Quiénes Somos + Foto + Misión & Visión (Blanco) ---
  const c2X = panelW + padX;
  doc.setFillColor(...pal.accentRgb); // Warm Amber top rule
  doc.rect(panelW + 4, 5, panelW - 8, 2.5, 'F');

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('QUIÉNES SOMOS', c2X, padY + 4);

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  const c2Summary = doc.splitTextToSize(profile.heroSummary, pInnerW) as string[];
  doc.text(c2Summary.slice(0, 6), c2X, padY + 10);

  let y2 = padY + 10 + Math.min(6, c2Summary.length) * 3.8 + 4;
  // Framed Centered Photo (Saneamiento Ambiental y Limpieza de Fosas)
  const c2PhotoH = 44;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(c2X, y2, pInnerW, c2PhotoH, 1.5, 1.5, 'FD');
  drawDualOrSinglePhotoPdf(
    doc,
    loadedImages[saneamientoAct.id],
    loadedSecondaryImages[saneamientoAct.id],
    c2X + 1.5,
    y2 + 1.5,
    pInnerW - 3,
    c2PhotoH - 3,
    1.8
  );
  doc.setFont(fontCfg.pdfFont, 'italic');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(saneamientoAct.title, c2X + pInnerW / 2, y2 + c2PhotoH + 4.5, {
    align: 'center',
    maxWidth: pInnerW,
  });

  y2 += c2PhotoH + 11;
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('MISIÓN & VISIÓN', c2X, y2);
  y2 += 5.5;

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 23, 42);
  const misLines = doc.splitTextToSize(`Misión: ${profile.missionText}`, pInnerW) as string[];
  doc.text(misLines.slice(0, 4), c2X, y2);
  y2 += Math.min(4, misLines.length) * 3.6 + 2.5;

  doc.setFont(fontCfg.pdfFont, 'normal');
  const visLines = doc.splitTextToSize(`Visión: ${profile.visionText}`, pInnerW) as string[];
  doc.text(visLines.slice(0, 4), c2X, y2);

  // --- Col 3 (Der): Servicios Medulares (Blanco con viñetas claras) ---
  const c3X = panelW * 2 + padX;
  doc.setFillColor(...pal.primaryRgb); // Corporate Blue top rule
  doc.rect(panelW * 2 + 4, 5, panelW - 8, 2.5, 'F');

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('SERVICIOS MEDULARES', c3X, padY + 4);

  let y3 = padY + 11;
  const medularBlocks = [
    {
      title: `1. ${saneamientoAct.title}`,
      subtitle: saneamientoAct.subtitle,
      bullets: saneamientoAct.highlights,
    },
    {
      title: `2. ${vacuumAct.title}`,
      subtitle: vacuumAct.subtitle,
      bullets: vacuumAct.highlights,
    },
    {
      title: `3. ${equipAct.title}`,
      subtitle: equipAct.subtitle,
      bullets: equipAct.highlights,
    },
    {
      title: `4. ${sandAct.title}`,
      subtitle: sandAct.subtitle,
      bullets: sandAct.highlights.slice(0, 2),
    },
  ];

  medularBlocks.forEach((blk) => {
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...pal.primaryDarkRgb);
    const bt = doc.splitTextToSize(blk.title, pInnerW) as string[];
    doc.text(bt, c3X, y3);
    y3 += bt.length * 3.9 + 1.5;

    if (isSimple) {
      doc.setFont(fontCfg.pdfFont, 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      const sl = doc.splitTextToSize(blk.subtitle, pInnerW) as string[];
      doc.text(sl, c3X, y3);
      y3 += sl.length * 3.6 + 4.5;
    } else {
      blk.bullets.forEach((b) => {
        doc.setFillColor(...pal.accentRgb);
        doc.circle(c3X + 1.8, y3 - 1, 0.7, 'F');
        doc.setFont(fontCfg.pdfFont, 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(51, 65, 85);
        const bl = doc.splitTextToSize(b, pInnerW - 5) as string[];
        doc.text(bl, c3X + 4.5, y3);
        y3 += bl.length * 3.5 + 1.2;
      });
      y3 += 3.5;
    }
  });

  drawFoldGuides();
  drawTrifoldFooter('Tríptico Corporativo (Frente)', 1);

  // =========================================================================
  // HOJA 2 — REVERSO (Soldadura & Sandblasting | Telemetría & Tabla | Contáctenos)
  // =========================================================================
  doc.addPage('letter', 'landscape');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // --- Col 1 (Izq): Soldadura API 653 & Sandblasting + Foto + Callout Ámbar ---
  doc.setFillColor(...pal.primaryRgb);
  doc.rect(4, 5, panelW - 8, 2.5, 'F');

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('SOLDADURA API 653 & SANDBLASTING', c1X, padY + 4);

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  const sDesc = doc.splitTextToSize(soldaduraAct.description, pInnerW) as string[];
  doc.text(sDesc.slice(0, 4), c1X, padY + 10);

  let y21 = padY + 10 + Math.min(4, sDesc.length) * 3.8 + 4;
  const p21PhotoH = 48;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(c1X, y21, pInnerW, p21PhotoH, 1.5, 1.5, 'FD');
  drawDualOrSinglePhotoPdf(
    doc,
    loadedImages[soldaduraAct.id],
    loadedSecondaryImages[soldaduraAct.id],
    c1X + 1.5,
    y21 + 1.5,
    pInnerW - 3,
    p21PhotoH - 3,
    1.8
  );
  doc.setFont(fontCfg.pdfFont, 'italic');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Soldadura de piso API 653, sandblasting SSPC-SP10 y ensayos NDT.',
    c1X + pInnerW / 2,
    y21 + p21PhotoH + 4.5,
    { align: 'center', maxWidth: pInnerW }
  );

  y21 += p21PhotoH + 10;
  // Warm Amber Callout Box: CALIDAD GARANTIZADA & SIAHO
  doc.setFillColor(...pal.accentSoftBgRgb);
  doc.setDrawColor(...pal.accentSoftBorderRgb);
  doc.roundedRect(c1X, y21, pInnerW, 38, 1.5, 1.5, 'FD');
  doc.setFillColor(...pal.accentRgb);
  doc.rect(c1X, y21, 1.8, 38, 'F');
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...pal.accentDarkRgb);
  doc.text('CALIDAD GARANTIZADA & SIAHO', c1X + 5, y21 + 7);
  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  const calText = doc.splitTextToSize(profile.siahoPolicyText, pInnerW - 8) as string[];
  doc.text(calText.slice(0, 5), c1X + 5, y21 + 13);

  // --- Col 2 (Centro): Alianza Tecnológica (Instrumentación y Telemetría) + Foto + Tabla ---
  doc.setFillColor(...pal.primaryRgb);
  doc.rect(panelW + 4, 5, panelW - 8, 2.5, 'F');

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('INSTRUMENTACIÓN Y TELEMETRÍA', c2X, padY + 4);

  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  const tDesc = doc.splitTextToSize(
    techAct.description || profile.allySummary,
    pInnerW
  ) as string[];
  doc.text(tDesc.slice(0, 4), c2X, padY + 10);

  let y22 = padY + 10 + Math.min(4, tDesc.length) * 3.8 + 4;
  const p22PhotoH = 48;
  doc.setFillColor(...pal.softBgRgb);
  doc.setDrawColor(...pal.softBorderRgb);
  doc.roundedRect(c2X, y22, pInnerW, p22PhotoH, 1.5, 1.5, 'FD');
  drawDualOrSinglePhotoPdf(
    doc,
    loadedImages[techAct.id],
    loadedSecondaryImages[techAct.id],
    c2X + 1.5,
    y22 + 1.5,
    pInnerW - 3,
    p22PhotoH - 3,
    1.8
  );
  doc.setFont(fontCfg.pdfFont, 'italic');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Sensórica 4-20 mA / HART y supervisión SCADA con empresa aliada.',
    c2X + pInnerW / 2,
    y22 + p22PhotoH + 4.5,
    { align: 'center', maxWidth: pInnerW }
  );

  y22 += p22PhotoH + 10;
  // Compact 2-Column Technical Table with medium corporate blue header (Detailed layout)
  if (!isSimple) {
    const tw1 = 27;
    const tw2 = pInnerW - tw1;
    doc.setFillColor(...pal.primaryRgb);
    doc.rect(c2X, y22, pInnerW, 6.5, 'F');
    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.text('SISTEMA / NORMA', c2X + 2.5, y22 + 4.4);
    doc.text('ALCANCE OPERATIVO', c2X + tw1 + 2.5, y22 + 4.4);
    y22 += 6.5;

    const tRows: [string, string][] = [
      ['Nivel / Radar', 'Medición continua en tanques y fosas'],
      ['LoRaWAN / LTE', 'Telemetría inalámbrica y SCADA 24/7'],
      ['API 653 / SSPC', 'Soldadura de piso y sandblasting'],
      ['Vacuum / Equipos', 'Acarreo de crudo y alquiler de flota'],
    ];
    tRows.forEach(([k, v]) => {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.rect(c2X, y22, tw1, 7.5, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(c2X + tw1, y22, tw2, 7.5, 'FD');
      doc.setFont(fontCfg.pdfFont, 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...pal.primaryDarkRgb);
      doc.text(k, c2X + 2.5, y22 + 5);
      doc.setFont(fontCfg.pdfFont, 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(v, c2X + tw1 + 2.5, y22 + 5);
      y22 += 7.5;
    });
  }

  // --- Col 3 (Der): CONTÁCTENOS (Soft Ice-Slate #F1F5F9 + Mint Disponibilidad + QR) ---
  doc.setFillColor(241, 245, 249); // #F1F5F9 soft slate tint matching model
  doc.rect(panelW * 2 + 4, 5, panelW - 8, pageH - 19, 'F');
  doc.setFillColor(...pal.primaryRgb);
  doc.rect(panelW * 2 + 4, 5, panelW - 8, 2.5, 'F');

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('CONTÁCTENOS', c3X, padY + 4);

  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text('Alianzas Comerciales & Procura', c3X, padY + 10);

  doc.setFont(fontCfg.pdfFont, 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  const c3Intro = doc.splitTextToSize(profile.commercialContactIntro, pInnerW) as string[];
  doc.text(c3Intro.slice(0, 3), c3X, padY + 15.5);

  let y23 = padY + 15.5 + Math.min(3, c3Intro.length) * 3.6 + 4;
  const lblW3 = 23;
  const valW3 = pInnerW - lblW3;
  const compactContactRows = [
    ...profile.commercialContactRows.slice(0, 5),
    { id: 'email_row', label: 'CORREO', value: profile.contactEmail },
  ];

  compactContactRows.forEach((row) => {
    const vLines = doc.splitTextToSize(row.value || '—', valW3 - 4) as string[];
    const rh = Math.max(7.2, vLines.length * 3.5 + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(c3X, y23, lblW3, rh, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(c3X + lblW3, y23, valW3, rh, 'FD');

    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...pal.primaryDarkRgb);
    const lLines = doc.splitTextToSize(row.label, lblW3 - 3) as string[];
    doc.text(lLines[0] ?? row.label, c3X + 2, y23 + 4.8);

    doc.setFont(fontCfg.pdfFont, 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text(vLines.slice(0, 2), c3X + lblW3 + 2, y23 + 4.8);
    y23 += rh;
  });

  y23 += 5;
  // Soft Mint Green Box: DISPONIBILIDAD EN CAMPO (matching model!)
  doc.setFillColor(236, 253, 245); // #ECFDF5
  doc.setDrawColor(110, 231, 183); // #6EE7B7
  doc.roundedRect(c3X, y23, pInnerW, 20, 1.5, 1.5, 'FD');
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(4, 120, 87);
  doc.text('DISPONIBILIDAD EN CAMPO', c3X + 3.5, y23 + 6);
  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(6, 95, 70);
  const dispLines = doc.splitTextToSize(
    'Cuadrillas técnicas, camiones Vacuum y flota de equipos propios listos para movilización nacional.',
    pInnerW - 7
  ) as string[];
  doc.text(dispLines, c3X + 3.5, y23 + 11.5);

  // Scannable QR Card at bottom of Contact panel
  const qrY3 = Math.max(y23 + 23, pageH - 44);
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(c3X, qrY3, pInnerW, 24, 1.5, 1.5, 'FD');
  if (loadedQr) {
    drawAspectFitImagePdf(
      doc,
      loadedQr.jpegDataUrl,
      loadedQr.width,
      loadedQr.height,
      c3X + 2.5,
      qrY3 + 2,
      20,
      20
    );
  }
  doc.setFont(fontCfg.pdfFont, 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...pal.primaryDarkRgb);
  doc.text(profile.companyName, c3X + 25, qrY3 + 8.5);
  doc.setFont(fontCfg.pdfFont, 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(51, 65, 85);
  doc.text('Solidez y Confianza Industrial', c3X + 25, qrY3 + 13.5);
  doc.text('Escanee QR para contacto directo', c3X + 25, qrY3 + 18.5);

  drawFoldGuides();
  drawTrifoldFooter('Tríptico Corporativo (Reverso)', 2);

  return doc.output('blob');
}

// ============================================================================
// 2B. TRÍPTICO PLEGABLE (2 HOJAS CARTA · 6 CARAS CLARAS) · WORD (.docx)
// ============================================================================
export async function generateTrifoldBrochureDocxBlob(
  payload: BrochureExportPayload
): Promise<Blob> {
  const { profile, activities } = payload;
  const pal = getBrochurePalette(profile.stylePaletteId);
  const fontCfg = getBrochureFontConfig(profile.fontFamilyId);
  const isSimple = profile.layoutDensity === 'simple';
  const {
    loadedLogo,
    loadedQr,
    loadedImages,
    loadedSecondaryImages,
    loadedCoverHero,
    loadedCoverSecondary,
  } = await preloadPayloadMedia(payload);

  // US Letter Landscape: 15840 x 12240 twips, margins 540 twips -> 14760 twips across 3 equal panels (4920 each)
  const totalW = 14760;
  const panelW = 4920;
  const slateBorder = { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' } as const;
  const panelBorders = {
    top: slateBorder,
    bottom: slateBorder,
    left: slateBorder,
    right: slateBorder,
  };

  // Safe inner image width <= 190px (single) or <= 90px x 2 (dual) inside 4920-twip column
  const logoFit = loadedLogo ? fitSize(loadedLogo.width, loadedLogo.height, 140, 50) : null;
  const qrFit = loadedQr ? fitSize(loadedQr.width, loadedQr.height, 76, 76) : null;

  const saneamientoAct =
    activities.find((a) => a.id === 'saneamiento_fosas') ?? activities[0];
  const vacuumAct =
    activities.find((a) => a.id === 'vacuum_crudo') ?? activities[1];
  const equipAct =
    activities.find((a) => a.id === 'alquiler_equipos') ?? activities[2];
  const sandAct =
    activities.find((a) => a.id === 'sandblasting') ?? activities[3];
  const soldaduraAct =
    activities.find((a) => a.id === 'soldadura_piso') ?? activities[4];
  const techAct =
    activities.find((a) => a.isTechAlliance) ?? activities[activities.length - 1];

  // HOJA 1 — FRENTE (Portada Soft Ice-Blue | Quiénes Somos + Foto | Servicios Medulares)
  const sheet1Table = new Table({
    width: { size: totalW, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [panelW, panelW, panelW],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          // Col 1: Portada (Light Ice-Blue EFF6FF)
          new TableCell({
            width: { size: panelW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: panelBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.softBgHex },
            margins: { top: 240, bottom: 240, left: 320, right: 320 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 120 },
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
                children:
                  loadedLogo && logoFit
                    ? [new ImageRun({ type: 'png', data: loadedLogo.pngBytes, transformation: logoFit })]
                    : [new TextRun({ text: profile.companyName, bold: true, size: 22, color: pal.primaryDarkHex })],
              }),
              new Paragraph({
                spacing: { after: 40 },
                children: [new TextRun({ text: 'DOSSIER CORPORATIVO', font: fontCfg.docxFont, size: 16, bold: true, color: pal.accentDarkHex })],
              }),
              new Paragraph({
                spacing: { after: 60 },
                children: [new TextRun({ text: profile.companyName.toUpperCase(), font: fontCfg.docxFont, size: 26, bold: true, color: pal.primaryDarkHex })],
              }),
              new Paragraph({
                spacing: { after: 100 },
                children: [new TextRun({ text: profile.tagline, font: fontCfg.docxFont, size: 17, italics: true, color: pal.primaryHex })],
              }),
              new Paragraph({
                spacing: { after: 120 },
                children: [new TextRun({ text: 'Saneamiento ambiental, acarreo en vacuum, alquiler de equipos, sandblasting, soldadura API 653 y telemetría SCADA.', font: fontCfg.docxFont, size: 16, color: '334155' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 60 },
                children: buildDualOrSingleDocxRuns(
                  loadedCoverHero,
                  loadedCoverSecondary,
                  190,
                  112,
                  90,
                  85
                ),
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 120 },
                children: [new TextRun({ text: profile.coverCaption, font: fontCfg.docxFont, size: 14, italics: true, color: '475569' })],
              }),
              new Paragraph({
                spacing: { before: 40 },
                children: [new TextRun({ text: `${profile.rif} · República Bolivariana de Venezuela`, font: fontCfg.docxFont, size: 16, bold: true, color: pal.primaryDarkHex })],
              }),
            ],
          }),

          // Col 2: Quiénes Somos + Foto + Misión y Visión (White)
          new TableCell({
            width: { size: panelW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: panelBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 240, bottom: 240, left: 320, right: 320 },
            children: [
              new Paragraph({
                spacing: { after: 80 },
                children: [new TextRun({ text: 'QUIÉNES SOMOS', font: fontCfg.docxFont, size: 22, bold: true, color: pal.primaryDarkHex })],
              }),
              new Paragraph({
                spacing: { after: 120, line: 240 },
                children: [new TextRun({ text: profile.heroSummary, font: fontCfg.docxFont, size: 16, color: '334155' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 50 },
                children: buildDualOrSingleDocxRuns(
                  loadedImages[saneamientoAct.id],
                  loadedSecondaryImages[saneamientoAct.id],
                  190,
                  105,
                  90,
                  85
                ),
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 120 },
                children: [new TextRun({ text: saneamientoAct.title, font: fontCfg.docxFont, size: 15, italics: true, color: '475569' })],
              }),
              new Paragraph({
                spacing: { after: 60 },
                children: [new TextRun({ text: 'MISIÓN & VISIÓN', font: fontCfg.docxFont, size: 20, bold: true, color: pal.primaryDarkHex })],
              }),
              new Paragraph({
                spacing: { after: 60 },
                children: [new TextRun({ text: `Misión: ${profile.missionText}`, font: fontCfg.docxFont, size: 15, color: '334155' })],
              }),
              new Paragraph({
                children: [new TextRun({ text: `Visión: ${profile.visionText}`, font: fontCfg.docxFont, size: 15, color: '334155' })],
              }),
            ],
          }),

          // Col 3: Servicios Medulares (White)
          new TableCell({
            width: { size: panelW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: panelBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 240, bottom: 240, left: 320, right: 320 },
            children: [
              new Paragraph({
                spacing: { after: 100 },
                children: [new TextRun({ text: 'SERVICIOS MEDULARES', font: fontCfg.docxFont, size: 22, bold: true, color: pal.primaryDarkHex })],
              }),
              ...[saneamientoAct, vacuumAct, equipAct, sandAct].flatMap((act, idx) => [
                new Paragraph({
                  spacing: { before: 70, after: 30 },
                  children: [new TextRun({ text: `${idx + 1}. ${act.title}`, font: fontCfg.docxFont, size: 18, bold: true, color: pal.primaryDarkHex })],
                }),
                ...(isSimple
                  ? [
                      new Paragraph({
                        spacing: { after: 30 },
                        children: [new TextRun({ text: act.subtitle, font: fontCfg.docxFont, size: 16, color: '475569' })],
                      }),
                    ]
                  : act.highlights.slice(0, 2).map(
                      (hl) =>
                        new Paragraph({
                          spacing: { after: 20 },
                          children: [new TextRun({ text: `• ${hl}`, font: fontCfg.docxFont, size: 16, color: '334155' })],
                        })
                    )),
              ]),
            ],
          }),
        ],
      }),
    ],
  });

  // HOJA 2 — REVERSO (Soldadura & Sandblasting | Telemetría & Tabla | Contáctenos)
  const sheet2Table = new Table({
    width: { size: totalW, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [panelW, panelW, panelW],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          // Col 1: Soldadura API 653 & Sandblasting + Foto + Calidad Ámbar
          new TableCell({
            width: { size: panelW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: panelBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 240, bottom: 240, left: 320, right: 320 },
            children: [
              new Paragraph({
                spacing: { after: 80 },
                children: [new TextRun({ text: 'SOLDADURA API 653 & SANDBLASTING', font: fontCfg.docxFont, size: 21, bold: true, color: pal.primaryDarkHex })],
              }),
              new Paragraph({
                spacing: { after: 110, line: 240 },
                children: [new TextRun({ text: soldaduraAct.description, font: fontCfg.docxFont, size: 16, color: '334155' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 50 },
                children: buildDualOrSingleDocxRuns(
                  loadedImages[soldaduraAct.id],
                  loadedSecondaryImages[soldaduraAct.id],
                  190,
                  105,
                  90,
                  85
                ),
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 120 },
                children: [new TextRun({ text: 'Soldadura de piso API 653 y limpieza abrasiva SSPC-SP10.', font: fontCfg.docxFont, size: 15, italics: true, color: '475569' })],
              }),
              new Paragraph({
                spacing: { before: 60, after: 40 },
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.accentSoftBgHex },
                children: [new TextRun({ text: 'CALIDAD GARANTIZADA & SIAHO', font: fontCfg.docxFont, size: 17, bold: true, color: pal.accentDarkHex })],
              }),
              new Paragraph({
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: pal.accentSoftBgHex },
                children: [new TextRun({ text: profile.siahoPolicyText, font: fontCfg.docxFont, size: 15, color: '334155' })],
              }),
            ],
          }),

          // Col 2: Instrumentación y Telemetría + Foto + Tabla Técnica
          new TableCell({
            width: { size: panelW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: panelBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
            margins: { top: 240, bottom: 240, left: 320, right: 320 },
            children: [
              new Paragraph({
                spacing: { after: 80 },
                children: [new TextRun({ text: 'INSTRUMENTACIÓN Y TELEMETRÍA', font: fontCfg.docxFont, size: 21, bold: true, color: pal.primaryDarkHex })],
              }),
              new Paragraph({
                spacing: { after: 110, line: 240 },
                children: [new TextRun({ text: techAct.description || profile.allySummary, font: fontCfg.docxFont, size: 16, color: '334155' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 50 },
                children: buildDualOrSingleDocxRuns(
                  loadedImages[techAct.id],
                  loadedSecondaryImages[techAct.id],
                  190,
                  105,
                  90,
                  85
                ),
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 120 },
                children: [new TextRun({ text: 'Sensórica 4-20 mA / HART y telemetría SCADA con empresa aliada.', font: fontCfg.docxFont, size: 15, italics: true, color: '475569' })],
              }),
              ...(isSimple
                ? []
                : [
                    ['Nivel / Radar', 'Medición continua en tanques y fosas'],
                    ['LoRaWAN / SCADA', 'Telemetría inalámbrica remota 24/7'],
                    ['API 653 / SSPC', 'Soldadura de piso y sandblasting'],
                    ['Vacuum / Equipos', 'Acarreo de crudo y alquiler de flota'],
                  ].map(([k, v]) =>
                    new Paragraph({
                      spacing: { after: 35 },
                      children: [
                        new TextRun({ text: `${k}: `, font: fontCfg.docxFont, size: 16, bold: true, color: pal.primaryDarkHex }),
                        new TextRun({ text: v, font: fontCfg.docxFont, size: 16, color: '334155' }),
                      ],
                    })
                  )),
            ],
          }),

          // Col 3: CONTÁCTENOS (Soft Slate F1F5F9 + Mint Disponibilidad + QR)
          new TableCell({
            width: { size: panelW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: panelBorders,
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
            margins: { top: 240, bottom: 240, left: 320, right: 320 },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [new TextRun({ text: 'CONTÁCTENOS', font: fontCfg.docxFont, size: 16, bold: true, color: '64748B' })],
              }),
              new Paragraph({
                spacing: { after: 60 },
                children: [new TextRun({ text: 'Alianzas Comerciales & Procura', font: fontCfg.docxFont, size: 21, bold: true, color: pal.primaryDarkHex })],
              }),
              new Paragraph({
                spacing: { after: 100 },
                children: [new TextRun({ text: profile.commercialContactIntro, font: fontCfg.docxFont, size: 15, italics: true, color: '334155' })],
              }),
              ...[
                ...profile.commercialContactRows.slice(0, 5),
                { id: 'email_row', label: 'CORREO', value: profile.contactEmail },
              ].flatMap((r) => [
                new Paragraph({
                  spacing: { before: 35, after: 10 },
                  children: [new TextRun({ text: r.label, font: fontCfg.docxFont, size: 14, bold: true, color: pal.primaryDarkHex })],
                }),
                new Paragraph({
                  spacing: { after: 35 },
                  children: [new TextRun({ text: r.value, font: fontCfg.docxFont, size: 16, bold: true, color: '0F172A' })],
                }),
              ]),
              new Paragraph({
                spacing: { before: 90, after: 30 },
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'ECFDF5' },
                children: [new TextRun({ text: 'DISPONIBILIDAD EN CAMPO', font: fontCfg.docxFont, size: 16, bold: true, color: '047857' })],
              }),
              new Paragraph({
                spacing: { after: 90 },
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'ECFDF5' },
                children: [new TextRun({ text: 'Cuadrillas, camiones Vacuum y equipos propios para movilización nacional inmediata.', font: fontCfg.docxFont, size: 15, color: '065F46' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 60 },
                children:
                  loadedQr && qrFit
                    ? [new ImageRun({ type: 'png', data: loadedQr.pngBytes, transformation: qrFit })]
                    : [],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.LANDSCAPE,
              width: 15840,
              height: 12240,
            },
            margin: { top: 540, bottom: 540, left: 540, right: 540 },
          },
        },
        children: [
          sheet1Table,
          new Paragraph({ children: [new PageBreak()] }),
          sheet2Table,
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}
