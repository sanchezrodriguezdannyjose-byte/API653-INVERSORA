/**
 * Technical conceptual piping schematic (SVG) for the Ø 4" Foam Fire-Suppression
 * Test Arrangement (Partida 6.17.1 — Tanque T-23-01, GTEC-IM-ET-2023-009 Rev. 4).
 * Rendered cleanly on screen, in print, and rasterized to PNG for Word (.docx).
 */
export function buildFoamTestSchematicSvgString(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 380" width="920" height="380" font-family="Arial, Helvetica, sans-serif">
  <!-- Clean Engineering Sheet Background -->
  <rect x="1" y="1" width="918" height="378" rx="4" fill="#FFFFFF" stroke="#334155" stroke-width="1.5"/>

  <!-- Subtle Title Strip -->
  <rect x="1" y="1" width="918" height="34" fill="#0F3D56"/>
  <text x="18" y="22" font-size="12.5" font-weight="700" fill="#FFFFFF" letter-spacing="0.4">
    DISEÑO ESQUEMATIZADO CONCEPTUAL — ARREGLO DE PRUEBA SISTEMA DE ESPUMA Ø 4" (PARTIDA 6.17.1 · TANQUE T-23-01)
  </text>
  <text x="902" y="22" font-size="9.5" font-weight="700" fill="#BAE6FD" text-anchor="end">
    REFERENCIAL · SUJETO A GERENCIA TÉCNICA
  </text>

  <!-- Subtle Drafting Grid -->
  <defs>
    <pattern id="engGrid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#F1F5F9" stroke-width="1"/>
    </pattern>
  </defs>
  <rect x="10" y="42" width="900" height="278" fill="url(#engGrid)"/>

  <!-- Ground / Berma Line -->
  <line x1="36" y1="286" x2="884" y2="286" stroke="#334155" stroke-width="2.5"/>
  <line x1="36" y1="292" x2="884" y2="292" stroke="#94A3B8" stroke-width="1" stroke-dasharray="6,4"/>
  <text x="50" y="306" font-size="9" font-weight="700" fill="#475569">NIVEL DE BERMA / DIQUE (COTA 0,00 m)</text>

  <!-- TANQUE T-23-01 (Right Half: Conical Roof + Shell) -->
  <!-- Tank Body -->
  <rect x="592" y="128" width="268" height="158" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.5"/>
  <!-- Tank Conical Roof -->
  <polygon points="586,128 726,74 866,128" fill="#E2E8F0" stroke="#0F172A" stroke-width="2.2"/>
  <text x="726" y="114" font-size="10" font-weight="700" fill="#334155" text-anchor="middle">TECHO CÓNICO (6.11 / 6.12)</text>

  <!-- Internal Tank Label -->
  <text x="726" y="196" font-size="15" font-weight="700" fill="#0F172A" text-anchor="middle">TANQUE T-23-01</text>
  <text x="726" y="214" font-size="10" fill="#334155" text-anchor="middle">Ø 33,53 m × H 14,63 m · DIÉSEL</text>
  <text x="726" y="232" font-size="9" fill="#64748B" text-anchor="middle">Piso: 6.10 · Cuerpo Int.: 6.8 (6.2.7)</text>
  <text x="726" y="246" font-size="9" fill="#64748B" text-anchor="middle">Cuerpo Ext.: 6.9</text>

  <!-- Internal Foam Deflector / Arrangement (Highlighted for Gerencia Técnica Review!) -->
  <path d="M 592 152 L 626 152 L 626 170" fill="none" stroke="#B45309" stroke-width="4"/>
  <path d="M 612 162 L 642 180 L 632 186 L 604 166 Z" fill="#FDE68A" stroke="#B45309" stroke-width="1.6"/>
  <!-- Dashed highlight box around internal arrangement -->
  <rect x="598" y="136" width="66" height="58" rx="3" fill="none" stroke="#B45309" stroke-width="1.4" stroke-dasharray="4,3"/>
  <line x1="646" y1="142" x2="674" y2="142" stroke="#B45309" stroke-width="1.2"/>
  <text x="678" y="140" font-size="8.8" font-weight="700" fill="#92400E">ARREGLO INTERNO ESPUMA</text>
  <text x="678" y="151" font-size="8" fill="#92400E">(Evaluación Gerencia Técnica</text>
  <text x="678" y="161" font-size="8" fill="#92400E">si cumple o no norma NFPA 11)</text>

  <!-- Foam Chamber (Exterior Shell Mount) -->
  <rect x="556" y="134" width="36" height="36" rx="3" fill="#DBEAFE" stroke="#1E3A8A" stroke-width="2"/>
  <text x="574" y="150" font-size="7.5" font-weight="700" fill="#1E3A8A" text-anchor="middle">CÁMARA</text>
  <text x="574" y="160" font-size="7.5" font-weight="700" fill="#1E3A8A" text-anchor="middle">ESPUMA</text>

  <!-- Vertical Riser Pipe Ø 4" to Foam Chamber -->
  <path d="M 526 244 L 526 152 L 556 152" fill="none" stroke="#1D4ED8" stroke-width="6" stroke-linejoin="round"/>
  <path d="M 526 244 L 526 152 L 556 152" fill="none" stroke="#93C5FD" stroke-width="1.5" stroke-linejoin="round"/>
  <!-- Support Bracket -->
  <line x1="526" y1="205" x2="592" y2="205" stroke="#475569" stroke-width="1.6"/>
  <text x="536" y="199" font-size="8" font-weight="700" fill="#334155">Soporte / 6.15</text>

  <!-- Supply Manifold Line Ø 4" from Fire Main (Left to Tank) -->
  <line x1="72" y1="244" x2="528" y2="244" stroke="#B91C1C" stroke-width="6"/>
  <line x1="72" y1="244" x2="528" y2="244" stroke="#FCA5A5" stroke-width="1.4"/>
  <!-- Flow Arrow -->
  <polygon points="146,238 162,244 146,250" fill="#B91C1C"/>
  <text x="64" y="226" font-size="9.5" font-weight="700" fill="#991B1B">RED CONTRA INCENDIOS</text>
  <text x="64" y="237" font-size="8.5" fill="#7F1D1D">Alimentación Ø 4" (PHB 6.17.3)</text>

  <!-- Isolation Gate Valve V-1 -->
  <g transform="translate(215, 244)">
    <polygon points="-13,-9 0,0 -13,9" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/>
    <polygon points="13,-9 0,0 13,9" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/>
    <line x1="0" y1="0" x2="0" y2="-16" stroke="#0F172A" stroke-width="1.8"/>
    <line x1="-8" y1="-16" x2="8" y2="-16" stroke="#0F172A" stroke-width="2.2"/>
    <text x="0" y="22" font-size="8.5" font-weight="700" fill="#0F172A" text-anchor="middle">V-1 Corte Ø 4"</text>
  </g>

  <!-- Highlighted Spool Zone: PARTIDA 6.17.1 (Test Arrangement Ø 4") -->
  <rect x="278" y="102" width="212" height="168" rx="6" fill="#EFF6FF" fill-opacity="0.65" stroke="#1D4ED8" stroke-width="1.6" stroke-dasharray="6,4"/>
  <text x="384" y="96" font-size="9.5" font-weight="700" fill="#1E3A8A" text-anchor="middle">
    ARREGLO DE PRUEBA Ø 4" — PARTIDA 6.17.1 (1 ACT)
  </text>

  <!-- Flanges marking 6.17.1 spool limits -->
  <line x1="292" y1="232" x2="292" y2="256" stroke="#0F172A" stroke-width="3"/>
  <line x1="297" y1="232" x2="297" y2="256" stroke="#0F172A" stroke-width="3"/>
  <line x1="472" y1="232" x2="472" y2="256" stroke="#0F172A" stroke-width="3"/>
  <line x1="477" y1="232" x2="477" y2="256" stroke="#0F172A" stroke-width="3"/>
  <text x="294" y="272" font-size="7.6" font-weight="700" fill="#334155" text-anchor="middle">Brida 150#</text>
  <text x="474" y="272" font-size="7.6" font-weight="700" fill="#334155" text-anchor="middle">Brida 150#</text>

  <!-- Bypass Test Branch Going UP from Manifold -->
  <line x1="354" y1="244" x2="354" y2="150" stroke="#1D4ED8" stroke-width="5"/>
  <line x1="354" y1="150" x2="454" y2="150" stroke="#1D4ED8" stroke-width="5"/>
  <!-- Test Valve V-2 on vertical branch -->
  <g transform="translate(354, 198) rotate(-90)">
    <polygon points="-11,-8 0,0 -11,8" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
    <polygon points="11,-8 0,0 11,8" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
    <line x1="0" y1="0" x2="0" y2="-14" stroke="#0F172A" stroke-width="1.6"/>
    <line x1="-6" y1="-14" x2="6" y2="-14" stroke="#0F172A" stroke-width="2"/>
  </g>
  <text x="316" y="196" font-size="8.2" font-weight="700" fill="#1E3A8A" text-anchor="middle">V-2</text>
  <text x="316" y="206" font-size="7.5" fill="#334155" text-anchor="middle">Prueba Ø 4"</text>

  <!-- Discharge Blind Flange / Test Outlet -->
  <line x1="454" y1="138" x2="454" y2="162" stroke="#0F172A" stroke-width="3.2"/>
  <line x1="460" y1="138" x2="460" y2="162" stroke="#0F172A" stroke-width="3.2"/>
  <polygon points="466,144 480,150 466,156" fill="#0284C7"/>
  <text x="415" y="128" font-size="8.2" font-weight="700" fill="#0369A1" text-anchor="middle">Descarga de Prueba</text>
  <text x="415" y="138" font-size="7.5" fill="#334155" text-anchor="middle">Brida Ciega / Aforo</text>

  <!-- Pressure Gauge (PI) on Spool -->
  <line x1="422" y1="244" x2="422" y2="210" stroke="#0F172A" stroke-width="1.8"/>
  <circle cx="422" cy="196" r="14" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>
  <text x="422" y="195" font-size="8.5" font-weight="700" fill="#0F172A" text-anchor="middle">PI</text>
  <text x="422" y="204" font-size="6.4" fill="#475569" text-anchor="middle">PSI</text>
  <text x="422" y="226" font-size="7.5" font-weight="700" fill="#334155" text-anchor="start" dx="14">0–200 psi</text>

  <!-- Bottom Valve V-3 Isolation toward Tank Riser -->
  <g transform="translate(500, 244)">
    <polygon points="-10,-7 0,0 -10,7" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
    <polygon points="10,-7 0,0 10,7" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
    <line x1="0" y1="0" x2="0" y2="-13" stroke="#0F172A" stroke-width="1.5"/>
    <line x1="-6" y1="-13" x2="6" y2="-13" stroke="#0F172A" stroke-width="1.8"/>
    <text x="0" y="20" font-size="7.5" font-weight="700" fill="#0F172A" text-anchor="middle">V-3 Tanque</text>
  </g>

  <!-- Drain / Purge Stub -->
  <line x1="390" y1="244" x2="390" y2="262" stroke="#0F172A" stroke-width="2"/>
  <circle cx="390" cy="264" r="2.5" fill="#0F172A"/>
  <text x="390" y="278" font-size="7.3" fill="#475569" text-anchor="middle">Purga Ø 1"</text>

  <!-- Legend / Engineering Note Bar -->
  <rect x="10" y="328" width="900" height="42" rx="3" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
  <text x="22" y="345" font-size="8.6" font-weight="700" fill="#0F172A">
    NOTA TÉCNICA:
  </text>
  <text x="95" y="345" font-size="8.4" fill="#334155">
    Durante la prueba se cierra V-3 hacia cámara de espuma, se abre V-2 hacia descarga de aforo con brida de prueba y se registra presión en PI (manómetro calibrado ISO 17025).
  </text>
  <text x="22" y="360" font-size="8.4" fill="#92400E" font-weight="700">
    ESTADO: Esquema conceptual para revisión. Requiere validación de Gerencia Técnica PDVSA sobre el arreglo interno del sistema de espuma (NFPA 11 / API 650 / GTEC Rev. 4).
  </text>
</svg>`;
}

export function buildFoamTestSchematicDataUrl(): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildFoamTestSchematicSvgString())}`;
}

export async function rasterizeFoamTestSchematicToPngBytes(
  width = 1840,
  height = 760
): Promise<{ dataUrl: string; bytes: Uint8Array } | null> {
  if (typeof document === 'undefined') return null;
  const svgUrl = buildFoamTestSchematicDataUrl();
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const pngDataUrl = canvas.toDataURL('image/png');
        const base64 = pngDataUrl.split(',')[1] || '';
        const binary = window.atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        resolve({ dataUrl: pngDataUrl, bytes });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = svgUrl;
  });
}

export function FoamTestSchematicSvg() {
  return (
    <img
      src={buildFoamTestSchematicDataUrl()}
      alt='Diseño esquematizado conceptual — Arreglo de prueba sistema de espuma Ø 4" (Partida 6.17.1, Tanque T-23-01)'
      className="h-auto w-full rounded border border-slate-300 bg-white"
    />
  );
}
