import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { PersonnelMember } from '../types/personnel';
import { buildMemberQrPayload, buildMemberQrToken } from './qrAttendance';
import { drawOfficialLogoInPdf } from './officialLogoAsset';

export interface PersonnelQrPdfResult {
  fileName: string;
  count: number;
  pages: number;
}

function getAptitudeColor(aptitude: PersonnelMember['aptitude']): [number, number, number] {
  if (aptitude === 'Apto SIAHO Vigente') return [4, 120, 87]; // emerald-700
  if (aptitude === 'En Inducción / Trámite') return [180, 83, 9]; // amber-700
  return [190, 18, 60]; // rose-700
}

function formatTurnoShort(turno: PersonnelMember['turno']): string {
  if (turno.startsWith('Diurno')) return 'Diurno 07-15';
  if (turno.startsWith('Mixto')) return 'Mixto / Rot.';
  return 'Perm. Obra';
}

function drawPageHeader(
  doc: jsPDF,
  pageNumber: number,
  totalPages: number,
  totalMembers: number,
  generatedLabel: string
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  const leftMaxW = contentWidth - 84;

  // Top navy institutional banner
  doc.setFillColor(15, 23, 42);
  doc.rect(marginX, 10, contentWidth, 16.5, 'F');
  drawOfficialLogoInPdf(doc, pageWidth - marginX - 21, 12, 18.5, 12.5);

  doc.setTextColor(56, 189, 248);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`${INSTITUTIONAL_META.empresa} · ${INSTITUTIONAL_META.rif}`, marginX + 4, 15.2, {
    maxWidth: leftMaxW,
  });

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CARNETS QR DE ASISTENCIA Y CONTROL DE JORNADA (HH)', marginX + 4, 21.5, {
    maxWidth: leftMaxW,
  });

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(
    `Página ${pageNumber} de ${totalPages}`,
    pageWidth - marginX - 28,
    15.2,
    { align: 'right' }
  );
  doc.text(
    `${totalMembers} trabajadores · ${generatedLabel}`,
    pageWidth - marginX - 28,
    21.5,
    { align: 'right' }
  );
}

function drawPageFooter(doc: jsPDF): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const maxLeftW = pageWidth - marginX * 2 - 64;

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  const leftLines = doc.splitTextToSize(
    `${INSTITUTIONAL_META.selloCodigo} · Tanques: ${INSTITUTIONAL_META.tanques.join(', ')} · Escanear desde "Escanear QR Jornada"`,
    maxLeftW
  ) as string[];
  doc.text(leftLines[0] ?? '', marginX, pageHeight - 7);
  doc.text(
    'Sistema diseñado por: Ingeniero Sánchez Danny',
    pageWidth - marginX,
    pageHeight - 7,
    { align: 'right' }
  );
}

/**
 * Generates a high-contrast printable Letter PDF containing QR attendance badges
 * for all registered personnel so field supervisors can scan check-in/check-out rapidly.
 */
export async function generatePersonnelQrBadgesPdf(
  roster: PersonnelMember[]
): Promise<PersonnelQrPdfResult> {
  if (!roster || roster.length === 0) {
    throw new Error('No hay personal registrado en la nómina para generar carnets QR.');
  }

  // Pre-render all QR codes concurrently in high-contrast crisp PNG data URLs
  const qrDataUrls = await Promise.all(
    roster.map((member) =>
      QRCode.toDataURL(buildMemberQrPayload(member), {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 320,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      })
    )
  );

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter', // 215.9 x 279.4 mm
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const startY = 30.5;
  const cols = 2;
  const rows = 3;
  const perPage = cols * rows; // 6 large scannable cards per page
  const colGap = 7;
  const rowGap = 6.5;
  const cardW = (pageWidth - marginX * 2 - colGap * (cols - 1)) / cols; // ~92.45 mm
  const cardH = 74;
  const totalPages = Math.ceil(roster.length / perPage);

  const now = new Date();
  const generatedLabel = `${now.toISOString().slice(0, 10)} ${String(now.getHours()).padStart(
    2,
    '0'
  )}:${String(now.getMinutes()).padStart(2, '0')}`;

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx += 1) {
    if (pageIdx > 0) {
      doc.addPage();
    }

    drawPageHeader(doc, pageIdx + 1, totalPages, roster.length, generatedLabel);

    const sliceStart = pageIdx * perPage;
    const sliceEnd = Math.min(roster.length, sliceStart + perPage);

    for (let i = sliceStart; i < sliceEnd; i += 1) {
      const member = roster[i];
      const qrUrl = qrDataUrls[i];
      const token = buildMemberQrToken(member);

      const posInPage = i - sliceStart;
      const col = posInPage % cols;
      const row = Math.floor(posInPage / cols);
      const x = marginX + col * (cardW + colGap);
      const y = startY + row * (cardH + rowGap);

      // Dashed cut guide around each credential card
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.25);
      doc.setLineDashPattern([1.8, 1.8], 0);
      doc.rect(x, y, cardW, cardH);
      doc.setLineDashPattern([], 0);

      // Card inner fill & border
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.roundedRect(x + 1, y + 1, cardW - 2, cardH - 2, 1.5, 1.5, 'FD');

      // Card navy header stripe
      doc.setFillColor(15, 23, 42);
      doc.rect(x + 1, y + 1, cardW - 2, 8.5, 'F');

      doc.setTextColor(56, 189, 248);
      doc.setFont('courier', 'bold');
      doc.setFontSize(7);
      doc.text(`${member.id} · ${token}`, x + 3.5, y + 6.3, { maxWidth: cardW - 30 });

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      const tankText =
        member.assignedTank === 'Multitanque (8 Activos)' ||
        (member.assignedTank as string) === 'Multitanque (3 Activos)'
          ? 'MULTITANQUE'
          : member.assignedTank;
      doc.text(tankText, x + cardW - 3.5, y + 6.3, { align: 'right' });

      // QR frame on left side of card (large 34x34 mm for rapid scanning)
      const qrBoxSize = 35;
      const qrX = x + 3.5;
      const qrY = y + 12;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.rect(qrX, qrY, qrBoxSize, qrBoxSize, 'FD');
      doc.addImage(qrUrl, 'PNG', qrX + 1, qrY + 1, qrBoxSize - 2, qrBoxSize - 2);

      // Worker details on right side of QR
      const infoX = qrX + qrBoxSize + 3.5;
      const infoMaxW = x + cardW - 3.5 - infoX;
      let cursorY = y + 15.2;

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      const nameLines = doc.splitTextToSize(member.fullName, infoMaxW) as string[];
      doc.text(nameLines.slice(0, 2), infoX, cursorY);
      cursorY += Math.min(2, nameLines.length) * 3.8 + 1.2;

      doc.setTextColor(3, 105, 161);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      const roleLines = doc.splitTextToSize(
        member.cargoEspecifico || member.especialidad,
        infoMaxW
      ) as string[];
      doc.text(roleLines.slice(0, 2), infoX, cursorY);
      cursorY += Math.min(2, roleLines.length) * 3.3 + 1.4;

      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      const specLines = doc.splitTextToSize(`Esp: ${member.especialidad}`, infoMaxW) as string[];
      doc.text(specLines.slice(0, 2), infoX, cursorY);
      cursorY += Math.min(2, specLines.length) * 3.1 + 1.2;

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);
      doc.text(`CI: ${member.nationalId}`, infoX, cursorY, { maxWidth: infoMaxW });
      cursorY += 3.4;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(71, 85, 105);
      doc.text(`Sangre: ${member.bloodType} · ${formatTurnoShort(member.turno)}`, infoX, cursorY, {
        maxWidth: infoMaxW,
      });
      cursorY += 3.3;

      if (member.certificationCode) {
        const certLines = doc.splitTextToSize(
          `Cert: ${member.certificationCode}`,
          infoMaxW
        ) as string[];
        doc.text(certLines.slice(0, 1), infoX, cursorY);
      }

      // Bottom band inside card (SIAHO status + scanning instruction)
      const bandY = y + cardH - 13.5;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(x + 3.5, bandY, x + cardW - 3.5, bandY);

      const [ar, ag, ab] = getAptitudeColor(member.aptitude);
      doc.setTextColor(ar, ag, ab);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.text(`SIAHO: ${member.aptitude}`, x + 3.5, bandY + 4.2, { maxWidth: cardW - 7 });

      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.text(
        'Escanear al iniciar y finalizar jornada (HH)',
        x + 3.5,
        bandY + 8.4,
        { maxWidth: cardW - 7 }
      );
    }

    drawPageFooter(doc);
  }

  const fileName = `Carnets_QR_Personal_SGM_API653_${now.toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);

  return {
    fileName,
    count: roster.length,
    pages: totalPages,
  };
}
