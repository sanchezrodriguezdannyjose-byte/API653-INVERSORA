import React from 'react';

interface SvgCaptionProps {
  label: string;
  note?: string;
}

function DiagramFrame({
  title,
  figureRef,
  children,
  note,
}: {
  title: string;
  figureRef?: string;
  children: React.ReactNode;
  note?: string;
}) {
  return (
    <figure className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2">
        <span className="text-xs font-semibold tracking-tight text-slate-800">{title}</span>
        {figureRef && (
          <span className="text-[11px] font-medium text-slate-500">{figureRef}</span>
        )}
      </div>
      <div className="p-3">{children}</div>
      {note && (
        <figcaption className="border-t border-slate-100 bg-slate-50/50 px-3.5 py-2 text-[11px] leading-relaxed text-slate-600">
          {note}
        </figcaption>
      )}
    </figure>
  );
}

/** Fig. 1 — Celda de corrosión electroquímica (API 651 Secc. 4) */
export function ElectrochemicalCellSvg() {
  return (
    <DiagramFrame
      title="Celda de corrosión electroquímica en fondo de tanque"
      figureRef="API 651 · Fig. 1"
      note="El acero pierde electrones e iones Fe²⁺ en la zona anódica; el flujo iónico atraviesa el suelo húmedo (electrólito) hacia el cátodo, donde no ocurre corrosión."
    >
      <svg viewBox="0 0 560 220" className="w-full h-auto" role="img" aria-label="Celda electroquímica de corrosión">
        <defs>
          <marker id="ec-arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0369a1" />
          </marker>
          <marker id="ec-arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#b45309" />
          </marker>
          <pattern id="soil-hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <line x1="0" y1="0" x2="0" y2="12" stroke="#cbd5e1" strokeWidth="1" />
          </pattern>
        </defs>

        {/* Soil / Electrolyte */}
        <rect x="20" y="102" width="520" height="98" rx="4" fill="#f1f5f9" />
        <rect x="20" y="102" width="520" height="98" rx="4" fill="url(#soil-hatch)" opacity="0.65" />

        {/* Steel Plate */}
        <path
          d="M 20 68 L 540 68 L 540 102 L 210 102 C 185 102 180 120 155 120 C 130 120 125 102 100 102 L 20 102 Z"
          fill="#334155"
          stroke="#0f172a"
          strokeWidth="1.5"
        />

        {/* Pit / Anode highlight */}
        <path
          d="M 110 102 C 127 102 132 120 155 120 C 178 120 183 102 200 102"
          fill="none"
          stroke="#f59e0b"
          strokeWidth="3"
        />

        {/* Electron flow inside steel */}
        <path
          d="M 162 84 L 385 84"
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2.5"
          strokeDasharray="6 4"
          markerEnd="url(#ec-arrow-amber)"
        />
        <text x="275" y="79" textAnchor="middle" fontSize="11" fontWeight="600" fill="#fef3c7">
          Flujo de electrones (e⁻) en el acero
        </text>

        {/* Ionic current in electrolyte */}
        <path
          d="M 155 126 C 175 182 365 182 405 110"
          fill="none"
          stroke="#0369a1"
          strokeWidth="2.2"
          strokeDasharray="7 4"
          markerEnd="url(#ec-arrow-blue)"
        />
        <text x="282" y="182" textAnchor="middle" fontSize="11" fontWeight="600" fill="#0c4a6e">
          Corriente iónica por el electrólito (suelo húmedo)
        </text>

        {/* Labels */}
        <text x="280" y="42" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0f172a">
          ACERO DEL FONDO DEL TANQUE
        </text>
        <line x1="280" y1="47" x2="280" y2="66" stroke="#475569" strokeWidth="1.2" />

        <text x="90" y="140" fontSize="12" fontWeight="700" fill="#b45309">
          ÁNODO
        </text>
        <text x="90" y="155" fontSize="10" fill="#92400e">
          (Corrosión · Fe²⁺)
        </text>

        <text x="415" y="138" fontSize="12" fontWeight="700" fill="#0369a1">
          CÁTODO
        </text>
        <text x="415" y="153" fontSize="10" fill="#075985">
          (Protegido · sin pérdida)
        </text>

        <text x="526" y="191" textAnchor="end" fontSize="10" fontWeight="600" fill="#475569">
          Electrólito
        </text>
      </svg>
    </DiagramFrame>
  );
}

/** Figs. 2 & 3 — Sistema Galvánico vs. Corriente Impresa (ICCP) */
export function GalvanicVsIccpSvg() {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <DiagramFrame
        title="Sistema Galvánico (Ánodo de sacrificio)"
        figureRef="API 651 · Fig. 2"
        note="Sin fuente externa. Recomendado en tanques pequeños (< 20 m) y suelos de baja resistividad."
      >
        <svg viewBox="0 0 360 205" className="w-full h-auto" role="img" aria-label="Protección catódica con ánodo galvánico">
          <defs>
            <marker id="gal-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#0d9488" />
            </marker>
          </defs>
          {/* Ground */}
          <rect x="10" y="112" width="340" height="84" fill="#f1f5f9" />
          <line x1="10" y1="112" x2="350" y2="112" stroke="#64748b" strokeWidth="1.5" />
          {/* Ring wall */}
          <rect x="150" y="112" width="18" height="24" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
          {/* Tank body */}
          <path d="M 22 40 L 160 40 L 160 112 L 22 112 Z" fill="#e2e8f0" stroke="#1e293b" strokeWidth="1.6" />
          <line x1="22" y1="110" x2="160" y2="110" stroke="#0f172a" strokeWidth="3" />
          <text x="90" y="80" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e293b">TANQUE</text>
          <text x="90" y="95" textAnchor="middle" fontSize="9.5" fill="#475569">Cátodo (−)</text>

          {/* Backfill + Galvanic Anode */}
          <rect x="262" y="124" width="34" height="58" rx="4" fill="#e2e8f0" stroke="#94a3b8" strokeDasharray="3 2" />
          <rect x="272" y="132" width="14" height="42" rx="2" fill="#0d9488" stroke="#115e59" strokeWidth="1.2" />
          <text x="279" y="194" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#115e59">Ánodo + Backfill</text>

          {/* Cable */}
          <path d="M 160 92 L 220 92 L 220 105 L 279 105 L 279 132" fill="none" stroke="#1e293b" strokeWidth="1.8" />
          <text x="220" y="86" textAnchor="middle" fontSize="9" fill="#334155">Cable directo</text>

          {/* Current flow arrows */}
          <path d="M 272 152 C 215 162 128 158 110 116" fill="none" stroke="#0d9488" strokeWidth="1.8" strokeDasharray="5 3" markerEnd="url(#gal-arrow)" />
          <path d="M 272 140 C 225 144 168 140 135 116" fill="none" stroke="#0d9488" strokeWidth="1.8" strokeDasharray="5 3" markerEnd="url(#gal-arrow)" />
          <text x="195" y="172" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#0f766e">Corriente protectora (I)</text>
        </svg>
      </DiagramFrame>

      <DiagramFrame
        title="Sistema de Corriente Impresa (ICCP)"
        figureRef="API 651 · Fig. 3"
        note="Rectificador CA→CC conectado a ánodos inertes (grafito, Fe-Si, MMO/Ti) en columna de coque."
      >
        <svg viewBox="0 0 360 205" className="w-full h-auto" role="img" aria-label="Protección catódica por corriente impresa">
          <defs>
            <marker id="iccp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#1d4ed8" />
            </marker>
          </defs>
          {/* Ground */}
          <rect x="10" y="112" width="340" height="84" fill="#f1f5f9" />
          <line x1="10" y1="112" x2="350" y2="112" stroke="#64748b" strokeWidth="1.5" />
          {/* Ring wall */}
          <rect x="140" y="112" width="16" height="24" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
          {/* Tank body */}
          <path d="M 18 40 L 150 40 L 150 112 L 18 112 Z" fill="#e2e8f0" stroke="#1e293b" strokeWidth="1.6" />
          <line x1="18" y1="110" x2="150" y2="110" stroke="#0f172a" strokeWidth="3" />
          <text x="84" y="80" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e293b">TANQUE</text>
          <text x="84" y="95" textAnchor="middle" fontSize="9.5" fill="#475569">Negativo (−)</text>

          {/* Rectifier */}
          <rect x="184" y="28" width="58" height="44" rx="4" fill="#0f172a" stroke="#1d4ed8" strokeWidth="1.6" />
          <text x="213" y="45" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#f8fafc">RECTIF.</text>
          <text x="213" y="57" textAnchor="middle" fontSize="8" fill="#93c5fd">CA → CC</text>
          <text x="197" y="68" textAnchor="middle" fontSize="9" fontWeight="700" fill="#f8fafc">−</text>
          <text x="229" y="68" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fbbf24">+</text>
          {/* Rectifier legs */}
          <line x1="194" y1="72" x2="194" y2="112" stroke="#475569" strokeWidth="2" />
          <line x1="232" y1="72" x2="232" y2="112" stroke="#475569" strokeWidth="2" />

          {/* Negative cable to tank */}
          <path d="M 197 72 L 197 100 L 150 100" fill="none" stroke="#1e293b" strokeWidth="1.8" />
          {/* Positive cable to anode */}
          <path d="M 229 72 L 229 100 L 290 100 L 290 128" fill="none" stroke="#b45309" strokeWidth="1.8" />

          {/* Anode + coke column */}
          <rect x="272" y="120" width="36" height="66" rx="4" fill="#334155" stroke="#0f172a" strokeWidth="1" />
          <rect x="284" y="128" width="12" height="50" rx="2" fill="#f59e0b" stroke="#92400e" strokeWidth="1" />
          <text x="290" y="196" textAnchor="middle" fontSize="9" fontWeight="600" fill="#1e293b">Ánodo ICCP + Coque</text>

          {/* Current flow arrows */}
          <path d="M 272 154 C 210 166 118 160 100 116" fill="none" stroke="#1d4ed8" strokeWidth="1.8" strokeDasharray="5 3" markerEnd="url(#iccp-arrow)" />
          <path d="M 272 140 C 218 144 156 142 128 116" fill="none" stroke="#1d4ed8" strokeWidth="1.8" strokeDasharray="5 3" markerEnd="url(#iccp-arrow)" />
          <text x="190" y="176" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#1d4ed8">Corriente impresa variable</text>
        </svg>
      </DiagramFrame>
    </div>
  );
}

/** Figs. 4 & 5 — Revestimiento impermeable y Fondo doble (API 651 Secc. 7) */
export function LinerAndDoubleBottomSvg() {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <DiagramFrame
        title="Liner externo impermeable bajo el tanque"
        figureRef="API 651 · Fig. 4"
        note="El liner impermeable bloquea la corriente de un lecho remoto; los ánodos deben ubicarse entre el liner y el fondo."
      >
        <svg viewBox="0 0 360 185" className="w-full h-auto" role="img" aria-label="Revestimiento impermeable externo bajo tanque">
          {/* Dike / Soil */}
          <path d="M 10 92 Q 40 50 75 92 L 95 106 L 265 106 L 285 92 Q 320 50 350 92 L 350 175 L 10 175 Z" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1.2" />
          {/* Impervious liner */}
          <path d="M 48 68 L 76 112 L 284 112 L 312 68" fill="none" stroke="#dc2626" strokeWidth="3" />
          <text x="180" y="128" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#b91c1c">Liner externo impermeable (bloquea corriente)</text>
          {/* Tank */}
          <rect x="102" y="28" width="156" height="62" fill="#e2e8f0" stroke="#1e293b" strokeWidth="1.5" />
          <text x="180" y="64" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">TANQUE</text>
          {/* Internal anodes between tank bottom and liner */}
          {[122, 152, 182, 212, 242].map((x) => (
            <rect key={x} x={x - 10} y="97" width="20" height="7" rx="1.5" fill="#0d9488" stroke="#115e59" strokeWidth="0.8" />
          ))}
          <text x="180" y="152" textAnchor="middle" fontSize="9.5" fill="#475569">Corriente de lecho remoto es blindada por el liner</text>
          <path d="M 180 170 L 145 140 M 180 170 L 180 138 M 180 170 L 215 140" stroke="#64748b" strokeWidth="1.4" strokeDasharray="4 3" />
          <text x="180" y="18" textAnchor="middle" fontSize="9" fontWeight="600" fill="#0f766e">Ánodos instalados entre liner y fondo</text>
        </svg>
      </DiagramFrame>

      <DiagramFrame
        title="Fondo de acero sobre fondo de acero"
        figureRef="API 651 · Fig. 5"
        note="El fondo viejo actúa como blindaje eléctrico impidiendo protección al fondo nuevo salvo que se instalen ánodos entre ambos."
      >
        <svg viewBox="0 0 360 185" className="w-full h-auto" role="img" aria-label="Doble fondo de acero y blindaje de corriente">
          {/* Soil */}
          <rect x="10" y="112" width="340" height="65" fill="#f1f5f9" />
          {/* Shell */}
          <path d="M 30 22 L 290 22 L 290 112" fill="none" stroke="#1e293b" strokeWidth="2.4" />
          {/* Old bottom */}
          <rect x="30" y="102" width="262" height="10" fill="#64748b" stroke="#0f172a" strokeWidth="1" />
          <text x="34" y="128" fontSize="9.5" fontWeight="700" fill="#334155">Fondo viejo (blinda corriente externa)</text>
          {/* Spacer sand */}
          <rect x="30" y="76" width="258" height="26" fill="#fef3c7" opacity="0.65" />
          {/* Anodes between bottoms */}
          {[95, 165, 235].map((x) => (
            <rect key={x} x={x - 16} y="85" width="32" height="8" rx="2" fill="#0d9488" stroke="#115e59" strokeWidth="1" />
          ))}
          {/* New bottom */}
          <rect x="30" y="66" width="258" height="10" fill="#334155" stroke="#0f172a" strokeWidth="1" />
          <text x="160" y="54" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">Fondo nuevo de acero</text>
          <text x="165" y="156" textAnchor="middle" fontSize="9.5" fill="#475569">Corriente externa retorna al rectificador</text>
          <text x="165" y="169" textAnchor="middle" fontSize="9" fontWeight="600" fill="#b45309">sin proteger el fondo nuevo si no hay ánodos intermedios</text>
          <path d="M 90 144 L 115 114 M 220 144 L 245 114" stroke="#64748b" strokeWidth="1.4" strokeDasharray="4 3" />
        </svg>
      </DiagramFrame>
    </div>
  );
}

/** Fig. 6 — Esquema de medición de potencial CSE (API 651 Secc. 8) */
export function PotentialSurveySvg() {
  const angleDegs = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <DiagramFrame
      title="Medición de potencial con electrodo Cu/CuSO₄ (CSE)"
      figureRef="API 651 · Fig. 6"
      note="Voltímetro de alta impedancia conectado entre la pared del tanque (−) y el electrodo CSE (+) ubicado lo más cerca posible del borde del fondo en múltiples puntos perimetrales."
    >
      <svg viewBox="0 0 560 190" className="w-full h-auto" role="img" aria-label="Medición de potencial CSE alrededor del tanque">
        {/* Left: side elevation */}
        <rect x="16" y="118" width="275" height="60" fill="#f1f5f9" />
        <line x1="16" y1="118" x2="291" y2="118" stroke="#64748b" strokeWidth="1.5" />
        <rect x="28" y="42" width="128" height="76" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.8" />
        <text x="92" y="84" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">TANQUE</text>

        {/* Voltmeter */}
        <rect x="180" y="22" width="76" height="44" rx="6" fill="#0f172a" stroke="#0284c7" strokeWidth="1.6" />
        <text x="218" y="39" textAnchor="middle" fontSize="9" fontWeight="700" fill="#38bdf8">mV DC</text>
        <text x="218" y="54" textAnchor="middle" fontSize="10" fontWeight="700" fill="#f8fafc">−920 mV</text>

        {/* Negative lead */}
        <path d="M 180 44 L 166 44 L 166 96 L 156 96" fill="none" stroke="#1e293b" strokeWidth="1.8" />
        <text x="171" y="38" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1e293b">−</text>

        {/* Positive lead to CSE */}
        <path d="M 256 44 L 270 44 L 270 96 L 204 96 L 204 114" fill="none" stroke="#dc2626" strokeWidth="1.8" />
        <text x="263" y="38" textAnchor="middle" fontSize="10" fontWeight="700" fill="#dc2626">+</text>

        {/* CSE Electrode */}
        <rect x="197" y="106" width="14" height="34" rx="2" fill="#0284c7" stroke="#0c4a6e" strokeWidth="1.2" />
        <text x="234" y="138" fontSize="9.5" fontWeight="700" fill="#0c4a6e">Electrodo CSE</text>
        <text x="234" y="150" fontSize="8.5" fill="#475569">(Cu/CuSO₄)</text>
        <text x="180" y="168" textAnchor="middle" fontSize="8.5" fill="#475569">Lo más cerca posible del tanque</text>

        {/* Right: top plan view */}
        <circle cx="430" cy="96" r="56" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
        <line x1="418" y1="96" x2="442" y2="96" stroke="#64748b" strokeWidth="1" />
        <line x1="430" y1="84" x2="430" y2="108" stroke="#64748b" strokeWidth="1" />
        <text x="430" y="76" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">Planta</text>
        <text x="430" y="120" textAnchor="middle" fontSize="8.5" fill="#475569">8 puntos</text>
        {angleDegs.map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const x = 430 + Math.cos(rad) * 66;
          const y = 96 + Math.sin(rad) * 66;
          return (
            <g key={deg}>
              <circle cx={x} cy={y} r="5.5" fill="#0284c7" stroke="#ffffff" strokeWidth="1.4" />
              <text
                x={430 + Math.cos(rad) * 81}
                y={99 + Math.sin(rad) * 81}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="600"
                fill="#334155"
              >
                P{deg / 45 + 1}
              </text>
            </g>
          );
        })}
      </svg>
    </DiagramFrame>
  );
}

/** Fig. 8 — Lecho poco profundo vs. Lecho profundo ICCP (API 651 Secc. 9) */
export function ShallowAndDeepGroundbedSvg() {
  return (
    <DiagramFrame
      title="Configuraciones ICCP: Lecho poco profundo y lecho profundo"
      figureRef="API 651 · Fig. 8"
      note="Lecho poco profundo: ánodos distribuidos alrededor del tanque. Lecho profundo: columna vertical de coque (coke breeze) con sellos ambientales."
    >
      <svg viewBox="0 0 560 190" className="w-full h-auto" role="img" aria-label="Lechos de ánodos poco profundo y profundo">
        {/* Left: Shallow groundbed */}
        <rect x="14" y="96" width="246" height="82" fill="#f1f5f9" />
        <line x1="14" y1="96" x2="260" y2="96" stroke="#64748b" strokeWidth="1.5" />
        <rect x="112" y="34" width="128" height="62" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.6" />
        <text x="176" y="70" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">TANQUE</text>
        <rect x="26" y="44" width="32" height="34" rx="3" fill="#0f172a" />
        <text x="42" y="64" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#f8fafc">Rect.</text>
        <rect x="70" y="72" width="22" height="18" rx="2" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
        <text x="81" y="84" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#0f172a">JB</text>
        <path d="M 58 61 L 70 81 M 81 90 L 81 112 L 228 112" fill="none" stroke="#b45309" strokeWidth="1.6" />
        <path d="M 58 55 L 112 55" fill="none" stroke="#1e293b" strokeWidth="1.5" />
        {[120, 174, 228].map((x) => (
          <rect key={x} x={x - 5} y="118" width="10" height="44" rx="2" fill="#0284c7" stroke="#0c4a6e" strokeWidth="1" />
        ))}
        <text x="137" y="174" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#334155">Lecho poco profundo (perimetral)</text>

        {/* Divider */}
        <line x1="280" y1="16" x2="280" y2="178" stroke="#cbd5e1" strokeDasharray="4 4" />

        {/* Right: Deep groundbed */}
        <rect x="300" y="78" width="246" height="100" fill="#f1f5f9" />
        <line x1="300" y1="78" x2="546" y2="78" stroke="#64748b" strokeWidth="1.5" />
        <rect x="410" y="28" width="122" height="50" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.6" />
        <text x="471" y="57" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">TANQUE</text>
        <rect x="364" y="34" width="32" height="30" rx="3" fill="#0f172a" />
        <text x="380" y="52" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#f8fafc">Rect.</text>
        {/* Deep borehole */}
        <rect x="322" y="78" width="18" height="88" fill="#334155" stroke="#0f172a" strokeWidth="1" />
        {[114, 132, 150].map((y) => (
          <rect key={y} x="327" y={y} width="8" height="12" rx="1" fill="#f59e0b" />
        ))}
        {/* Seal */}
        <rect x="319" y="86" width="24" height="6" fill="#dc2626" />
        <path d="M 364 49 L 331 49 L 331 114" fill="none" stroke="#b45309" strokeWidth="1.6" />
        <path d="M 396 49 L 410 49" fill="none" stroke="#1e293b" strokeWidth="1.5" />
        <text x="348" y="92" fontSize="8" fontWeight="600" fill="#b91c1c">Sello ambiental</text>
        <text x="348" y="136" fontSize="8" fontWeight="600" fill="#334155">Ánodos en</text>
        <text x="348" y="147" fontSize="8" fontWeight="600" fill="#334155">columna de coque</text>
        <text x="424" y="174" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#334155">Lecho profundo (coke breeze)</text>
      </svg>
    </DiagramFrame>
  );
}

/** Interactive Lightning Protection Cone SVG (Método Ángulo de Protección) */
export function LightningConeSvg({
  heightM,
  angleDeg,
  radiusM,
}: {
  heightM: number;
  angleDeg: number | null;
  radiusM: number | null;
}) {
  const apexX = 180;
  const groundY = 175;
  const maxConeH = 128;
  const coneH = Math.max(55, Math.min(maxConeH, (heightM / 60) * maxConeH + 22));
  const apexY = groundY - coneH;
  const effectiveAngle = angleDeg ?? 25;
  const halfBasePx = Math.min(150, Math.max(24, coneH * Math.tan((effectiveAngle * Math.PI) / 180)));

  return (
    <DiagramFrame
      title="Cono de protección — Punta Franklin (en vivo)"
      figureRef={angleDeg !== null ? `α = ${angleDeg}°` : 'Fuera de tabla'}
    >
      <svg viewBox="0 0 360 205" className="w-full h-auto" role="img" aria-label="Cono de ángulo de protección Franklin">
        {/* Ground */}
        <line x1="16" y1={groundY} x2="344" y2={groundY} stroke="#475569" strokeWidth="1.5" />

        {angleDeg !== null ? (
          <>
            {/* Protected cone */}
            <polygon
              points={`${apexX},${apexY} ${apexX - halfBasePx},${groundY} ${apexX + halfBasePx},${groundY}`}
              fill="#0ea5e9"
              fillOpacity="0.16"
              stroke="#0284c7"
              strokeWidth="1.8"
            />
            <ellipse
              cx={apexX}
              cy={groundY}
              rx={halfBasePx}
              ry="10"
              fill="#0ea5e9"
              fillOpacity="0.12"
              stroke="#0284c7"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
            {/* Mast */}
            <line x1={apexX} y1={apexY} x2={apexX} y2={groundY} stroke="#0f172a" strokeWidth="3" />
            <polygon points={`${apexX - 5},${apexY + 9} ${apexX},${apexY - 4} ${apexX + 5},${apexY + 9}`} fill="#f59e0b" />
            {/* Angle arc */}
            <path
              d={`M ${apexX} ${apexY + 34} A 34 34 0 0 0 ${apexX + Math.sin((effectiveAngle * Math.PI) / 180) * 34} ${apexY + Math.cos((effectiveAngle * Math.PI) / 180) * 34}`}
              fill="none"
              stroke="#b45309"
              strokeWidth="1.8"
            />
            <text x={apexX + 18} y={apexY + 46} fontSize="11" fontWeight="700" fill="#b45309">
              α = {angleDeg}°
            </text>
            {/* Height label */}
            <text x={apexX - 10} y={apexY + coneH / 2} textAnchor="end" fontSize="11" fontWeight="700" fill="#0f172a">
              h = {heightM.toFixed(1)} m
            </text>
            {/* Radius dimension */}
            <line x1={apexX} y1={groundY + 18} x2={apexX + halfBasePx} y2={groundY + 18} stroke="#0284c7" strokeWidth="1.6" />
            <text x={apexX + halfBasePx / 2} y={groundY + 29} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0369a1">
              r = {radiusM !== null ? `${radiusM.toFixed(2)} m` : '—'}
            </text>
          </>
        ) : (
          <text x="180" y="105" textAnchor="middle" fontSize="12" fontWeight="600" fill="#b91c1c">
            Método no aplicable para h = {heightM} m en este nivel (*) — usar Esfera Rodante
          </text>
        )}
      </svg>
    </DiagramFrame>
  );
}

/** Interactive Rolling Sphere SVG */
export function RollingSphereSvg({ sphereRadiusM }: { sphereRadiusM: number }) {
  const rPx = Math.max(28, Math.min(54, 24 + sphereRadiusM * 0.48));
  return (
    <DiagramFrame
      title="Método de la esfera rodante (en vivo)"
      figureRef={`R = ${sphereRadiusM} m`}
      note="Zonas tocadas por la esfera de radio R son susceptibles de impacto; las zonas bajo la envolvente quedan protegidas."
    >
      <svg viewBox="0 0 360 175" className="w-full h-auto" role="img" aria-label="Método de la esfera rodante">
        {/* Ground */}
        <line x1="16" y1="146" x2="344" y2="146" stroke="#334155" strokeWidth="1.6" />
        {/* Tall tank */}
        <rect x="64" y="54" width="54" height="92" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
        <text x="91" y="104" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">TK Alto</text>
        {/* Low structure */}
        <rect x="190" y="96" width="84" height="50" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
        <text x="232" y="124" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">TK Bajo</text>
        {/* Protected shaded shadow */}
        <path
          d={`M 118 82 Q 154 114 190 96 L 190 146 L 118 146 Z`}
          fill="#0ea5e9"
          fillOpacity="0.22"
        />
        {/* Left sphere */}
        <circle cx={64 - rPx * 0.85} cy={146 - rPx} r={rPx} fill="none" stroke="#f59e0b" strokeWidth="1.8" strokeDasharray="5 3" />
        {/* Middle sphere resting */}
        <circle cx="154" cy={96 - rPx * 0.56} r={rPx} fill="#fef3c7" fillOpacity="0.35" stroke="#d97706" strokeWidth="2" />
        <line x1="154" y1={96 - rPx * 0.56} x2={154 + rPx * 0.72} y2={96 - rPx * 1.15} stroke="#b45309" strokeWidth="1.6" />
        <text x="154" y={96 - rPx * 0.52} textAnchor="middle" fontSize="10" fontWeight="700" fill="#92400e">
          R={sphereRadiusM}m
        </text>
        {/* Right sphere */}
        <circle cx={274 + rPx * 0.82} cy={146 - rPx} r={rPx} fill="none" stroke="#f59e0b" strokeWidth="1.8" strokeDasharray="5 3" />
        {/* Exposed highlights */}
        <line x1="64" y1="54" x2="118" y2="54" stroke="#dc2626" strokeWidth="3" />
        <text x="180" y="165" textAnchor="middle" fontSize="9.5" fill="#475569">
          Línea roja: expuesta a impacto · Área azul: zona protegida
        </text>
      </svg>
    </DiagramFrame>
  );
}

/** Interactive ESE (Cebado) Protection Volume SVG */
export function EseProtectionSvg({
  distanceDM,
  deltaLM,
  totalRM,
}: {
  distanceDM: number;
  deltaLM: number;
  totalRM: number;
}) {
  const halfW = Math.max(66, Math.min(148, 52 + (totalRM / 120) * 96));
  return (
    <DiagramFrame
      title="Volumen de protección — Dispositivo de cebado (ESE)"
      figureRef={`R = D + ΔL = ${totalRM.toFixed(1)} m`}
      note={`D = ${distanceDM} m · ΔL = ${deltaLM.toFixed(1)} m (tope normativo ΔL máx = 60 m).`}
    >
      <svg viewBox="0 0 360 178" className="w-full h-auto" role="img" aria-label="Volumen de protección pararrayos ESE">
        <line x1="16" y1="152" x2="344" y2="152" stroke="#334155" strokeWidth="1.5" />
        {/* Outer ESE dome */}
        <path
          d={`M ${180 - halfW * 0.85} 152 Q ${180 - halfW} 82 180 34 Q ${180 + halfW} 82 ${180 + halfW * 0.85} 152 Z`}
          fill="#6366f1"
          fillOpacity="0.14"
          stroke="#4f46e5"
          strokeWidth="1.8"
        />
        {/* 5 m top line */}
        <line x1={180 - halfW * 0.72} y1="48" x2={180 + halfW * 0.72} y2="48" stroke="#4f46e5" strokeWidth="1" strokeDasharray="3 3" />
        <text x={180 + halfW * 0.73} y="44" fontSize="8.5" fontWeight="600" fill="#4338ca">5 m</text>
        {/* Tower/Mast */}
        <rect x="171" y="54" width="18" height="98" fill="#cbd5e1" stroke="#334155" strokeWidth="1.4" />
        <polygon points="175,54 180,32 185,54" fill="#f59e0b" />
        {/* D+ΔL callout */}
        <line x1="180" y1="54" x2={180 - halfW * 0.76} y2="112" stroke="#4338ca" strokeWidth="1.6" />
        <text x={180 - halfW * 0.42} y="92" textAnchor="middle" fontSize="10" fontWeight="700" fill="#312e81">
          D + ΔL
        </text>
        <text x={180} y="168" textAnchor="middle" fontSize="10" fontWeight="700" fill="#312e81">
          Radio máximo R = {totalRM.toFixed(1)} m (D={distanceDM} m + ΔL={deltaLM.toFixed(1)} m)
        </text>
      </svg>
    </DiagramFrame>
  );
}
