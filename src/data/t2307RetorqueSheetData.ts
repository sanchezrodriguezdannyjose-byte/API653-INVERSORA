import { withExternalMediaUrl } from './activitiesData';

export type FindingSeverity = 'ok' | 'verificar' | 'atencion' | 'critico';
export type JointExecutionStatus = 'Pendiente' | 'Corregir antes' | 'Conforme' | 'No aplica';

export interface T2307AssemblyOption {
  assemblyId: string;
  label: string;
}

export interface T2307JointRow {
  id: string;
  itemCode: string;
  equipmentGroup: string;
  faceLabel: string;
  evidenceId: string;
  evidenceRef: string;
  assemblyId: string;
  assemblyOptions: T2307AssemblyOption[];
  sizeVerifyNote: string;
  materialId: string;
  gasketId: string;
  severity: FindingSeverity;
  visualFinding: string;
  /** Interactive field verification checkboxes */
  chkCleanedLubed: boolean;
  chkThreadProjection: boolean;
  chkGasketOk: boolean;
  chkR1: boolean;
  chkR2: boolean;
  chkR3: boolean;
  chkR4: boolean;
  chkRetorque24h: boolean;
  /** Optional measured field values / annotations */
  measuredTorque: string;
  status: JointExecutionStatus;
  fieldNote: string;
  /** Include fastener count in active batch totals (false when marked No aplica) */
  optionalFace?: boolean;
  isCustom?: boolean;
}

export interface T2307PhotoEvidence {
  id: string;
  itemRange: string;
  title: string;
  subtitle: string;
  timestampLabel: string;
  sourceType: 'photo' | 'video';
  imageUrl: string;
  secondaryImageUrl?: string;
  videoUrl?: string;
  severity: FindingSeverity;
  severityLabel: string;
  castingRead: string;
  findings: string[];
  actionRequired: string;
}

export interface T2307ChecklistItem {
  id: string;
  code: string;
  reference: string;
  text: string;
  checked: boolean;
  note: string;
}

export interface T2307SheetHeaderMeta {
  documentCode: string;
  dateYmd: string;
  otCode: string;
  permitCode: string;
  lubricantId: string;
  wrench1ModelSerial: string;
  wrench1CalDue: string;
  wrench2ModelSerial: string;
  wrench2CalDue: string;
  technician: string;
  inspector: string;
  pdvsaSupervisor: string;
  generalNotes: string;
}

export interface T2307SheetState {
  version: number;
  header: T2307SheetHeaderMeta;
  joints: T2307JointRow[];
  checklist: T2307ChecklistItem[];
}

export const T2307_SHEET_STORAGE_KEY = 'sgm_api653_t2307_retorque_sheet_v1';

export const T2307_TANK_SPEC = {
  tankId: 'T-23-07',
  displayCode: 'T23-07',
  product: 'Gasolina',
  roofType: 'Techo Flotante',
  diameterM: '27,432 m',
  heightM: '14,656 m',
  capacity: '8.662 m³ (54.823 bbl)',
  closureDate: '17/12/2026',
  inspectionDate: '16/12/2026',
};

export const T2307_PHOTO_EVIDENCE: T2307PhotoEvidence[] = [
  {
    id: 'ev_mh',
    itemRange: 'Ítem 1',
    title: 'Manhole de Cuerpo Circular (42 agujeros)',
    subtitle: 'API STD 650 · Cierre programado hoy',
    timestampLabel: '16/12/2026 · 15:54',
    sourceType: 'photo',
    imageUrl: '/assets/aistudio/IMG_20261216_155451_885_d2cc622b.jpg',
    severity: 'atencion',
    severityLabel: 'Atención · Abierto',
    castingRead: 'Placa adyacente: API STD 650 · Conteo exacto: 42 agujeros a horcajadas del eje',
    findings: [
      'Conteo fotográfico verificado: 42 perforaciones (corresponde a API 650 Tabla 5.5b para Ø 30" o Ø 36"; ambos usan 42 espárragos 3/4" y llave 1-1/4").',
      'Por proporción anillo/boca corresponde a 30" (confirmar diámetro interno con cinta métrica: 30" vs. 36").',
      'La cara de asentamiento de la empacadura presenta pintura/imprimación gris; verificar limpieza, rugosidad y ausencia de picaduras radiales.',
    ],
    actionRequired:
      'Instalar empacadura NUEVA CNA 1/8" o grafito flexible apta para gasolina (prohibido neopreno), 42 espárragos 3/4" B7/2H lubricados y ejecutar mínimo 2 vueltas circulares al 100% (Ronda 4).',
  },
  {
    id: 'ev_mct20',
    itemRange: 'Ítems 2A–2B',
    title: 'Válvula Compuerta MCT 20" Cl. 150 WCB',
    subtitle: 'Línea principal · 20 × 1-1/8" por cara',
    timestampLabel: '16/12/2026 · 15:51',
    sourceType: 'photo',
    imageUrl: '/assets/aistudio/IMG_20261216_155138_737_14cc355e.jpg',
    secondaryImageUrl: '/assets/aistudio/IMG_20261216_155101_418_80f2fd24.jpg',
    severity: 'ok',
    severityLabel: 'Aparente OK · Verificar lub.',
    castingRead: 'Fundición: MCT · 20" · 150 · STEEL · WCB (ASME B16.5)',
    findings: [
      'Brida lado tanque con 20 espárragos negros B7/2H, proyección uniforme (~4–5 hilos) y separación paralela entre caras (~3–4 mm).',
      'Las roscas se observan limpias pero secas (sin residuo visible de anti-seize).',
      'Nota: requiere torquímetro de alto rango (600–1.000 ft·lb), multiplicador o llave hidráulica calibrada (copa 1-13/16" / 46 mm).',
    ],
    actionRequired:
      'Confirmar si el juego fue lubricado en montaje. El bonete superior pintado en aluminio solo requiere inspección visual de hermeticidad (no retorquear salvo indicación).',
  },
  {
    id: 'ev_cnv14',
    itemRange: 'Ítems 3A–3B',
    title: 'Válvula Compuerta CNV 14" Cl. 150 (Engranaje)',
    subtitle: 'ASME B16.5 A105 · 12 × 1" por cara',
    timestampLabel: '16/12/2026 · 15:52',
    sourceType: 'video',
    imageUrl: '/assets/aistudio/t2307_cnv_150_still.jpg',
    videoUrl: withExternalMediaUrl('assets/aistudio/VID_20261216_155230_1fda2430.mp4'),
    severity: 'atencion',
    severityLabel: 'Atención · Óxido / Volante',
    castingRead: 'Cuerpo: CNV · A7 · 150 · Borde brida: 150 A105 B16-5 · Nota campo: 14"',
    findings: [
      'En el extremo lateral de la brida se observan 2 espárragos con corrosión naranja marcada y mayor proyección (6–7 hilos) junto a espárragos negros secos.',
      'Confirmar diámetro nominal en nota de campo (14" = 12×1"; si fuese 12" = 12×7/8" o 16" = 16×1").',
      'Observación mecánica: falta el volante sobre el piñón cónico (engranaje expuesto; hay un volante negro apoyado aparte).',
    ],
    actionRequired:
      'No retorquear en seco sobre los espárragos oxidados. Limpiar o reemplazar los espárragos afectados, lubricar con anti-seize y reportar la reposición del volante del reductor.',
  },
  {
    id: 'ev_ball4',
    itemRange: 'Ítems 4A–4B',
    title: 'Válvula de Bola 4" Cl. 150 con Palanca',
    subtitle: 'Drenaje · Salida abierta · 8 × 5/8"',
    timestampLabel: '16/12/2026 · 15:50',
    sourceType: 'photo',
    imageUrl: '/assets/aistudio/IMG_20261216_155002_523_d55cea6b.jpg',
    secondaryImageUrl: '/assets/aistudio/IMG_20261216_155021_688_ea77faa0.jpg',
    severity: 'critico',
    severityLabel: 'Crítico · Corregir antes',
    castingRead: 'Cuerpo: 4" · 150 · A105 · 225397 · B4R028 · Brida: 0220',
    findings: [
      '1 tuerca en la brida lado tanque aparece a ras (0 hilos sobresaliendo), indicando espárrago desbalanceado o posible enganche incompleto (ASME PCC-1 §9.2 exige 100% de hilos enganchados).',
      'Corrosión moderada/alta y roscas secas en todo el juego de 8 espárragos y tuercas.',
      'La brida de descarga (derecha) está completamente abierta (sin pernería ni brida ciega).',
    ],
    actionRequired:
      'DETENER retorqueo en frío hasta reemplazar el juego de 8 espárragos 5/8" × 3-1/2" y 16 tuercas 2H (o limpiar, centrar proyección 2–3 hilos por lado y lubricar). Confirmar si requiere brida ciega 4" Cl. 150.',
  },
  {
    id: 'ev_ball6',
    itemRange: 'Ítems 5A–5B',
    title: 'Válvula de Bola 6" Cl. 150 sin Palanca',
    subtitle: 'Conectada a tubería · 8 × 3/4" por cara',
    timestampLabel: '16/12/2026 · 15:49',
    sourceType: 'photo',
    imageUrl: '/assets/aistudio/IMG_20261216_154956_003_d1fd30d8.jpg',
    severity: 'atencion',
    severityLabel: 'Atención · Tuercas mezcladas',
    castingRead: 'Nota campo (vernier): 6" · 31,75 mm (1-1/4" = llave hex. pesada para 3/4")',
    findings: [
      'La brida lado tubería (derecha) mezcla tuercas negras oxidadas con tuercas plateadas/pintadas, además de proyección desigual (1 tuerca casi a ras).',
      'Brida lado tanque (izquierda) con 8 espárragos negros y leve óxido en las puntas.',
      'Observación mecánica: falta la palanca de accionamiento en el vástago cuadrado.',
    ],
    actionRequired:
      'Verificar el estampado de grado (B7 / 2H) en la brida lado tubería y unificar el juego completo (no mezclar A307 con B7). Lubricar y reportar falta de palanca antes de entrega.',
  },
  {
    id: 'ev_gate3',
    itemRange: 'Ítems 6A–6B',
    title: 'Válvula Compuerta OS&Y Auxiliar + Brida Ciega',
    subtitle: '4 pernos · Junto a manhole · Medido 21 mm',
    timestampLabel: '16/12/2026 · 15:53',
    sourceType: 'video',
    imageUrl: '/assets/aistudio/t2307_compuerta_aux_still.jpg',
    videoUrl: withExternalMediaUrl('assets/aistudio/VID_20261216_155342_b8032972.mp4'),
    severity: 'verificar',
    severityLabel: 'Verificar Ø · Aparente OK',
    castingRead: 'OS&Y Cl. 150 · 4 pernos por cara · Audio video: espesor brida ≈ 21 mm',
    findings: [
      'Patrón de 4 pernos por cara con brida ciega instalada en la salida y espárragos negros en buena condición aparente (~2–3 hilos sobresaliendo).',
      'Espesor medido en video ≈ 21 mm (compatible con 2" [19,1 mm] o 3" [23,8 mm] Cl. 150; ambos usan 4 × 5/8", llave 1-1/16" / 27 mm). Si la tuerca fuese 22 mm (7/8"), seleccionar 1-1/2" Cl. 150.',
      'Confirmar estado de empacadura en la brida ciega y presencia de lubricante antes de retorquear.',
    ],
    actionRequired:
      'Confirmar diámetro nominal en el selector de la fila (1-1/2", 2" o 3"), verificar lubricación y aplicar secuencia en cruz (1-2-3-4) en ambas caras.',
  },
];

export const T2307_SPEC_DRAWINGS: T2307PhotoEvidence[] = [
  {
    id: 'spec_3_4_b7_mh2',
    itemRange: 'Plano 01',
    title: 'Plano Técnico — Espárrago Ø 3/4"-10 UNC × 4-1/2" (B7/2H)',
    subtitle: 'Manhole 2 (22 esp. en campo) · Req. ILE-00308 · Ítem 1',
    timestampLabel: '17/12/2026 · Proy. 4600141942',
    sourceType: 'photo',
    imageUrl: '/assets/aistudio/reporte-2026-12-17/plano_esparrago_3_4_b7_mh2.jpg',
    severity: 'ok',
    severityLabel: 'Especificación · 3/4"',
    castingRead: 'Ø 3/4"-10 UNC (19,05 mm) × 4-1/2" (114,3 mm) · ASTM A193 Gr. B7 / A194 Gr. 2H · Llave 1-1/4" (31,75 mm)',
    findings: [
      'Aplicación principal: Manhole 2 (boca de visita, 22 espárragos en campo) y referencia de pernería 3/4" (ej. bola 6" Cl. 150).',
      'Torques recomendados (ASME PCC-1, 75% fluencia): K=0,15 → 247 lbf-pie (335 N·m) · K=0,17 → 279 lbf-pie (379 N·m) · K=0,20 → 329 lbf-pie (446 N·m).',
      'Requisición ILE-00308 · Ítem 1 · Proyecto 4600141942 (Tanques PD Guatire) · Cantidad requerida en requisición: 6 piezas.',
    ],
    actionRequired:
      'Usar espárrago completamente roscado B7 con 2 tuercas hex. pesadas 2H (llave 1-1/4") y aplicar apriete cruzado escalonado según tabla de la hoja.',
  },
  {
    id: 'spec_16mm_5_8_b7',
    itemRange: 'Plano 02',
    title: 'Plano Técnico — Espárrago Ø 16 mm (≈ 5/8"-11 UNC) × 4-1/2"',
    subtitle: 'Bridas y manholes · Ref. válvulas 2"–4" Cl. 150',
    timestampLabel: '17/12/2026 · ASTM B7/2H',
    sourceType: 'photo',
    imageUrl: '/assets/aistudio/reporte-2026-12-17/plano_esparrago_16mm_5_8_b7.jpg',
    severity: 'ok',
    severityLabel: 'Especificación · 5/8"',
    castingRead: 'Ø 16 mm (M16 / ≈ 5/8"-11 UNC [15,88 mm]) × 114,3 mm (4-1/2") · ASTM A193 Gr. B7 / A194 Gr. 2H · Llave 1-1/16" (27,0 mm)',
    findings: [
      'Aplicación: conjunto de espárrago y 2 tuercas hex. pesadas para bridas y manholes (ref. bola 4" y compuerta 2"/3" Cl. 150).',
      'Torques recomendados: K=0,15 → 136 lbf-pie (184 N·m) · K=0,17 → 154 lbf-pie (209 N·m) · K=0,20 → 181 lbf-pie (245 N·m).',
      'Secuencia en cruz: Paso 1 al 30%, Paso 2 al 70%, Paso 3 al 100% (verificación final). Rosca 5/8"-11 UNC (M16 × 2,0 opc.).',
    ],
    actionRequired:
      'Verificar paso de rosca (5/8"-11 UNC vs. M16 × 2,0) antes de instalar y confirmar lubricación acorde al factor K de trabajo.',
  },
];

const INITIAL_JOINTS: T2307JointRow[] = [
  {
    id: 'j_1_mh',
    itemCode: '1',
    equipmentGroup: 'Manhole de Cuerpo Circular (API 650)',
    faceLabel: 'Cierre tapa ↔ cuello (ABIERTO)',
    evidenceId: 'ev_mh',
    evidenceRef: 'IMG_155451',
    assemblyId: 'mh_shell_30',
    assemblyOptions: [
      { assemblyId: 'mh_shell_30', label: '30" API 650 (42 × 3/4")' },
      { assemblyId: 'mh_shell_36', label: '36" API 650 (42 × 3/4")' },
      { assemblyId: 'mh_shell_24_api650', label: '24" API 650 (28 × 3/4")' },
    ],
    sizeVerifyNote: '42 aguj. contados · confirmar ID 30" vs 36"',
    materialId: 'A193-B7',
    gasketId: 'cna_125',
    severity: 'atencion',
    visualFinding: 'Abierto. Limpiar pintura en cara; empacadura nueva apta para gasolina; ≥ 2 vueltas R4.',
    chkCleanedLubed: false,
    chkThreadProjection: false,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Pendiente',
    fieldNote: '',
  },
  {
    id: 'j_2a_mct20_tk',
    itemCode: '2A',
    equipmentGroup: 'Válvula Compuerta MCT 20" 150 WCB',
    faceLabel: 'Brida lado tanque (boquilla)',
    evidenceId: 'ev_mct20',
    evidenceRef: 'IMG_155138',
    assemblyId: 'vlv_gate_150_20',
    assemblyOptions: [
      { assemblyId: 'vlv_gate_150_20', label: '20" Cl. 150 (20 × 1-1/8")' },
      { assemblyId: 'vlv_gate_150_24', label: '24" Cl. 150 (20 × 1-1/4")' },
      { assemblyId: 'vlv_gate_150_18', label: '18" Cl. 150 (16 × 1-1/8")' },
    ],
    sizeVerifyNote: 'Fundición confirmada: MCT 20" 150 WCB',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'ok',
    visualFinding: 'Proyección uniforme (~4–5 hilos), caras paralelas. Roscas secas: verificar anti-seize.',
    chkCleanedLubed: false,
    chkThreadProjection: true,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Pendiente',
    fieldNote: '',
  },
  {
    id: 'j_2b_mct20_ln',
    itemCode: '2B',
    equipmentGroup: 'Válvula Compuerta MCT 20" 150 WCB',
    faceLabel: 'Brida lado línea (tubería)',
    evidenceId: 'ev_mct20',
    evidenceRef: 'IMG_155138',
    assemblyId: 'vlv_gate_150_20',
    assemblyOptions: [
      { assemblyId: 'vlv_gate_150_20', label: '20" Cl. 150 (20 × 1-1/8")' },
      { assemblyId: 'vlv_gate_150_24', label: '24" Cl. 150 (20 × 1-1/4")' },
      { assemblyId: 'vlv_gate_150_18', label: '18" Cl. 150 (16 × 1-1/8")' },
    ],
    sizeVerifyNote: 'Confirmar si se interviene cara lado línea',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'verificar',
    visualFinding: 'Espárragos negros B7/2H. Verificar lubricación y zona inferior. (Bonete: solo visual).',
    chkCleanedLubed: false,
    chkThreadProjection: false,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Pendiente',
    fieldNote: '',
  },
  {
    id: 'j_3a_cnv14_tk',
    itemCode: '3A',
    equipmentGroup: 'Válvula Compuerta CNV 150 (Engranaje)',
    faceLabel: 'Brida lado tanque (boquilla)',
    evidenceId: 'ev_cnv14',
    evidenceRef: 'VID_155230',
    assemblyId: 'vlv_gate_150_14',
    assemblyOptions: [
      { assemblyId: 'vlv_gate_150_12', label: '12" Cl. 150 (12 × 7/8")' },
      { assemblyId: 'vlv_gate_150_14', label: '14" Cl. 150 (12 × 1")' },
      { assemblyId: 'vlv_gate_150_16', label: '16" Cl. 150 (16 × 1")' },
      { assemblyId: 'vlv_gate_150_20', label: '20" Cl. 150 (20 × 1-1/8")' },
    ],
    sizeVerifyNote: 'Nota campo: 14" · B16.5 A105 Cl. 150',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'atencion',
    visualFinding: '2 espárragos laterales con óxido naranja y proyección larga (6–7 hilos). Falta volante.',
    chkCleanedLubed: false,
    chkThreadProjection: false,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Corregir antes',
    fieldNote: '',
  },
  {
    id: 'j_3b_cnv14_ln',
    itemCode: '3B',
    equipmentGroup: 'Válvula Compuerta CNV 150 (Engranaje)',
    faceLabel: 'Brida lado línea (tubería)',
    evidenceId: 'ev_cnv14',
    evidenceRef: 'VID_155230',
    assemblyId: 'vlv_gate_150_14',
    assemblyOptions: [
      { assemblyId: 'vlv_gate_150_12', label: '12" Cl. 150 (12 × 7/8")' },
      { assemblyId: 'vlv_gate_150_14', label: '14" Cl. 150 (12 × 1")' },
      { assemblyId: 'vlv_gate_150_16', label: '16" Cl. 150 (16 × 1")' },
      { assemblyId: 'vlv_gate_150_20', label: '20" Cl. 150 (20 × 1-1/8")' },
    ],
    sizeVerifyNote: 'Confirmar 14" (12×1") vs 12"/16"',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'verificar',
    visualFinding: 'Óxido superficial en pernos superiores. Limpiar roscas y lubricar antes de torquear.',
    chkCleanedLubed: false,
    chkThreadProjection: false,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Pendiente',
    fieldNote: '',
  },
  {
    id: 'j_4a_ball4_tk',
    itemCode: '4A',
    equipmentGroup: 'Válvula de Bola 4" 150 c/ Palanca',
    faceLabel: 'Brida lado tanque (drenaje)',
    evidenceId: 'ev_ball4',
    evidenceRef: 'IMG_155002/21',
    assemblyId: 'vlv_ball_150_4',
    assemblyOptions: [
      { assemblyId: 'vlv_ball_150_4', label: '4" Cl. 150 (8 × 5/8")' },
      { assemblyId: 'vlv_ball_150_6', label: '6" Cl. 150 (8 × 3/4")' },
    ],
    sizeVerifyNote: 'Fundición confirmada: 4" 150 (B4R028)',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'critico',
    visualFinding: '1 tuerca a ras (0 hilos) + corrosión/roscas secas en los 8 espárragos. Reemplazar juego.',
    chkCleanedLubed: false,
    chkThreadProjection: false,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Corregir antes',
    fieldNote: '',
  },
  {
    id: 'j_4b_ball4_out',
    itemCode: '4B',
    equipmentGroup: 'Válvula de Bola 4" 150 c/ Palanca',
    faceLabel: 'Brida de salida (ABIERTA)',
    evidenceId: 'ev_ball4',
    evidenceRef: 'IMG_155002/21',
    assemblyId: 'vlv_ball_150_4',
    assemblyOptions: [
      { assemblyId: 'vlv_ball_150_4', label: '4" Cl. 150 (8 × 5/8")' },
      { assemblyId: 'vlv_ball_150_6', label: '6" Cl. 150 (8 × 3/4")' },
    ],
    sizeVerifyNote: 'Solo si se instala brida ciega hoy',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'verificar',
    visualFinding: 'Cara abierta sin brida ciega ni pernos. Confirmar si requiere cierre antes de servicio.',
    chkCleanedLubed: false,
    chkThreadProjection: false,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Pendiente',
    fieldNote: '',
    optionalFace: true,
  },
  {
    id: 'j_5a_ball6_tk',
    itemCode: '5A',
    equipmentGroup: 'Válvula de Bola 6" 150 s/ Palanca',
    faceLabel: 'Brida lado tanque (boquilla)',
    evidenceId: 'ev_ball6',
    evidenceRef: 'IMG_154956',
    assemblyId: 'vlv_ball_150_6',
    assemblyOptions: [
      { assemblyId: 'vlv_ball_150_6', label: '6" Cl. 150 (8 × 3/4")' },
      { assemblyId: 'vlv_ball_150_4', label: '4" Cl. 150 (8 × 5/8")' },
    ],
    sizeVerifyNote: 'Nota campo: 6" · tuerca 31,75 mm (1-1/4")',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'verificar',
    visualFinding: '8 espárragos negros con leve óxido en puntas y secos. Falta palanca en vástago.',
    chkCleanedLubed: false,
    chkThreadProjection: true,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Pendiente',
    fieldNote: '',
  },
  {
    id: 'j_5b_ball6_ln',
    itemCode: '5B',
    equipmentGroup: 'Válvula de Bola 6" 150 s/ Palanca',
    faceLabel: 'Brida lado tubería (derecha)',
    evidenceId: 'ev_ball6',
    evidenceRef: 'IMG_154956',
    assemblyId: 'vlv_ball_150_6',
    assemblyOptions: [
      { assemblyId: 'vlv_ball_150_6', label: '6" Cl. 150 (8 × 3/4")' },
      { assemblyId: 'vlv_ball_150_4', label: '4" Cl. 150 (8 × 5/8")' },
    ],
    sizeVerifyNote: 'Nota campo: 6" · tuerca 31,75 mm (1-1/4")',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'atencion',
    visualFinding: 'Pernería mezclada (tuercas negras oxidadas + plateadas) y 1 casi a ras. Unificar B7/2H.',
    chkCleanedLubed: false,
    chkThreadProjection: false,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Corregir antes',
    fieldNote: '',
  },
  {
    id: 'j_6a_gate3_tk',
    itemCode: '6A',
    equipmentGroup: 'Válvula Compuerta OS&Y Auxiliar',
    faceLabel: 'Brida lado tanque (junto a MH)',
    evidenceId: 'ev_gate3',
    evidenceRef: 'VID_155342',
    assemblyId: 'vlv_gate_150_3',
    assemblyOptions: [
      { assemblyId: 'b165_150_1_1_2_', label: '1-1/2" Cl. 150 (4 × 1/2")' },
      { assemblyId: 'vlv_gate_150_2', label: '2" Cl. 150 (4 × 5/8")' },
      { assemblyId: 'vlv_gate_150_3', label: '3" Cl. 150 (4 × 5/8")' },
      { assemblyId: 'vlv_gate_150_4', label: '4" Cl. 150 (8 × 5/8")' },
    ],
    sizeVerifyNote: 'Video: tf ≈ 21 mm · 4 pernos · confirmar 2"/3"',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'ok',
    visualFinding: '4 espárragos negros con buena proyección (~2–3 hilos). Verificar lubricación y Ø tuerca.',
    chkCleanedLubed: false,
    chkThreadProjection: true,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Pendiente',
    fieldNote: '',
  },
  {
    id: 'j_6b_gate3_blind',
    itemCode: '6B',
    equipmentGroup: 'Válvula Compuerta OS&Y Auxiliar',
    faceLabel: 'Brida ciega lado salida',
    evidenceId: 'ev_gate3',
    evidenceRef: 'VID_155342',
    assemblyId: 'vlv_gate_150_3',
    assemblyOptions: [
      { assemblyId: 'b165_150_1_1_2_', label: '1-1/2" Cl. 150 (4 × 1/2")' },
      { assemblyId: 'vlv_gate_150_2', label: '2" Cl. 150 (4 × 5/8")' },
      { assemblyId: 'vlv_gate_150_3', label: '3" Cl. 150 (4 × 5/8")' },
      { assemblyId: 'vlv_gate_150_4', label: '4" Cl. 150 (8 × 5/8")' },
    ],
    sizeVerifyNote: 'Brida ciega instalada · 4 pernos',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    severity: 'verificar',
    visualFinding: 'Confirmar estado de empacadura en brida ciega y lubricación; apretar en cruz (1-2-3-4).',
    chkCleanedLubed: false,
    chkThreadProjection: true,
    chkGasketOk: false,
    chkR1: false,
    chkR2: false,
    chkR3: false,
    chkR4: false,
    chkRetorque24h: false,
    measuredTorque: '',
    status: 'Pendiente',
    fieldNote: '',
  },
];

const INITIAL_CHECKLIST: T2307ChecklistItem[] = [
  {
    id: 'ck_1',
    code: 'V-01',
    reference: 'SIHO / API 2015',
    text: 'Permiso de trabajo vigente, aislamiento (LOTO) y prueba de 4 gases OK (0% LEL, O₂ 20,9%, H₂S/CO 0 ppm). Línea y tanque despresurizados.',
    checked: false,
    note: '',
  },
  {
    id: 'ck_2',
    code: 'V-02',
    reference: 'API 653 §12.3',
    text: 'Aprobación de cierre interno del Tanque T-23-07 confirmada (sin personal, herramientas ni residuos en el interior antes de cerrar el manhole).',
    checked: false,
    note: '',
  },
  {
    id: 'ck_3',
    code: 'V-03',
    reference: 'ASME PCC-1 App. D',
    text: 'Cara de asentamiento del manhole (42 aguj.) limpia, libre de pintura suelta y sin rayaduras o picaduras radiales > 50% del ancho de junta.',
    checked: false,
    note: '',
  },
  {
    id: 'ck_4',
    code: 'V-04',
    reference: 'API 653 · Servicio Gasolina',
    text: 'Todas las empacaduras nuevas y aptas para GASOLINA (SWG 316L/grafito, CNA 1/8" o grafito flexible; Viton® en elastómeros — NO neopreno).',
    checked: false,
    note: '',
  },
  {
    id: 'ck_5',
    code: 'V-05',
    reference: 'ASME PCC-1 §9.2',
    text: 'Pernos corroídos reemplazados (ítem 4A bola 4" y 2 pernos laterales en 3A CNV 14") y juego unificado B7/2H en ítem 5B (bola 6" lado línea).',
    checked: false,
    note: '',
  },
  {
    id: 'ck_6',
    code: 'V-06',
    reference: 'ASME PCC-1 §9.2',
    text: 'Enganche completo del 100% de la tuerca en todos los espárragos (recomendado 2–3 hilos sobresaliendo por ambos extremos; corregir tuerca a ras en 4A).',
    checked: false,
    note: '',
  },
  {
    id: 'ck_7',
    code: 'V-07',
    reference: 'ASME PCC-1 App. K',
    text: 'Roscas limpias y lubricadas con el compuesto seleccionado (roscas + cara de apoyo de la tuerca). NO torquear en seco ni usar llave de impacto.',
    checked: false,
    note: '',
  },
  {
    id: 'ck_8',
    code: 'V-08',
    reference: 'ASME PCC-1 App. E',
    text: 'Paralelismo de bridas verificado en 4 puntos (12h, 3h, 6h, 9h): diferencia ≤ 1,6 mm antes de apretar y ≤ 0,8 mm tras Ronda 2 (60%).',
    checked: false,
    note: '',
  },
  {
    id: 'ck_9',
    code: 'V-09',
    reference: 'QA/QC Calibración',
    text: 'Torquímetro(s) con certificado de calibración vigente (≤ 12 meses). Para MCT 20" (1-1/8") disponer de llave calibrada ≥ 600 ft·lb o hidráulica.',
    checked: false,
    note: '',
  },
  {
    id: 'ck_10',
    code: 'V-10',
    reference: 'Trazabilidad / Seguridad',
    text: 'Válvulas de bola en posición ABIERTA durante el apriete. Línea testigo marcada en tuerca/espárrago al concluir R4. Prohibido retorquear bajo presión.',
    checked: false,
    note: '',
  },
];

export const T2307_REFERENCE_SIZES: string[] = [
  'b165_150_1_1_2_',
  'vlv_gate_150_2',
  'vlv_gate_150_3',
  'vlv_ball_150_4',
  'vlv_ball_150_6',
  'vlv_gate_150_12',
  'vlv_gate_150_14',
  'vlv_gate_150_16',
  'vlv_gate_150_20',
  'mh_shell_24_api650',
  'mh_shell_30',
  'mh_shell_36',
];

export function createInitialT2307SheetState(
  dateYmd: string,
  inspectorName: string
): T2307SheetState {
  const compactDate = dateYmd.replace(/-/g, '');
  return {
    version: 1,
    header: {
      documentCode: `FOR-SGM-653-TQ-T2307-${compactDate}`,
      dateYmd,
      otCode: '',
      permitCode: '',
      lubricantId: 'nickel_antiseize',
      wrench1ModelSerial: '',
      wrench1CalDue: '',
      wrench2ModelSerial: '',
      wrench2CalDue: '',
      technician: '',
      inspector: inspectorName,
      pdvsaSupervisor: '',
      generalNotes:
        'Verificar si existe un segundo manhole de cuerpo o la válvula check del sumidero (montada el 09/12/2026) por incluir en el cierre. Pendiente reportar reposición de palanca en bola 6" (ítem 5) y volante de engranaje cónico en compuerta CNV 14" (ítem 3).',
    },
    joints: INITIAL_JOINTS.map((j) => ({ ...j })),
    checklist: INITIAL_CHECKLIST.map((c) => ({ ...c })),
  };
}

export function loadT2307SheetState(
  dateYmd: string,
  inspectorName: string
): T2307SheetState {
  if (typeof window === 'undefined') {
    return createInitialT2307SheetState(dateYmd, inspectorName);
  }
  try {
    const raw = window.localStorage.getItem(T2307_SHEET_STORAGE_KEY);
    if (!raw) return createInitialT2307SheetState(dateYmd, inspectorName);
    const parsed = JSON.parse(raw) as Partial<T2307SheetState>;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.joints) && parsed.header) {
      return {
        version: 1,
        header: {
          ...createInitialT2307SheetState(dateYmd, inspectorName).header,
          ...parsed.header,
        },
        joints: parsed.joints,
        checklist: Array.isArray(parsed.checklist)
          ? parsed.checklist
          : INITIAL_CHECKLIST.map((c) => ({ ...c })),
      };
    }
    return createInitialT2307SheetState(dateYmd, inspectorName);
  } catch {
    return createInitialT2307SheetState(dateYmd, inspectorName);
  }
}

export function saveT2307SheetState(state: T2307SheetState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(T2307_SHEET_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota/private mode errors
  }
}
