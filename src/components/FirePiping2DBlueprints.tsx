import React, { useState } from 'react';
import {
  FIRE_PIPING_DOC_CODE,
  FIRE_PIPING_ISSUE_DATE,
  FIRE_PIPING_REVISION,
  FIRE_PIPING_SYSTEM_META,
} from '../data/firePipingT2301Data';

export type BlueprintSheetId =
  | 'lamina_01_frontal'
  | 'lamina_02_planta'
  | 'lamina_03_seccion'
  | 'lamina_04_iso_pid';

export interface BlueprintSheetMeta {
  id: BlueprintSheetId;
  code: string;
  shortLabel: string;
  title: string;
  scaleLabel: string;
  description: string;
}

export const BLUEPRINT_SHEETS: BlueprintSheetMeta[] = [
  {
    id: 'lamina_01_frontal',
    code: 'LÁM. 01/04',
    shortLabel: '01 · Elevación Frontal',
    title: 'ELEVACIÓN FRONTAL — MÚLTIPLE CONTRAINCENDIOS T-23-01',
    scaleLabel: 'S/E (Ref. fotográfica)',
    description:
      'Vista frontal completa desde extremo V-86 hasta lazo de descenso derecho, indicando cabezales, válvulas blancas, manómetros PI, retenciones ANACO, drenajes y soportes U-bolt.',
  },
  {
    id: 'lamina_02_planta',
    code: 'LÁM. 02/04',
    shortLabel: '02 · Vista en Planta',
    title: 'VISTA EN PLANTA (TOP VIEW) — CRESTA DE DIQUE Y RUTEO AL T-23-01',
    scaleLabel: 'S/E (Ref. fotográfica)',
    description:
      'Orientación en planta de volantes (+Z hacia vialidad), eje del múltiple sobre cresta del dique, descarga sobre talud de concreto y acometida hacia base del Tanque T-23-01.',
  },
  {
    id: 'lamina_03_seccion',
    code: 'LÁM. 03/04',
    shortLabel: '03 · Sección A-A (Talud)',
    title: 'SECCIÓN A-A — LAZO DE DESCENSO, TALUD DEL DIQUE Y CONEXIÓN T-23-01',
    scaleLabel: 'S/E (Ref. fotográfica)',
    description:
      'Perfil lateral del tramo derecho: soporte SOP-02, válvula auxiliar V-03 (cinta amarilla), codo de 90° + retorno curvo, varillas de apoyo sobre talud y llegada a piso del dique.',
  },
  {
    id: 'lamina_04_iso_pid',
    code: 'LÁM. 04/04',
    shortLabel: '04 · Isométrico y P&ID',
    title: 'DIAGRAMA ISOMÉTRICO TÉCNICO Y ESQUEMA P&ID (ISA S5.1)',
    scaleLabel: 'ESQUEMÁTICO',
    description:
      'Representación isométrica de tubería y diagrama de flujo/instrumentación simbólico (válvulas de compuerta, swing check, manómetros PI, purgas y venteo V-03).',
  },
];

// Shared SVG drawing frame helpers (raw SVG markup so both React and PDF rasterizer share 100% identical vector drawings!)
function svgDefs(): string {
  return `
    <defs>
      <pattern id="concreteHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="12" stroke="#94a3b8" stroke-width="1"/>
        <circle cx="6" cy="4" r="0.9" fill="#64748b"/>
      </pattern>
      <pattern id="earthHatch" width="18" height="10" patternUnits="userSpaceOnUse">
        <line x1="0" y1="10" x2="6" y2="4" stroke="#a8a29e" stroke-width="0.8"/>
        <line x1="6" y1="10" x2="12" y2="4" stroke="#a8a29e" stroke-width="0.8"/>
        <line x1="12" y1="10" x2="18" y2="4" stroke="#a8a29e" stroke-width="0.8"/>
      </pattern>
      <pattern id="gridMinor" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e2e8f0" stroke-width="0.6"/>
      </pattern>
      <marker id="arrowBlue" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
        <path d="M0,1 L7,4 L0,7 Z" fill="#0369a1"/>
      </marker>
      <marker id="dimArrowStart" markerWidth="7" markerHeight="7" refX="0" refY="3.5" orient="auto">
        <path d="M7,0.5 L0,3.5 L7,6.5 Z" fill="#334155"/>
      </marker>
      <marker id="dimArrowEnd" markerWidth="7" markerHeight="7" refX="7" refY="3.5" orient="auto">
        <path d="M0,0.5 L7,3.5 L0,6.5 Z" fill="#334155"/>
      </marker>
    </defs>
  `;
}

function escapeXml(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function calloutBubble(cx: number, cy: number, num: number | string, label?: string, color = '#b91c1c'): string {
  return `
    <g>
      <circle cx="${cx}" cy="${cy}" r="11" fill="${color}" stroke="#ffffff" stroke-width="1.5"/>
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#ffffff">${escapeXml(num)}</text>
      ${
        label
          ? `<text x="${cx}" y="${cy + 22}" text-anchor="middle" font-family="Arial, sans-serif" font-size="8.5" font-weight="bold" fill="#0f172a">${escapeXml(label)}</text>`
          : ''
      }
    </g>
  `;
}

function dimLineH(x1: number, x2: number, y: number, text: string): string {
  const mid = (x1 + x2) / 2;
  return `
    <g>
      <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="#334155" stroke-width="1" marker-start="url(#dimArrowStart)" marker-end="url(#dimArrowEnd)"/>
      <line x1="${x1}" y1="${y - 6}" x2="${x1}" y2="${y + 6}" stroke="#334155" stroke-width="0.8"/>
      <line x1="${x2}" y1="${y - 6}" x2="${x2}" y2="${y + 6}" stroke="#334155" stroke-width="0.8"/>
      <rect x="${mid - 42}" y="${y - 8}" width="84" height="14" fill="#ffffff" opacity="0.92"/>
      <text x="${mid}" y="${y + 3}" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" font-weight="bold" fill="#1e293b">${escapeXml(text)}</text>
    </g>
  `;
}

function dimLineV(x: number, y1: number, y2: number, text: string): string {
  const mid = (y1 + y2) / 2;
  return `
    <g>
      <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="#334155" stroke-width="1" marker-start="url(#dimArrowStart)" marker-end="url(#dimArrowEnd)"/>
      <line x1="${x - 6}" y1="${y1}" x2="${x + 6}" y2="${y1}" stroke="#334155" stroke-width="0.8"/>
      <line x1="${x - 6}" y1="${y2}" x2="${x + 6}" y2="${y2}" stroke="#334155" stroke-width="0.8"/>
      <g transform="translate(${x}, ${mid}) rotate(-90)">
        <rect x="-38" y="-8" width="76" height="14" fill="#ffffff" opacity="0.92"/>
        <text x="0" y="3" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" font-weight="bold" fill="#1e293b">${escapeXml(text)}</text>
      </g>
    </g>
  `;
}

function svgFrameAndTitleBlock(meta: BlueprintSheetMeta): string {
  const cols = ['A', 'B', 'C', 'D', 'E', 'F'];
  const rows = ['1', '2', '3', '4'];
  let ticks = '';
  cols.forEach((c, i) => {
    const tx = 110 + i * 196;
    ticks += `<text x="${tx}" y="22" text-anchor="middle" font-family="Arial" font-size="9" font-weight="bold" fill="#475569">${c}</text>`;
    ticks += `<text x="${tx}" y="710" text-anchor="middle" font-family="Arial" font-size="9" font-weight="bold" fill="#475569">${c}</text>`;
  });
  rows.forEach((r, i) => {
    const ty = 110 + i * 165;
    ticks += `<text x="16" y="${ty}" text-anchor="middle" font-family="Arial" font-size="9" font-weight="bold" fill="#475569">${r}</text>`;
    ticks += `<text x="1184" y="${ty}" text-anchor="middle" font-family="Arial" font-size="9" font-weight="bold" fill="#475569">${r}</text>`;
  });

  return `
    <rect x="0" y="0" width="1200" height="720" fill="#ffffff"/>
    <rect x="28" y="28" width="1144" height="664" fill="url(#gridMinor)" stroke="#0f172a" stroke-width="2"/>
    <rect x="22" y="22" width="1156" height="676" fill="none" stroke="#94a3b8" stroke-width="0.8"/>
    ${ticks}

    <!-- Title Block (Cajetín Técnico) -->
    <g transform="translate(658, 594)">
      <rect x="0" y="0" width="514" height="98" fill="#ffffff" stroke="#0f172a" stroke-width="1.6"/>
      <line x1="0" y1="24" x2="514" y2="24" stroke="#0f172a" stroke-width="1"/>
      <line x1="0" y1="62" x2="514" y2="62" stroke="#0f172a" stroke-width="1"/>
      <line x1="295" y1="24" x2="295" y2="98" stroke="#0f172a" stroke-width="1"/>
      <line x1="406" y1="62" x2="406" y2="98" stroke="#0f172a" stroke-width="1"/>

      <text x="8" y="16" font-family="Arial" font-size="10.5" font-weight="bold" fill="#b91c1c">${escapeXml(FIRE_PIPING_SYSTEM_META.company.toUpperCase())}  |  ${escapeXml(FIRE_PIPING_SYSTEM_META.rif)}</text>
      <text x="506" y="16" text-anchor="end" font-family="Arial" font-size="9" font-weight="bold" fill="#334155">CONTRATO 4600141942</text>

      <text x="8" y="39" font-family="Arial" font-size="9" font-weight="bold" fill="#64748b">PLANO / DESCRIPCIÓN:</text>
      <text x="8" y="53" font-family="Arial" font-size="9.5" font-weight="bold" fill="#0f172a">${escapeXml(meta.title)}</text>

      <text x="303" y="39" font-family="Arial" font-size="8.5" font-weight="bold" fill="#64748b">PLANTA / EQUIPO:</text>
      <text x="303" y="52" font-family="Arial" font-size="9.5" font-weight="bold" fill="#0f172a">Guatire · Tanque T-23-01</text>

      <text x="8" y="75" font-family="Arial" font-size="8" font-weight="bold" fill="#64748b">CÓDIGO:</text>
      <text x="8" y="89" font-family="Arial" font-size="9.5" font-weight="bold" fill="#0f172a">${escapeXml(FIRE_PIPING_DOC_CODE)}</text>

      <text x="190" y="75" font-family="Arial" font-size="8" font-weight="bold" fill="#64748b">REV.:</text>
      <text x="190" y="89" font-family="Arial" font-size="9.5" font-weight="bold" fill="#0f172a">${escapeXml(FIRE_PIPING_REVISION)}</text>

      <text x="242" y="75" font-family="Arial" font-size="8" font-weight="bold" fill="#64748b">EMISIÓN:</text>
      <text x="242" y="89" font-family="Arial" font-size="8.5" font-weight="bold" fill="#0f172a">${escapeXml(FIRE_PIPING_ISSUE_DATE)}</text>

      <text x="303" y="75" font-family="Arial" font-size="8" font-weight="bold" fill="#64748b">ESCALA:</text>
      <text x="303" y="89" font-family="Arial" font-size="8.5" font-weight="bold" fill="#0f172a">${escapeXml(meta.scaleLabel)}</text>

      <text x="414" y="75" font-family="Arial" font-size="8" font-weight="bold" fill="#64748b">LÁMINA:</text>
      <text x="414" y="89" font-family="Arial" font-size="10.5" font-weight="bold" fill="#b91c1c">${escapeXml(meta.code)}</text>
    </g>

    <!-- Engineering disclaimer box bottom-left -->
    <g transform="translate(36, 616)">
      <rect x="0" y="0" width="606" height="68" fill="#f8fafc" stroke="#64748b" stroke-width="1"/>
      <text x="10" y="16" font-family="Arial" font-size="8.5" font-weight="bold" fill="#b91c1c">NOTAS GENERALES Y CRITERIO DE LEVANTAMIENTO (AS-BUILT PRELIMINAR)</text>
      <text x="10" y="30" font-family="Arial" font-size="8" fill="#1e293b">1. Diámetros nominales (Ref.), clases ANSI/ASME y cotas son referenciales de inspección visual fotográfica.</text>
      <text x="10" y="42" font-family="Arial" font-size="8" fill="#1e293b">2. VERIFICAR EN CAMPO con cinta, calibrador de bridas y UT previo a procura o fabricación (ASME B31.3 / API 653).</text>
      <text x="10" y="54" font-family="Arial" font-size="8" fill="#1e293b">3. Normas: NFPA 11 · NFPA 15 · NFPA 25 · API 600 / 594 · ASME B16.5 / B16.9 / B16.34 · GTEC-IM-ET-2023-009 Rev. 4.</text>
    </g>
  `;
}

function drawSheet1Frontal(): string {
  // Ground crest Y = 450
  const groundY = 468;
  const mainY = 292;
  const upperY = 212;
  const lowerY = 362;
  const inletX = 218;
  const hdrLX = 472;
  const hdrRX = 800;

  return `
    <!-- Section Title -->
    <text x="46" y="60" font-family="Arial" font-size="14" font-weight="bold" fill="#0f172a">ELEVACIÓN FRONTAL DEL MÚLTIPLE CONTRAINCENDIOS (VISTA HACIA +Z / VIALIDAD)</text>
    <text x="46" y="76" font-family="Arial" font-size="9.5" fill="#475569">Línea de alimentación → Cabezal Distribuidor Izq. → 2 Ramas Paralelas (Compuerta + PI + ANACO) → Cabezal Colector Der. → Lazo de Descenso</text>

    <!-- Dike crest / ground line -->
    <rect x="42" y="${groundY}" width="1116" height="22" fill="url(#earthHatch)" stroke="#334155" stroke-width="1"/>
    <line x1="42" y1="${groundY}" x2="1158" y2="${groundY}" stroke="#0f172a" stroke-width="2"/>
    <text x="52" y="${groundY + 15}" font-family="Arial" font-size="8.5" font-weight="bold" fill="#334155">NIVEL CRESTA DEL DIQUE (COTA REF. +0.00 m)</text>

    <!-- Centerlines -->
    <line x1="72" y1="${mainY}" x2="1085" y2="${mainY}" stroke="#64748b" stroke-width="0.8" stroke-dasharray="12 4 2 4"/>
    <line x1="${inletX}" y1="240" x2="${inletX}" y2="${groundY + 25}" stroke="#64748b" stroke-width="0.8" stroke-dasharray="10 4 2 4"/>
    <line x1="${hdrLX}" y1="120" x2="${hdrLX}" y2="455" stroke="#64748b" stroke-width="0.8" stroke-dasharray="10 4 2 4"/>
    <line x1="${hdrRX}" y1="120" x2="${hdrRX}" y2="455" stroke="#64748b" stroke-width="0.8" stroke-dasharray="10 4 2 4"/>

    <!-- 1. Supply Riser (LIN-CI-01) -->
    <rect x="${inletX - 18}" y="394" width="36" height="74" fill="#e2e8f0" stroke="#0f172a" stroke-width="2"/>
    <line x1="${inletX - 28}" y1="394" x2="${inletX + 28}" y2="394" stroke="#0f172a" stroke-width="4"/>

    <!-- 2. Main Gate Valve V-01 (White/cream HECHO EN VENEZUELA) -->
    <rect x="${inletX - 22}" y="330" width="44" height="62" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
    <line x1="${inletX - 30}" y1="330" x2="${inletX + 30}" y2="330" stroke="#0f172a" stroke-width="4"/>
    <circle cx="${inletX + 44}" cy="361" r="24" fill="none" stroke="#0f172a" stroke-width="3.2"/>
    <line x1="${inletX + 20}" y1="361" x2="${inletX + 68}" y2="361" stroke="#0f172a" stroke-width="1.6"/>
    <line x1="${inletX + 44}" y1="337" x2="${inletX + 44}" y2="385" stroke="#0f172a" stroke-width="1.6"/>
    <text x="${inletX + 44}" y="400" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold" fill="#0f172a">V-01 (VOLANTE)</text>

    <!-- 3. Inlet Tee + Horizontal Spool to Left Header -->
    <rect x="${inletX - 17}" y="${mainY - 17}" width="34" height="55" fill="#cbd5e1" stroke="#0f172a" stroke-width="2"/>
    <rect x="135" y="${mainY - 17}" width="305" height="34" fill="#cbd5e1" stroke="#0f172a" stroke-width="2"/>
    <!-- Left flange & reducer to V-86 -->
    <line x1="135" y1="${mainY - 26}" x2="135" y2="${mainY + 26}" stroke="#0f172a" stroke-width="4"/>
    <polygon points="135,${mainY - 17} 98,${mainY - 9} 98,${mainY + 9} 135,${mainY + 17}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.8"/>
    <!-- 4. Valve V-86 with chained cap -->
    <rect x="74" y="${mainY - 12}" width="24" height="24" fill="#fef3c7" stroke="#0f172a" stroke-width="1.8"/>
    <line x1="86" y1="${mainY - 12}" x2="86" y2="${mainY - 36}" stroke="#0f172a" stroke-width="2"/>
    <line x1="70" y1="${mainY - 36}" x2="102" y2="${mainY - 36}" stroke="#0f172a" stroke-width="3.2"/>
    <path d="M74,${mainY + 6} Q80,${mainY + 26} 92,${mainY + 10}" fill="none" stroke="#0f172a" stroke-width="1.2" stroke-dasharray="2 2"/>
    <text x="86" y="${mainY - 44}" text-anchor="middle" font-family="Arial" font-size="9" font-weight="bold" fill="#b91c1c">V-86</text>

    <!-- Twin flange & reducer into left header -->
    <line x1="410" y1="${mainY - 27}" x2="410" y2="${mainY + 27}" stroke="#0f172a" stroke-width="4"/>
    <line x1="418" y1="${mainY - 27}" x2="418" y2="${mainY + 27}" stroke="#0f172a" stroke-width="4"/>
    <polygon points="418,${mainY - 17} 446,${mainY - 26} 446,${mainY + 26} 418,${mainY + 17}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.8"/>

    <!-- 5. Left Support Pedestal SOP-01 -->
    <rect x="292" y="${groundY - 52}" width="54" height="52" fill="url(#concreteHatch)" stroke="#0f172a" stroke-width="1.6"/>
    <rect x="311" y="${mainY + 18}" width="16" height="${groundY - 52 - (mainY + 18)}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.6"/>
    <path d="M306,${mainY + 17} A16,22 0 0,1 332,${mainY + 17}" fill="none" stroke="#0369a1" stroke-width="2.6"/>

    <!-- 6. Left Vertical Header CAB-01 + Structural Tie-Bars -->
    <rect x="${hdrLX - 26}" y="156" width="52" height="258" rx="22" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.2"/>
    <line x1="${hdrLX + 26}" y1="176" x2="${hdrRX - 26}" y2="176" stroke="#0f172a" stroke-width="5"/>
    <line x1="${hdrLX + 26}" y1="398" x2="${hdrRX - 26}" y2="398" stroke="#0f172a" stroke-width="5"/>
    <text x="636" y="169" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold" fill="#475569">TIRANTE ESTRUCTURAL SUPERIOR</text>
    <text x="636" y="411" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold" fill="#475569">TIRANTE ESTRUCTURAL INFERIOR</text>
    <!-- Bottom drain DRN-01 -->
    <line x1="${hdrLX}" y1="414" x2="${hdrLX}" y2="444" stroke="#0f172a" stroke-width="3"/>
    <circle cx="${hdrLX}" cy="444" r="9" fill="#f8fafc" stroke="#0f172a" stroke-width="1.8"/>
    <text x="${hdrLX}" y="463" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold" fill="#0f172a">DRN-01</text>

    <!-- 7–12. Upper & Lower Parallel Branches -->
    ${[
      { y: upperY, v: 'V-02A', pi: 'PI-01A', ck: 'CK-01A', callV: 7, callP: 8, callC: 9 },
      { y: lowerY, v: 'V-02B', pi: 'PI-01B', ck: 'CK-01B', callV: 10, callP: 11, callC: 12 },
    ]
      .map(
        (b) => `
      <!-- Branch pipe run -->
      <rect x="${hdrLX + 26}" y="${b.y - 11}" width="${hdrRX - hdrLX - 52}" height="22" fill="#cbd5e1" stroke="#0f172a" stroke-width="2"/>
      <!-- White Gate Valve -->
      <rect x="536" y="${b.y - 20}" width="44" height="40" fill="#fefce8" stroke="#0f172a" stroke-width="1.8"/>
      <line x1="536" y1="${b.y - 25}" x2="536" y2="${b.y + 25}" stroke="#0f172a" stroke-width="3.2"/>
      <line x1="580" y1="${b.y - 25}" x2="580" y2="${b.y + 25}" stroke="#0f172a" stroke-width="3.2"/>
      <circle cx="558" cy="${b.y}" r="18" fill="none" stroke="#0f172a" stroke-width="2.6"/>
      <line x1="540" y1="${b.y}" x2="576" y2="${b.y}" stroke="#0f172a" stroke-width="1.2"/>
      <line x1="558" y1="${b.y - 18}" x2="558" y2="${b.y + 18}" stroke="#0f172a" stroke-width="1.2"/>
      <text x="558" y="${b.y + 32}" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold" fill="#0f172a">${b.v}</text>

      <!-- Pressure Gauge PI + Rectangular Tag Plate -->
      <circle cx="614" cy="${b.y - 1}" r="11" fill="#ffffff" stroke="#0f172a" stroke-width="1.6"/>
      <text x="614" y="${b.y + 2}" text-anchor="middle" font-family="Arial" font-size="7" font-weight="bold" fill="#0f172a">PI</text>
      <rect x="606" y="${b.y - 42}" width="28" height="24" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.2"/>
      <text x="620" y="${b.y - 27}" text-anchor="middle" font-family="Arial" font-size="6.5" font-weight="bold" fill="#0f172a">TAG</text>

      <!-- ANACO Swing Check Valve -->
      <ellipse cx="716" cy="${b.y}" rx="28" ry="22" fill="#fee2e2" stroke="#0f172a" stroke-width="2"/>
      <rect x="692" y="${b.y - 31}" width="48" height="10" fill="#fca5a5" stroke="#0f172a" stroke-width="1.6"/>
      <line x1="684" y1="${b.y - 25}" x2="684" y2="${b.y + 25}" stroke="#0f172a" stroke-width="3.2"/>
      <line x1="748" y1="${b.y - 25}" x2="748" y2="${b.y + 25}" stroke="#0f172a" stroke-width="3.2"/>
      <text x="716" y="${b.y + 3}" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold" fill="#7f1d1d">ANACO</text>
      <text x="716" y="${b.y + 34}" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold" fill="#0f172a">${b.ck}</text>

      <!-- Flow direction arrow -->
      <line x1="640" y1="${b.y}" x2="672" y2="${b.y}" stroke="#0369a1" stroke-width="2" marker-end="url(#arrowBlue)"/>

      ${calloutBubble(558, b.y - 42, b.callV, undefined, '#b45309')}
      ${calloutBubble(620, b.y - 58, b.callP, undefined, '#b91c1c')}
      ${calloutBubble(716, b.y - 50, b.callC, undefined, '#b91c1c')}
    `
      )
      .join('')}

    <!-- 13. Right Vertical Header CAB-02 -->
    <rect x="${hdrRX - 26}" y="156" width="52" height="258" rx="22" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.2"/>
    <line x1="${hdrRX}" y1="414" x2="${hdrRX}" y2="444" stroke="#0f172a" stroke-width="3"/>
    <circle cx="${hdrRX}" cy="444" r="9" fill="#f8fafc" stroke="#0f172a" stroke-width="1.8"/>
    <text x="${hdrRX}" y="463" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold" fill="#0f172a">DRN-02</text>

    <!-- Outgoing Horizontal Run + 90° Curved Drop -->
    <polygon points="${hdrRX + 26},${mainY - 26} ${hdrRX + 54},${mainY - 17} ${hdrRX + 54},${mainY + 17} ${hdrRX + 26},${mainY + 26}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.8"/>
    <line x1="${hdrRX + 54}" y1="${mainY - 27}" x2="${hdrRX + 54}" y2="${mainY + 27}" stroke="#0f172a" stroke-width="4"/>
    <line x1="${hdrRX + 62}" y1="${mainY - 27}" x2="${hdrRX + 62}" y2="${mainY + 27}" stroke="#0f172a" stroke-width="4"/>
    <rect x="${hdrRX + 62}" y="${mainY - 17}" width="184" height="34" fill="#cbd5e1" stroke="#0f172a" stroke-width="2"/>
    <!-- Curved return drop (right end) -->
    <path d="M 1046 ${mainY} C 1108 ${mainY}, 1112 ${mainY + 125}, 1036 ${mainY + 132} L 976 ${groundY}" fill="none" stroke="#0f172a" stroke-width="34"/>
    <path d="M 1046 ${mainY} C 1108 ${mainY}, 1112 ${mainY + 125}, 1036 ${mainY + 132} L 976 ${groundY}" fill="none" stroke="#cbd5e1" stroke-width="30"/>

    <!-- 14. Right Support Pedestal SOP-02 -->
    <rect x="890" y="${groundY - 52}" width="54" height="52" fill="url(#concreteHatch)" stroke="#0f172a" stroke-width="1.6"/>
    <rect x="909" y="${mainY + 18}" width="16" height="${groundY - 52 - (mainY + 18)}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.6"/>
    <path d="M904,${mainY + 17} A16,22 0 0,1 930,${mainY + 17}" fill="none" stroke="#0369a1" stroke-width="2.6"/>

    <!-- 15. Valve V-03 with yellow caution tape -->
    <rect x="1008" y="${mainY - 20}" width="18" height="38" fill="#fde047" stroke="#0f172a" stroke-width="1.8"/>
    <line x1="1017" y1="${mainY - 20}" x2="1017" y2="${mainY - 40}" stroke="#0f172a" stroke-width="2"/>
    <line x1="1004" y1="${mainY - 40}" x2="1030" y2="${mainY - 40}" stroke="#0f172a" stroke-width="3"/>

    <!-- Flow entry arrow -->
    <line x1="${inletX}" y1="${groundY + 42}" x2="${inletX}" y2="${groundY + 8}" stroke="#0369a1" stroke-width="2.6" marker-end="url(#arrowBlue)"/>
    <text x="${inletX}" y="${groundY + 55}" text-anchor="middle" font-family="Arial" font-size="9" font-weight="bold" fill="#0369a1">ENTRADA RED CONTRAINCENDIOS</text>

    <!-- Callout Bubbles -->
    ${calloutBubble(inletX - 42, 434, 1, 'LIN-CI-01', '#b45309')}
    ${calloutBubble(inletX - 48, 361, 2, 'V-01', '#b45309')}
    ${calloutBubble(inletX, 248, 3, 'TEE-01', '#b45309')}
    ${calloutBubble(56, mainY, 4, 'V-86', '#047857')}
    ${calloutBubble(319, 392, 5, 'SOP-01', '#047857')}
    ${calloutBubble(hdrLX, 134, 6, 'CAB-01', '#b91c1c')}
    ${calloutBubble(hdrRX, 134, 13, 'CAB-02', '#b91c1c')}
    ${calloutBubble(917, 392, 14, 'SOP-02', '#047857')}
    ${calloutBubble(1017, mainY - 62, 15, 'V-03 (CINTA AMARILLA)', '#b91c1c')}
    ${calloutBubble(1112, 344, 16, 'ELB-01 / TALUD', '#b91c1c')}

    <!-- Reference Dimensions -->
    ${dimLineH(hdrLX, hdrRX, 102, 'L1 ≈ 3.35 m (Ref.)')}
    ${dimLineH(inletX, hdrLX, 102, 'L2 ≈ 2.15 m (Ref.)')}
    ${dimLineH(hdrRX, 1046, 102, 'L3 ≈ 2.65 m (Ref.)')}
    ${dimLineH(86, 1046, 540, 'LONGITUD TOTAL MÚLTIPLE ≈ 9.60 m (Ref. — Verificar en campo)')}
    ${dimLineV(1140, 156, groundY, 'H ≈ 2.40 m (Ref.)')}
    ${dimLineV(1140, upperY, lowerY, 'e ≈ 0.72 m (Ref.)')}
  `;
}

function drawSheet2Planta(): string {
  return `
    <text x="46" y="60" font-family="Arial" font-size="14" font-weight="bold" fill="#0f172a">VISTA EN PLANTA (TOP VIEW) — ORIENTACIÓN DEL MÚLTIPLE Y RUTEO AL TANQUE T-23-01</text>
    <text x="46" y="76" font-family="Arial" font-size="9.5" fill="#475569">Distribución espacial entre vialidad exterior (+Z), cresta del dique, talud de concreto, cubeto arenoso y Tanque T-23-01 (Ø 33,53 m)</text>

    <!-- Interior containment floor -->
    <rect x="46" y="96" width="1108" height="270" fill="#f1f5f9" stroke="#475569" stroke-width="1"/>
    <text x="64" y="118" font-family="Arial" font-size="9" font-weight="bold" fill="#475569">INTERIOR CUBETO DE CONTENCIÓN (COTA PISO REF. -3.20 m)</text>

    <!-- Tank T-23-01 footprint -->
    <circle cx="320" cy="182" r="145" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2.4" stroke-dasharray="10 4"/>
    <circle cx="320" cy="182" r="136" fill="#eff6ff" stroke="#0f172a" stroke-width="2"/>
    <text x="320" y="176" text-anchor="middle" font-family="Arial" font-size="18" font-weight="bold" fill="#1e3a8a">T-23-01</text>
    <text x="320" y="196" text-anchor="middle" font-family="Arial" font-size="10.5" font-weight="bold" fill="#334155">Ø 33,53 m × H 14,63 m</text>
    <text x="320" y="212" text-anchor="middle" font-family="Arial" font-size="9" fill="#475569">Diésel · Techo Cónico API 650</text>
    <!-- Spiral staircase hint -->
    <path d="M 192 225 A 142 142 0 0 1 226 88" fill="none" stroke="#64748b" stroke-width="5" stroke-dasharray="4 3"/>
    <text x="152" y="138" font-family="Arial" font-size="8" font-weight="bold" fill="#475569">Escalera</text>
    <text x="152" y="149" font-family="Arial" font-size="8" font-weight="bold" fill="#475569">Espiral</text>

    <!-- Sloped concrete dike wall -->
    <rect x="46" y="366" width="1108" height="72" fill="url(#concreteHatch)" stroke="#0f172a" stroke-width="1.5"/>
    <text x="64" y="405" font-family="Arial" font-size="9.5" font-weight="bold" fill="#0f172a">TALUD INTERIOR DE CONCRETO DEL DIQUE</text>

    <!-- Grass dike crest -->
    <rect x="46" y="438" width="1108" height="82" fill="#ecfdf5" stroke="#047857" stroke-width="1"/>
    <text x="64" y="510" font-family="Arial" font-size="8.5" font-weight="bold" fill="#065f46">CRESTA DE DIQUE (FRANJA VERDE / EJE DEL MÚLTIPLE)</text>

    <!-- Exterior asphalt road (+Z) -->
    <rect x="46" y="520" width="1108" height="62" fill="#e2e8f0" stroke="#475569" stroke-width="1"/>
    <text x="64" y="555" font-family="Arial" font-size="9.5" font-weight="bold" fill="#334155">VIALIDAD / ACCESO EXTERIOR (+Z — LADO DE OPERACIÓN DE VOLANTES)</text>

    <!-- Piping Manifold Top View on Crest (Y = 478) -->
    <line x1="168" y1="478" x2="1018" y2="478" stroke="#0f172a" stroke-width="16"/>
    <line x1="168" y1="478" x2="1018" y2="478" stroke="#cbd5e1" stroke-width="12"/>
    <!-- Left header & Right header circles -->
    <circle cx="490" cy="478" r="20" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.2"/>
    <text x="490" y="482" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold">CAB-1</text>
    <circle cx="776" cy="478" r="20" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.2"/>
    <text x="776" y="482" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold">CAB-2</text>

    <!-- Front handwheels (+Z downward on top view) -->
    <rect x="266" y="492" width="16" height="24" fill="#0f172a"/>
    <text x="274" y="534" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold" fill="#b91c1c">V-01 (+Z)</text>
    <rect x="556" y="490" width="14" height="24" fill="#0f172a"/>
    <text x="563" y="534" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold" fill="#b91c1c">V-02A/B</text>
    <rect x="676" y="463" width="38" height="30" fill="#fee2e2" stroke="#0f172a" stroke-width="1.6"/>
    <text x="695" y="482" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold" fill="#7f1d1d">ANACO</text>

    <!-- Concrete support pads SOP-01 & SOP-02 -->
    <rect x="366" y="458" width="36" height="40" fill="url(#concreteHatch)" stroke="#0f172a" stroke-width="1.4"/>
    <text x="384" y="452" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold">SOP-01</text>
    <rect x="852" y="458" width="36" height="40" fill="url(#concreteHatch)" stroke="#0f172a" stroke-width="1.4"/>
    <text x="870" y="452" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold">SOP-02</text>

    <!-- Curved Drop over Concrete Slope → Sloped diagonal run into Tank T-23-01 -->
    <path d="M 1018 478 C 1072 478, 1078 446, 1020 426 L 860 366 L 780 245 L 456 218" fill="none" stroke="#0f172a" stroke-width="15"/>
    <path d="M 1018 478 C 1072 478, 1078 446, 1020 426 L 860 366 L 780 245 L 456 218" fill="none" stroke="#cbd5e1" stroke-width="11"/>
    <line x1="920" y1="389" x2="862" y2="366" stroke="#0369a1" stroke-width="2.5" marker-end="url(#arrowBlue)"/>
    <line x1="780" y1="245" x2="620" y2="232" stroke="#0369a1" stroke-width="2.5" marker-end="url(#arrowBlue)"/>

    <!-- Callouts -->
    ${calloutBubble(168, 478, 4, 'V-86', '#047857')}
    ${calloutBubble(274, 464, 2, 'V-01', '#b45309')}
    ${calloutBubble(968, 456, 15, 'V-03', '#b91c1c')}
    ${calloutBubble(1056, 444, 16, 'ELB-01 / U-BEND', '#b91c1c')}
    ${calloutBubble(456, 218, 17, 'CONEXIÓN BASE T-23-01', '#1d4ed8')}

    <!-- North / Reference Orientation Arrow -->
    <g transform="translate(1078, 148)">
      <circle cx="0" cy="0" r="28" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>
      <polygon points="0,-22 7,8 0,2 -7,8" fill="#0f172a"/>
      <text x="0" y="-26" text-anchor="middle" font-family="Arial" font-size="9" font-weight="bold" fill="#0f172a">REF. INT.</text>
      <text x="0" y="40" text-anchor="middle" font-family="Arial" font-size="7.5" fill="#475569">(Verificar N Mag.)</text>
    </g>

    <!-- Cutting Plane Marker A-A -->
    <line x1="990" y1="150" x2="990" y2="565" stroke="#b91c1c" stroke-width="1.5" stroke-dasharray="14 4 3 4"/>
    <text x="990" y="140" text-anchor="middle" font-family="Arial" font-size="11" font-weight="bold" fill="#b91c1c">A</text>
    <text x="990" y="578" text-anchor="middle" font-family="Arial" font-size="11" font-weight="bold" fill="#b91c1c">A</text>
  `;
}

function drawSheet3Seccion(): string {
  return `
    <text x="46" y="60" font-family="Arial" font-size="14" font-weight="bold" fill="#0f172a">SECCIÓN A-A — PERFIL LATERAL DEL LAZO DE DESCENSO, TALUD DEL DIQUE Y TANQUE T-23-01</text>
    <text x="46" y="76" font-family="Arial" font-size="9.5" fill="#475569">Detalle de la caída desde cresta (+0.00 m) por talud de concreto hacia piso del cubeto (-3.20 m Ref.) y soportes tipo varilla</text>

    <!-- Cross-section of concrete dike berm & slope -->
    <polygon points="46,560 46,240 420,240 640,480 1150,480 1150,560" fill="url(#concreteHatch)" stroke="#0f172a" stroke-width="2"/>
    <text x="150" y="295" font-family="Arial" font-size="10" font-weight="bold" fill="#0f172a">CRESTA DEL DIQUE (+0.00 m)</text>
    <text x="468" y="395" transform="rotate(47, 468, 395)" font-family="Arial" font-size="10" font-weight="bold" fill="#0f172a">TALUD DE CONCRETO</text>
    <text x="740" y="505" font-family="Arial" font-size="10" font-weight="bold" fill="#0f172a">PISO DEL CUBETO (-3.20 m Ref.)</text>

    <!-- Tank T-23-01 shell elevation on right side -->
    <rect x="920" y="110" width="218" height="370" fill="#f8fafc" stroke="#0f172a" stroke-width="2.2"/>
    <!-- Blue bottom band -->
    <rect x="920" y="452" width="218" height="28" fill="#2561a8" stroke="#0f172a" stroke-width="1"/>
    <text x="1030" y="260" text-anchor="middle" font-family="Arial" font-size="18" font-weight="bold" fill="#0f172a">T-23-01</text>
    <text x="1030" y="282" text-anchor="middle" font-family="Arial" font-size="10" fill="#475569">H = 14,63 m · Ø 33,53 m</text>
    <text x="1030" y="470" text-anchor="middle" font-family="Arial" font-size="8.5" font-weight="bold" fill="#ffffff">FRANJA AZUL INFERIOR</text>

    <!-- SOP-02 Pedestal on crest -->
    <rect x="192" y="200" width="54" height="40" fill="url(#concreteHatch)" stroke="#0f172a" stroke-width="1.6"/>
    <rect x="211" y="146" width="16" height="54" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.6"/>

    <!-- Horizontal exit pipe → Yellow-taped V-03 → Curved U-bend → Sloped run → Base T-23-01 -->
    <path d="M 110 132 L 320 132 C 392 132, 412 200, 396 248 L 570 434 C 584 449, 608 456, 636 456 L 920 456" fill="none" stroke="#0f172a" stroke-width="26"/>
    <path d="M 110 132 L 320 132 C 392 132, 412 200, 396 248 L 570 434 C 584 449, 608 456, 636 456 L 920 456" fill="none" stroke="#cbd5e1" stroke-width="22"/>

    <!-- Flow arrows inside profile pipe -->
    <line x1="160" y1="132" x2="265" y2="132" stroke="#0369a1" stroke-width="2.4" marker-end="url(#arrowBlue)"/>
    <line x1="455" y1="312" x2="520" y2="380" stroke="#0369a1" stroke-width="2.4" marker-end="url(#arrowBlue)"/>
    <line x1="720" y1="456" x2="840" y2="456" stroke="#0369a1" stroke-width="2.4" marker-end="url(#arrowBlue)"/>

    <!-- V-03 yellow-taped valve -->
    <rect x="302" y="108" width="18" height="44" fill="#fde047" stroke="#0f172a" stroke-width="1.8"/>
    <line x1="311" y1="108" x2="311" y2="90" stroke="#0f172a" stroke-width="2"/>
    <line x1="298" y1="90" x2="324" y2="90" stroke="#0f172a" stroke-width="3"/>

    <!-- Rebar vertical support rods observed in photo IMG_20261223_103644_891 -->
    <line x1="418" y1="268" x2="418" y2="300" stroke="#b91c1c" stroke-width="4"/>
    <line x1="490" y1="348" x2="490" y2="382" stroke="#b91c1c" stroke-width="4"/>
    <line x1="560" y1="422" x2="560" y2="456" stroke="#b91c1c" stroke-width="4"/>

    <!-- Callouts -->
    ${calloutBubble(219, 178, 14, 'SOP-02', '#047857')}
    ${calloutBubble(311, 74, 15, 'V-03 (CINTA AMARILLA)', '#b91c1c')}
    ${calloutBubble(455, 224, 16, 'ELB-01 / RETORNO CURVO', '#b91c1c')}
    ${calloutBubble(490, 412, '!', 'VARILLAS DE APOYO — REEMPLAZAR', '#b91c1c')}
    ${calloutBubble(920, 424, 17, 'ENTRADA T-23-01', '#1d4ed8')}

    <!-- Dimensions -->
    ${dimLineV(76, 132, 240, 'H1 ≈ 1.62 m (Ref.)')}
    ${dimLineV(698, 240, 480, 'ΔH ≈ 3.20 m (Ref.)')}
    ${dimLineH(420, 640, 540, 'Proyección talud (Verificar)')}
  `;
}

function drawSheet4IsoPid(): string {
  return `
    <text x="46" y="60" font-family="Arial" font-size="14" font-weight="bold" fill="#0f172a">DIAGRAMA ISOMÉTRICO TÉCNICO Y ESQUEMA P&amp;ID SIMBÓLICO (ISA S5.1)</text>
    <text x="46" y="76" font-family="Arial" font-size="9.5" fill="#475569">Izquierda: Arreglo isométrico 3D simplificado · Derecha: Diagrama P&amp;ID funcional de flujo, aislamiento, retención y drenajes</text>

    <!-- Panel A: Isometric Sketch -->
    <rect x="44" y="96" width="540" height="486" fill="#f8fafc" stroke="#334155" stroke-width="1.4"/>
    <text x="60" y="118" font-family="Arial" font-size="10.5" font-weight="bold" fill="#0f172a">A. VISTA ISOMÉTRICA ESQUEMÁTICA (S/E)</text>

    <!-- Iso axes -->
    <g transform="translate(106, 514)">
      <line x1="0" y1="0" x2="36" y2="-18" stroke="#dc2626" stroke-width="2" marker-end="url(#arrowBlue)"/>
      <text x="42" y="-16" font-family="Arial" font-size="9" font-weight="bold" fill="#dc2626">X</text>
      <line x1="0" y1="0" x2="0" y2="-38" stroke="#16a34a" stroke-width="2"/>
      <text x="-4" y="-44" font-family="Arial" font-size="9" font-weight="bold" fill="#16a34a">Y</text>
      <line x1="0" y1="0" x2="-32" y2="-16" stroke="#2563eb" stroke-width="2"/>
      <text x="-44" y="-14" font-family="Arial" font-size="9" font-weight="bold" fill="#2563eb">Z</text>
    </g>

    <!-- Iso Pipe Routing -->
    <g stroke="#0f172a" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <!-- Riser -->
      <line x1="150" y1="450" x2="150" y2="338" stroke-width="9"/>
      <line x1="150" y1="450" x2="150" y2="338" stroke="#cbd5e1" stroke-width="5"/>
      <!-- Tee to V-86 and CAB-01 -->
      <line x1="92" y1="364" x2="265" y2="288" stroke-width="9"/>
      <line x1="92" y1="364" x2="265" y2="288" stroke="#cbd5e1" stroke-width="5"/>
      <!-- Left Vertical Header CAB-01 -->
      <line x1="265" y1="378" x2="265" y2="210" stroke-width="14"/>
      <line x1="265" y1="378" x2="265" y2="210" stroke="#e2e8f0" stroke-width="9"/>
      <!-- Right Vertical Header CAB-02 -->
      <line x1="448" y1="306" x2="448" y2="138" stroke-width="14"/>
      <line x1="448" y1="306" x2="448" y2="138" stroke="#e2e8f0" stroke-width="9"/>
      <!-- Upper & Lower Parallel Branches -->
      <line x1="265" y1="238" x2="448" y2="166" stroke-width="8"/>
      <line x1="265" y1="238" x2="448" y2="166" stroke="#cbd5e1" stroke-width="4.5"/>
      <line x1="265" y1="316" x2="448" y2="244" stroke-width="8"/>
      <line x1="265" y1="316" x2="448" y2="244" stroke="#cbd5e1" stroke-width="4.5"/>
      <!-- Structural tie-bars -->
      <line x1="265" y1="216" x2="448" y2="144" stroke="#475569" stroke-width="3"/>
      <line x1="265" y1="362" x2="448" y2="290" stroke="#475569" stroke-width="3"/>
      <!-- Right exit + drop loop -->
      <path d="M 448 214 L 542 178 C 568 168, 568 230, 532 252 L 456 368 L 350 458" stroke-width="9"/>
      <path d="M 448 214 L 542 178 C 568 168, 568 230, 532 252 L 456 368 L 350 458" stroke="#cbd5e1" stroke-width="5"/>
    </g>
    <text x="150" y="472" text-anchor="middle" font-family="Arial" font-size="8.5" font-weight="bold" fill="#0369a1">ENTRADA (RISER)</text>
    <text x="86" y="346" text-anchor="middle" font-family="Arial" font-size="8.5" font-weight="bold" fill="#b91c1c">V-86</text>
    <text x="265" y="196" text-anchor="middle" font-family="Arial" font-size="8.5" font-weight="bold">CAB-01</text>
    <text x="448" y="124" text-anchor="middle" font-family="Arial" font-size="8.5" font-weight="bold">CAB-02</text>
    <text x="348" y="478" text-anchor="middle" font-family="Arial" font-size="8.5" font-weight="bold" fill="#1d4ed8">HACIA T-23-01</text>

    <!-- Panel B: Symbolic P&ID Diagram (ISA S5.1) -->
    <rect x="606" y="96" width="550" height="486" fill="#ffffff" stroke="#334155" stroke-width="1.4"/>
    <text x="624" y="118" font-family="Arial" font-size="10.5" font-weight="bold" fill="#0f172a">B. DIAGRAMA P&amp;ID FUNCIONAL (ISA S5.1)</text>

    <!-- Main inlet line -->
    <line x1="646" y1="348" x2="740" y2="348" stroke="#0f172a" stroke-width="2.6" marker-end="url(#arrowBlue)"/>
    <text x="646" y="336" font-family="Arial" font-size="8" font-weight="bold" fill="#0369a1">RED CI</text>
    <!-- V-01 gate valve symbol (bowtie) -->
    <polygon points="682,338 698,348 682,358" fill="#ffffff" stroke="#0f172a" stroke-width="1.8"/>
    <polygon points="714,338 698,348 714,358" fill="#ffffff" stroke="#0f172a" stroke-width="1.8"/>
    <text x="698" y="372" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold">V-01</text>
    <!-- Branch up to V-86 -->
    <line x1="726" y1="348" x2="726" y2="270" stroke="#0f172a" stroke-width="2"/>
    <polygon points="718,286 726,298 734,286" fill="#fef3c7" stroke="#0f172a" stroke-width="1.5"/>
    <polygon points="718,310 726,298 734,310" fill="#fef3c7" stroke="#0f172a" stroke-width="1.5"/>
    <text x="726" y="262" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold">V-86 (Purga)</text>

    <!-- Left Header vertical line -->
    <line x1="744" y1="226" x2="744" y2="452" stroke="#0f172a" stroke-width="4.5"/>
    <text x="744" y="216" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold">CAB-01</text>
    <!-- Drain DRN-01 -->
    <line x1="744" y1="452" x2="744" y2="486" stroke="#0f172a" stroke-width="1.8"/>
    <text x="744" y="500" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold">DRN-01</text>

    <!-- Right Header vertical line -->
    <line x1="992" y1="226" x2="992" y2="452" stroke="#0f172a" stroke-width="4.5"/>
    <text x="992" y="216" text-anchor="middle" font-family="Arial" font-size="8" font-weight="bold">CAB-02</text>
    <line x1="992" y1="452" x2="992" y2="486" stroke="#0f172a" stroke-width="1.8"/>
    <text x="992" y="500" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold">DRN-02</text>

    <!-- Dual parallel branches P&ID -->
    ${[
      { y: 268, gv: 'V-02A', pi: 'PI-01A', ck: 'CK-01A' },
      { y: 400, gv: 'V-02B', pi: 'PI-01B', ck: 'CK-01B' },
    ]
      .map(
        (b) => `
      <line x1="744" y1="${b.y}" x2="992" y2="${b.y}" stroke="#0f172a" stroke-width="2.2"/>
      <!-- Gate valve -->
      <polygon points="782,${b.y - 10} 798,${b.y} 782,${b.y + 10}" fill="#fefce8" stroke="#0f172a" stroke-width="1.6"/>
      <polygon points="814,${b.y - 10} 798,${b.y} 814,${b.y + 10}" fill="#fefce8" stroke="#0f172a" stroke-width="1.6"/>
      <text x="798" y="${b.y + 22}" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold">${b.gv}</text>
      <!-- PI circle -->
      <line x1="860" y1="${b.y}" x2="860" y2="${b.y - 24}" stroke="#0f172a" stroke-width="1.4"/>
      <circle cx="860" cy="${b.y - 38}" r="14" fill="#ffffff" stroke="#0f172a" stroke-width="1.6"/>
      <text x="860" y="${b.y - 35}" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold">PI</text>
      <text x="860" y="${b.y - 56}" text-anchor="middle" font-family="Arial" font-size="7" font-weight="bold">${b.pi}</text>
      <!-- Swing Check Valve symbol (N-symbol with arrow) -->
      <polygon points="908,${b.y - 10} 926,${b.y} 908,${b.y + 10}" fill="#fee2e2" stroke="#0f172a" stroke-width="1.6"/>
      <line x1="926" y1="${b.y - 10}" x2="926" y2="${b.y + 10}" stroke="#0f172a" stroke-width="2"/>
      <text x="920" y="${b.y + 22}" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold">${b.ck}</text>
    `
      )
      .join('')}

    <!-- Exit line to V-03 & Tank T-23-01 -->
    <line x1="992" y1="348" x2="1084" y2="348" stroke="#0f172a" stroke-width="2.6" marker-end="url(#arrowBlue)"/>
    <line x1="1032" y1="348" x2="1032" y2="294" stroke="#0f172a" stroke-width="1.6"/>
    <circle cx="1032" cy="284" r="9" fill="#fde047" stroke="#0f172a" stroke-width="1.5"/>
    <text x="1032" y="268" text-anchor="middle" font-family="Arial" font-size="7.5" font-weight="bold">V-03</text>
    <rect x="1086" y="314" width="54" height="68" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
    <text x="1113" y="348" text-anchor="middle" font-family="Arial" font-size="9" font-weight="bold" fill="#1e3a8a">T-23-01</text>

    <!-- Legend Box inside P&ID -->
    <g transform="translate(624, 520)">
      <rect x="0" y="0" width="514" height="48" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/>
      <text x="10" y="16" font-family="Arial" font-size="8" font-weight="bold" fill="#0f172a">SIMBOLOGÍA:</text>
      <polygon points="84,10 94,16 84,22" fill="#fefce8" stroke="#0f172a" stroke-width="1.2"/>
      <polygon points="104,10 94,16 104,22" fill="#fefce8" stroke="#0f172a" stroke-width="1.2"/>
      <text x="110" y="19" font-family="Arial" font-size="8" fill="#334155">Válv. Compuerta</text>
      <polygon points="200,10 212,16 200,22" fill="#fee2e2" stroke="#0f172a" stroke-width="1.2"/>
      <line x1="212" y1="10" x2="212" y2="22" stroke="#0f172a" stroke-width="1.6"/>
      <text x="219" y="19" font-family="Arial" font-size="8" fill="#334155">Check (ANACO)</text>
      <circle cx="316" cy="16" r="8" fill="#fff" stroke="#0f172a" stroke-width="1.2"/>
      <text x="316" y="19" text-anchor="middle" font-family="Arial" font-size="6.5" font-weight="bold">PI</text>
      <text x="330" y="19" font-family="Arial" font-size="8" fill="#334155">Manómetro</text>
      <circle cx="408" cy="16" r="7" fill="#fde047" stroke="#0f172a" stroke-width="1.2"/>
      <text x="421" y="19" font-family="Arial" font-size="8" fill="#334155">Venteo cinta amarilla</text>
      <text x="10" y="38" font-family="Arial" font-size="7.5" fill="#475569">Flujo normal: Izquierda → Derecha desde Red CI hacia Cubeto y Base de Tanque T-23-01 (Verificar estado operativo en sitio).</text>
    </g>
  `;
}

export function buildBlueprintSheetSvgMarkup(sheetId: BlueprintSheetId): string {
  const meta = BLUEPRINT_SHEETS.find((s) => s.id === sheetId) ?? BLUEPRINT_SHEETS[0];
  let body = '';
  switch (sheetId) {
    case 'lamina_01_frontal':
      body = drawSheet1Frontal();
      break;
    case 'lamina_02_planta':
      body = drawSheet2Planta();
      break;
    case 'lamina_03_seccion':
      body = drawSheet3Seccion();
      break;
    case 'lamina_04_iso_pid':
      body = drawSheet4IsoPid();
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" width="1200" height="720">${svgDefs()}${svgFrameAndTitleBlock(meta)}${body}</svg>`;
}

export async function rasterizeBlueprintToPngDataUrl(
  sheetId: BlueprintSheetId,
  scale = 2.2
): Promise<string> {
  const markup = buildBlueprintSheetSvgMarkup(sheetId);
  const svgBlob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () =>
        reject(new Error(`No se pudo renderizar la lámina SVG "${sheetId}".`));
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(1200 * scale);
    canvas.height = Math.round(720 * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo inicializar canvas 2D.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const FirePiping2DBlueprints: React.FC = () => {
  const [activeSheet, setActiveSheet] = useState<BlueprintSheetId>('lamina_01_frontal');
  const currentMeta =
    BLUEPRINT_SHEETS.find((s) => s.id === activeSheet) ?? BLUEPRINT_SHEETS[0];
  const svgMarkup = buildBlueprintSheetSvgMarkup(activeSheet);

  return (
    <div className="space-y-3">
      {/* Sheet selector tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2">
        {BLUEPRINT_SHEETS.map((sheet) => (
          <button
            key={sheet.id}
            type="button"
            onClick={() => setActiveSheet(sheet.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
              activeSheet === sheet.id
                ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {sheet.shortLabel}
          </button>
        ))}
      </div>

      {/* Sheet info banner */}
      <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-slate-900">
            {currentMeta.code} — {currentMeta.title}
          </p>
          <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
            {currentMeta.scaleLabel}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-600">{currentMeta.description}</p>
      </div>

      {/* Crisp zoomable SVG blueprint frame */}
      <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white p-2 shadow-sm">
        <div
          className="mx-auto w-full min-w-[780px]"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      </div>
    </div>
  );
};
