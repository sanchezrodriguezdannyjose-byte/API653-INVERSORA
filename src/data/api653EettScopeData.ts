export type PartidaAdmissibility = 'dentro_alcance' | 'condicional_sec8' | 'evaluar_gg';

export type PartidaDiscipline =
  | 'Integridad / API 653'
  | 'Ensayos NDT / QA-QC'
  | 'Mecánica / Soldadura'
  | 'Recubrimiento y Limpieza'
  | 'Ambiente / Residuos'
  | 'SCI / Seguridad SIHO'
  | 'Electricidad / Instrumentación';

export interface EettDocumentSummary {
  code: string;
  revision: string;
  revisionNote: string;
  issueDate: string;
  commissionStamp: string;
  title: string;
  tankTag: string;
  diameterM: number;
  heightM: number;
  product: string;
  roofType: string;
  coordinates: string;
  location: string;
  durationMonths: number;
  warrantyMonths: number;
  warrantyBasis: string;
  extensionNoticeDays: number;
  additionalWorkNoticeDays: number;
  totalPdfPages: number;
  pdfAssetPath: string;
  structureSummary: Array<{ range: string; title: string; notes: string }>;
  approvals: Array<{ stage: string; name: string; role: string }>;
  coatingSystems: Array<{
    code: string;
    service: string;
    surfacePrep: string;
    layers: string;
    totalDft: string;
    chlorideLimit: string;
    color: string;
  }>;
  sec8ClauseText: string;
}

export interface EettBoqChapterSummary {
  chapter: string;
  title: string;
  itemRange: string;
  itemCount: number;
  keyUnits: string;
  keyQuantities: string;
  coatingOrNorm: string;
  observations: string;
}

export interface EettDiscrepancyItem {
  id: string;
  ref: string;
  locationInPdf: string;
  severity: 'alta' | 'media' | 'observacion';
  finding: string;
  impactOnScope: string;
  recommendedAction: string;
}

export interface EettScopeLimitItem {
  id: string;
  area: string;
  dentroAlcance: string;
  fueraAlcance: string;
  clauseRef: string;
}

export interface ProposedNewPartida {
  id: string;
  suggestedCode: string;
  chapterRef: string;
  discipline: PartidaDiscipline;
  title: string;
  description: string;
  unit: string;
  defaultQty: number;
  eettRef: string;
  api653Ref: string;
  admissibility: PartidaAdmissibility;
  paymentBasis: string;
  deliverables: string;
  technicalJustification: string;
  isCustom?: boolean;
}

export const EETT_UNIT_OPTIONS = [
  'act',
  'm',
  'm²',
  'm³',
  'm³×km',
  'kg',
  'und',
  'día',
  'pza',
  'placa',
  'mes',
] as const;

export const EETT_DISCIPLINE_OPTIONS: PartidaDiscipline[] = [
  'Integridad / API 653',
  'Ensayos NDT / QA-QC',
  'Mecánica / Soldadura',
  'Recubrimiento y Limpieza',
  'Ambiente / Residuos',
  'SCI / Seguridad SIHO',
  'Electricidad / Instrumentación',
];

export const EETT_CHAPTER_OPTIONS = [
  { code: '6.1', label: '6.1 Movilización y Desmovilización' },
  { code: '6.2', label: '6.2 Inertización y Limpieza Interna' },
  { code: '6.3', label: '6.3 Juntas Bridadas y Aislamiento Catódico' },
  { code: '6.4', label: '6.4 Desmontaje de Válvulas' },
  { code: '6.5', label: '6.5 Mantenimiento de Válvulas' },
  { code: '6.6', label: '6.6 Suministro Disco de Ruptura' },
  { code: '6.7', label: '6.7 Instalación Válvulas y Disco' },
  { code: '6.8', label: '6.8 Cuerpo Lado Interno' },
  { code: '6.9', label: '6.9 Cuerpo Lado Externo' },
  { code: '6.10', label: '6.10 Piso' },
  { code: '6.11', label: '6.11 Techo Lado Externo' },
  { code: '6.12', label: '6.12 Techo Lado Interno' },
  { code: '6.13', label: '6.13 Escalera Espiral y Plataforma' },
  { code: '6.14', label: '6.14 Baranda Perimetral' },
  { code: '6.15', label: '6.15 Tuberías Asociadas' },
  { code: '6.16', label: '6.16 Plataforma de Maniobra' },
  { code: '6.17', label: '6.17 Sistema Contra Incendios' },
  { code: '6.18', label: '6.18 Obras Eléctricas e Instrumentación' },
  { code: '6.19', label: '6.19 Obras Civiles' },
  { code: '6.20', label: '6.20 Tablas de Capacidad' },
] as const;

export const ADMISSIBILITY_META: Record<
  PartidaAdmissibility,
  { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
  dentro_alcance: {
    label: 'Dentro de alcance EETT',
    shortLabel: 'En alcance',
    description:
      'Exigido expresamente por cláusulas de GTEC-IM-ET-2023-009 Rev. 4 y/o API 653, sin renglón de pago independiente en los cómputos métricos base.',
    badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  condicional_sec8: {
    label: 'Condicional · Req. aprobación escrita (Sec. 8)',
    shortLabel: 'Condicional Sec. 8',
    description:
      'Sujeto a hallazgos de inspección (UT, LFET/MFL, NDT o estado físico). Requiere evaluación técnica y autorización escrita previa de PDVSA.',
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  evaluar_gg: {
    label: 'Evaluar GG vs. partida dedicada',
    shortLabel: 'Evaluar GG',
    description:
      'Requisito obligatorio de SIHO, calidad o medio ambiente que debe aclararse en mesa técnica si queda prorrateado en Gastos Generales o en partida específica.',
    badgeClass: 'border-sky-300 bg-sky-50 text-sky-900',
  },
};

export const EETT_DOCUMENT_SUMMARY: EettDocumentSummary = {
  code: 'GTEC-IM-ET-2023-009',
  revision: 'Rev. 4',
  revisionNote: 'Incorporación de partidas del sistema contra incendio',
  issueDate: '07/02/2025',
  commissionStamp: '16 SEP 2025 · Comisión Única de Contratación',
  title: 'Mantenimiento Correctivo del Tanque T23-01 PD Guatire, Estado Miranda',
  tankTag: 'T23-01',
  diameterM: 33.53,
  heightM: 14.63,
  product: 'Diésel',
  roofType: 'Cónico',
  coordinates: '10.49049 N, -66.55672 E',
  location: 'Planta de Distribución Guatire, Mun. Zamora, Edo. Miranda',
  durationMonths: 7,
  warrantyMonths: 12,
  warrantyBasis: 'Post-aceptación (Art. 1637 Código Civil)',
  extensionNoticeDays: 15,
  additionalWorkNoticeDays: 7,
  totalPdfPages: 250,
  pdfAssetPath: '/assets/aistudio/EETT_TKO1_GTR_2__8b6327ce.pdf',
  structureSummary: [
    {
      range: 'Págs. 1–11',
      title: 'Cómputos Métricos (Cap. 6.1 al 6.20)',
      notes: 'Listado oficial base de partidas, unidades y cantidades (páginas pares en blanco).',
    },
    {
      range: 'Págs. 13–108',
      title: 'Alcance, Medición y Forma de Pago',
      notes: '96 páginas con criterios de ejecución, condiciones de aceptación y hitos porcentuales de pago.',
    },
    {
      range: 'Págs. 109–249',
      title: 'Especificaciones Técnicas y Anexo A',
      notes: '141 páginas normativas (Secc. 1–21): soldadura, NDT, pintura, SIHO, ambiente y etiquetas TML (pág. 249).',
    },
  ],
  approvals: [
    { stage: 'Elaboró', name: 'José Machado', role: 'Supervisor de Mantenimiento' },
    { stage: 'Revisó (Gcia. Técnica)', name: 'Jonathan Nieto / Alexander Vanegas', role: 'Gerencia Técnica' },
    { stage: 'Revisó (Ambiente)', name: 'Bernardet Fajardo', role: 'Ambiente' },
    { stage: 'Revisó (SI-HO)', name: 'Dimas Chirinos', role: 'Seguridad Industrial e Higiene Ocupacional' },
    { stage: 'Aprobó', name: 'Jonathan Nieto / Francisco Mata / Gregory Soriano', role: 'Gerencia Plantas y Poliductos' },
  ],
  coatingSystems: [
    {
      code: 'Sistema 14B (PDVSA O-201)',
      service: 'Inmersión — Fondo, pared interna y techo interno / estructura',
      surfacePrep: 'Limpieza abrasiva a metal blanco NACE 1 / SSPC-SP5',
      layers: '2 capas × 8 mils epóxico 100% sólidos',
      totalDft: '16 mils (EPS) + Holiday Detector 100% piso',
      chlorideLimit: '≤ 10 ppm abrasivo · 0–3 µg/cm² superficie (riesgo bajo)',
      color: 'Sistema de inmersión (según ficha técnica aprobada)',
    },
    {
      code: 'Sistema 9B (PDVSA O-201)',
      service: 'Atmosférico externo — Cuerpo, techo, escaleras, tuberías, SCI',
      surfacePrep: 'Limpieza abrasiva comercial/casi blanco según EETT Cap. 6.9–6.17',
      layers: '4 mils epoxi + 4 mils epoxi alto espesor + 2 mils poliuretano',
      totalDft: '10 mils (EPS)',
      chlorideLimit: '≤ 10 ppm abrasivo · ≤ 3 µg/cm² superficie',
      color: 'Gris RAL 7001 / Baranda RAL 1003 / SCI Rojo RAL 3001 / Aluminio difuso',
    },
  ],
  sec8ClauseText:
    'Según Sección 8 (Trabajos Adicionales, PDF pág. 117) y pág. 173 (65/141) de GTEC-IM-ET-2023-009 Rev. 4: ningún trabajo adicional, partida nueva ni aumento de cantidad podrá ejecutarse ni reconocerse sin notificación previa (mínimo 1 semana) y autorización escrita expresa del Representante de PDVSA / Comisión Única de Contratación. La creación de partidas propuestas en este módulo constituye soporte técnico-contractual para evaluación y aprobación previa.',
};

export const EETT_BOQ_CHAPTERS: EettBoqChapterSummary[] = [
  {
    chapter: '6.1',
    title: 'Movilización y Desmovilización',
    itemRange: '6.1.1 – 6.1.3',
    itemCount: 3,
    keyUnits: 'act',
    keyQuantities: 'Instalación (1), Desmovilización (1), 2 tráilers 16 m² (1)',
    coatingOrNorm: 'Pago 70%/30% en 6.1.3',
    observations: 'No separa ambulancia permanente ni radios intrínsecamente seguros.',
  },
  {
    chapter: '6.2',
    title: 'Inertización y Limpieza Interna',
    itemRange: '6.2.1 – 6.2.7',
    itemCount: 7,
    keyUnits: 'act, día, m³×km, m³',
    keyQuantities: 'Cuadrilla 8 pax (30 d), vacuum máx. 400 km (124.000 m³×km), lodos (310 m³), lavado SP-1 (4.050 m²)',
    coatingOrNorm: 'API 2015 / 2217A · MINEC Dec. 2635 Art. 49/50 · SSPC-SP1',
    observations: 'Verificar área real de lavado (4.050 m² vs. ~3.324 m² netos). Falta partida para aguas/efluentes hidrocarburados (Dec. 883).',
  },
  {
    chapter: '6.3',
    title: 'Juntas Bridadas y Aislamiento Catódico',
    itemRange: '6.3.1 – 6.3.17',
    itemCount: 17,
    keyUnits: 'und / juego / kit',
    keyQuantities: 'Espárragos A193 B7/A194 2H, empacaduras fibra 1/8", espirometálicas 304L, 3 kits RF tipo F (8", 14", 16")',
    coatingOrNorm: 'ASME B16.5 / B16.20',
    observations: 'Discrepancia en 6.3.3 (NPS 12"): imprime Ø 5/8" en vez de Ø 7/8".',
  },
  {
    chapter: '6.4',
    title: 'Desmontaje de Válvulas',
    itemRange: '6.4.1 – 6.4.9',
    itemCount: 9,
    keyUnits: 'und',
    keyQuantities: 'Alivio 1" (2), comp. 1" (4), comp. 2" (1), bola 6" (1), comp. 6" (1), comp. 8" (1), check 8" (1), comp. 14" (1), comp. 16" (1)',
    coatingOrNorm: 'ANSI 150# / 800#',
    observations: 'Base para cruce contra mantenimiento (6.5) e instalación (6.7).',
  },
  {
    chapter: '6.5',
    title: 'Mantenimiento de Válvulas',
    itemRange: '6.5.1 – 6.5.9',
    itemCount: 9,
    keyUnits: 'und',
    keyQuantities: 'Misma lista de 6.4 salvo 6.5.3 compuerta 2" = 4 und',
    coatingOrNorm: 'API 598 / pruebas banco',
    observations: 'Discrepancia: 6.5.3 marca 4 und vs. 1 und en 6.4.3 y 6.7.3.',
  },
  {
    chapter: '6.6',
    title: 'Suministro Disco de Ruptura',
    itemRange: '6.6.1',
    itemCount: 1,
    keyUnits: 'und',
    keyQuantities: 'Disco Ø 8" (19–23 psi) con portadisco (1)',
    coatingOrNorm: 'NFPA 11',
    observations: 'Suministro separado de la instalación (6.7.10).',
  },
  {
    chapter: '6.7',
    title: 'Instalación Válvulas y Disco de Ruptura',
    itemRange: '6.7.1 – 6.7.10',
    itemCount: 10,
    keyUnits: 'und',
    keyQuantities: '9 válvulas + disco 8" (1)',
    coatingOrNorm: 'ASME PCC-1 torqueo',
    observations: '6.7.3 marca 1 und de válvula compuerta 2".',
  },
  {
    chapter: '6.8',
    title: 'Cuerpo Lado Interno',
    itemRange: '6.8.1 – 6.8.4',
    itemCount: 4,
    keyUnits: 'm², m',
    keyQuantities: 'Relleno picaduras (2 m²), cordones (10 m), SP-5 (1.550 m²), epoxi 16 mils (1.550 m²)',
    coatingOrNorm: 'Sistema 14B · PDVSA O-201',
    observations: 'No incluye UT de envolvente/TML, RT de reparaciones ni inserto condicional de virola.',
  },
  {
    chapter: '6.9',
    title: 'Cuerpo Lado Externo',
    itemRange: '6.9.1 – 6.9.5',
    itemCount: 5,
    keyUnits: 'm, m², act',
    keyQuantities: 'Cordones (5 m), abrasivo (1.550 m²), epoxi (1.550 m²), poliuretano RAL 7001 (1.550 m²), rotulación (1 act)',
    coatingOrNorm: 'Sistema 9B · PDVSA O-201',
    observations: 'No incluye placa metálica API 653 (nameplate) ni disposición de arena usada.',
  },
  {
    chapter: '6.10',
    title: 'Piso',
    itemRange: '6.10.1 – 6.10.11',
    itemCount: 11,
    keyUnits: 'm², m³, kg, m',
    keyQuantities: 'LFET/MFL (900 m²), remoción FV (1.100 m²), incineración FV (8 m³), A-36 3/8" (500 kg), MT pared-fondo (106 m), SP-5 + 14B (900 m²)',
    coatingOrNorm: 'Sistema 14B · API 653 Sec. 9/12',
    observations: 'No tiene renglones propios para Vacuum Box, RT anular (21.15.2.1), PT ni Holiday 100%.',
  },
  {
    chapter: '6.11',
    title: 'Techo Lado Externo',
    itemRange: '6.11.1 – 6.11.7',
    itemCount: 7,
    keyUnits: 'kg, m, m², und',
    keyQuantities: 'Planchas A-36 1/4" (300 kg), cordones (15 m), abrasivo + 9B (900 m²), 2 venteos Shand & Jurs 10"/12"',
    coatingOrNorm: 'Sistema 9B · RAL 7001',
    observations: 'Error editorial pág. 75: 6.11.3 indica unidad m³ en lugar de m².',
  },
  {
    chapter: '6.12',
    title: 'Techo Lado Interno',
    itemRange: '6.12.1 – 6.12.5',
    itemCount: 5,
    keyUnits: 'kg, m, m²',
    keyQuantities: 'Remoción/inst. vigas IPN-200 (350 kg), cordones (20 m), SP-5 + epoxi 14B (2.600 m²)',
    coatingOrNorm: 'Sistema 14B · PDVSA O-201',
    observations: 'Falta verificación UT de techo/soportería si se requiere sustitución adicional.',
  },
  {
    chapter: '6.13',
    title: 'Escalera Espiral y Plataforma de Medición',
    itemRange: '6.13.1 – 6.13.3',
    itemCount: 3,
    keyUnits: 'm²',
    keyQuantities: 'Limpieza, epoxi y poliuretano (60 m² c/u)',
    coatingOrNorm: 'Sistema 9B',
    observations: 'No incluye reparación estructural menor de peldaños/pasamanos si presenta corrosión.',
  },
  {
    chapter: '6.14',
    title: 'Baranda Perimetral',
    itemRange: '6.14.1 – 6.14.3',
    itemCount: 3,
    keyUnits: 'm²',
    keyQuantities: 'Limpieza, epoxi y poliuretano RAL 1003 (15 m² c/u)',
    coatingOrNorm: 'Sistema 9B · Amarillo RAL 1003',
    observations: 'Sin renglón de sustitución condicional de tramos corroídos.',
  },
  {
    chapter: '6.15',
    title: 'Tuberías Asociadas',
    itemRange: '6.15.1 – 6.15.3',
    itemCount: 3,
    keyUnits: 'm²',
    keyQuantities: 'Tuberías 16", 14", 8", 6" (125 m² c/u)',
    coatingOrNorm: 'Sistema 9B · Aluminio difuso + flechas',
    observations: 'No contempla UT en líneas de proceso ni prueba hidrostática separada.',
  },
  {
    chapter: '6.16',
    title: 'Plataforma de Maniobra de Válvulas',
    itemRange: '6.16.1 – 6.16.3',
    itemCount: 3,
    keyUnits: 'm²',
    keyQuantities: 'Limpieza, epoxi y poliuretano (35 m² c/u)',
    coatingOrNorm: 'Sistema 9B',
    observations: 'Cubre protección anticorrosiva superficial.',
  },
  {
    chapter: '6.17',
    title: 'Sistema Contra Incendios (Rev. 4)',
    itemRange: '6.17.1 – 6.17.3',
    itemCount: 3,
    keyUnits: 'act',
    keyQuantities: 'Arreglo prueba espuma 4" (1), adecuación 8"→4" + Storz 5" (1), mtto PHB + 3 check 8" (1)',
    coatingOrNorm: 'Sistema 9B · Rojo RAL 3001 · NFPA 11',
    observations: 'Sin partida independiente de comisionamiento / prueba hidrostática y flujo SCI.',
  },
  {
    chapter: '6.18',
    title: 'Obras Eléctricas e Instrumentación',
    itemRange: '6.18.1 – 6.18.4',
    itemCount: 4,
    keyUnits: 'und, act',
    keyQuantities: 'Soldadura exotérmica (6 und), desm./inst. nivel alto/bajo (2 act), alumbrado 5 reflectores 400W + bancada 150 m (1 act)',
    coatingOrNorm: 'Pago 30/20/30/20% en 6.18.4',
    observations: 'Numeración duplicada en BOQ pág. 11 (impreso como 6.17.1–6.17.4). Sin medición certificada de puesta a tierra.',
  },
  {
    chapter: '6.19',
    title: 'Obras Civiles',
    itemRange: '6.19.1',
    itemCount: 1,
    keyUnits: 'm',
    keyQuantities: 'Sellador elástico tipo Sika junta plato anular–berma (106 m)',
    coatingOrNorm: 'Sello perimetral',
    observations: 'Impreso como 6.18/6.18.1 en BOQ pág. 11; corregido a 6.19.1 en pág. 106.',
  },
  {
    chapter: '6.20',
    title: 'Tablas de Capacidad de Almacenamiento',
    itemRange: '6.20.1',
    itemCount: 1,
    keyUnits: 'act',
    keyQuantities: 'Recertificación / aforo (1 act)',
    coatingOrNorm: 'API 2550 / MPPEYP · Pago 50%/50%',
    observations: 'Depende de datos finales de geometría / redondez y asentamientos.',
  },
];

export const EETT_DISCREPANCIES: EettDiscrepancyItem[] = [
  {
    id: 'disc-01',
    ref: 'Partida 6.3.3 (NPS 12")',
    locationInPdf: 'BOQ pág. 1 · Alcance pág. 42',
    severity: 'alta',
    finding:
      'Los espárragos del venteo libre NPS 12" indican Ø 5/8" × 4-3/4", mientras 6.3.2 (NPS 10") indica Ø 7/8" × 4-3/4".',
    impactOnScope:
      'Según ASME B16.5 Clase 150#, NPS 12" requiere espárragos de Ø 7/8" (12 pernos), no Ø 5/8". Riesgo de suministro incorrecto.',
    recommendedAction: 'Solicitar aclaratoria escrita de PDVSA antes de compra y ajuste de especificación si procede.',
  },
  {
    id: 'disc-02',
    ref: 'Partida 6.5.3 vs. 6.4.3 / 6.7.3',
    locationInPdf: 'BOQ págs. 3–5',
    severity: 'alta',
    finding:
      'Mantenimiento de válvula compuerta 2" (6.5.3) computa 4 und, mientras su desmontaje (6.4.3) e instalación (6.7.3) computan solo 1 und.',
    impactOnScope: 'Desbalance de cantidades contractuales (3 válvulas sin desmontaje/instalación o sobrecómputo en 6.5.3).',
    recommendedAction: 'Levantar conteo físico en campo con Operaciones Guatire y emitir acta de conciliación.',
  },
  {
    id: 'disc-03',
    ref: 'Partida 6.11.3 (Limpieza Techo)',
    locationInPdf: 'PDF pág. 75 vs. BOQ pág. 7',
    severity: 'media',
    finding: 'En la descripción de medición/pago (pág. 75) figura unidad «m³» en vez de «m²» para limpieza abrasiva de techo externo.',
    impactOnScope: 'Ambigüedad documental en la unidad de valuación para un renglón de superficie (900 m²).',
    recommendedAction: 'Formalizar fe de erratas en minuta técnica fijando unidad «m²».',
  },
  {
    id: 'disc-04',
    ref: 'Numeración Cap. 6.18 y 6.19',
    locationInPdf: 'BOQ pág. 11 vs. págs. 103–106',
    severity: 'observacion',
    finding:
      'En BOQ pág. 11, Obras Eléctricas aparece con ítems 6.17.1–6.17.4 (duplicando SCI) y Obras Civiles como 6.18/6.18.1 en lugar de 6.19/6.19.1.',
    impactOnScope: 'Riesgo de cruces erróneos al referenciar partidas en valuaciones, órdenes de cambio o nuevas partidas.',
    recommendedAction: 'Usar la numeración corregida de págs. 103–106 (6.18.1–6.18.4 y 6.19.1) en toda correspondencia.',
  },
  {
    id: 'disc-05',
    ref: 'Partida 6.2.7 (Lavado SSPC-SP1)',
    locationInPdf: 'BOQ pág. 1 · PDF pág. 40',
    severity: 'media',
    finding:
      'El BOQ refiere «paredes» (4.050 m²), pero pág. 40 incluye «pared, piso y techo internamente». Geométricamente: pared ≈1.541 m² + piso ≈883 m² + techo ≈900 m² ≈ 3.324 m².',
    impactOnScope: 'Diferencia entre texto de alcance y área neta calculada (4.050 m² cubre ~22% extra, posible estructura interna/vigas).',
    recommendedAction: 'Definir acta de medición topográfica/real de áreas internas incluyendo vigas IPN-200.',
  },
  {
    id: 'disc-06',
    ref: 'Secc. 21.15.2.1 vs. 6.10.9 (NDT)',
    locationInPdf: 'PDF pág. 243 vs. BOQ pág. 7',
    severity: 'alta',
    finding:
      'La EETT Secc. 21.15.2.1 exige radiografía (RT) en soldaduras radiales anulares y líquidos penetrantes (PT) en pared-fondo, pero 6.10.9 solo paga partículas magnéticas (MT) 106 m.',
    impactOnScope: 'Ensayos obligatorios de código y EETT sin renglón de pago independiente en cómputos métricos.',
    recommendedAction: 'Incorporar partidas específicas de RT, PT y Vacuum Box (PN-653-06 a PN-653-08).',
  },
  {
    id: 'disc-07',
    ref: 'Drenaje de techo (Secc. 2)',
    locationInPdf: 'PDF pág. 15 vs. BOQ págs. 1–11',
    severity: 'media',
    finding:
      'La Sección 2 (Alcance) menciona atención al sistema de drenaje de techo, pero no existe partida correspondiente en los Cómputos Métricos.',
    impactOnScope: 'Si el tanque requiere intervención en drenajes/sumidero (condicional por ser techo cónico o bajantes), no hay partida para valuar.',
    recommendedAction: 'Verificar en sitio e incorporar partida condicional PN-653-15 solo si aplica físicamente.',
  },
  {
    id: 'disc-08',
    ref: 'Etiquetas NDT / TML (Anexo A)',
    locationInPdf: 'PDF pág. 249 vs. BOQ págs. 1–11',
    severity: 'observacion',
    finding: 'El Anexo A incorpora referencia de etiquetas Russell Fraser TML para inspección UT, pero sin partida de medición UT ni etiquetado.',
    impactOnScope: 'Imposible documentar puntos TML trazables para Dossier API 653 Sec. 13 sin actividad específica.',
    recommendedAction: 'Proponer partida PN-653-01 (Mapeo UT + Etiquetado TML Anexo A).',
  },
  {
    id: 'disc-09',
    ref: 'Sales solubles / Cloruros',
    locationInPdf: '6.8.3 / 6.10.10 / Tabla 1 pág. 211',
    severity: 'observacion',
    finding:
      'Las partidas fijan ≤ 10 ppm en arena y ≤ 3 µg/cm² en superficie interna; Tabla 1 (pág. 211) clasifica 0–3 µg/cm² como riesgo bajo en inmersión.',
    impactOnScope: 'Exige verificación documentada por laboratorio/kit en campo (SSPC Guide 15) previo a pintar.',
    recommendedAction: 'Asegurar inclusión formal de ensayos Pull-Off + cloruros (PN-653-10).',
  },
];

export const EETT_SCOPE_LIMITS: EettScopeLimitItem[] = [
  {
    id: 'lim-01',
    area: 'Inspección e Integridad API 653',
    dentroAlcance:
      'LFET/MFL piso + UT respaldo (6.10.1), UT envolvente/techo/boquillas + TML Anexo A, topografía de asentamientos Anexo B, verticalidad/redondez y dossier FFS/As-Built.',
    fueraAlcance:
      'Rediseño estructural completo, estudios geotécnicos de suelo profundos o recertificación para cambio de producto/temperatura de diseño fuera de diésel.',
    clauseRef: 'Sec. 3.9–3.11 · 21.19.1 · Anexo A · API 653 §4/§6/Anexo B',
  },
  {
    id: 'lim-02',
    area: 'Reparaciones Mecánicas y Metálicas',
    dentroAlcance:
      'Planchas A/SA-36 piso 3/8" (500 kg base), techo 1/4" (300 kg), vigas IPN-200 (350 kg), relleno picaduras, cordones e insertos puntuales condicionales autorizados por UT.',
    fueraAlcance:
      'Reemplazo total de techo cónico, sustitución de anillos/virolas completas > 50%, instalación de doble fondo RPB o reconstrucción total del tanque.',
    clauseRef: 'Cap. 6.8–6.12 · Sec. 21.15.3 · API 653 §9/§10',
  },
  {
    id: 'lim-03',
    area: 'Ensayos No Destructivos y Pruebas',
    dentroAlcance:
      'MT unión piso-pared (6.10.9), RT en uniones anulares/reparaciones, PT, Vacuum Box en solapes, Holiday 100%, Pull-Off, cloruros y prueba hidrostática/estanqueidad.',
    fueraAlcance:
      'Ensayos avanzados no requeridos por norma ni EETT (ej. emisión acústica en línea o PAUT/TOFD masivo) sin autorización escrita.',
    clauseRef: 'Sec. 15 · 21.3 · 21.6–21.10 · API 653 §12',
  },
  {
    id: 'lim-04',
    area: 'Residuos Peligrosos y Ambiente',
    dentroAlcance:
      'Caracterización, recolección, transporte y disposición final de lodos (6.2.3–6.2.6), fibra de vidrio (6.10.3), arena abrasiva usada, efluentes de lavado y envases/EPP contaminados.',
    fueraAlcance:
      'Remediación de suelos contaminados externos al cubeto/tanque o pasivos ambientales históricos previos al servicio.',
    clauseRef: 'Cap. 6.2 · 6.10.3 · Dec. 2635 / Dec. 883 · RACDA',
  },
  {
    id: 'lim-05',
    area: 'SCI, Electricidad y SIHO',
    dentroAlcance:
      'Adecuaciones SCI (6.17.1–6.17.3) + prueba de flujo/hermeticidad, soldadura exotérmica (6.18.1) + medición puesta a tierra, alumbrado, instrumentación de nivel y señalización.',
    fueraAlcance:
      'Construcción de red contra incendio general de la planta, subestaciones eléctricas, nuevos tableros principales o telemetría SCADA corporativa.',
    clauseRef: 'Cap. 6.17–6.18 · Sec. 16–17 · NFPA 11/25 · API 2003',
  },
];

export const PROPOSED_NEW_PARTIDAS: ProposedNewPartida[] = [
  {
    id: 'pn-01',
    suggestedCode: 'PN-653-01',
    chapterRef: '6.8',
    discipline: 'Integridad / API 653',
    title: 'Medición de espesores por ultrasonido (UT) en envolvente, techo, boquillas y etiquetado TML',
    description:
      'Levantamiento de espesores por UT barrido/puntos cardinales en todas las virolas, techo cónico, boquillas y tuberías asociadas, incluyendo suministro y fijación de etiquetas TML permanentes tipo Russell Fraser según Anexo A.',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Anexo A (PDF pág. 249) · Secc. 21.19.1',
    api653Ref: 'API 653 Sec. 4.3, 6.3 y 6.4',
    admissibility: 'dentro_alcance',
    paymentBasis: '50% al entregar matriz UT + mapa TML en sitio · 50% al aprobar informe API 653.',
    deliverables: 'Plano desplegado de puntos TML, reporte UT calibrado, tabla de t_min y tasa de corrosión.',
    technicalJustification:
      'El Anexo A exige etiquetado TML para trazabilidad UT pero el BOQ solo incluye LFET/MFL en piso (6.10.1), omitiendo envolvente, techo y boquillas.',
  },
  {
    id: 'pn-02',
    suggestedCode: 'PN-653-02',
    chapterRef: '6.10',
    discipline: 'Integridad / API 653',
    title: 'Levantamiento topográfico de asentamientos (borde, fuera de plano y depresiones internas)',
    description:
      'Estudio altimétrico con estación total/nivel óptico en perímetro exterior (mín. 32 estaciones cada ≤10 m), borde del plato anular y malla interna del fondo antes y después de la prueba hidrostática.',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Secc. 3.9 (pág. 112) · Secc. 21.19.1',
    api653Ref: 'API 653 Anexo B (B.2.2, B.2.3, B.3)',
    admissibility: 'dentro_alcance',
    paymentBasis: '100% contra entrega de informe topográfico, gráficas cosenoidales y verificación de límites.',
    deliverables: 'Cartera topográfica, gráfica de asentamiento diferencial/planar, evaluación de depresiones.',
    technicalJustification:
      'Indispensable para validar integridad del fondo y cimentación previo a puesta en servicio y como entrada de la recertificación de tablas (6.20.1).',
  },
  {
    id: 'pn-03',
    suggestedCode: 'PN-653-03',
    chapterRef: '6.9',
    discipline: 'Integridad / API 653',
    title: 'Control de verticalidad (plomada), redondez y distorsiones peaking / banding',
    description:
      'Medición geométrica de plomada (tolerancia ≤ H/100 máx. 5"), radios por anillo a 1 pie sobre fondo y perfil peaking/banding con galgas curvas en costuras verticales y horizontales reparadas.',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Secc. 3.9 (PDF pág. 112)',
    api653Ref: 'API 653 Sec. 10.5.2, 10.5.3 y 10.5.4',
    admissibility: 'dentro_alcance',
    paymentBasis: '100% contra reporte geométrico firmado por Inspector API 653.',
    deliverables: 'Planilla de desviaciones por anillo/estación, registro fotográfico de galgas.',
    technicalJustification:
      'Asegura estabilidad estructural frente a cargas de producto, viento y posibles efectos de soldaduras correctivas en envolvente.',
  },
  {
    id: 'pn-04',
    suggestedCode: 'PN-653-04',
    chapterRef: '6.8',
    discipline: 'Mecánica / Soldadura',
    title: 'Reemplazo puntual de sección / inserto de envolvente o placa refuerzo boquilla ASTM A-36',
    description:
      'Suministro, corte, rolado, biselado, montaje y soldadura de insertos puntuales (flush patch o reemplazo parcial con esquinas redondeadas R≥2"/6") en zonas con espesor < t_min dictaminadas por UT.',
    unit: 'kg',
    defaultQty: 350,
    eettRef: 'Secc. 21.15.3 (PDF pág. 243)',
    api653Ref: 'API 653 Sec. 9.2, 9.3 y 9.8',
    admissibility: 'condicional_sec8',
    paymentBasis: 'Por peso neto instalado y aprobado por NDT (kg). Solo ejecutable con autorización escrita Sec. 8.',
    deliverables: 'Certificado de calidad MTC ASTM A-36, plano as-built de inserto, trazabilidad WPS/WPQ y RT 100%.',
    technicalJustification:
      'La EETT prevé reparaciones estructurales según hallazgos, pero el BOQ no contempla kg de acero para envolvente (solo 500 kg en piso y 300 kg en techo).',
  },
  {
    id: 'pn-05',
    suggestedCode: 'PN-653-05',
    chapterRef: '6.20',
    discipline: 'Integridad / API 653',
    title: 'Evaluación formal de Idoneidad para el Servicio (FFS) y Dossier As-Built API 653 Sec. 13',
    description:
      'Integración técnica final: cálculo de t_min, MRT, vida remanente, próxima fecha de inspección interna/externa, evaluación de fractura frágil (Sec. 5) y compilación digital/impresa del Data Book permanente.',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Secc. 3.10–3.11 (PDF pág. 112)',
    api653Ref: 'API 653 Sec. 4, 5, 6 y 13.2',
    admissibility: 'dentro_alcance',
    paymentBasis: '100% a la entrega y aceptación formal del Dossier completo por Gerencia Técnica PDVSA.',
    deliverables: 'Data Book físico/digital, informe FFS firmado API 653, cronograma de próximas inspecciones.',
    technicalJustification:
      'Consolida el cumplimiento normativo y contractual necesario para liberar el tanque a operación segura.',
  },
  {
    id: 'pn-06',
    suggestedCode: 'PN-653-06',
    chapterRef: '6.10',
    discipline: 'Ensayos NDT / QA-QC',
    title: 'Examen radiográfico (RT) en soldaduras a tope de pared, anulares y reparaciones',
    description:
      'Toma, revelado/digitalización, interpretación por Nivel II ASNT y reporte de radiografías industriales en juntas radiales anulares, intersecciones en T e insertos de envolvente.',
    unit: 'placa',
    defaultQty: 40,
    eettRef: 'Secc. 21.8 (págs. 227–228) · Secc. 21.15.2.1 (pág. 243)',
    api653Ref: 'API 653 Sec. 12.2 · ASME Sec. V Art. 2',
    admissibility: 'dentro_alcance',
    paymentBasis: 'Por placa radiográfica aprobada y entregada con su interpretación firmada.',
    deliverables: 'Placas/imágenes digitales, croquis de ubicación radiográfica, certificado Nivel II y dosimetría.',
    technicalJustification:
      'Exigido textualmente en Secc. 21.15.2.1 para juntas radiales anulares pero omitido en el listado de cómputos métricos 6.10.',
  },
  {
    id: 'pn-07',
    suggestedCode: 'PN-653-07',
    chapterRef: '6.10',
    discipline: 'Ensayos NDT / QA-QC',
    title: 'Prueba de caja de vacío (Vacuum Box) en cordones de piso y techo',
    description:
      'Ensayo de estanqueidad con solución jabonosa y caja de vacío (mín. 3–5 psig) sobre todos los cordones nuevos, solapes de parches A-36 (6.10.6 / 6.11.1) y cordones reparados (6.10.8 / 6.11.2).',
    unit: 'm',
    defaultQty: 120,
    eettRef: 'Secc. 21.6 (PDF pág. 225)',
    api653Ref: 'API 653 Sec. 12.1.7 · API 650 8.6',
    admissibility: 'dentro_alcance',
    paymentBasis: 'Por metro lineal efectivamente probado, inspeccionado y liberado sin fugas.',
    deliverables: 'Registro de tramos ensayados, calibración de vacuómetro y actas de liberación QA/QC.',
    technicalJustification:
      'La EETT Secc. 21.6 y API 653 exigen Vacuum Box en juntas de fondo; el BOQ no contiene renglón de pago para este ensayo.',
  },
  {
    id: 'pn-08',
    suggestedCode: 'PN-653-08',
    chapterRef: '6.10',
    discipline: 'Ensayos NDT / QA-QC',
    title: 'Inspección por líquidos penetrantes (PT) en uniones reparadas, picaduras y pared-fondo',
    description:
      'Ensayo PT visible o fluorescente en zonas de relleno de picaduras (6.8.1 / 6.10.7), extremos de cordones reparados y unión piso-pared como complemento exigido por Secc. 21.15.2.1.',
    unit: 'm',
    defaultQty: 130,
    eettRef: 'Secc. 21.10 (pág. 231) · Secc. 21.15.2.1 (pág. 243)',
    api653Ref: 'API 653 Sec. 12.1 · ASME Sec. V Art. 6',
    admissibility: 'dentro_alcance',
    paymentBasis: 'Por metro lineal (o equivalente en área de parches/picaduras) evaluado y aprobado.',
    deliverables: 'Certificado de consumibles PT, calificación Nivel II y mapa de indicaciones.',
    technicalJustification:
      'La partida 6.10.9 cubre únicamente MT; la EETT Secc. 21.15.2.1 requiere también PT en uniones pared-fondo y zonas reparadas.',
  },
  {
    id: 'pn-09',
    suggestedCode: 'PN-653-09',
    chapterRef: '6.10',
    discipline: 'Recubrimiento y Limpieza',
    title: 'Inspección con detector de discontinuidades (Holiday Detector 100%) en sistema 14B',
    description:
      'Barrido eléctrico 100% de porosidad/pinholes con detector de alto/bajo voltaje calibrado (según espesor 16 mils) sobre fondo interno (900 m²) y primer metro inferior de envolvente interna (~105 m²).',
    unit: 'm²',
    defaultQty: 1005,
    eettRef: 'Cap. 6.10.11 · Secc. 21.3 (PDF pág. 215)',
    api653Ref: 'NACE SP0188 · API RP 652',
    admissibility: 'dentro_alcance',
    paymentBasis: 'Por m² inspeccionado, reparado (si aplica) y liberado con 0 fallas.',
    deliverables: 'Certificado de calibración Holiday, protocolo de voltaje, reporte de fallas y re-inspección.',
    technicalJustification:
      'Requisito crítico para garantizar continuidad dieléctrica del sistema epóxico 100% sólidos en servicio de inmersión.',
  },
  {
    id: 'pn-10',
    suggestedCode: 'PN-653-10',
    chapterRef: '6.8',
    discipline: 'Recubrimiento y Limpieza',
    title: 'Ensayos de adherencia Pull-Off (ASTM D4541) y sales solubles / cloruros (SSPC Guide 15)',
    description:
      'Ejecución certificada de pruebas de cloruros en abrasivo y sustrato previo a aplicación (≤10 ppm arena / ≤3 µg/cm² superficie) y ensayos de adherencia Pull-Off en testigos de pared, fondo y techo.',
    unit: 'und',
    defaultQty: 24,
    eettRef: 'Secc. 4 (pág. 22) · Secc. 21.2.3 Tabla 1 (pág. 211)',
    api653Ref: 'ASTM D4541 · SSPC Guide 15 · ISO 8502-6',
    admissibility: 'dentro_alcance',
    paymentBasis: 'Por punto de ensayo ejecutado, fotografiado y documentado en dossier QA/QC.',
    deliverables: 'Certificados de calibración de dinamómetro, registros de conductividad/cloruros y valores MPa/psi.',
    technicalJustification:
      'La EETT fija límites estrictos de cloruros y adherencia para garantizar garantía de 12 meses, sin partida específica en BOQ.',
  },
  {
    id: 'pn-11',
    suggestedCode: 'PN-653-11',
    chapterRef: '6.10',
    discipline: 'Ensayos NDT / QA-QC',
    title: 'Prueba hidrostática / estanqueidad del tanque (24 h) y líneas asociadas',
    description:
      'Planificación, llenado controlado por etapas (con monitoreo de asentamientos), permanencia de 24 h sin caída de nivel ni exudación en soldaduras/boquillas, drenaje seguro y pruebas en líneas de proceso.',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Secc. 3.9 (pág. 112) · Secc. 15 (pág. 193)',
    api653Ref: 'API 653 Sec. 12.3 (12.3.1 / 12.3.2)',
    admissibility: 'condicional_sec8',
    paymentBasis: '50% al alcanzar nivel de prueba con monitoreo asentamiento · 50% al aprobar 24 h y acta final.',
    deliverables: 'Protocolo de llenado/vaciado, curva de asentamiento durante prueba, acta de estanqueidad firmada.',
    technicalJustification:
      'Requerida por API 653 Sec. 12.3 si se ejecutan reparaciones mayores en envolvente/anular; sujeto a exención técnica o ejecución por Sec. 8.',
  },
  {
    id: 'pn-12',
    suggestedCode: 'PN-653-12',
    chapterRef: '6.8',
    discipline: 'Ensayos NDT / QA-QC',
    title: 'Prueba neumática de placas de refuerzo de boquillas (15 psi)',
    description:
      'Inyección de aire comprimido seco a 15 psi por orificio testigo (tell-tale hole 1/4" NPT) en todas las placas de refuerzo (repads) de bocas de visita y boquillas intervenidas, con verificación jabonosa y retapado con grasa.',
    unit: 'und',
    defaultQty: 12,
    eettRef: 'Secc. 21.15 · Control calidad soldadura',
    api653Ref: 'API 653 Sec. 12.1.6 · API 650 Sec. 7.3.5',
    admissibility: 'dentro_alcance',
    paymentBasis: 'Por placa de refuerzo probada, verificada sin fuga y protegida con tapón/masilla.',
    deliverables: 'Acta de prueba con registro de presión/tiempo y identificación de cada boquilla.',
    technicalJustification:
      'Garantiza hermeticidad de cámaras de refuerzo en penetraciones de envolvente previo a aplicar recubrimiento final.',
  },
  {
    id: 'pn-13',
    suggestedCode: 'PN-653-13',
    chapterRef: '6.8',
    discipline: 'Ambiente / Residuos',
    title: 'Recolección, transporte y disposición final de arena sílice / abrasivo contaminado (RACDA)',
    description:
      'Envasado en big-bags/tolvas cubiertas, caracterización, transporte autorizado MINEC/RACDA y disposición final controlada del abrasivo gastado procedente de limpieza SP-5 / 9B (~7.500 m² acumulados).',
    unit: 'm³',
    defaultQty: 110,
    eettRef: 'Cap. 6.8.3 / 6.9.2 / 6.10.10 / 6.11.3 · Dec. 2635',
    api653Ref: 'Buenas prácticas ambientales / API 2015',
    admissibility: 'condicional_sec8',
    paymentBasis: '50% al retiro certificado de planta · 50% al entregar manifiesto final de disposición MINEC.',
    deliverables: 'Hojas de seguridad, guías de seguimiento ambiental, manifiestos RACDA y acta de disposición.',
    technicalJustification:
      'El BOQ contempla disposición de lodos (6.2.6) y fibra de vidrio (6.10.3), pero omite el residuo sólido masivo generado por el granallado.',
  },
  {
    id: 'pn-14',
    suggestedCode: 'PN-653-14',
    chapterRef: '6.2',
    discipline: 'Ambiente / Residuos',
    title: 'Tratamiento y disposición final de aguas de lavado / efluentes hidrocarburados (Dec. 883)',
    description:
      'Succión, almacenamiento temporal, separación agua-hidrocarburo y disposición final o vertido tratado conforme al Decreto 883 para el agua desengrasante generada en lavado interno SSPC-SP1 (6.2.7).',
    unit: 'm³',
    defaultQty: 85,
    eettRef: 'Cap. 6.2.7 (pág. 39) · Secc. 21.11 · Dec. 883',
    api653Ref: 'API 2015 (gestión de efluentes de limpieza)',
    admissibility: 'condicional_sec8',
    paymentBasis: 'Por m³ efectivamente retirado/tratado con análisis de parámetros físico-químicos conforme.',
    deliverables: 'Resultados de laboratorio (pH, grasas y aceites, DQO/DBO), guía de transporte y acta de recepción.',
    technicalJustification:
      'El BOQ cuantifica únicamente los 310 m³ de lodos petrolizados (6.2.6), sin separar los efluentes líquidos del lavado químico 6.2.7.',
  },
  {
    id: 'pn-15',
    suggestedCode: 'PN-653-15',
    chapterRef: '6.11',
    discipline: 'Mecánica / Soldadura',
    title: 'Rehabilitación / mantenimiento de drenaje de techo y sumidero de fondo',
    description:
      'Inspección, limpieza interna, destape, sustitución de juntas/acoples y prueba de estanqueidad en sistema de drenaje o bajantes/sumidero del tanque T23-01 según condición hallada en campo.',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Secc. 2 Alcance (PDF pág. 15) · PDVSA 0603.1.204',
    api653Ref: 'API 653 Anexo C (C.1.2 / C.2.2)',
    admissibility: 'condicional_sec8',
    paymentBasis: '100% tras comprobación de flujo libre y hermeticidad. Condicional a verificación física.',
    deliverables: 'Informe fotográfico antes/después, protocolo de prueba de estanqueidad/drenaje.',
    technicalJustification:
      'La Sección 2 del documento anexo menciona explícitamente el drenaje de techo, pero no tiene partida asignada en los cómputos métricos.',
  },
  {
    id: 'pn-16',
    suggestedCode: 'PN-653-16',
    chapterRef: '6.8',
    discipline: 'Mecánica / Soldadura',
    title: 'Calificación de procedimientos de soldadura (WPS/PQR) y soldadores (WPQ) ASME Sec. IX',
    description:
      'Preparación de cupones, ensayos destructivos (tracción/doblez en laboratorio acreditado), emisión de PQR/WPS específicos para ASTM A-36 y calificación WPQ de soldadores antes de iniciar trabajos.',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Secc. 21.5 (PDF págs. 221–224)',
    api653Ref: 'API 653 Sec. 11.1 y 11.2 · ASME Sec. IX',
    admissibility: 'dentro_alcance',
    paymentBasis: '100% contra entrega de dossier WPS/PQR/WPQ avalado por Inspector CWI / PDVSA.',
    deliverables: 'Registros WPS, PQR con resultados de laboratorio, lista y carnets WPQ vigentes.',
    technicalJustification:
      'Requisito mandatario previo a toda soldadura estructural o relleno de picaduras en el tanque.',
  },
  {
    id: 'pn-17',
    suggestedCode: 'PN-653-17',
    chapterRef: '6.9',
    discipline: 'Ambiente / Residuos',
    title: 'Gestión y disposición final de envases de pintura, solventes y EPP contaminado',
    description:
      'Segregación, etiquetado, pesaje, transporte y disposición final en planta autorizada RACDA de cuñetes vacíos de epóxico/poliuretano, trapos impregnados, filtros y EPP usado.',
    unit: 'm³',
    defaultQty: 12,
    eettRef: 'Cap. 6.2.4 / 6.8.4 / 6.9.3 · Dec. 2635',
    api653Ref: 'Control ambiental / SIHO',
    admissibility: 'evaluar_gg',
    paymentBasis: 'Por m³ entregado con manifiesto de disposición final autorizado por MINEC.',
    deliverables: 'Actas de pesaje/volumen, manifiestos RACDA y certificados de coprocesamiento/incineración.',
    technicalJustification:
      'Evita pasivos ambientales por residuos peligrosos no previstos dentro de fibra de vidrio (6.10.3).',
  },
  {
    id: 'pn-18',
    suggestedCode: 'PN-653-18',
    chapterRef: '6.17',
    discipline: 'SCI / Seguridad SIHO',
    title: 'Prueba de hermeticidad, flujo y comisionamiento de arreglo de espuma SCI (6.17.1–6.17.3)',
    description:
      'Prueba hidrostática a 150 psi (o presión de diseño) de la tubería de prueba Ø 4" y adecuación 8"→4" + Storz 5", verificación de apertura/cierre de válvulas PHB/check y prueba de descarga sin obstrucción.',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Cap. 6.17.1–6.17.3 (Rev. 4) · Secc. 3.12 (pág. 112)',
    api653Ref: 'NFPA 11 · NFPA 25',
    admissibility: 'dentro_alcance',
    paymentBasis: '100% contra acta de comisionamiento firmada por Prevención y Control de Pérdidas (PCP / Bomberos).',
    deliverables: 'Registro de presión/estanqueidad, lista de chequeo PHB, registro fotográfico y acta de entrega.',
    technicalJustification:
      'La Rev. 4 agregó el sistema SCI sin crear una partida dedicada al ensayo funcional y comisionamiento exigido por NFPA 11/25.',
  },
  {
    id: 'pn-19',
    suggestedCode: 'PN-653-19',
    chapterRef: '6.18',
    discipline: 'Electricidad / Instrumentación',
    title: 'Medición certificada de resistencia de puesta a tierra y continuidad eléctrica del tanque',
    description:
      'Medición con telurómetro calibrado (método caída de potencial 3 picas) en los 6 puntos de soldadura exotérmica (6.18.1), verificación de equipotencialidad y emisión de protocolo certificado.',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Cap. 6.18.1 · Secc. 21.19.1 (PDF pág. 246)',
    api653Ref: 'API RP 2003 · PDVSA 90619.1.091 · NFPA 780',
    admissibility: 'dentro_alcance',
    paymentBasis: '100% contra certificado de medición (≤ 5–10 Ω según norma PDVSA) firmado por especialista.',
    deliverables: 'Certificado calibración telurómetro, croquis de malla y tabla de valores ohmios por punto.',
    technicalJustification:
      'Garantiza protección contra descargas atmosféricas y estática tras reconexión de puestas a tierra del tanque.',
  },
  {
    id: 'pn-20',
    suggestedCode: 'PN-653-20',
    chapterRef: '6.9',
    discipline: 'Integridad / API 653',
    title: 'Fabricación e instalación de placa metálica de identificación API 653 (Nameplate)',
    description:
      'Suministro, grabado indeleble (acero inoxidable 304) y fijación en soporte accesible cerca de la boca de visita de la placa de datos actualizada conforme a reconstrucción/reparación y edición API 653.',
    unit: 'und',
    defaultQty: 1,
    eettRef: 'Cap. 6.9.5 (complemento) · Dossier As-Built',
    api653Ref: 'API 653 Sec. 13.1 (Fig. 13.1)',
    admissibility: 'dentro_alcance',
    paymentBasis: '100% instalada y verificada en inspección final de cierre.',
    deliverables: 'Boceto aprobado de placa, registro fotográfico de placa instalada y copia en Dossier.',
    technicalJustification:
      'La partida 6.9.5 cubre solo pintura/rotulación comercial; API 653 Sec. 13.1 exige placa permanente con datos de integridad.',
  },
  {
    id: 'pn-21',
    suggestedCode: 'PN-653-21',
    chapterRef: '6.1',
    discipline: 'SCI / Seguridad SIHO',
    title: 'Señalización normativa de seguridad industrial, espacio confinado y rombo NFPA',
    description:
      'Suministro e instalación de avisos reglamentarios COVENIN 187-2 (uso de EPP, prohibido fumar, riesgo eléctrico, espacio confinado, rombo NFPA 704 Diésel y señalética de evacuación en el frente).',
    unit: 'act',
    defaultQty: 1,
    eettRef: 'Secc. 17 (PDF pág. 172) · COVENIN 187-2',
    api653Ref: 'API 2015 · OSHA 1910.146',
    admissibility: 'evaluar_gg',
    paymentBasis: '100% una vez instalada y aprobada por inspección SIHO de planta.',
    deliverables: 'Lista de avisos instalados, evidencia fotográfica y verificación SIHO.',
    technicalJustification:
      'Asegura visibilidad y control de riesgos durante las 7 semanas/meses de ejecución y en la entrega operativa del tanque.',
  },
  {
    id: 'pn-22',
    suggestedCode: 'PN-653-22',
    chapterRef: '6.1',
    discipline: 'SCI / Seguridad SIHO',
    title: 'Servicio de ambulancia básica y paramédico permanente en sitio (7 meses)',
    description:
      'Permanencia continua de unidad ambulancia equipada y personal paramédico certificado durante todas las jornadas de trabajo en espacio confinado, en caliente y en altura, con plan de evacuación médica.',
    unit: 'mes',
    defaultQty: 7,
    eettRef: 'Secc. 16.1 (PDF págs. 195–196)',
    api653Ref: 'OSHA 1910.146 (rescate y emergencia)',
    admissibility: 'evaluar_gg',
    paymentBasis: 'Mensual contra asistencia verificada por SIHO y vigencia de dotación/permisos. Evaluar si ya está incluida en GG.',
    deliverables: 'Hojas de asistencia diaria, certificaciones paramédico, inspección de insumos y convenio ambulancia.',
    technicalJustification:
      'Obligatorio por Secc. 16.1; debe confirmarse en acta de aclaratorias si se reconoce como partida mensual o en Gastos Generales.',
  },
];
