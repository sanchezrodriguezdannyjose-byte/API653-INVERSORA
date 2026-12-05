import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import {
  ORG_CHART_NODES,
  ORG_CHART_TITLE,
  OrgChartRoleId,
  formatAccessPermissionsSummary,
  inferOrgRoleIdFromMember,
  resolveMemberAccessPermissions,
} from '../data/orgChartData';
import { PersonnelMember } from '../types/personnel';
import { drawOfficialLogoInPdf } from './officialLogoAsset';

function getMembersForRole(
  roster: PersonnelMember[],
  roleId: OrgChartRoleId
): PersonnelMember[] {
  return roster.filter((m) => (m.orgRoleId ?? inferOrgRoleIdFromMember(m)) === roleId);
}

function summarizeRoleNames(members: PersonnelMember[]): string {
  if (members.length === 0) return 'Por asignar datos personales';
  if (members.length === 1) return members[0].fullName;
  return `${members[0].fullName} (+${members.length - 1})`;
}

export function generateOrgChartPdfBlob(roster: PersonnelMember[]): Blob {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const pageW = doc.internal.pageSize.getWidth(); // 279.4mm
  const pageH = doc.internal.pageSize.getHeight(); // 215.9mm
  const marginX = 12;

  // Header
  drawOfficialLogoInPdf(doc, marginX, 9, 24, 15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(127, 29, 29);
  doc.text(INSTITUTIONAL_META.empresa.toUpperCase(), marginX + 27, 13.5);
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(INSTITUTIONAL_META.rif, marginX + 27, 17.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(ORG_CHART_TITLE, pageW / 2 + 10, 15, { align: 'center' });
  const titleW = doc.getTextWidth(ORG_CHART_TITLE);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.45);
  doc.line(pageW / 2 + 10 - titleW / 2, 16.5, pageW / 2 + 10 + titleW / 2, 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${INSTITUTIONAL_META.planta} · Emisión: ${new Date().toISOString().slice(0, 10)} · ${roster.length} integrante(s) en nómina`,
    pageW - marginX,
    22,
    { align: 'right' }
  );

  const byId = new Map<OrgChartRoleId, PersonnelMember[]>();
  ORG_CHART_NODES.forEach((n) => {
    byId.set(n.id, getMembersForRole(roster, n.id));
  });

  const drawBox = (
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    subtitle: string,
    fillRgb: [number, number, number] = [248, 250, 252]
  ) => {
    doc.setFillColor(...fillRgb);
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.35);
    doc.rect(x, y, w, h, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(title, w - 4) as string[];
    const startTextY = y + (titleLines.length > 1 ? 5.2 : 6.2);
    doc.text(titleLines.slice(0, 2), x + w / 2, startTextY, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(3, 105, 161);
    const subLines = doc.splitTextToSize(subtitle, w - 4) as string[];
    doc.text(subLines.slice(0, 2), x + w / 2, y + h - 3.6, { align: 'center' });
  };

  // Root: ING. RESIDENTE
  const rootW = 58;
  const rootH = 16;
  const rootX = pageW / 2 - rootW / 2;
  const rootY = 30;
  drawBox(
    rootX,
    rootY,
    rootW,
    rootH,
    'ING. RESIDENTE',
    summarizeRoleNames(byId.get('ORG-ING-RESIDENTE') ?? []),
    [224, 242, 254]
  );

  // Spine vertical line
  const spineX = pageW / 2;
  const busY = 82;
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.4);
  doc.line(spineX, rootY + rootH, spineX, busY);

  // Staff: PLANIFICACIÓN Y GESTIÓN (right of spine)
  const staffW = 56;
  const staffH = 17;
  const staffX = spineX + 26;
  const staffY = 54;
  doc.line(spineX, staffY + staffH / 2, staffX, staffY + staffH / 2);
  drawBox(
    staffX,
    staffY,
    staffW,
    staffH,
    'PLANIFICACIÓN Y GESTIÓN',
    summarizeRoleNames(byId.get('ORG-PLANIFICACION') ?? []),
    [240, 249, 255]
  );

  // 5 Supervisory columns
  const colGap = 4.5;
  const usableW = pageW - marginX * 2;
  const colW = (usableW - colGap * 4) / 5; // ~47.4mm
  const supY = 92;
  const supH = 17;

  const branches: Array<{
    roleId: OrgChartRoleId;
    title: string;
    children?: Array<{ roleId: OrgChartRoleId; title: string }>;
  }> = [
    {
      roleId: 'ORG-SUPV-MANT',
      title: 'SUPV. DE EJECUCIÓN DE MANTENIMIENTO',
      children: [
        { roleId: 'ORG-OBREROS', title: 'OBREROS' },
        { roleId: 'ORG-PERSONAL-TEC', title: 'PERSONAL TÉCNICO' },
      ],
    },
    {
      roleId: 'ORG-COORD-CALIDAD',
      title: '** COORD. GESTIÓN DE LA CALIDAD',
    },
    {
      roleId: 'ORG-SUPV-SIAHO',
      title: 'SUPV. SEGURIDAD E HIGIENE OCUPACIONAL',
      children: [
        { roleId: 'ORG-CHOFER-AMB', title: 'CHOFER DE AMBULANCIA' },
        { roleId: 'ORG-PARAMEDICO', title: 'TÉCNICO PARAMÉDICO' },
      ],
    },
    {
      roleId: 'ORG-SUPV-AMBIENTAL',
      title: 'SUPV. GESTIÓN AMBIENTAL',
    },
    {
      roleId: 'ORG-SUPV-LOGISTICA',
      title: 'SUPV. LOGÍSTICA OPERACIONAL',
      children: [{ roleId: 'ORG-APOYO-LOGISTICO', title: 'PERSONAL DE APOYO LOGÍSTICO' }],
    },
  ];

  const firstCenterX = marginX + colW / 2;
  const lastCenterX = marginX + 4 * (colW + colGap) + colW / 2;
  doc.line(firstCenterX, busY, lastCenterX, busY);

  branches.forEach((branch, idx) => {
    const bx = marginX + idx * (colW + colGap);
    const centerX = bx + colW / 2;

    doc.line(centerX, busY, centerX, supY);
    drawBox(
      bx,
      supY,
      colW,
      supH,
      branch.title,
      summarizeRoleNames(byId.get(branch.roleId) ?? []),
      [241, 245, 249]
    );

    if (branch.children && branch.children.length > 0) {
      const childY = supY + supH + 10;
      const childH = branch.children.length === 2 ? 32 : 22;
      doc.line(centerX, supY + supH, centerX, childY);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(51, 65, 85);
      doc.rect(bx, childY, colW, childH, 'FD');

      branch.children.forEach((child, cIdx) => {
        const lineY = childY + 6.5 + cIdx * 14.5;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(15, 23, 42);
        const cTitle = doc.splitTextToSize(`• ${child.title}`, colW - 4) as string[];
        doc.text(cTitle[0] ?? child.title, bx + 2.5, lineY);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.3);
        doc.setTextColor(3, 105, 161);
        const cMembers = byId.get(child.roleId) ?? [];
        const cName = summarizeRoleNames(cMembers);
        const cSub = doc.splitTextToSize(cName, colW - 6) as string[];
        doc.text(cSub[0] ?? cName, bx + 4, lineY + 4.4);
      });
    }
  });

  // Page 2+: Personal Data Roster by Org Chart Role
  doc.addPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('NÓMINA Y DATOS PERSONALES POR CARGO DEL ORGANIGRAMA', marginX, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`${INSTITUTIONAL_META.empresa} (${INSTITUTIONAL_META.rif}) — ${ORG_CHART_TITLE}`, marginX, 21);

  const tableRows: string[][] = [];
  ORG_CHART_NODES.forEach((node) => {
    const members = byId.get(node.id) ?? [];
    if (members.length === 0) {
      tableRows.push([
        node.code,
        node.title,
        'Vacante / Por registrar',
        '—',
        '—',
        '—',
        '—',
        'Por asignar',
        formatAccessPermissionsSummary(resolveMemberAccessPermissions(node.id)),
      ]);
    } else {
      members.forEach((m) => {
        const perms = resolveMemberAccessPermissions(node.id, m.accessPermissions);
        tableRows.push([
          node.code,
          node.title,
          m.fullName,
          m.nationalId || 'Por registrar',
          m.phone || 'Por registrar',
          m.bloodType,
          `${m.emergencyContactName || '—'} (${m.emergencyContactPhone || '—'})`,
          `${m.aptitude}${m.certificationCode ? `\n${m.certificationCode}` : ''}`,
          `${formatAccessPermissionsSummary(perms)}${perms.nivelAcceso ? ` (${perms.nivelAcceso})` : ''}`,
        ]);
      });
    }
  });

  autoTable(doc, {
    startY: 25,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'Cód.',
        'Cargo en Organigrama',
        'Nombre y Apellido',
        'Cédula / ID',
        'Teléfono',
        'Sangre',
        'Contacto Emergencia',
        'Aptitud SIAHO / Cert.',
        'Perfiles de Acceso',
      ],
    ],
    body: tableRows,
    theme: 'grid',
    headStyles: { fillColor: [23, 55, 94], textColor: 255, fontSize: 7.2, fontStyle: 'bold' },
    styles: { fontSize: 6.9, cellPadding: 1.8, textColor: [15, 23, 42], overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 13, fontStyle: 'bold', halign: 'center' },
      1: { cellWidth: 38, fontStyle: 'bold' },
      2: { cellWidth: 36 },
      3: { cellWidth: 22 },
      4: { cellWidth: 24 },
      5: { cellWidth: 14, halign: 'center' },
      6: { cellWidth: 38 },
      7: { cellWidth: 36 },
      8: { cellWidth: 'auto' },
    },
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${INSTITUTIONAL_META.empresa} · ${ORG_CHART_TITLE} · ${INSTITUTIONAL_META.sistema}`,
      marginX,
      pageH - 7
    );
    doc.text(`Página ${p} de ${totalPages}`, pageW - marginX, pageH - 7, { align: 'right' });
  }

  return doc.output('blob');
}
