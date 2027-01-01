export type WeldingProcess = 'SMAW' | 'GTAW' | 'GMAW' | 'FCAW' | 'SAW' | 'GTAW + SMAW';

export type WpsStatus =
  | 'Aprobado'
  | 'En Calificación'
  | 'Pendiente Firma'
  | 'Revisión / Vencido';

export type TankWeldZone =
  | 'Virola / Cuerpo'
  | 'Fondo / Anular'
  | 'Techo'
  | 'Boquillas / Manway'
  | 'Drenaje / Tubería SCI';

export interface WpsComplianceChecklist {
  lowHydrogenVerified: boolean;
  preheatInterpassDefined: boolean;
  impactTestEvaluated: boolean;
  pqrSupportsEssentialVars: boolean;
  ndtAcceptanceDefined: boolean;
  pwhtEvaluated: boolean;
}

export interface WelderQualificationEntry {
  id: string;
  stampId: string;
  fullName: string;
  certNumber: string;
  process: WeldingProcess;
  positionsQualified: string;
  thicknessRangeMm: string;
  expirationDate: string; // YYYY-MM-DD
  continuityStatus: 'Vigente' | 'Por Vencer' | 'Vencido';
}

export interface WpsPqrRecord {
  id: string;
  wpsNumber: string;
  revision: string;
  pqrNumber: string;
  status: WpsStatus;
  title: string;
  process: WeldingProcess;
  processType: 'Manual' | 'Semiautomático' | 'Automático' | 'Combinado';
  zone: TankWeldZone;
  applicableTanks: string[]; // e.g., ['T-23-01', 'T-23-02']
  api653SectionRef: string;
  asmeSectionRef: string;
  baseMetalSpec1: string;
  pNumber1: string;
  baseMetalSpec2: string;
  pNumber2: string;
  thicknessMinMm: number;
  thicknessMaxMm: number;
  diameterRange: string;
  jointType: string;
  grooveAngleDeg: string;
  backing: string;
  positions: string;
  fillerSpecAws: string;
  fNumber: string;
  aNumber: string;
  electrodeDiametersMm: string;
  shieldingGas: string;
  currentPolarity: string;
  amperageRange: string;
  voltageRange: string;
  travelSpeedMmMin: string;
  maxHeatInputKjMm: number;
  preheatMinC: number;
  interpassMaxC: number;
  pwhtRequired: boolean;
  pwhtNotes: string;
  mdmtC: number;
  pqrLabName: string;
  pqrTestDate: string; // YYYY-MM-DD
  pqrTensileMpa: number;
  pqrBendResult: 'Aprobado (4/4)' | 'Aprobado (2/2)' | 'En Ensayo' | 'Rechazado';
  pqrCharpyJ: string;
  pqrMacroEtch: 'Satisfactorio' | 'N/A' | 'En Ensayo' | 'No Satisfactorio';
  ndtRequired: string;
  approvedBy: string;
  issueDate: string; // YYYY-MM-DD
  reviewDueDate: string; // YYYY-MM-DD
  notes: string;
  compliance: WpsComplianceChecklist;
  welders: WelderQualificationEntry[];
  updatedAt: string;
}

export const WPS_PQR_STORAGE_KEY = 'sgm_api653_wps_pqr_registry_v1';

export const DEFAULT_WPS_PQR_RECORDS: WpsPqrRecord[] = [
  {
    id: 'wps-001',
    wpsNumber: 'WPS-API653-001',
    revision: '02',
    pqrNumber: 'PQR-2026-001',
    status: 'Aprobado',
    title: 'Soldadura a Tope de Planchas de Virola (Juntas Verticales / Horizontales)',
    process: 'SMAW',
    processType: 'Manual',
    zone: 'Virola / Cuerpo',
    applicableTanks: ['T-23-01', 'T-23-02', 'T-23-03', 'T-23-04', 'T-23-05', 'T-23-06', 'T-23-07', 'T-23-08'],
    api653SectionRef: 'API 653 Sec. 7.3 / 9.2 · API 650 Sec. 7.2',
    asmeSectionRef: 'ASME BPVC Sec. IX QW-253',
    baseMetalSpec1: 'ASTM A516 Gr. 70 / A36',
    pNumber1: 'P-1 Gr. 1/2',
    baseMetalSpec2: 'ASTM A516 Gr. 70 / A36',
    pNumber2: 'P-1 Gr. 1/2',
    thicknessMinMm: 5.0,
    thicknessMaxMm: 32.0,
    diameterRange: 'Plancha / Ilimitado',
    jointType: 'Tope (Double-V / Single-V B3)',
    grooveAngleDeg: '60° ± 5° (Talón 2 mm, Abertura 3 mm)',
    backing: 'Sin respaldo · Saneado posterior con arco-aire y esmerilado',
    positions: '1G, 2G, 3G (Progresión Ascendente)',
    fillerSpecAws: 'AWS A5.1 E7018-1 H4R (Bajo Hidrógeno)',
    fNumber: 'F-4',
    aNumber: 'A-1',
    electrodeDiametersMm: '2.4 mm / 3.2 mm / 4.0 mm',
    shieldingGas: 'N/A (Fundente básico)',
    currentPolarity: 'DCEP (CC+)',
    amperageRange: '85 – 165 A',
    voltageRange: '22 – 25 V',
    travelSpeedMmMin: '110 – 190 mm/min',
    maxHeatInputKjMm: 2.2,
    preheatMinC: 10,
    interpassMaxC: 250,
    pwhtRequired: false,
    pwhtNotes: 'No requerido para espesores ≤ 32 mm P-1 según API 653 Sec. 7.3.1 (verificar insertos > 25 mm).',
    mdmtC: -18,
    pqrLabName: 'Laboratorio Metalúrgico Certificado ISO/IEC 17025',
    pqrTestDate: '2026-06-14',
    pqrTensileMpa: 538,
    pqrBendResult: 'Aprobado (4/4)',
    pqrCharpyJ: '62 / 58 / 65 J @ -18 °C',
    pqrMacroEtch: 'N/A',
    ndtRequired: '100% RT en cruces + UT / MT en saneado posterior',
    approvedBy: 'Ing. Sánchez Danny · API 653',
    issueDate: '2026-06-20',
    reviewDueDate: '2027-06-20',
    notes: 'Electrodos bajo hidrógeno mantenidos en horno portátil a 120 °C máx. 4 h de exposición.',
    compliance: {
      lowHydrogenVerified: true,
      preheatInterpassDefined: true,
      impactTestEvaluated: true,
      pqrSupportsEssentialVars: true,
      ndtAcceptanceDefined: true,
      pwhtEvaluated: true,
    },
    welders: [
      {
        id: 'wpq-101',
        stampId: 'S-01',
        fullName: 'Soldador Calificado 1G-4G (Frente Virola A)',
        certNumber: 'WPQ-2026-011',
        process: 'SMAW',
        positionsQualified: '3G / 4G (Todas)',
        thicknessRangeMm: '3.0 – 38.0 mm',
        expirationDate: '2027-05-15',
        continuityStatus: 'Vigente',
      },
      {
        id: 'wpq-102',
        stampId: 'S-02',
        fullName: 'Soldador Calificado 1G-4G (Frente Virola B)',
        certNumber: 'WPQ-2026-012',
        process: 'SMAW',
        positionsQualified: '2G / 3G',
        thicknessRangeMm: '3.0 – 32.0 mm',
        expirationDate: '2027-04-28',
        continuityStatus: 'Vigente',
      },
    ],
    updatedAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'wps-002',
    wpsNumber: 'WPS-API653-002',
    revision: '01',
    pqrNumber: 'PQR-2026-002',
    status: 'Aprobado',
    title: 'Parches Solapados y Reparación de Fondo / Plancha Anular',
    process: 'SMAW',
    processType: 'Manual',
    zone: 'Fondo / Anular',
    applicableTanks: ['T-23-01', 'T-23-02', 'T-23-03', 'T-23-07', 'T-23-08'],
    api653SectionRef: 'API 653 Sec. 7.3 / 9.10 · API 650 Sec. 7.2.2',
    asmeSectionRef: 'ASME BPVC Sec. IX QW-253',
    baseMetalSpec1: 'ASTM A36 / A283 Gr. C',
    pNumber1: 'P-1 Gr. 1',
    baseMetalSpec2: 'ASTM A36 / A283 Gr. C',
    pNumber2: 'P-1 Gr. 1',
    thicknessMinMm: 4.8,
    thicknessMaxMm: 16.0,
    diameterRange: 'Plancha / Filete',
    jointType: 'Solape con Filete Doble / Triple Pase',
    grooveAngleDeg: 'Filete 90° (Pierna mínima = espesor placa ≤ 12.7 mm)',
    backing: 'N/A (Junta traslapada)',
    positions: '1F, 2F (Plana / Horizontal)',
    fillerSpecAws: 'AWS A5.1 E6010 (Raíz) / E7018 (Relleno y Acabado)',
    fNumber: 'F-3 / F-4',
    aNumber: 'A-1',
    electrodeDiametersMm: '3.2 mm / 4.0 mm',
    shieldingGas: 'N/A',
    currentPolarity: 'DCEP (CC+)',
    amperageRange: '80 – 150 A',
    voltageRange: '21 – 26 V',
    travelSpeedMmMin: '130 – 210 mm/min',
    maxHeatInputKjMm: 1.9,
    preheatMinC: 10,
    interpassMaxC: 230,
    pwhtRequired: false,
    pwhtNotes: 'No requerido. En zona crítica de quiebre virola-fondo usar estrictamente E7018.',
    mdmtC: 0,
    pqrLabName: 'Laboratorio Metalúrgico Certificado ISO/IEC 17025',
    pqrTestDate: '2026-07-02',
    pqrTensileMpa: 496,
    pqrBendResult: 'Aprobado (2/2)',
    pqrCharpyJ: 'N/A (Exento Sec. 7.3)',
    pqrMacroEtch: 'Satisfactorio',
    ndtRequired: '100% Caja de Vacío (VBT) + PT en esquinas redondeadas',
    approvedBy: 'Ing. Sánchez Danny · API 653',
    issueDate: '2026-07-08',
    reviewDueDate: '2027-07-08',
    notes: 'Secuencia de salto alterno (back-step) para minimizar distorsión térmica en fondo.',
    compliance: {
      lowHydrogenVerified: true,
      preheatInterpassDefined: true,
      impactTestEvaluated: true,
      pqrSupportsEssentialVars: true,
      ndtAcceptanceDefined: true,
      pwhtEvaluated: true,
    },
    welders: [
      {
        id: 'wpq-201',
        stampId: 'S-03',
        fullName: 'Soldador Calificado Filete / Fondo',
        certNumber: 'WPQ-2026-021',
        process: 'SMAW',
        positionsQualified: '1F / 2F / 3F',
        thicknessRangeMm: '3.0 – 19.0 mm',
        expirationDate: '2027-06-10',
        continuityStatus: 'Vigente',
      },
    ],
    updatedAt: '2026-12-03T14:20:00.000Z',
  },
  {
    id: 'wps-003',
    wpsNumber: 'WPS-API653-003',
    revision: '01',
    pqrNumber: 'PQR-2026-003',
    status: 'Aprobado',
    title: 'Soldadura de Boquillas, Cuellos y Tuberías de Drenaje / Red SCI',
    process: 'GTAW + SMAW',
    processType: 'Combinado',
    zone: 'Boquillas / Manway',
    applicableTanks: ['T-23-01', 'T-23-02', 'T-23-07', 'T-23-08'],
    api653SectionRef: 'API 653 Sec. 7.3 / 9.8 · ASME B31.3',
    asmeSectionRef: 'ASME BPVC Sec. IX QW-256 / QW-253',
    baseMetalSpec1: 'ASTM A106 Gr. B / A516 Gr. 70',
    pNumber1: 'P-1 Gr. 1/2',
    baseMetalSpec2: 'ASTM A105 Brida / A516 Gr. 70 Chapa Ref.',
    pNumber2: 'P-1 Gr. 1/2',
    thicknessMinMm: 3.2,
    thicknessMaxMm: 28.0,
    diameterRange: 'Ø ≥ 2" (NPS 2 – NPS 24)',
    jointType: 'Tope (V Simple) / Inserto y Filete de Refuerzo',
    grooveAngleDeg: '37.5° ± 2.5° (Abertura raíz 3.2 mm)',
    backing: 'Sin respaldo · Purga Argón grado soldadura',
    positions: '6G (Califica todas las posiciones)',
    fillerSpecAws: 'ER70S-2 (GTAW Raíz) / E7018-1 (SMAW Relleno)',
    fNumber: 'F-6 / F-4',
    aNumber: 'A-1',
    electrodeDiametersMm: '2.4 mm (Varilla) / 2.4 – 3.2 mm (E7018)',
    shieldingGas: 'Argón 99.99% (12–15 L/min raíz)',
    currentPolarity: 'DCEN (GTAW) / DCEP (SMAW)',
    amperageRange: '95 – 145 A',
    voltageRange: '11 – 14 V (GTAW) / 22 – 25 V (SMAW)',
    travelSpeedMmMin: '70 – 150 mm/min',
    maxHeatInputKjMm: 1.8,
    preheatMinC: 35,
    interpassMaxC: 250,
    pwhtRequired: false,
    pwhtNotes: 'Evaluar PWHT en boquillas ≥ NPS 12 con chapa de refuerzo > 25 mm según API 650 Sec. 5.7.4.',
    mdmtC: -18,
    pqrLabName: 'Laboratorio Metalúrgico Certificado ISO/IEC 17025',
    pqrTestDate: '2026-08-05',
    pqrTensileMpa: 525,
    pqrBendResult: 'Aprobado (4/4)',
    pqrCharpyJ: '54 / 51 / 59 J @ -18 °C',
    pqrMacroEtch: 'Satisfactorio',
    ndtRequired: '100% RT en soldaduras a tope + MT/PT + Prueba Neumática de Chapa Ref.',
    approvedBy: 'Ing. Sánchez Danny · API 653',
    issueDate: '2026-08-12',
    reviewDueDate: '2027-08-12',
    notes: 'Aplicable a boquillas de entrada/salida, manways de 24" y cabezales de espuma SCI.',
    compliance: {
      lowHydrogenVerified: true,
      preheatInterpassDefined: true,
      impactTestEvaluated: true,
      pqrSupportsEssentialVars: true,
      ndtAcceptanceDefined: true,
      pwhtEvaluated: true,
    },
    welders: [
      {
        id: 'wpq-301',
        stampId: 'S-04',
        fullName: 'Soldador Calificado 6G (Tubería y Boquillas)',
        certNumber: 'WPQ-2026-034',
        process: 'GTAW + SMAW',
        positionsQualified: '6G (Todas posiciones)',
        thicknessRangeMm: '2.5 – 32.0 mm',
        expirationDate: '2027-07-30',
        continuityStatus: 'Vigente',
      },
    ],
    updatedAt: '2026-12-05T09:15:00.000Z',
  },
  {
    id: 'wps-004',
    wpsNumber: 'WPS-API653-004',
    revision: '00',
    pqrNumber: 'PQR-2026-004',
    status: 'En Calificación',
    title: 'Reemplazo Rápido de Planchas de Techo Cónico / Pontones (FCAW)',
    process: 'FCAW',
    processType: 'Semiautomático',
    zone: 'Techo',
    applicableTanks: ['T-23-03', 'T-23-04', 'T-23-05', 'T-23-06'],
    api653SectionRef: 'API 653 Sec. 7.3 / 9.12 · API 650 Sec. 7.2',
    asmeSectionRef: 'ASME BPVC Sec. IX QW-255',
    baseMetalSpec1: 'ASTM A36',
    pNumber1: 'P-1 Gr. 1',
    baseMetalSpec2: 'ASTM A36',
    pNumber2: 'P-1 Gr. 1',
    thicknessMinMm: 4.5,
    thicknessMaxMm: 12.7,
    diameterRange: 'Plancha de Techo',
    jointType: 'Solape / Filete Continuo en Techo',
    grooveAngleDeg: 'Filete 90° (Pierna 5 mm)',
    backing: 'N/A',
    positions: '1F, 2F',
    fillerSpecAws: 'AWS A5.20 E71T-1C H8',
    fNumber: 'F-6',
    aNumber: 'A-1',
    electrodeDiametersMm: '1.2 mm',
    shieldingGas: 'CO₂ 100% (18–22 L/min)',
    currentPolarity: 'DCEP (CC+)',
    amperageRange: '180 – 260 A',
    voltageRange: '24 – 28 V',
    travelSpeedMmMin: '260 – 380 mm/min',
    maxHeatInputKjMm: 1.5,
    preheatMinC: 10,
    interpassMaxC: 200,
    pwhtRequired: false,
    pwhtNotes: 'No requerido para planchas de techo de 3/16" (4.8 mm).',
    mdmtC: 0,
    pqrLabName: 'Laboratorio Metalúrgico (Probetas en ensayo)',
    pqrTestDate: '2026-12-18',
    pqrTensileMpa: 0,
    pqrBendResult: 'En Ensayo',
    pqrCharpyJ: 'N/A',
    pqrMacroEtch: 'En Ensayo',
    ndtRequired: '100% VT + Prueba de Estanqueidad / Burbuja / VBT',
    approvedBy: 'Pendiente Aprobación QA/QC',
    issueDate: '2026-12-10',
    reviewDueDate: '2027-12-10',
    notes: 'Requiere mamparas contra viento cuando la velocidad supere 8 km/h para proteger el gas CO₂.',
    compliance: {
      lowHydrogenVerified: true,
      preheatInterpassDefined: true,
      impactTestEvaluated: true,
      pqrSupportsEssentialVars: false,
      ndtAcceptanceDefined: true,
      pwhtEvaluated: true,
    },
    welders: [],
    updatedAt: '2026-12-18T11:30:00.000Z',
  },
  {
    id: 'wps-005',
    wpsNumber: 'WPS-API653-005',
    revision: '01',
    pqrNumber: 'PQR-2026-005',
    status: 'Pendiente Firma',
    title: 'Soldadura de Cabezales de Red Contra Incendios (SCI) · Tubo a Brida',
    process: 'SMAW',
    processType: 'Manual',
    zone: 'Drenaje / Tubería SCI',
    applicableTanks: ['T-23-01', 'T-23-02', 'T-23-07', 'T-23-08'],
    api653SectionRef: 'API 653 Sec. 7.3 · ASME B31.3',
    asmeSectionRef: 'ASME BPVC Sec. IX QW-253',
    baseMetalSpec1: 'ASTM A53 Gr. B / A106 Gr. B',
    pNumber1: 'P-1 Gr. 1',
    baseMetalSpec2: 'ASTM A105 / A234 WPB',
    pNumber2: 'P-1 Gr. 1',
    thicknessMinMm: 3.9,
    thicknessMaxMm: 19.0,
    diameterRange: 'NPS 3 – NPS 10',
    jointType: 'Slip-On Filete Doble / Tope B3',
    grooveAngleDeg: '37.5° / Filete 90°',
    backing: 'Sin respaldo',
    positions: '5G / 6G',
    fillerSpecAws: 'AWS A5.1 E6010 (Raíz) / E7018 (Relleno)',
    fNumber: 'F-3 / F-4',
    aNumber: 'A-1',
    electrodeDiametersMm: '2.4 mm / 3.2 mm',
    shieldingGas: 'N/A',
    currentPolarity: 'DCEP (CC+)',
    amperageRange: '75 – 135 A',
    voltageRange: '22 – 25 V',
    travelSpeedMmMin: '100 – 175 mm/min',
    maxHeatInputKjMm: 1.7,
    preheatMinC: 10,
    interpassMaxC: 230,
    pwhtRequired: false,
    pwhtNotes: 'No requerido. Liberación sujeta a prueba hidrostática según ASME B31.3.',
    mdmtC: 0,
    pqrLabName: 'Laboratorio Metalúrgico Certificado ISO/IEC 17025',
    pqrTestDate: '2026-11-22',
    pqrTensileMpa: 512,
    pqrBendResult: 'Aprobado (4/4)',
    pqrCharpyJ: 'N/A',
    pqrMacroEtch: 'Satisfactorio',
    ndtRequired: '100% VT + 10% RT + Prueba Hidrostática 1.5×P',
    approvedBy: 'Pendiente Firma Inspector QA/QC',
    issueDate: '2026-11-28',
    reviewDueDate: '2027-11-28',
    notes: 'Preparado para los reemplazos de ramales SCI e hidrantes asociados a TK 23-01.',
    compliance: {
      lowHydrogenVerified: true,
      preheatInterpassDefined: true,
      impactTestEvaluated: true,
      pqrSupportsEssentialVars: true,
      ndtAcceptanceDefined: true,
      pwhtEvaluated: true,
    },
    welders: [
      {
        id: 'wpq-501',
        stampId: 'S-05',
        fullName: 'Soldador Calificado SCI / Tubería',
        certNumber: 'WPQ-2026-049',
        process: 'SMAW',
        positionsQualified: '5G',
        thicknessRangeMm: '3.0 – 19.0 mm',
        expirationDate: '2027-01-25',
        continuityStatus: 'Por Vencer',
      },
    ],
    updatedAt: '2026-12-20T16:45:00.000Z',
  },
];

export function loadWpsPqrRecords(): WpsPqrRecord[] {
  if (typeof window === 'undefined') return DEFAULT_WPS_PQR_RECORDS;
  try {
    const raw = window.localStorage.getItem(WPS_PQR_STORAGE_KEY);
    if (!raw) return DEFAULT_WPS_PQR_RECORDS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_WPS_PQR_RECORDS;
    return parsed as WpsPqrRecord[];
  } catch {
    return DEFAULT_WPS_PQR_RECORDS;
  }
}

export function saveWpsPqrRecords(records: WpsPqrRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WPS_PQR_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore quota errors gracefully
  }
}

export function computeComplianceScore(c: WpsComplianceChecklist): {
  passed: number;
  total: number;
  pct: number;
} {
  const vals = [
    c.lowHydrogenVerified,
    c.preheatInterpassDefined,
    c.impactTestEvaluated,
    c.pqrSupportsEssentialVars,
    c.ndtAcceptanceDefined,
    c.pwhtEvaluated,
  ];
  const passed = vals.filter(Boolean).length;
  return {
    passed,
    total: vals.length,
    pct: Math.round((passed / vals.length) * 100),
  };
}
