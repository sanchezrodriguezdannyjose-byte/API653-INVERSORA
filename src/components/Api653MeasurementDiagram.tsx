import { useEffect, useId, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import { UnitSystem } from '../utils/api653CalculatorEngine';
import { TouchInteractiveViewer } from './TouchInteractiveViewer';

export type MeasurementDiagramCase =
  | 'general-geometry'
  | 'wind-stiffener'
  | 'seismic-anchors'
  | 'hot-tapping'
  | 'shell-courses'
  | 'scattered-pitting'
  | 'bottom-mrt'
  | 'critical-zone'
  | 'annular-roof'
  | 'settlement-out-of-plane'
  | 'settlement-edge'
  | 'settlement-internal'
  | 'plumbness'
  | 'repairs-welds';

interface Api653MeasurementDiagramProps {
  variant: MeasurementDiagramCase;
  unitSystem: UnitSystem;
  tankTag?: string;
  diameter?: number;
  liquidHeight?: number;
  totalHeight?: number;
  courseCount?: number;
  metalTemp?: number;
  compact?: boolean;
  onPrevVariant?: () => void;
  onNextVariant?: () => void;
  galleryCounter?: string;
}

export type DiagramCategory = 'general' | 'envolvente' | 'fondo' | 'asentamientos' | 'soldaduras';

export interface MeasurementDiagramCatalogEntry {
  variant: MeasurementDiagramCase;
  shortTitle: string;
  sectionRef: string;
  category: DiagramCategory;
}

export const ALL_MEASUREMENT_DIAGRAM_CATALOG: MeasurementDiagramCatalogEntry[] = [
  { variant: 'general-geometry', shortTitle: 'Geometría, Temperatura y UT', sectionRef: 'API 653 Sec. 4.3', category: 'general' },
  { variant: 'wind-stiffener', shortTitle: 'Viento y Anillo Rigidizador', sectionRef: 'API 653 Sec. 4.3.5 / API 650 5.9', category: 'envolvente' },
  { variant: 'seismic-anchors', shortTitle: 'Anclajes Sísmicos y Base', sectionRef: 'API 650 Anexo E', category: 'general' },
  { variant: 'hot-tapping', shortTitle: 'Corte en Caliente (Hot Tapping)', sectionRef: 'API 653 Sec. 9.14 / API 2201', category: 'soldaduras' },
  { variant: 'shell-courses', shortTitle: 'Anillos #1–#N, Bandas L, t1 y t2', sectionRef: 'API 653 Sec. 4.3.2 / 4.3.3', category: 'envolvente' },
  { variant: 'scattered-pitting', shortTitle: 'Picaduras Dispersas en Pared', sectionRef: 'API 653 Sec. 4.3.2.2', category: 'envolvente' },
  { variant: 'bottom-mrt', shortTitle: 'Espesor Remanente Fondo (MRT)', sectionRef: 'API 653 Sec. 4.4.5', category: 'fondo' },
  { variant: 'critical-zone', shortTitle: 'Zona Crítica 3 in (75 mm)', sectionRef: 'API 653 Sec. 3 / 9.10.1.2', category: 'fondo' },
  { variant: 'annular-roof', shortTitle: 'Placa Anular, Chime y Techo', sectionRef: 'API 653 Sec. 4.2.1.2 / 4.4.6', category: 'fondo' },
  { variant: 'settlement-out-of-plane', shortTitle: 'Asentamiento Fuera de Plano', sectionRef: 'API 653 Anexo B.2.2', category: 'asentamientos' },
  { variant: 'settlement-edge', shortTitle: 'Asentamiento de Borde (Bew)', sectionRef: 'API 653 Anexo B.2.3', category: 'asentamientos' },
  { variant: 'settlement-internal', shortTitle: 'Asentamientos Internos (BB)', sectionRef: 'API 653 Anexo B.2.4', category: 'asentamientos' },
  { variant: 'plumbness', shortTitle: 'Verticalidad / Plomada', sectionRef: 'API 653 Sec. 10.5.2', category: 'asentamientos' },
  { variant: 'repairs-welds', shortTitle: 'Soldaduras Fig. 9-1 y Parches', sectionRef: 'API 653 Sec. 9.3 / 9.10', category: 'soldaduras' },
];

export interface DiagramMeta {
  title: string;
  subtitle: string;
  targetZone: string;
  points: string;
  viewBox: string;
}

function padDiagramViewBox(raw: string, padLeft = 34, padRight = 34, padTop = 14, padBottom = 16): string {
  const parts = raw.trim().split(/\s+/).map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return raw;
  const [x, y, w, h] = parts;
  return `${x - padLeft} ${y - padTop} ${w + padLeft + padRight} ${h + padTop + padBottom}`;
}

export function getMeasurementDiagramMeta(
  variant: MeasurementDiagramCase,
  unitSystem: UnitSystem
): DiagramMeta {
  const raw = getDiagramMetaRaw(variant, unitSystem);
  const extraLeft = variant === 'hot-tapping' || variant === 'shell-courses' ? 38 : 20;
  const extraRight =
    variant === 'general-geometry' ||
    variant === 'shell-courses' ||
    variant === 'settlement-edge' ||
    variant === 'settlement-out-of-plane'
      ? 36
      : 22;
  return {
    ...raw,
    viewBox: padDiagramViewBox(raw.viewBox, extraLeft, extraRight, 12, 16),
  };
}

function getDiagramMetaRaw(
  variant: MeasurementDiagramCase,
  unitSystem: UnitSystem
): DiagramMeta {
  const isUs = unitSystem === 'US';
  switch (variant) {
    case 'general-geometry':
      return {
        title: 'Ubicacion de Mediciones: Geometria, Temperatura Metal y UT Base',
        subtitle:
          'D entre caras internas de envolvente, H hasta nivel maximo de liquido, H_tot de fondo a angulo superior, T_metal y lecturas UT en pared.',
        targetZone: 'Cuerpo cilindrico completo y nivel de producto',
        points: `D (${isUs ? 'ft' : 'm'}), H, H_tot, T_metal (${isUs ? 'deg F' : 'deg C'}) y espesor UT`,
        viewBox: '0 0 560 220',
      };
    case 'wind-stiffener':
      return {
        title: 'Ubicacion de Mediciones: Pandeo por Viento y Anillo Rigidizador',
        subtitle:
          'Altura libre sin rigidizar H_sin_rig, espesor en anillos superiores t_sup y perfil del rigidizador superior/intermedio Z_real.',
        targetZone: 'Tercio superior de envolvente y anillo rigidizador',
        points: 'H_sin_rig, t_sup (UT), ancho y espesor de ala del rigidizador (Z_real)',
        viewBox: '0 0 560 210',
      };
    case 'seismic-anchors':
      return {
        title: 'Ubicacion de Mediciones: Anclajes Sismicos y Union Base-Cimentacion',
        subtitle:
          'Inspeccion visual y MT/PT en sillas de anclaje, pernos, tuercas y arandelas; verificacion de levantamiento en anillo de cimentacion.',
        targetZone: 'Base exterior del Anillo 1, sillas y anillo de concreto',
        points: 'Pernos de anclaje, soldadura de silla a pared, nivel topografico perimetral',
        viewBox: '0 0 560 210',
      };
    case 'hot-tapping':
      return {
        title: 'Ubicacion de Mediciones: Zona de Corte en Caliente (Hot Tapping - Secc. 9.14)',
        subtitle:
          'Barrido UT 100% sin laminaciones en zona de boquilla y refuerzo, espesor >= 0.1875 in (4.8 mm) y liquido >= 3.0 ft (0.9 m) sobre la parte mas alta de la soldadura.',
        targetZone: 'Pared lateral sumergida bajo liquido (prohibido en techo o espacio vapor)',
        points: `Espesor UT >= ${isUs ? '0.1875 in' : '4.8 mm'}, cero laminaciones, nivel >= ${isUs ? '3.0 ft' : '0.9 m'}, Tabla 9-2 y WPS bajo H2`,
        viewBox: '0 0 560 215',
      };
    case 'shell-courses':
      return {
        title: 'Ubicacion de Mediciones: Anillos #1 a #N, Bandas L, t1 y t2 (Secc. 4.3)',
        subtitle:
          'Lecturas de abajo (#1) hacia arriba. t1 es el menor promedio en longitud vertical L; t2 es el minimo puntual; para E=1.0 medir >= max(1 in, 2t) de soldadura.',
        targetZone: 'Cada anillo de envolvente de fondo hacia techo (metodo 1-pie D <= 200 ft / 61 m)',
        points: 'Altura H_anillo bajo liquido, banda vertical L, t1 promedio, t2 puntual',
        viewBox: '0 0 560 230',
      };
    case 'scattered-pitting':
      return {
        title: 'Ubicacion de Mediciones: Picaduras Dispersas en Envolvente (Secc. 4.3.2.2)',
        subtitle:
          'Medir espesor remanente t_rem >= 0.50 x t_min bajo cada picadura, suma de dimensiones verticales <= 2 in (50 mm) en linea de 8 in (200 mm) y separacion entre picaduras.',
        targetZone: 'Cara interna/externa de lamina corroída con picaduras aisladas',
        points: `t_rem (pit gauge/UT), suma vertical en ${isUs ? '8 in' : '200 mm'}, separacion vs 2 x t1`,
        viewBox: '0 0 560 205',
      };
    case 'bottom-mrt':
      return {
        title: 'Ubicacion de Mediciones: Espesor Remanente del Fondo MRT (Secc. 4.4.5)',
        subtitle:
          'MRT = min(RT_bc, RT_ip) - Or x (StPr + UPr). Evaluacion lado producto (RT_ip) y lado suelo por MFL + comprobacion UT A/B-Scan (RT_bc) sobre cama o barrera RPB.',
        targetZone: 'Laminas del piso interior del tanque (requiere ingreso seguro a espacio confinado)',
        points: 'RT_ip (pit gauge/UT), RT_bc (MFL + UT A/B-Scan) y verificacion de RPB / API RP 652',
        viewBox: '0 0 560 205',
      };
    case 'critical-zone':
      return {
        title: 'Ubicacion de Mediciones: Franja Critica del Fondo (3 in / 75 mm - Secc. 9.10.1.2)',
        subtitle:
          'Medicion estricta en los primeros 3 in (75 mm) radiales desde la cara interna de la envolvente y sobre el filete interior/exterior cuerpo-fondo.',
        targetZone: 'Esquina interior union envolvente-fondo (franja 3 in / 75 mm)',
        points: 'Filetes cuerpo-fondo (MT/PT/caja vacio) y primeros 75 mm de placa de fondo/anular',
        viewBox: '0 0 560 205',
      };
    case 'annular-roof':
      return {
        title: 'Ubicacion de Mediciones: Placa Anular (4.4.6), Chime y Techo (4.2.1.2)',
        subtitle:
          'En base: espesor UT de placa anular bajo Anillo 1 (Tabla 4-5 / API 650 5-1) y proyeccion Chime >= 0.375 in (10 mm). En techo: promedio en 100 in2 (650 cm2) >= 0.09 in (2.3 mm).',
        targetZone: 'Anillo perimetral del fondo (chime/anular) y cubiertas/estructura del techo',
        points: 't_anular (UT/PAUT), Chime (Vernier), t_techo (UT linea retardo / MFL) y cerchas',
        viewBox: '0 0 560 215',
      };
    case 'settlement-out-of-plane':
      return {
        title: 'Medicion 4.1: Malla Perimetral Fuera del Plano (Anexo B.2.2)',
        subtitle:
          'N puntos pares (>= 8) alrededor del perimetro a arco L <= 32 ft (10 m); medir elevaciones en borde para ajuste coseno (R2 >= 0.90) y deflexion vertical S_med.',
        targetZone: 'Perimetro completo en la base / chime (N estaciones)',
        points: 'Estaciones topograficas P1..PN a paso L, R2 coseno y deflexion maxima S_med',
        viewBox: '0 0 520 190',
      };
    case 'settlement-edge':
      return {
        title: 'Medicion 4.2: Asentamiento de Borde Bew y R_borde (Anexo B.2.3)',
        subtitle:
          'Medir caida radial Bew_med desde la pared hacia el interior en distancia R_borde e identificar orientacion de costuras (paralelas o perpendiculares a envolvente).',
        targetZone: 'Zona perimetral de transicion pared-piso (distancia R_borde)',
        points: 'Nivelacion radial desde esquina interior a R_borde y eje de soldaduras (Fig. B-10/B-11)',
        viewBox: '0 0 520 190',
      };
    case 'settlement-internal':
      return {
        title: 'Medicion 4.3: Asentamientos Internos del Fondo BB y R_int (Anexo B.2.4)',
        subtitle:
          'Medir profundidad maxima de abombamiento o depresion local BB_med respecto al plano del fondo y el radio circular R_int de la deformacion.',
        targetZone: 'Placas interiores del fondo alejadas de la pared (tanque vacio)',
        points: 'Perfil topografico/LiDAR 3D interior: flecha BB_med y radio R_int',
        viewBox: '0 0 520 190',
      };
    case 'plumbness':
      return {
        title: 'Medicion 4.4: Verticalidad / Plomada de Envolvente (Secc. 10.5)',
        subtitle:
          'Medir desviacion horizontal maxima entre la base (Anillo 1) y el tope superior sobre toda la altura H_tot; limite <= min(5.0 in [125 mm], H_tot_pulg[mm] / 100).',
        targetZone: 'Generatrices verticales exteriores de envolvente de base a tope',
        points: 'Desplome horizontal base-tope en multiples acimuts (teodolito / estacion total)',
        viewBox: '0 0 520 190',
      };
    case 'repairs-welds':
      return {
        title: 'Ubicacion de Mediciones: Soldaduras Figura 9-1 y Parches (Secc. 9)',
        subtitle:
          'Parche traslapado en pared permitido solo si t <= 0.50 in (12.7 mm); verificar distancias Fig. 9-1 a costuras y fondo, radios R >= 2 in (50 mm) y caja de vacio en fondo.',
        targetZone: 'Zonas de reparacion en envolvente (9.3) y laminas de fondo (9.10)',
        points: 'Espaciamiento vertical/horizontal, distancia a union fondo, R esquina y traslape',
        viewBox: '0 0 560 220',
      };
  }
}

function renderSchematicSvg(
  uid: string,
  variant: MeasurementDiagramCase,
  unitSystem: UnitSystem,
  tankTag: string,
  diameter?: number,
  liquidHeight?: number,
  totalHeight?: number,
  courseCount?: number,
  metalTemp?: number
) {
  const isUs = unitSystem === 'US';
  const lenL = isUs ? 'ft' : 'm';
  const lenS = isUs ? 'in' : 'mm';
  const tempU = isUs ? 'deg F' : 'deg C';
  const mSky = `${uid}-sky`;
  const mSkyR = `${uid}-skyr`;
  const mRed = `${uid}-red`;
  const mRedR = `${uid}-redr`;
  const mAmb = `${uid}-amb`;

  switch (variant) {
    case 'general-geometry':
      return (
        <>
          <defs>
            <marker id={mSky} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#0369a1" />
            </marker>
            <marker id={mSkyR} markerWidth="7" markerHeight="7" refX="1" refY="3.5" orient="auto">
              <path d="M7,0 L0,3.5 L7,7 Z" fill="#0369a1" />
            </marker>
            <marker id={mRed} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#dc2626" />
            </marker>
            <marker id={mRedR} markerWidth="7" markerHeight="7" refX="1" refY="3.5" orient="auto">
              <path d="M7,0 L0,3.5 L7,7 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Foundation */}
          <rect x="85" y="182" width="270" height="14" rx="2" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
          {/* Tank liquid */}
          <rect x="105" y="76" width="230" height="106" fill="#bae6fd" fillOpacity="0.65" />
          <line x1="105" y1="76" x2="335" y2="76" stroke="#0284c7" strokeWidth="2" strokeDasharray="5 3" />
          {/* Tank shell + cone roof */}
          <polygon points="105,52 220,30 335,52" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
          <rect x="105" y="52" width="230" height="130" fill="none" stroke="#0f172a" strokeWidth="2.5" />
          {/* Course seams */}
          <line x1="105" y1="95" x2="335" y2="95" stroke="#64748b" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="105" y1="138" x2="335" y2="138" stroke="#64748b" strokeWidth="1" strokeDasharray="3 3" />

          {/* Dimension D */}
          <line x1="105" y1="204" x2="335" y2="204" stroke="#0369a1" strokeWidth="1.5" markerStart={`url(#${mSkyR})`} markerEnd={`url(#${mSky})`} />
          <text x="220" y="216" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            D = {diameter !== undefined ? `${diameter.toFixed(1)} ${lenL}` : lenL}
          </text>

          {/* Dimension H (liquid) */}
          <line x1="80" y1="76" x2="80" y2="182" stroke="#0369a1" strokeWidth="1.5" markerStart={`url(#${mSkyR})`} markerEnd={`url(#${mSky})`} />
          <text x="74" y="132" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            H={liquidHeight !== undefined ? liquidHeight.toFixed(1) : ''} {lenL}
          </text>

          {/* Dimension H_tot */}
          <line x1="358" y1="52" x2="358" y2="182" stroke="#dc2626" strokeWidth="1.5" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="366" y="118" fontSize="10.5" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            H_tot={totalHeight !== undefined ? totalHeight.toFixed(1) : ''} {lenL}
          </text>

          {/* UT + T_metal probe point */}
          <circle cx="335" cy="148" r="7" fill="#dc2626" fillOpacity="0.2" stroke="#dc2626" strokeWidth="2" />
          <line x1="342" y1="148" x2="395" y2="148" stroke="#dc2626" strokeWidth="1.5" />
          <rect x="395" y="130" width="152" height="50" rx="5" fill="#fff1f2" stroke="#fda4af" strokeWidth="1.2" />
          <text x="403" y="146" fontSize="10" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            Sensor UT + Termometro
          </text>
          <text x="403" y="160" fontSize="9.5" fill="#334155" fontFamily="monospace">
            T_metal = {metalTemp !== undefined ? `${metalTemp.toFixed(0)} ${tempU}` : tempU}
          </text>
          <text x="403" y="172" fontSize="9" fill="#475569" fontFamily="sans-serif">
            MTR / XRF en lamina acero
          </text>

          {/* Tank tag */}
          <text x="220" y="128" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0f172a" fontFamily="monospace">
            {tankTag || 'TK-101'}
          </text>
          <text x="220" y="143" textAnchor="middle" fontSize="9.5" fill="#0369a1" fontFamily="sans-serif">
            Nivel Max. Liquido (G)
          </text>
        </>
      );

    case 'wind-stiffener':
      return (
        <>
          <defs>
            <marker id={mSky} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#0369a1" />
            </marker>
            <marker id={mRed} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#dc2626" />
            </marker>
            <marker id={mRedR} markerWidth="7" markerHeight="7" refX="1" refY="3.5" orient="auto">
              <path d="M7,0 L0,3.5 L7,7 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Ground */}
          <rect x="130" y="180" width="210" height="12" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
          {/* Shell */}
          <polygon points="150,48 235,28 320,48" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
          <rect x="150" y="48" width="170" height="132" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.5" />
          {/* Top courses highlight */}
          <rect x="150" y="48" width="170" height="44" fill="#fef3c7" fillOpacity="0.55" />
          <line x1="150" y1="92" x2="320" y2="92" stroke="#64748b" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="150" y1="136" x2="320" y2="136" stroke="#64748b" strokeWidth="1" strokeDasharray="3 3" />

          {/* Wind arrows V */}
          <line x1="30" y1="70" x2="140" y2="70" stroke="#0369a1" strokeWidth="2.2" markerEnd={`url(#${mSky})`} />
          <line x1="40" y1="108" x2="140" y2="108" stroke="#0369a1" strokeWidth="2.2" markerEnd={`url(#${mSky})`} />
          <line x1="50" y1="146" x2="140" y2="146" stroke="#0369a1" strokeWidth="2.2" markerEnd={`url(#${mSky})`} />
          <text x="26" y="56" fontSize="11" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            Viento V
          </text>

          {/* Top & Intermediate Stiffener rings */}
          <rect x="320" y="46" width="14" height="7" fill="#dc2626" />
          <rect x="320" y="90" width="16" height="8" fill="#ea580c" />

          {/* H_sin_rig */}
          <line x1="355" y1="48" x2="355" y2="180" stroke="#dc2626" strokeWidth="1.5" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="364" y="138" fontSize="10.5" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            H_sin_rig
          </text>
          <text x="364" y="152" fontSize="9.5" fill="#475569" fontFamily="sans-serif">
            (Cinta metrica)
          </text>

          {/* Callouts right */}
          <line x1="336" y1="50" x2="390" y2="34" stroke="#dc2626" strokeWidth="1.3" />
          <rect x="390" y="18" width="160" height="36" rx="4" fill="#fff1f2" stroke="#fda4af" />
          <text x="398" y="34" fontSize="9.2" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            Angulo / Rigidizador Sup.
          </text>
          <text x="398" y="47" fontSize="8.3" fill="#334155" fontFamily="monospace">
            Medir ala y espesor (Z_real)
          </text>

          <line x1="336" y1="94" x2="390" y2="84" stroke="#ea580c" strokeWidth="1.3" />
          <rect x="390" y="64" width="160" height="44" rx="4" fill="#fff7ed" stroke="#fdba74" />
          <text x="398" y="80" fontSize="9.2" fontWeight="700" fill="#9a3412" fontFamily="sans-serif">
            Rigidizador / Anillo Sup.
          </text>
          <text x="398" y="93" fontSize="8.5" fill="#334155" fontFamily="sans-serif">
            UT en anillo superior (t_sup)
          </text>
          <text x="398" y="103" fontSize="8.3" fill="#475569" fontFamily="sans-serif">
            y galga en soldadura rigidizador
          </text>

          <text x="235" y="75" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#92400e" fontFamily="monospace">
            Zona t_sup (Anillo Superior)
          </text>
        </>
      );

    case 'seismic-anchors':
      return (
        <>
          <defs>
            <marker id={mRed} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Concrete Ringwall */}
          <rect x="45" y="145" width="320" height="44" rx="3" fill="#cbd5e1" stroke="#475569" strokeWidth="1.8" />
          <text x="205" y="172" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155" fontFamily="sans-serif">
            Anillo de Cimentacion de Concreto
          </text>
          {/* Bottom plate */}
          <rect x="65" y="137" width="120" height="8" fill="#64748b" stroke="#0f172a" strokeWidth="1.3" />
          {/* Shell wall lower part */}
          <rect x="160" y="25" width="18" height="120" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
          <text x="148" y="55" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            Pared Anillo #1
          </text>
          <text x="148" y="69" textAnchor="end" fontSize="9" fill="#475569" fontFamily="sans-serif">
            (Interior tanque a la izq.)
          </text>

          {/* Anchor Chair */}
          <polygon points="178,76 232,76 232,145 178,145" fill="#fde68a" fillOpacity="0.8" stroke="#b45309" strokeWidth="2" />
          <rect x="178" y="76" width="54" height="9" fill="#f59e0b" stroke="#92400e" strokeWidth="1.3" />
          {/* Anchor Bolt */}
          <rect x="201" y="58" width="10" height="114" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.2" />
          <rect x="196" y="64" width="20" height="8" rx="1" fill="#334155" />
          <rect x="195" y="72" width="22" height="4" fill="#0f172a" />

          {/* Uplift seismic arrow */}
          <line x1="126" y1="120" x2="126" y2="75" stroke="#dc2626" strokeWidth="2.4" markerEnd={`url(#${mRed})`} />
          <text x="118" y="100" textAnchor="end" fontSize="10" fontWeight="700" fill="#dc2626" fontFamily="sans-serif">
            Levantamiento
          </text>
          <text x="118" y="112" textAnchor="end" fontSize="9" fill="#dc2626" fontFamily="sans-serif">
            sismico (volteo)
          </text>

          {/* Callouts */}
          <line x1="211" y1="64" x2="295" y2="44" stroke="#dc2626" strokeWidth="1.4" />
          <rect x="295" y="20" width="248" height="46" rx="5" fill="#fff1f2" stroke="#fda4af" />
          <text x="304" y="37" fontSize="10" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            1. Perno, Tuercas y Arandela
          </text>
          <text x="304" y="52" fontSize="9.2" fill="#334155" fontFamily="sans-serif">
            Ensayo MT / PT en rosca, corrosion y apriete
          </text>

          <line x1="232" y1="108" x2="295" y2="100" stroke="#b45309" strokeWidth="1.4" />
          <rect x="295" y="78" width="248" height="58" rx="5" fill="#fffbeb" stroke="#fcd34d" />
          <text x="304" y="95" fontSize="10" fontWeight="700" fill="#92400e" fontFamily="sans-serif">
            2. Silla de Anclaje y Soldaduras
          </text>
          <text x="304" y="109" fontSize="8.8" fill="#334155" fontFamily="sans-serif">
            MT / PT en union silla-pared; revisar fisuras.
          </text>
          <text x="304" y="121" fontSize="8.6" fill="#475569" fontFamily="sans-serif">
            Nivelacion por asentamiento o pandeo
          </text>
          <text x="304" y="131" fontSize="8.6" fill="#475569" fontFamily="sans-serif">
            pata de elefante en base del Anillo #1.
          </text>
        </>
      );

    case 'hot-tapping':
      return (
        <>
          <defs>
            <marker id={mSky} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#0369a1" />
            </marker>
            <marker id={mSkyR} markerWidth="7" markerHeight="7" refX="1" refY="3.5" orient="auto">
              <path d="M7,0 L0,3.5 L7,7 Z" fill="#0369a1" />
            </marker>
          </defs>
          {/* Shell front cut */}
          <rect x="85" y="25" width="240" height="165" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.2" />
          {/* Liquid inside */}
          <rect x="85" y="56" width="240" height="134" fill="#bae6fd" fillOpacity="0.65" />
          <line x1="85" y1="56" x2="325" y2="56" stroke="#0284c7" strokeWidth="2" strokeDasharray="5 3" />
          <text x="205" y="48" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0369a1" fontFamily="sans-serif">
            Nivel de liquido en servicio
          </text>

          {/* UT lamination scan grid */}
          <rect x="165" y="102" width="76" height="62" rx="4" fill="#fee2e2" stroke="#dc2626" strokeWidth="1.6" strokeDasharray="3 2" />
          {/* Proposed nozzle */}
          <circle cx="203" cy="133" r="18" fill="#ffffff" stroke="#b91c1c" strokeWidth="2.4" />
          <line x1="191" y1="133" x2="215" y2="133" stroke="#b91c1c" strokeWidth="1.3" />
          <line x1="203" y1="121" x2="203" y2="145" stroke="#b91c1c" strokeWidth="1.3" />

          {/* Liquid head arrow */}
          <line x1="62" y1="56" x2="62" y2="115" stroke="#0369a1" strokeWidth="1.8" markerStart={`url(#${mSkyR})`} markerEnd={`url(#${mSky})`} />
          <line x1="62" y1="115" x2="203" y2="115" stroke="#0369a1" strokeWidth="1" strokeDasharray="2 2" />
          <text x="56" y="84" textAnchor="end" fontSize="9.8" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            &gt;= {isUs ? '3.0 ft' : '0.9 m'}
          </text>
          <text x="56" y="96" textAnchor="end" fontSize="8.8" fill="#475569" fontFamily="sans-serif">
            sobre borde sup.
          </text>

          {/* Callouts */}
          <line x1="241" y1="124" x2="345" y2="85" stroke="#dc2626" strokeWidth="1.4" />
          <rect x="345" y="34" width="204" height="68" rx="5" fill="#fff1f2" stroke="#fda4af" />
          <text x="353" y="50" fontSize="9.2" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            1. Barrido UT 100% (Sin Laminaciones)
          </text>
          <text x="353" y="64" fontSize="8.6" fill="#334155" fontFamily="sans-serif">
            Medir UT en area de corte + refuerzo
          </text>
          <text x="353" y="77" fontSize="8.2" fill="#334155" fontFamily="monospace">
            (&gt;= {isUs ? '0.1875 in' : '4.8 mm'}). Cero laminaciones.
          </text>
          <text x="353" y="91" fontSize="8.5" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            No soldar en techo ni espacio vapor.
          </text>

          <line x1="221" y1="145" x2="345" y2="145" stroke="#0369a1" strokeWidth="1.4" />
          <rect x="345" y="110" width="204" height="72" rx="5" fill="#f0f9ff" stroke="#7dd3fc" />
          <text x="353" y="126" fontSize="9.2" fontWeight="700" fill="#0369a1" fontFamily="sans-serif">
            2. Nivel + Temperatura + WPS Bajo H2
          </text>
          <text x="353" y="140" fontSize="8.5" fill="#334155" fontFamily="sans-serif">
            Liquido &gt;= {isUs ? '3.0 ft' : '0.9 m'} sobre soldadura sup.
          </text>
          <text x="353" y="153" fontSize="8.6" fill="#334155" fontFamily="sans-serif">
            Termometro en pared, Tabla 9-2 y
          </text>
          <text x="353" y="166" fontSize="8.5" fill="#475569" fontFamily="sans-serif">
            espaciamientos Fig. 9-1 (fuera costuras).
          </text>
        </>
      );

    case 'shell-courses': {
      const displayCourses = Math.min(Math.max(courseCount ?? 5, 3), 6);
      return (
        <>
          <defs>
            <marker id={mSky} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#0369a1" />
            </marker>
            <marker id={mSkyR} markerWidth="7" markerHeight="7" refX="1" refY="3.5" orient="auto">
              <path d="M7,0 L0,3.5 L7,7 Z" fill="#0369a1" />
            </marker>
            <marker id={mRed} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
            </marker>
            <marker id={mRedR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Base pad */}
          <rect x="65" y="198" width="215" height="12" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
          {/* Shell wall cross-section / elevation */}
          <rect x="85" y="34" width="175" height="164" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
          {/* Liquid fill up to top-ish */}
          <rect x="85" y="54" width="175" height="144" fill="#bae6fd" fillOpacity="0.55" />
          <line x1="78" y1="54" x2="268" y2="54" stroke="#0284c7" strokeWidth="2" strokeDasharray="5 3" />

          {/* Course divisions from bottom up */}
          {Array.from({ length: displayCourses }).map((_, idx) => {
            const hEach = 164 / displayCourses;
            const yBottom = 198 - idx * hEach;
            const yTop = yBottom - hEach;
            return (
              <g key={idx}>
                <line x1="85" y1={yTop} x2="260" y2={yTop} stroke="#334155" strokeWidth="1.3" />
                <text x="115" y={yBottom - hEach / 2 + 4} fontSize="10" fontWeight="700" fill="#0f172a" fontFamily="monospace">
                  Anillo #{idx + 1}
                </text>
              </g>
            );
          })}

          {/* Vertical weld seam */}
          <line x1="175" y1="143" x2="175" y2="198" stroke="#64748b" strokeWidth="2" strokeDasharray="4 2" />

          {/* Critical length L inspection band on Course 2 */}
          <rect x="192" y="138" width="38" height="36" fill="#fecaca" fillOpacity="0.8" stroke="#dc2626" strokeWidth="1.5" />
          <line x1="238" y1="138" x2="238" y2="174" stroke="#dc2626" strokeWidth="1.5" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="242" y="160" fontSize="9.5" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            L
          </text>
          {/* t1 points & t2 point */}
          <circle cx="204" cy="146" r="2.5" fill="#0f172a" />
          <circle cx="211" cy="154" r="2.5" fill="#0f172a" />
          <circle cx="204" cy="164" r="2.5" fill="#0f172a" />
          <circle cx="218" cy="160" r="4" fill="#dc2626" />

          {/* H_anillo dimension on Course 1 bottom */}
          <line x1="56" y1="54" x2="56" y2="198" stroke="#0369a1" strokeWidth="1.5" markerStart={`url(#${mSkyR})`} markerEnd={`url(#${mSky})`} />
          <text x="50" y="128" textAnchor="end" fontSize="9.5" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            H_anillo #1
          </text>

          {/* Right legend cards */}
          <rect x="285" y="26" width="262" height="58" rx="5" fill="#fff1f2" stroke="#fda4af" />
          <text x="295" y="42" fontSize="9.8" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            1. Banda Critica Vertical L (t1 y t2)
          </text>
          <text x="295" y="56" fontSize="8.6" fill="#334155" fontFamily="sans-serif">
            t1: promedio de lecturas UT a lo largo de L.
          </text>
          <text x="295" y="69" fontSize="8.5" fill="#334155" fontFamily="sans-serif">
            t2 (punto rojo): espesor minimo puntual en anillo.
          </text>

          <rect x="285" y="92" width="262" height="54" rx="5" fill="#f0f9ff" stroke="#7dd3fc" />
          <text x="295" y="108" fontSize="9.8" fontWeight="700" fill="#0369a1" fontFamily="sans-serif">
            2. Altura de Liquido H_anillo (Cinta acero)
          </text>
          <text x="295" y="122" fontSize="8.5" fill="#334155" fontFamily="sans-serif">
            Se mide desde la base inferior de cada anillo a H.
          </text>
          <text x="295" y="135" fontSize="8.5" fill="#475569" fontFamily="sans-serif">
            Anillos numerados de abajo (#1) hacia arriba (#{displayCourses}+).
          </text>

          <rect x="285" y="154" width="262" height="52" rx="5" fill="#f8fafc" stroke="#cbd5e1" />
          <text x="295" y="170" fontSize="9.8" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            3. Distancia a Soldadura para E = 1.0
          </text>
          <text x="295" y="184" fontSize="8.4" fill="#334155" fontFamily="sans-serif">
            E = 1.0 valido si la corrosion dista &gt;= max(1 in, 2t)
          </text>
          <text x="295" y="197" fontSize="8.4" fill="#475569" fontFamily="sans-serif">
            de soldaduras verticales/horizontales (o RT 100%).
          </text>
        </>
      );
    }

    case 'scattered-pitting':
      return (
        <>
          <defs>
            <marker id={mRed} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
            </marker>
            <marker id={mRedR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Shell plate front view */}
          <rect x="45" y="25" width="225" height="150" rx="4" fill="#f1f5f9" stroke="#0f172a" strokeWidth="2" />
          {/* Vertical 8 in gauge line */}
          <line x1="125" y1="38" x2="125" y2="162" stroke="#dc2626" strokeWidth="1.8" strokeDasharray="4 2" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="118" y="47" textAnchor="end" fontSize="9.5" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            Linea {isUs ? '8 in' : '200 mm'}
          </text>

          {/* Pits along vertical line */}
          <ellipse cx="125" cy="70" rx="11" ry="13" fill="#fca5a5" stroke="#991b1b" strokeWidth="1.6" />
          <line x1="142" y1="57" x2="142" y2="83" stroke="#991b1b" strokeWidth="1.3" />
          <text x="147" y="73" fontSize="8.8" fontWeight="700" fill="#991b1b" fontFamily="monospace">
            d_v
          </text>
          <ellipse cx="125" cy="108" rx="9" ry="11" fill="#fca5a5" stroke="#991b1b" strokeWidth="1.6" />
          <ellipse cx="125" cy="142" rx="10" ry="10" fill="#fca5a5" stroke="#991b1b" strokeWidth="1.6" />

          {/* Adjacent horizontal pit for interaction */}
          <ellipse cx="188" cy="108" rx="10" ry="11" fill="#fed7aa" stroke="#c2410c" strokeWidth="1.6" />
          <line x1="134" y1="108" x2="178" y2="108" stroke="#c2410c" strokeWidth="1.6" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="156" y="95" textAnchor="middle" fontSize="9" fontWeight="700" fill="#c2410c" fontFamily="monospace">
            Sep vs 2 x t1
          </text>

          {/* Cross-section pit thickness callout on right */}
          <rect x="295" y="22" width="250" height="74" rx="5" fill="#fff1f2" stroke="#fda4af" />
          <text x="304" y="38" fontSize="9.6" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            1. Espesor Remanente Bajo Picadura (t_rem)
          </text>
          {/* Mini cross-section of plate + pit */}
          <path d="M304,50 L342,50 Q352,68 362,50 L404,50 L404,76 L304,76 Z" fill="#cbd5e1" stroke="#334155" strokeWidth="1.3" />
          <line x1="352" y1="59" x2="352" y2="76" stroke="#dc2626" strokeWidth="2" />
          <text x="412" y="61" fontSize="8.6" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            t_rem &gt;= 0.50 x t_min
          </text>
          <text x="412" y="75" fontSize="8.2" fill="#475569" fontFamily="sans-serif">
            Pit gauge o UT lado opuesto
          </text>

          <rect x="295" y="104" width="250" height="74" rx="5" fill="#fff7ed" stroke="#fdba74" />
          <text x="304" y="120" fontSize="9.2" fontWeight="700" fill="#9a3412" fontFamily="sans-serif">
            2. Suma Vertical ({isUs ? '8 in' : '200 mm'}) e Interaccion
          </text>
          <text x="304" y="135" fontSize="8.6" fill="#334155" fontFamily="sans-serif">
            Sumar alturas d_v de picaduras en linea vertical
          </text>
          <text x="304" y="148" fontSize="8.4" fill="#334155" fontFamily="monospace">
            de {isUs ? '8 in (suma <= 2.0 in)' : '200 mm (suma <= 50 mm)'}.
          </text>
          <text x="304" y="161" fontSize="8.4" fill="#475569" fontFamily="sans-serif">
            Si Sep &lt; 2 x t1: evaluar como area corroída.
          </text>
        </>
      );

    case 'bottom-mrt':
      return (
        <>
          <defs>
            <marker id={mRed} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
            </marker>
            <marker id={mAmb} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#b45309" />
            </marker>
          </defs>
          {/* Product / Interior */}
          <rect x="40" y="22" width="270" height="58" fill="#e0f2fe" stroke="#bae6fd" />
          <text x="175" y="38" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0369a1" fontFamily="sans-serif">
            Lado Producto (Interior del Tanque)
          </text>

          {/* Bottom plate with top and bottom pits */}
          <path
            d="M40,80 L110,80 Q122,98 134,80 L310,80 L310,122 L238,122 Q226,102 214,122 L40,122 Z"
            fill="#94a3b8"
            stroke="#0f172a"
            strokeWidth="2"
          />

          {/* RPB + Soil */}
          <rect x="40" y="128" width="270" height="8" fill="#10b981" fillOpacity="0.7" stroke="#047857" strokeWidth="1" />
          <rect x="40" y="138" width="270" height="36" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
          <text x="175" y="160" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155" fontFamily="sans-serif">
            Cama de Arena / Suelo + Barrera RPB (verde)
          </text>

          {/* RT_ip indicator */}
          <line x1="122" y1="90" x2="122" y2="122" stroke="#dc2626" strokeWidth="2.5" />
          <line x1="122" y1="54" x2="122" y2="85" stroke="#dc2626" strokeWidth="1.5" markerEnd={`url(#${mRed})`} />
          <text x="122" y="50" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            RT_ip (StPr)
          </text>

          {/* RT_bc indicator */}
          <line x1="226" y1="80" x2="226" y2="112" stroke="#b45309" strokeWidth="2.5" />
          <line x1="226" y1="54" x2="226" y2="76" stroke="#b45309" strokeWidth="1.5" markerEnd={`url(#${mAmb})`} />
          <text x="226" y="50" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#92400e" fontFamily="monospace">
            RT_bc (UPr)
          </text>

          {/* Right explanations */}
          <rect x="320" y="18" width="232" height="78" rx="5" fill="#fff1f2" stroke="#fda4af" />
          <text x="329" y="34" fontSize="9.6" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            1. Medicion Superior (RT_ip / StPr)
          </text>
          <text x="329" y="48" fontSize="8.6" fill="#334155" fontFamily="sans-serif">
            Pit gauge / laser 3D y UT sobre corrosion
          </text>
          <text x="329" y="61" fontSize="8.6" fill="#334155" fontFamily="sans-serif">
            interna lado producto en laminas del fondo.
          </text>
          <text x="329" y="75" fontSize="7.9" fontWeight="700" fill="#9f1239" fontFamily="monospace">
            MRT = min(RT_bc, RT_ip) - Or x (StPr + UPr)
          </text>
          <text x="329" y="88" fontSize="8.2" fill="#475569" fontFamily="monospace">
            Tabla 4-4: &gt;= {isUs ? '0.10 in (0.05 RPB)' : '2.5 mm (1.3 RPB)'}
          </text>

          <rect x="320" y="104" width="232" height="76" rx="5" fill="#fffbeb" stroke="#fcd34d" />
          <text x="329" y="120" fontSize="9.6" fontWeight="700" fill="#92400e" fontFamily="sans-serif">
            2. Medicion Inferior (RT_bc / UPr)
          </text>
          <text x="329" y="134" fontSize="8.6" fill="#334155" fontFamily="sans-serif">
            Barrido MFL + comprobacion UT A/B-Scan
          </text>
          <text x="329" y="147" fontSize="8.6" fill="#334155" fontFamily="sans-serif">
            para detectar corrosion lado suelo.
          </text>
          <text x="329" y="161" fontSize="8.4" fill="#047857" fontFamily="sans-serif">
            Verificar RPB / recubrimiento API RP 652
          </text>
          <text x="329" y="173" fontSize="8.2" fill="#475569" fontFamily="sans-serif">
            y proteccion catodica (espacio confinado).
          </text>
        </>
      );

    case 'critical-zone':
      return (
        <>
          <defs>
            <marker id={mRed} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
            </marker>
            <marker id={mRedR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Foundation */}
          <rect x="45" y="155" width="280" height="24" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
          {/* Bottom plate extending under shell */}
          <rect x="65" y="135" width="245" height="20" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.8" />
          {/* Shell wall */}
          <rect x="95" y="30" width="24" height="105" fill="#64748b" stroke="#0f172a" strokeWidth="2" />
          {/* Inside / Outside labels */}
          <text x="78" y="55" textAnchor="end" fontSize="9.5" fontWeight="700" fill="#475569" fontFamily="sans-serif">
            Ext.
          </text>
          <text x="135" y="46" fontSize="10" fontWeight="700" fill="#0369a1" fontFamily="sans-serif">
            Interior del Tanque
          </text>

          {/* Fillet welds */}
          <polygon points="119,121 119,135 133,135" fill="#f59e0b" stroke="#92400e" strokeWidth="1.3" />
          <polygon points="95,123 95,135 83,135" fill="#f59e0b" stroke="#92400e" strokeWidth="1.3" />

          {/* Critical zone 3 in (75 mm) highlight */}
          <rect x="119" y="128" width="96" height="28" fill="#fecaca" fillOpacity="0.65" stroke="#dc2626" strokeWidth="1.8" strokeDasharray="4 2" />
          <line x1="119" y1="95" x2="215" y2="95" stroke="#dc2626" strokeWidth="1.8" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <line x1="119" y1="88" x2="119" y2="128" stroke="#dc2626" strokeWidth="1" strokeDasharray="2 2" />
          <line x1="215" y1="88" x2="215" y2="128" stroke="#dc2626" strokeWidth="1" strokeDasharray="2 2" />
          <text x="167" y="84" textAnchor="middle" fontSize="10" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            {isUs ? '3.0 in' : '75 mm'} (Zona Critica)
          </text>

          {/* Explanations */}
          <rect x="335" y="28" width="212" height="145" rx="6" fill="#fff1f2" stroke="#fda4af" />
          <text x="345" y="48" fontSize="10.5" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            Inspeccion en Franja Critica
          </text>
          <text x="345" y="66" fontSize="9.2" fill="#334155" fontFamily="sans-serif">
            1. Medir radialmente {isUs ? '3 in (75 mm)' : '75 mm (3 in)'} desde
          </text>
          <text x="345" y="79" fontSize="9.2" fill="#334155" fontFamily="sans-serif">
            la cara interior del Anillo #1.
          </text>
          <text x="345" y="98" fontSize="9.2" fill="#334155" fontFamily="sans-serif">
            2. Ejecutar MFL manual, UT de alta
          </text>
          <text x="345" y="111" fontSize="9.2" fill="#334155" fontFamily="sans-serif">
            resolucion y MT/PT o caja de vacio en
          </text>
          <text x="345" y="124" fontSize="9.2" fill="#334155" fontFamily="sans-serif">
            filete de soldadura cuerpo-fondo.
          </text>
          <text x="345" y="145" fontSize="9" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            Secc. 9.10.1.2: sin parches comunes
          </text>
          <text x="345" y="158" fontSize="9" fill="#9f1239" fontFamily="sans-serif">
            salvo criterio especial o reemplazo.
          </text>
        </>
      );

    case 'annular-roof':
      return (
        <>
          <defs>
            <marker id={mRed} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
            </marker>
            <marker id={mRedR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Left Panel: Annular & Chime */}
          <rect x="20" y="18" width="252" height="182" rx="6" fill="#f8fafc" stroke="#cbd5e1" />
          <text x="32" y="36" fontSize="10.2" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            A. Placa Anular y Proyeccion Chime
          </text>
          <rect x="35" y="142" width="222" height="20" fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
          {/* Annular plate */}
          <rect x="52" y="124" width="185" height="18" fill="#fecaca" stroke="#991b1b" strokeWidth="1.8" />
          {/* Shell course 1 */}
          <rect x="92" y="53" width="22" height="71" fill="#64748b" stroke="#0f172a" strokeWidth="1.8" />
          <text x="122" y="73" fontSize="9.5" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            Anillo #1 (S_1)
          </text>
          {/* Chime dimension */}
          <line x1="52" y1="106" x2="92" y2="106" stroke="#dc2626" strokeWidth="1.6" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="72" y="97" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            Chime
          </text>
          {/* Annular thickness */}
          <line x1="168" y1="110" x2="168" y2="142" stroke="#0369a1" strokeWidth="1.6" />
          <text x="175" y="119" fontSize="9.5" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            t_anular (UT)
          </text>
          <text x="30" y="177" fontSize="8.3" fill="#334155" fontFamily="sans-serif">
            Chime &gt;= {isUs ? '0.375 in' : '10 mm'} (Secc. 4.4.6).
          </text>
          <text x="30" y="190" fontSize="8.2" fill="#475569" fontFamily="sans-serif">
            t_anular segun Tabla 4-5 / API 650 Tabla 5-1.
          </text>

          {/* Right Panel: Roof */}
          <rect x="288" y="18" width="252" height="182" rx="6" fill="#f8fafc" stroke="#cbd5e1" />
          <text x="300" y="36" fontSize="10.2" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            B. Laminas de Techo (Secc. 4.2.1.2)
          </text>
          {/* Roof slope */}
          <polygon points="315,112 414,62 513,112 513,124 414,74 315,124" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.6" />
          {/* Rafter underneath */}
          <line x1="330" y1="126" x2="414" y2="83" stroke="#475569" strokeWidth="3" />
          <line x1="414" y1="83" x2="498" y2="126" stroke="#475569" strokeWidth="3" />
          {/* 100 in2 averaging zone */}
          <rect x="445" y="75" width="38" height="22" transform="rotate(26 445 75)" fill="#fecaca" fillOpacity="0.8" stroke="#dc2626" strokeWidth="1.6" />
          <text x="298" y="149" fontSize="8.9" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            t_prom en {isUs ? '100 in2' : '650 cm2'} &gt;= {isUs ? '0.09 in' : '2.3 mm'}
          </text>
          <text x="298" y="164" fontSize="8.3" fill="#334155" fontFamily="sans-serif">
            UT con linea de retardo / MFL y cero perforaciones.
          </text>
          <text x="298" y="179" fontSize="8.1" fontWeight="700" fill="#9a3412" fontFamily="sans-serif">
            Verificar vigas y columnas antes de transitar techo.
          </text>
        </>
      );

    case 'settlement-out-of-plane':
      return (
        <>
          {/* Top plan circle with N points */}
          <circle cx="95" cy="92" r="58" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.2" />
          <text x="95" y="90" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            Planta
          </text>
          <text x="95" y="103" textAnchor="middle" fontSize="9" fill="#475569" fontFamily="monospace">
            N puntos
          </text>
          {/* 8 stations */}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const cx = 95 + 58 * Math.cos(rad);
            const cy = 92 + 58 * Math.sin(rad);
            return <circle key={deg} cx={cx} cy={cy} r="4" fill="#dc2626" stroke="#ffffff" strokeWidth="1" />;
          })}
          {/* Arc L label */}
          <text x="155" y="54" fontSize="9.2" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            Arco L &lt;= {isUs ? '32 ft' : '10 m'}
          </text>

          {/* Developed perimeter cosine curve */}
          <rect x="235" y="20" width="268" height="152" rx="5" fill="#f8fafc" stroke="#cbd5e1" />
          <text x="245" y="37" fontSize="9.2" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            Perfil Desarrollado y Ajuste Coseno (R2 &gt;= 0.90)
          </text>
          <line x1="250" y1="88" x2="488" y2="88" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 3" />
          <path d="M250,88 Q310,55 369,88 T488,88" fill="none" stroke="#0369a1" strokeWidth="1.8" />
          <path d="M250,88 Q310,55 340,80 Q369,115 415,82 T488,88" fill="none" stroke="#dc2626" strokeWidth="2.2" />
          <line x1="369" y1="88" x2="369" y2="104" stroke="#dc2626" strokeWidth="2.2" />
          <text x="374" y="106" fontSize="8.4" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            S_med = |U_med - U_cos|
          </text>
          <text x="245" y="127" fontSize="8.4" fill="#0369a1" fontFamily="sans-serif">
            Azul: plano inclinado coseno · Rojo: perfil medido
          </text>
          <text x="245" y="142" fontSize="8.4" fill="#334155" fontFamily="sans-serif">
            Nivel optico/digital en borde de fondo en P1..PN.
          </text>
          <text x="245" y="156" fontSize="8.4" fill="#475569" fontFamily="sans-serif">
            Si R2 &lt; 0.90 requiere evaluacion de ingenieria.
          </text>
        </>
      );

    case 'settlement-edge':
      return (
        <>
          <defs>
            <marker id={mSky} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#0369a1" />
            </marker>
            <marker id={mSkyR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#0369a1" />
            </marker>
            <marker id={mRed} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
            </marker>
            <marker id={mRedR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Shell wall */}
          <rect x="48" y="25" width="22" height="125" fill="#64748b" stroke="#0f172a" strokeWidth="2" />
          {/* Original horizontal level */}
          <line x1="70" y1="92" x2="290" y2="92" stroke="#0369a1" strokeWidth="1.5" strokeDasharray="4 3" />
          {/* Settled edge plate bending down near wall */}
          <path d="M70,136 Q135,128 215,92 L290,92" fill="none" stroke="#dc2626" strokeWidth="3.5" />
          {/* Bew vertical measurement */}
          <line x1="78" y1="92" x2="78" y2="136" stroke="#dc2626" strokeWidth="1.8" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="86" y="118" fontSize="10" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            Bew_med
          </text>
          {/* R_borde horizontal measurement */}
          <line x1="70" y1="68" x2="215" y2="68" stroke="#0369a1" strokeWidth="1.6" markerStart={`url(#${mSkyR})`} markerEnd={`url(#${mSky})`} />
          <line x1="215" y1="62" x2="215" y2="92" stroke="#0369a1" strokeWidth="1" strokeDasharray="2 2" />
          <text x="142" y="61" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            R_borde ({lenL})
          </text>

          {/* Explanation box */}
          <rect x="308" y="28" width="198" height="132" rx="5" fill="#f8fafc" stroke="#cbd5e1" />
          <text x="317" y="46" fontSize="10" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            Puntos de Nivelacion en Borde
          </text>
          <text x="317" y="64" fontSize="9" fill="#334155" fontFamily="sans-serif">
            1. Medir distancia radial R_borde desde
          </text>
          <text x="317" y="77" fontSize="9" fill="#334155" fontFamily="sans-serif">
            pared donde el piso vuelve al plano.
          </text>
          <text x="317" y="95" fontSize="9" fill="#334155" fontFamily="sans-serif">
            2. Medir desnivel maximo Bew_med.
          </text>
          <text x="317" y="113" fontSize="9" fill="#334155" fontFamily="sans-serif">
            3. Confirmar si las soldaduras del
          </text>
          <text x="317" y="126" fontSize="9" fill="#334155" fontFamily="sans-serif">
            piso son paralelas o perpendiculares
          </text>
          <text x="317" y="139" fontSize="9" fill="#475569" fontFamily="sans-serif">
            respecto a la pared (Fig. B-10/B-11).
          </text>
        </>
      );

    case 'settlement-internal':
      return (
        <>
          <defs>
            <marker id={mSky} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#0369a1" />
            </marker>
            <marker id={mSkyR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#0369a1" />
            </marker>
            <marker id={mRed} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
            </marker>
            <marker id={mRedR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Reference bottom plane */}
          <line x1="35" y1="88" x2="295" y2="88" stroke="#0369a1" strokeWidth="1.5" strokeDasharray="4 3" />
          {/* Internal bulge/depression plate */}
          <path d="M35,88 L75,88 Q165,155 255,88 L295,88" fill="#fecaca" fillOpacity="0.45" stroke="#0f172a" strokeWidth="3" />
          {/* BB_med */}
          <line x1="165" y1="88" x2="165" y2="122" stroke="#dc2626" strokeWidth="2" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="172" y="109" fontSize="10" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            BB_med
          </text>
          {/* R_int */}
          <line x1="75" y1="68" x2="165" y2="68" stroke="#0369a1" strokeWidth="1.6" markerStart={`url(#${mSkyR})`} markerEnd={`url(#${mSky})`} />
          <line x1="75" y1="62" x2="75" y2="88" stroke="#0369a1" strokeWidth="1" strokeDasharray="2 2" />
          <line x1="165" y1="62" x2="165" y2="88" stroke="#0369a1" strokeWidth="1" strokeDasharray="2 2" />
          <text x="120" y="61" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            R_int ({lenL})
          </text>

          <rect x="308" y="28" width="198" height="132" rx="5" fill="#f8fafc" stroke="#cbd5e1" />
          <text x="317" y="46" fontSize="10" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            Medicion en Fondo Interior
          </text>
          <text x="317" y="64" fontSize="9" fill="#334155" fontFamily="sans-serif">
            Con nivel optico o escaner LiDAR 3D
          </text>
          <text x="317" y="77" fontSize="9" fill="#334155" fontFamily="sans-serif">
            dentro del tanque vacio y limpio:
          </text>
          <text x="317" y="96" fontSize="9" fill="#dc2626" fontFamily="monospace">
            BB_med: profundidad max. de
          </text>
          <text x="317" y="109" fontSize="9" fill="#dc2626" fontFamily="sans-serif">
            depresion o protuberancia local.
          </text>
          <text x="317" y="128" fontSize="9" fill="#0369a1" fontFamily="monospace">
            R_int: radio circular aproximado
          </text>
          <text x="317" y="141" fontSize="9" fill="#475569" fontFamily="sans-serif">
            de la zona hundida / abombada.
          </text>
        </>
      );

    case 'plumbness':
      return (
        <>
          <defs>
            <marker id={mSky} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#0369a1" />
            </marker>
            <marker id={mSkyR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#0369a1" />
            </marker>
            <marker id={mRed} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Base pad */}
          <rect x="45" y="152" width="225" height="14" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
          {/* H_tot vertical arrow */}
          <line x1="56" y1="28" x2="56" y2="152" stroke="#0369a1" strokeWidth="1.5" markerStart={`url(#${mSkyR})`} markerEnd={`url(#${mSky})`} />
          <text x="50" y="94" textAnchor="end" fontSize="9.5" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            H_tot
          </text>
          {/* Ideal vertical plumb line */}
          <line x1="185" y1="22" x2="185" y2="152" stroke="#0369a1" strokeWidth="1.6" strokeDasharray="4 3" />
          <text x="190" y="138" fontSize="9" fontWeight="700" fill="#0369a1" fontFamily="sans-serif">
            Linea plomo ideal
          </text>
          {/* Tilted shell wall */}
          <path d="M75,152 L75,28 L185,28 L199,152 Z" fill="#e2e8f0" fillOpacity="0.4" />
          <line x1="75" y1="152" x2="86" y2="28" stroke="#0f172a" strokeWidth="2.2" />
          <line x1="185" y1="152" x2="206" y2="28" stroke="#dc2626" strokeWidth="2.6" />
          <line x1="86" y1="28" x2="206" y2="28" stroke="#0f172a" strokeWidth="2.2" />

          {/* Deviation delta */}
          <line x1="185" y1="38" x2="205" y2="38" stroke="#dc2626" strokeWidth="2" markerEnd={`url(#${mRed})`} />
          <text x="212" y="42" fontSize="9.8" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            Desviacion ({lenS})
          </text>

          {/* Explanation box */}
          <rect x="304" y="24" width="204" height="142" rx="5" fill="#f8fafc" stroke="#cbd5e1" />
          <text x="312" y="42" fontSize="9.3" fontWeight="700" fill="#0f172a" fontFamily="sans-serif">
            Medicion de Verticalidad (Secc. 10.5)
          </text>
          <text x="313" y="60" fontSize="9" fill="#334155" fontFamily="sans-serif">
            Con teodolito, plomada optica o
          </text>
          <text x="313" y="73" fontSize="9" fill="#334155" fontFamily="sans-serif">
            estacion total en el exterior:
          </text>
          <text x="313" y="92" fontSize="9" fill="#334155" fontFamily="sans-serif">
            Medir desplazamiento horizontal entre
          </text>
          <text x="313" y="105" fontSize="9" fill="#334155" fontFamily="sans-serif">
            base (Anillo #1) y borde superior
          </text>
          <text x="313" y="118" fontSize="9" fill="#334155" fontFamily="sans-serif">
            de envolvente en varios acimuts.
          </text>
          <text x="313" y="136" fontSize="8.4" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            Limite &lt;= min(5.0 in [125 mm],
          </text>
          <text x="313" y="149" fontSize="8.4" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            {isUs ? 'H_tot_pulg / 100)' : 'H_tot_mm / 100)'}
          </text>
        </>
      );

    case 'repairs-welds':
      return (
        <>
          <defs>
            <marker id={mSky} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#0369a1" />
            </marker>
            <marker id={mSkyR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#0369a1" />
            </marker>
            <marker id={mRed} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
            </marker>
            <marker id={mRedR} markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
              <path d="M6,0 L0,3 L6,6 Z" fill="#dc2626" />
            </marker>
          </defs>
          {/* Shell plates grid */}
          <rect x="28" y="22" width="265" height="158" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
          {/* Horizontal seam */}
          <line x1="28" y1="88" x2="293" y2="88" stroke="#334155" strokeWidth="1.8" strokeDasharray="5 3" />
          {/* Vertical seam */}
          <line x1="115" y1="22" x2="115" y2="88" stroke="#334155" strokeWidth="1.8" strokeDasharray="5 3" />
          <line x1="220" y1="88" x2="220" y2="180" stroke="#334155" strokeWidth="1.8" strokeDasharray="5 3" />
          {/* Shell-to-bottom weld at bottom */}
          <rect x="28" y="176" width="265" height="8" fill="#64748b" />

          {/* Lap patch with rounded corners */}
          <rect x="148" y="108" width="52" height="44" rx="8" fill="#fecaca" stroke="#dc2626" strokeWidth="2" />
          <text x="174" y="133" textAnchor="middle" fontSize="9" fontWeight="700" fill="#991b1b" fontFamily="sans-serif">
            Parche
          </text>

          {/* Horizontal spacing arrow */}
          <line x1="174" y1="88" x2="174" y2="108" stroke="#dc2626" strokeWidth="1.5" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="180" y="101" fontSize="8.8" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            Sep H
          </text>

          {/* Vertical spacing arrow */}
          <line x1="200" y1="130" x2="220" y2="130" stroke="#dc2626" strokeWidth="1.5" markerStart={`url(#${mRedR})`} markerEnd={`url(#${mRed})`} />
          <text x="210" y="122" textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#dc2626" fontFamily="monospace">
            Sep V
          </text>

          {/* Spacing to bottom */}
          <line x1="174" y1="152" x2="174" y2="176" stroke="#0369a1" strokeWidth="1.5" markerStart={`url(#${mSkyR})`} markerEnd={`url(#${mSky})`} />
          <text x="142" y="167" textAnchor="end" fontSize="8.8" fontWeight="700" fill="#0369a1" fontFamily="monospace">
            A union fondo
          </text>

          {/* Right callouts */}
          <rect x="300" y="16" width="250" height="94" rx="5" fill="#fff1f2" stroke="#fda4af" />
          <text x="309" y="32" fontSize="9.6" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            1. En Envolvente (Fig. 9-1 y Secc. 9.3)
          </text>
          <text x="309" y="46" fontSize="8.3" fontWeight="700" fill="#9f1239" fontFamily="sans-serif">
            Parche traslapado solo t &lt;= {isUs ? '0.50 in' : '12.7 mm'}
          </text>
          <text x="309" y="58" fontSize="8.3" fill="#9f1239" fontFamily="sans-serif">
            (si t es mayor: usar inserto a tope).
          </text>
          <text x="309" y="72" fontSize="8.2" fill="#334155" fontFamily="sans-serif">
            Medir distancias a costuras vert., horiz. y fondo.
          </text>
          <text x="309" y="85" fontSize="8.2" fill="#334155" fontFamily="sans-serif">
            R esquina &gt;= {isUs ? '2 in' : '50 mm'}, traslape {isUs ? '1 a 2 in' : '25 a 50 mm'},
          </text>
          <text x="309" y="98" fontSize="8.1" fill="#475569" fontFamily="sans-serif">
            NDE: MT/PT completo y RT donde aplique Secc. 12.
          </text>

          <rect x="300" y="116" width="250" height="82" rx="5" fill="#f0f9ff" stroke="#7dd3fc" />
          <text x="309" y="132" fontSize="9.6" fontWeight="700" fill="#0369a1" fontFamily="sans-serif">
            2. En Fondo (Secc. 9.10)
          </text>
          <text x="309" y="146" fontSize="8.2" fill="#334155" fontFamily="sans-serif">
            Lado min. parche &gt;= {isUs ? '6 in' : '150 mm'}
          </text>
          <text x="309" y="159" fontSize="8.2" fill="#334155" fontFamily="sans-serif">
            (&gt;= {isUs ? '12 in' : '300 mm'} si cruza costura) y distancia
          </text>
          <text x="309" y="172" fontSize="8.2" fill="#334155" fontFamily="sans-serif">
            &gt;= {isUs ? '12 in' : '300 mm'} a union cuerpo-fondo.
          </text>
          <text x="309" y="185" fontSize="8.1" fill="#475569" fontFamily="sans-serif">
            Caja de vacio (3-5 psi o 8-10 psi) y MT/PT.
          </text>
        </>
      );
  }
}

export function Api653MeasurementDiagramSvg({
  variant,
  unitSystem,
  tankTag = 'TK-101',
  diameter,
  liquidHeight,
  totalHeight,
  courseCount,
  metalTemp,
  className,
  svgId,
}: Omit<Api653MeasurementDiagramProps, 'compact'> & {
  className?: string;
  svgId?: string;
}) {
  const autoUid = useId().replace(/:/g, '');
  const uid = svgId || `api653-${variant}-${autoUid}`;
  const meta = getMeasurementDiagramMeta(variant, unitSystem);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      id={svgId}
      data-diagram-variant={variant}
      viewBox={meta.viewBox}
      preserveAspectRatio="xMidYMid meet"
      className={className ?? 'block h-auto w-full max-w-full select-none'}
      role="img"
      aria-label={meta.title}
    >
      <rect x="-100" y="-100" width="900" height="500" fill="#ffffff" />
      {renderSchematicSvg(
        uid,
        variant,
        unitSystem,
        tankTag,
        diameter,
        liquidHeight,
        totalHeight,
        courseCount,
        metalTemp
      )}
    </svg>
  );
}

export function Api653MeasurementDiagram({
  variant,
  unitSystem,
  tankTag = 'TK-101',
  diameter,
  liquidHeight,
  totalHeight,
  courseCount,
  metalTemp,
  compact = false,
  onPrevVariant,
  onNextVariant,
  galleryCounter,
}: Api653MeasurementDiagramProps) {
  const [expanded, setExpanded] = useState(false);
  const inlineUid = useId().replace(/:/g, '');
  const modalUid = useId().replace(/:/g, '');
  const meta = getMeasurementDiagramMeta(variant, unitSystem);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setExpanded(false);
      } else if (e.key === 'ArrowLeft' && onPrevVariant) {
        onPrevVariant();
      } else if (e.key === 'ArrowRight' && onNextVariant) {
        onNextVariant();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [expanded, onPrevVariant, onNextVariant]);

  const vbParts = meta.viewBox.split(/\s+/).map(Number);
  const vbWidth = vbParts[2] || 600;
  const vbHeight = vbParts[3] || 240;

  return (
    <>
      <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/80 pb-2">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold leading-snug text-slate-900">{meta.title}</div>
            {!compact && (
              <p className="mt-0.5 text-[11px] leading-snug text-slate-600">{meta.subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-md border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors active:scale-[0.98] hover:bg-sky-50"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Ampliar</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded(true)}
          title="Haz clic para ampliar el esquema completo"
          className="mt-2.5 block w-full cursor-zoom-in rounded-md border border-slate-200 bg-white p-2 text-left transition-colors hover:border-sky-400"
        >
          <div className="mx-auto w-full" style={{ aspectRatio: `${vbWidth} / ${vbHeight}` }}>
            <svg
              viewBox={meta.viewBox}
              preserveAspectRatio="xMidYMid meet"
              className="block h-full w-full select-none"
              role="img"
              aria-label={meta.title}
            >
              {renderSchematicSvg(
                inlineUid,
                variant,
                unitSystem,
                tankTag,
                diameter,
                liquidHeight,
                totalHeight,
                courseCount,
                metalTemp
              )}
            </svg>
          </div>
        </button>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-700">
          <span>
            <strong className="font-semibold text-slate-900">Zona del tanque:</strong> {meta.targetZone}
          </span>
          <span>
            <strong className="font-semibold text-slate-900">Que medir:</strong> {meta.points}
          </span>
        </div>

        <p className="mt-1.5 border-t border-sky-200/70 pt-1.5 text-[10px] leading-snug text-slate-600">
          Seguridad y normativa: esquema guia alineado con API 653 / API 650. Antes de medir o intervenir, ejecute permisos de trabajo, prueba de gases, control de espacio confinado (si aplica ingreso), calibracion del instrumento y aprobacion por Inspector Certificado API 653.
        </p>
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-[70] flex items-stretch justify-stretch bg-slate-950/95 p-0"
          role="dialog"
          aria-modal="true"
          aria-label={`Vista ampliada: ${meta.title}`}
          onClick={() => setExpanded(false)}
        >
          <div
            className="flex h-[100dvh] w-screen max-w-none flex-col overflow-hidden bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-3 py-2.5 text-white sm:px-5 sm:py-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold leading-snug sm:truncate">{meta.title}</h3>
                <p className="mt-0.5 hidden text-xs text-slate-300 sm:block sm:truncate">{meta.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3.5 text-xs font-bold text-white active:scale-[0.98] hover:bg-rose-700"
              >
                <X className="h-4 w-4" />
                <span>Cerrar</span>
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden bg-slate-100 p-2 sm:p-4">
              <TouchInteractiveViewer
                resetKey={`${variant}-${unitSystem}`}
                onPrev={onPrevVariant}
                onNext={onNextVariant}
                counterLabel={galleryCounter}
                hintText={
                  onNextVariant
                    ? 'Pellizca o doble toque para zoom · Desliza para cambiar lámina'
                    : 'Pellizca o doble toque para zoom · Arrastra para mover'
                }
              >
                <svg
                  viewBox={meta.viewBox}
                  preserveAspectRatio="xMidYMid meet"
                  className="pointer-events-none block h-full max-h-full w-full max-w-full select-none"
                  role="img"
                  aria-label={meta.title}
                >
                  {renderSchematicSvg(
                    modalUid,
                    variant,
                    unitSystem,
                    tankTag,
                    diameter,
                    liquidHeight,
                    totalHeight,
                    courseCount,
                    metalTemp
                  )}
                </svg>
              </TouchInteractiveViewer>
              <div className="grid shrink-0 grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <span className="font-bold text-slate-900">Zona de inspección: </span>
                  {meta.targetZone}
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <span className="font-bold text-slate-900">Magnitudes y puntos: </span>
                  {meta.points}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
