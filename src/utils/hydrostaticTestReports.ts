import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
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
import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../data/activitiesData';
import { drawOfficialLogoInPdf } from './officialLogoAsset';
import { emitLocalStoreChanged } from './cloudSyncBus';
import {
  DEFAULT_CONTRATISTA_LOGO_DATA_URL,
  buildDefaultPdvsaLogoSvgString,
  rasterizeImageUrlToPngBytes,
} from './testigosValuacionData';
import {
  ArchiveFileRecord,
  generateUniqueArchiveId,
  loadLocalArchiveFiles,
  loadLocalArchiveFolders,
  recordArchiveMovement,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
} from './archiveStorage';

export const HYDROSTATIC_PTS_STORAGE_KEY = 'sgm_api653_hydrostatic_pts_reports_v1';

export type HydrostaticTestResultStatus =
  | 'APROBADA — CERO FUGAS'
  | 'EN EJECUCIÓN'
  | 'OBSERVACIÓN / REPARAR';

export const HYDROSTATIC_WITNESS_STAGES = [
  '1. Permisología, ART y Prueba de Gases (LEL = 0%)',
  '2. Bloqueo con Brida Ciega y Válvula de Purga en Sumidero',
  '3. Montaje de Cabezal Exterior («DRENAJE TECHO») y Manómetro TQ',
  '4. Llenado, Purga de Aire y Presurización Sostenida a 50 psi',
  '5. Inspección Visual de Hermeticidad (Junta Flexible / Bridas)',
  '6. Despresurización a 0 psi y Normalización del Drenaje',
] as const;

export interface HydrostaticStepRecord {
  stepNumber: number;
  stage: string;
  technicalDesc: string;
  hazards: string;
  controls: string;
  verified: boolean;
  observation: string;
}

export interface HydrostaticPhotoWitness {
  id: string;
  stage: string;
  caption: string;
  capturedAt: string;
  dataUrl: string;
  width: number;
  height: number;
  source: 'upload' | 'camera' | 'ot_evidence';
}

export interface HydrostaticTestReportRecord {
  id: string;
  ptsCode: string;
  reportCode: string;
  tankId: TankId;
  tankDisplayCode: string;
  plateId: string;
  roofType: 'Flotante' | 'Cónico';
  fuelType: string;
  normYearContract: string;
  diameterLabel: string;
  heightLabel: string;
  volumeLabel: string;
  barrelsLabel: string;
  maxTempSpGr: string;
  circuitTested: string;
  testPressurePsi: number;
  initialPressurePsi: number;
  finalPressurePsi: number;
  holdDurationMin: number;
  testFluid: string;
  manometerSerial: string;
  manometerCalibrationDate: string;
  lelReadingPct: string;
  o2ReadingPct: string;
  testResult: HydrostaticTestResultStatus;
  executionDateYmd: string;
  installation: string;
  objective: string;
  scope: string;
  normativeRefs: string[];
  roles: {
    residente: string;
    planificador?: string;
    operaciones: string;
    siaho: string;
    tecnicos: string;
    equiposEpp: string;
  };
  steps: HydrostaticStepRecord[];
  stopWorkRules: string[];
  witnesses: HydrostaticPhotoWitness[];
  signatures: {
    elaboradoPor: string;
    planificadorPor?: string;
    revisadoPor: string;
    avaladoSiaho: string;
    avaladoSiahoCi: string;
    aprobadoPdvsa: string;
  };
  officialPdfPath?: string;
  isOfficialSeed?: boolean;
  createdAt: string;
  updatedAt: string;
}

export const FLOATING_ROOF_HYDROSTATIC_TANKS: TankId[] = [
  'T-23-03',
  'T-23-04',
  'T-23-05',
  'T-23-06',
  'T-23-07',
];

const DEFAULT_NORMATIVE_REFS = [
  'API STD 650 / API STD 653: Welded Tanks for Oil Storage / Tank Inspection, Repair, Alteration, and Reconstruction.',
  'API RP 575: Guidelines and Methods for Inspection of Existing Atmospheric and Low-Pressure Storage Tanks.',
  'Normas Técnicas PDVSA: IR-S-04 (Sistema de Permisos de Trabajo), IR-S-17 (Análisis de Riesgos del Trabajo - ART), SI-S-20 (Procedimientos de Trabajo) y PI-02-05-01 (Pruebas Hidrostáticas en Tuberías y Equipos).',
  'ISO 9001:2015 / LOPCYMAT: Gestión de calidad en inspección, trazabilidad documental y prevención de riesgos laborales.',
];

const DEFAULT_STOP_WORK_RULES = [
  '(1) Lectura de explosimetría LEL > 0%.',
  '(2) Fuga, goteo o deformación en bridas, válvulas, mangueras o junta flexible articulada del tanque.',
  '(3) Falla o descalibración del manómetro TQ (rango 0–200 psi).',
  '(4) Lluvia intensa o tormenta eléctrica sobre el techo flotante.',
  '(5) Ausencia del vigía de seguridad o permiso de trabajo vencido. Ante cualquier emergencia, notificar de inmediato a Sala de Control / Operaciones PDVSA Planta Guatire y activar unidad de ambulancia en sitio.',
];

function metersToFeetInches(meters: number): string {
  const totalInches = Math.round(meters * 39.3700787);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}' ${inches}"`;
}

function buildStepsForTank(
  tankCode: string,
  isFloating: boolean,
  allVerified: boolean
): HydrostaticStepRecord[] {
  const roofAccessText = isFloating
    ? `al techo flotante del Tanque ${tankCode}`
    : `a la cubierta/boquillas del Tanque ${tankCode}`;
  const sumpText = isFloating
    ? `Acceder al techo flotante del ${tankCode} por la escalera articulada. Desmontar pernería en la conexión interna del sumidero, limpiar asiento de junta e instalar la brida ciega con niple, codo y válvula de bola de 1/2" para purga, apretando sus 8 espárragos en cruz.`
    : `Aislar la toma interna del drenaje/boquilla del ${tankCode}, desmontar pernería, limpiar asiento de junta e instalar brida ciega con niple, codo y válvula de bola de 1/2" para purga, apretando espárragos en cruz.`;
  const drainLabel = isFloating
    ? 'junta flexible articulada helicoidal bajo techo'
    : 'tramo de drenaje y juntas bridadas';

  return [
    {
      stepNumber: 1,
      stage: '1. Permisología y Prueba de Gases',
      technicalDesc: `Solicitar y validar Permiso de Trabajo en Frío y certificado de acceso ${roofAccessText} junto con el ART firmado por PDVSA. Efectuar prueba de explosimetría (LEL = 0%) en el perímetro exterior («DRENAJE TECHO») y sobre la cubierta del techo.`,
      hazards:
        'Presencia de vapores de hidrocarburo, caídas en escalera articulada o cubierta, maniobra de camión cisterna en área de diques.',
      controls:
        'No iniciar labores sin permiso aprobado por PDVSA y LEL = 0%. Señalizar área de trabajo y guiar el camión cisterna con señalero.',
      verified: allVerified,
      observation: allVerified ? 'Permiso aprobado por PDVSA; LEL = 0% verificado.' : '',
    },
    {
      stepNumber: 2,
      stage: '2. Bloqueo en Sumidero del Techo',
      technicalDesc: sumpText,
      hazards:
        'Atrapamiento de dedos/manos en bridas, caída desde escalera articulada o resbalón en cubierta, caída de herramientas.',
      controls:
        'Uso obligatorio de guantes mecánicos, mantener tres puntos de apoyo en la escalera, asegurar herramientas y verificar empacadura nueva.',
      verified: allVerified,
      observation: allVerified ? 'Brida ciega y válvula 1/2" torqueadas en cruz.' : '',
    },
    {
      stepNumber: 3,
      stage: '3. Montaje del Cabezal Exterior («DRENAJE TECHO»)',
      technicalDesc: `Limpiar e inspeccionar la válvula de bola y brida exterior rotulada «DRENAJE TECHO» en el ${tankCode}. Acoplar el múltiple (manifold) de presurización con válvula de corte y manómetro TQ (0–200 psi) y tender manguera desde la motobomba del camión cisterna.`,
      hazards:
        'Desacople de manguera por presión, sobreesfuerzo al manipular llaves de tubo/golpe, lectura errónea por manómetro descalibrado.',
      controls:
        'Verificar pasadores en acoples de manguera, confirmar certificado de calibración vigente del manómetro TQ y adoptar posturas seguras.',
      verified: allVerified,
      observation: allVerified ? 'Manómetro TQ calibrado instalado y pasadores asegurados.' : '',
    },
    {
      stepNumber: 4,
      stage: '4. Llenado y Purga de Aire en Sumidero',
      technicalDesc:
        'Abrir la válvula de bola de 1/2" en la brida ciega del sumidero del techo e iniciar bombeo lento de agua limpia con la motobomba hasta evacuar todo el aire de la tubería (chorro continuo sin burbujas). Cerrar herméticamente la válvula de venteo.',
      hazards:
        'Bolsas de aire atrapado (riesgo de expansión súbita), acumulación de agua sobre el techo flotante.',
      controls:
        'Purgar el 100% del aire antes de presurizar. Mantener comunicación radial directa entre operador de motobomba y técnico en techo.',
      verified: allVerified,
      observation: allVerified ? 'Purga 100% sin burbujas confirmada vía radio.' : '',
    },
    {
      stepNumber: 5,
      stage: '5. Presurización y Retención a 50 psi',
      technicalDesc:
        'Elevar gradualmente la presión hasta alcanzar 50 psi en el manómetro TQ. Cerrar la válvula de corte del cabezal, detener bombeo y sostener la presión de 50 psi durante el período de verificación establecido.',
      hazards:
        'Sobrepresurización de la línea o junta flexible articulada, proyección de fluido por falla de empacadura.',
      controls:
        'Mantener al personal fuera de la línea de fuego frente a bridas y tapones. Controlar incremento gradual de presión sin exceder 50 psi.',
      verified: allVerified,
      observation: allVerified ? 'Presión estabilizada en 50 psi sin caída.' : '',
    },
    {
      stepNumber: 6,
      stage: '6. Inspección Visual de Hermeticidad',
      technicalDesc: `Con la línea estabilizada a 50 psi, inspeccionar la válvula exterior «DRENAJE TECHO», la brida ciega en el sumidero y el tramo interno bajo techo (soldaduras, bridas y ${drainLabel}) verificando cero caída de presión y cero fugas.`,
      hazards:
        'Condiciones de espacio confinado bajo techo flotante, iluminación deficiente o tropiezos con soportes internos.',
      controls:
        'Verificar LEL = 0% continuo, usar linternas intrínsecamente seguras y mantener vigía permanente en el acceso al techo.',
      verified: allVerified,
      observation: allVerified ? 'Cero fugas ni exudaciones en junta articulada y bridas.' : '',
    },
    {
      stepNumber: 7,
      stage: '7. Despresurización y Normalización',
      technicalDesc: `Tras la conformidad de Inspección PDVSA, abrir lentamente la válvula de purga para llevar la presión a 0 psi antes de soltar pernos. Retirar brida ciega y cabezal de prueba, reconectar el drenaje original del ${tankCode} y ordenar el área.`,
      hazards:
        'Desacople bajo presión remanente, derrame no controlado del agua de prueba en el cubeto.',
      controls:
        'Confirmar 0 psi en el manómetro TQ antes de aflojar espárragos. Canalizar el drenaje de agua conforme a las normas ambientales de planta.',
      verified: allVerified,
      observation: allVerified ? 'Presión en 0 psi verificada; línea normalizada.' : '',
    },
  ];
}

function formatNumberEsVe(val: number, decimals = 2): string {
  return val.toLocaleString('es-VE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatYmdLongEs(ymd: string): string {
  const months = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ];
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd;
  const [y, m, d] = parts;
  return `${String(d).padStart(2, '0')} de ${months[m - 1] ?? String(m)} de ${y}`;
}

export function formatYmdSlash(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function createHydrostaticReportTemplateForTank(
  tankId: TankId,
  options?: {
    activeUserName?: string;
    executionDateYmd?: string;
    isOfficialT2307?: boolean;
    reportSeq?: number;
  }
): HydrostaticTestReportRecord {
  const info = TANK_INFO[tankId];
  const isFloating = info.roofType === 'Flotante';
  const shortNum = tankId.replace(/[^0-9]/g, ''); // e.g. 2307
  const seqStr = String(options?.reportSeq ?? 1).padStart(3, '0');
  const isOfficialT2307 = options?.isOfficialT2307 ?? false;
  const execDate = options?.executionDateYmd || (isOfficialT2307 ? '2026-12-04' : '2026-12-05');
  const residente = options?.activeUserName?.trim() || 'Ing. Danny José Sánchez Rodríguez';
  const nowIso = new Date().toISOString();

  const platePhysical = tankId.replace('T-23-0', 'T-23-');
  const normContract =
    tankId === 'T-23-07'
      ? 'API STD 650 / 1985 / Contrato 71107-80'
      : 'API STD 650 / API STD 653 (Planta Guatire)';

  const heightLabel =
    tankId === 'T-23-07'
      ? `14,656 m (48' 1" aprox. | Placa: 48' 0")`
      : `${info.heightM.toFixed(3).replace('.', ',')} m (${metersToFeetInches(info.heightM)})`;

  const barrelsLabel =
    tankId === 'T-23-07'
      ? '54.823,18 BBL (Nominal placa: 54.300 BBL)'
      : `${formatNumberEsVe(info.volumeBarrels, 2)} BBL`;

  const circuit = isFloating
    ? 'Línea de Drenaje de Techo Flotante'
    : 'Línea de Drenaje / Boquillas Auxiliares';

  return {
    id: isOfficialT2307
      ? 'pts-ph-t2307-official'
      : `pts-ph-${tankId.toLowerCase()}-${seqStr}-${Date.now()}`,
    ptsCode: `ILE-PTS-PH-T${shortNum}`,
    reportCode: `REP-PH-T${shortNum}-${seqStr}`,
    tankId,
    tankDisplayCode: info.displayCode,
    plateId: `${info.displayCode} (Placa física: ${platePhysical})`,
    roofType: info.roofType,
    fuelType: info.fuelType,
    normYearContract: normContract,
    diameterLabel: `${info.diameterM.toFixed(3).replace('.', ',')} m (${metersToFeetInches(info.diameterM)}) | ${info.radiusM.toFixed(3).replace('.', ',')} m (${metersToFeetInches(info.radiusM)})`,
    heightLabel,
    volumeLabel: `${formatNumberEsVe(info.volumeM3, 2)} m³ | ${formatNumberEsVe(info.volumeLiters, 2)} Litros`,
    barrelsLabel,
    maxTempSpGr: '85 °F | G.E.: 1,00 | Atmosférica',
    circuitTested: circuit,
    testPressurePsi: 50,
    initialPressurePsi: isOfficialT2307 ? 50 : 50,
    finalPressurePsi: isOfficialT2307 ? 50 : 50,
    holdDurationMin: 60,
    testFluid: 'Agua limpia',
    manometerSerial: 'TQ-0-200 PSI',
    manometerCalibrationDate: execDate,
    lelReadingPct: '0%',
    o2ReadingPct: '20,9%',
    testResult: isOfficialT2307 ? 'APROBADA — CERO FUGAS' : 'EN EJECUCIÓN',
    executionDateYmd: execDate,
    installation: 'Planta Guatire (PDVSA)',
    objective: isFloating
      ? `Establecer los pasos técnicos, operacionales y de Seguridad Industrial, Ambiente e Higiene Ocupacional (SIAHO/HSE) para ejecutar de manera segura y controlada la prueba hidrostática a 50 psi en la línea de drenaje de lluvia del techo flotante del Tanque ${info.displayCode} (desde la toma exterior rotulada «DRENAJE TECHO» hasta el sumidero de captación sobre la cubierta del techo), garantizando su hermeticidad sin incidentes personales, operacionales ni ambientales.`
      : `Establecer los pasos técnicos, operacionales y de Seguridad Industrial (SIAHO/HSE) para ejecutar de manera segura y controlada la prueba hidrostática a 50 psi en el circuito de drenaje y boquillas del Tanque ${info.displayCode}, garantizando su hermeticidad sin incidentes personales, operacionales ni ambientales.`,
    scope: isFloating
      ? `Aplica a todo el personal propio y contratado de Inversora La Experta B.G., C.A. involucrado en las labores de preparación, aislamiento con brida ciega y válvula de purga en el sumidero del techo flotante, acoplamiento del cabezal de presurización exterior, bombeo desde camión cisterna, inspección de juntas bridadas y junta flexible articulada bajo techo, despresurización y normalización del Tanque ${info.displayCode} en la Planta de Distribución y Llenado Guatire.`
      : `Aplica a todo el personal propio y contratado de Inversora La Experta B.G., C.A. involucrado en las labores de preparación, bloqueo con brida ciega, presurización exterior a 50 psi, inspección de juntas bridadas, despresurización y normalización del Tanque ${info.displayCode} en la Planta de Distribución y Llenado Guatire.`,
    normativeRefs: [...DEFAULT_NORMATIVE_REFS],
    roles: {
      residente: `${residente}: Planificar la actividad en el Tanque ${info.displayCode}, tramitar el Permiso de Trabajo y ART ante PDVSA, verificar calibración del manómetro TQ (0–200 psi), supervisar el bloqueo en sumidero y la presurización a 50 psi, certificar resultados y emitir el informe final.`,
      planificador: `${INSTITUTIONAL_META.planificador}: Planificación del alcance EDT, programación en el Cronograma Maestro, asignación en el Planificador Diario, control de HH y seguimiento de ejecución de la prueba hidrostática en el Tanque ${info.displayCode}.`,
      operaciones:
        'Ing. Samuel Gill: Asegurar la disponibilidad oportuna de camión cisterna, motobomba auxiliar, cabezal de prueba, brida ciega con válvula de purga y cuadrilla técnica calificada.',
      siaho:
        'Supervisor / Inspector SIAHO (HSE): Realizar monitoreo de atmósfera (explosimetría LEL = 0%, O₂ = 19,5–23,5%) en el dique y cubierta del techo antes del ingreso, verificar EPP completo, señalizar el área presurizada y asegurar ambulancia y extintores en sitio.',
      tecnicos:
        'Técnicos Mecánicos / Tuberos / Ayudantes: Limpiar brida exterior («DRENAJE TECHO»), instalar brida ciega con 8 espárragos y válvula de bola de 1/2" en el sumidero del techo, tender mangueras desde la cisterna, purgar aire e inspeccionar juntas bajo supervisión.',
      equiposEpp:
        'Camión cisterna con agua limpia, motobomba auxiliar, cabezal (manifold) con válvula de corte y manómetro calibrado TQ (rango 0–200 psi), brida ciega con codo y válvula de purga de 1/2" con 8 espárragos, llaves mixtas/de golpe, llaves de tubo, detector multigas, casco dieléctrico, lentes de seguridad, guantes de carnaza/nitrilo, braga ignífuga y calzado de seguridad antirresbalante.',
    },
    steps: buildStepsForTank(info.displayCode, isFloating, isOfficialT2307),
    stopWorkRules: [...DEFAULT_STOP_WORK_RULES],
    witnesses: [],
    signatures: {
      elaboradoPor: 'Ing. Danny J. Sánchez R.',
      planificadorPor: INSTITUTIONAL_META.planificador,
      revisadoPor: 'Ing. Samuel Gill',
      avaladoSiaho: 'Inspector SIAHO / HSE',
      avaladoSiahoCi: '',
      aprobadoPdvsa: 'Representante PDVSA Operaciones / SIAHO',
    },
    officialPdfPath: isOfficialT2307 ? INSTITUTIONAL_META.pdfPtsHidrostaticaT2307Path : undefined,
    isOfficialSeed: isOfficialT2307 || FLOATING_ROOF_HYDROSTATIC_TANKS.includes(tankId),
    createdAt: isOfficialT2307 ? '2026-12-04T09:00:00.000Z' : nowIso,
    updatedAt: isOfficialT2307 ? '2026-12-04T09:00:00.000Z' : nowIso,
  };
}

export function buildInitialHydrostaticSeedReports(): HydrostaticTestReportRecord[] {
  // Seed T 23-07 (official attached PTS) + T 23-03 through T 23-06 (all Floating Roof tanks)
  const orderedTanks: TankId[] = ['T-23-07', 'T-23-03', 'T-23-04', 'T-23-05', 'T-23-06'];
  return orderedTanks.map((tankId) =>
    createHydrostaticReportTemplateForTank(tankId, {
      isOfficialT2307: tankId === 'T-23-07',
      executionDateYmd: tankId === 'T-23-07' ? '2026-12-04' : '2026-12-05',
      reportSeq: 1,
    })
  );
}

function ensureFloatingTankSeeds(
  records: HydrostaticTestReportRecord[]
): HydrostaticTestReportRecord[] {
  const byId = new Map<string, HydrostaticTestReportRecord>();
  records.forEach((rec) => {
    if (rec && typeof rec.id === 'string') {
      byId.set(rec.id, rec);
    }
  });

  const seeds = buildInitialHydrostaticSeedReports();
  seeds.forEach((seed) => {
    const existingForTank = Array.from(byId.values()).find(
      (r) => r.id === seed.id || (seed.isOfficialSeed && r.ptsCode === seed.ptsCode)
    );
    if (!existingForTank) {
      byId.set(seed.id, seed);
    } else if (seed.officialPdfPath && !existingForTank.officialPdfPath) {
      byId.set(existingForTank.id, {
        ...existingForTank,
        officialPdfPath: seed.officialPdfPath,
      });
    }
  });

  return Array.from(byId.values())
    .map((rec) => {
      const plannerName = rec.signatures?.planificadorPor?.trim() || INSTITUTIONAL_META.planificador;
      const plannerRole =
        rec.roles?.planificador?.trim() ||
        `${plannerName}: Planificación del alcance EDT, programación en el Cronograma Maestro, asignación en el Planificador Diario, control de HH y seguimiento de ejecución de la prueba hidrostática en el Tanque ${rec.tankDisplayCode}.`;
      return {
        ...rec,
        roles: {
          ...rec.roles,
          planificador: plannerRole,
        },
        signatures: {
          ...rec.signatures,
          planificadorPor: plannerName,
        },
      };
    })
    .sort((a, b) => {
      if (a.tankId === 'T-23-07' && b.tankId !== 'T-23-07') return -1;
      if (b.tankId === 'T-23-07' && a.tankId !== 'T-23-07') return 1;
      return b.updatedAt.localeCompare(a.updatedAt) || a.tankId.localeCompare(b.tankId);
    });
}

export function loadHydrostaticReports(): HydrostaticTestReportRecord[] {
  if (typeof window === 'undefined') return buildInitialHydrostaticSeedReports();
  try {
    const raw = window.localStorage.getItem(HYDROSTATIC_PTS_STORAGE_KEY);
    if (!raw) {
      const seeded = ensureFloatingTankSeeds([]);
      saveHydrostaticReports(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return ensureFloatingTankSeeds([]);
    }
    return ensureFloatingTankSeeds(parsed as HydrostaticTestReportRecord[]);
  } catch {
    return ensureFloatingTankSeeds([]);
  }
}

export function saveHydrostaticReports(records: HydrostaticTestReportRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = ensureFloatingTankSeeds(records);
    window.localStorage.setItem(HYDROSTATIC_PTS_STORAGE_KEY, JSON.stringify(normalized));
    emitLocalStoreChanged('hydrostatic_reports');
  } catch {
    // Ignore localStorage quota failures cleanly
  }
}

function getLastAutoTableY(doc: jsPDF, fallback: number): number {
  const rec = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return typeof rec.lastAutoTable?.finalY === 'number' ? rec.lastAutoTable.finalY : fallback;
}

export async function generateHydrostaticReportPdfBlob(
  record: HydrostaticTestReportRecord
): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 215.9mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 279.4mm
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;

  // Running top bar
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `INVERSORA LA EXPERTA B.G., C.A.  |  REPORTE Y PTS PRUEBA HIDROSTÁTICA  |  CÓDIGO: ${record.ptsCode} (${record.reportCode})`,
    pageWidth - marginX,
    10.5,
    { align: 'right' }
  );

  // Dark Navy Title Banner matching Official PTS PDF
  doc.setFillColor(23, 55, 94);
  doc.rect(marginX, 13, contentW, 20, 'F');
  drawOfficialLogoInPdf(doc, marginX + 2.5, 15.2, 26, 15.5, true);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('INVERSORA LA EXPERTA B.G., C.A.', pageWidth / 2 + 12, 18.5, { align: 'center' });
  doc.setFontSize(10.5);
  doc.text(
    'REPORTE TÉCNICO Y PROCEDIMIENTO DE TRABAJO SEGURO (PTS)',
    pageWidth / 2 + 12,
    24,
    { align: 'center' }
  );
  doc.setFontSize(9.5);
  doc.text(
    `PRUEBA HIDROSTÁTICA DE ${record.circuitTested.toUpperCase()} — TANQUE ${record.tankDisplayCode}`,
    pageWidth / 2 + 12,
    29.5,
    { align: 'center' }
  );

  const plannerName =
    record.signatures.planificadorPor?.trim() || INSTITUTIONAL_META.planificador;

  // Metadata 4-column box
  autoTable(doc, {
    startY: 34,
    margin: { left: marginX, right: marginX },
    body: [
      [
        `Código PTS / Reporte:\n${record.ptsCode}\n${record.reportCode}`,
        `Fecha Ejecución:\n${formatYmdLongEs(record.executionDateYmd)}`,
        `Instalación / Planificador:\n${record.installation}\nPlanificador: ${plannerName}`,
        `Equipo / Servicio:\nTanque ${record.tankDisplayCode} (${record.fuelType})\n${record.testResult}`,
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      halign: 'center',
      valign: 'middle',
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: contentW * 0.24 },
      1: { cellWidth: contentW * 0.25 },
      2: { cellWidth: contentW * 0.23 },
      3: { cellWidth: contentW * 0.28 },
    },
  });

  let y = getLastAutoTableY(doc, 52) + 5;

  // 1. Objetivo y Alcance
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 55, 94);
  doc.text(`1. OBJETIVO Y ALCANCE ESPECÍFICO (TANQUE ${record.tankDisplayCode})`, marginX, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    body: [
      ['Objetivo', record.objective],
      ['Alcance', record.scope],
    ],
    theme: 'grid',
    styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [30, 41, 59], overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 24, fontStyle: 'bold', fillColor: [241, 245, 249] },
      1: { cellWidth: contentW - 24 },
    },
  });

  y = getLastAutoTableY(doc, y + 20) + 5;

  // 2. Marco Normativo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 55, 94);
  doc.text('2. MARCO NORMATIVO Y REFERENCIAS TÉCNICAS', marginX, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    body: record.normativeRefs.map((ref) => [`• ${ref}`]),
    theme: 'plain',
    styles: { fontSize: 7.5, cellPadding: 1.1, textColor: [30, 41, 59], overflow: 'linebreak' },
  });

  y = getLastAutoTableY(doc, y + 18) + 4;

  // 3. Ficha Técnica y Datos Métricos + Parámetros de Prueba
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 55, 94);
  doc.text(`3. FICHA TÉCNICA, DATOS MÉTRICOS Y PARÁMETROS DE PRUEBA (${record.tankDisplayCode})`, marginX, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    body: [
      ['Identificación / Placa', record.plateId, 'Tipo de Techo / Servicio', `Techo ${record.roofType} / ${record.fuelType}`],
      ['Norma / Año / Contrato', record.normYearContract, 'Diámetro / Radio', record.diameterLabel],
      ['Altura del Tanque', record.heightLabel, 'Volumen Geométrico', record.volumeLabel],
      ['Capacidad en Barriles', record.barrelsLabel, 'Temp. Máx. / Gravedad Esp.', record.maxTempSpGr],
      ['Circuito a Probar', record.circuitTested, 'Presión / Fluido', `${record.testPressurePsi} psi sostenidos | ${record.testFluid}`],
      [
        'Manómetro TQ / Calibración',
        `${record.manometerSerial} (Cal: ${formatYmdSlash(record.manometerCalibrationDate)})`,
        'Lecturas Presión / Gases',
        `Ini: ${record.initialPressurePsi} psi → Fin: ${record.finalPressurePsi} psi (${record.holdDurationMin} min) | LEL: ${record.lelReadingPct} | O₂: ${record.o2ReadingPct}`,
      ],
      ['Dictamen / Resultado', record.testResult, 'Fecha Emisión Reporte', formatYmdLongEs(record.executionDateYmd)],
    ],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42], overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold', fillColor: [241, 245, 249] },
      1: { cellWidth: contentW * 0.5 - 36 },
      2: { cellWidth: 38, fontStyle: 'bold', fillColor: [241, 245, 249] },
      3: { cellWidth: contentW * 0.5 - 38 },
    },
  });

  y = getLastAutoTableY(doc, y + 40) + 5;

  // 4. Roles, Equipos y EPP
  if (y > 230) {
    doc.addPage();
    y = 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 55, 94);
  doc.text('4. ROLES, RESPONSABILIDADES, EQUIPOS Y EPP OBLIGATORIO', marginX, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    body: [
      ['Ing. Residente', record.roles.residente],
      [
        'Planificación y Control',
        record.roles.planificador ||
          `${plannerName}: Planificación EDT, programación en cronograma, asignación en planificador diario y seguimiento de ejecución en el Tanque ${record.tankDisplayCode}.`,
      ],
      ['Gerente de Operaciones', record.roles.operaciones],
      ['Supervisor / Inspector SIAHO', record.roles.siaho],
      ['Técnicos / Tuberos', record.roles.tecnicos],
      ['Equipos y EPP Requerido', record.roles.equiposEpp],
    ],
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2, textColor: [30, 41, 59], overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold', fillColor: [241, 245, 249] },
      1: { cellWidth: contentW - 38 },
    },
  });

  // 5. Secuencia Operacional (7 Etapas + Verificación)
  y = getLastAutoTableY(doc, y + 36) + 5;
  if (y > 210) {
    doc.addPage();
    y = 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 55, 94);
  doc.text(`5. SECUENCIA OPERACIONAL PASO A PASO Y VERIFICACIÓN EN CAMPO (${record.tankDisplayCode})`, marginX, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Etapa / Actividad', 'Descripción Técnica del Procedimiento', 'Peligros / Riesgos', 'Medidas Preventivas', 'Estado / Obs.']],
    body: record.steps.map((st) => [
      st.stage,
      st.technicalDesc,
      st.hazards,
      st.controls,
      `${st.verified ? 'VERIFICADO' : 'PENDIENTE'}${st.observation ? `\n${st.observation}` : ''}`,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [23, 55, 94], textColor: 255, fontSize: 7.5, fontStyle: 'bold' },
    styles: { fontSize: 7.1, cellPadding: 2, textColor: [30, 41, 59], overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 28, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 52 },
      2: { cellWidth: 36 },
      3: { cellWidth: 44 },
      4: { cellWidth: contentW - 160, fontStyle: 'bold' },
    },
  });

  // 6. Reglas de Oro (Stop Work)
  y = getLastAutoTableY(doc, y + 40) + 5;
  if (y > 225) {
    doc.addPage();
    y = 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 55, 94);
  doc.text('6. REGLAS DE ORO Y ACTUACIÓN EN CASO DE EMERGENCIA (STOP WORK)', marginX, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    body: [
      [
        `SUSPENSIÓN INMEDIATA DE LA ACTIVIDAD (STOP WORK): Detener inmediatamente el bombeo y despresurizar de forma controlada si se presenta:\n${record.stopWorkRules.join(' ')}`,
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2.6,
      fillColor: [254, 243, 199],
      textColor: [120, 53, 15],
      lineColor: [180, 83, 9],
      overflow: 'linebreak',
    },
  });

  // 7. Testigos Fotográficos Integrados
  y = getLastAutoTableY(doc, y + 20) + 6;
  if (y > 220) {
    doc.addPage();
    y = 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 55, 94);
  doc.text(
    `7. REGISTRO DE TESTIGOS FOTOGRÁFICOS DE LA PRUEBA (${record.witnesses.length} EVIDENCIA${record.witnesses.length === 1 ? '' : 'S'})`,
    marginX,
    y
  );
  y += 4;

  if (record.witnesses.length === 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      body: [
        [
          `Sin testigos fotográficos adjuntos al momento de emitir este reporte. Puede anexar fotografías directamente en el apartado de Reportes (Prueba Hidrostática PTS) o importarlas desde las OT del Tanque ${record.tankDisplayCode}.`,
        ],
      ],
      theme: 'grid',
      styles: { fontSize: 7.8, cellPadding: 3, textColor: [71, 85, 105], fillColor: [248, 250, 252] },
    });
    y = getLastAutoTableY(doc, y + 14) + 6;
  } else {
    const colGap = 5;
    const cardW = (contentW - colGap) / 2;
    const imgBoxH = 52;
    const cardTotalH = imgBoxH + 17;

    for (let i = 0; i < record.witnesses.length; i += 2) {
      if (y + cardTotalH > pageHeight - 24) {
        doc.addPage();
        y = 16;
      }

      const pair = record.witnesses.slice(i, i + 2);
      for (let col = 0; col < pair.length; col += 1) {
        const witness = pair[col];
        const cardX = marginX + col * (cardW + colGap);

        // Card border & stage header
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.35);
        doc.setFillColor(248, 250, 252);
        doc.rect(cardX, y, cardW, cardTotalH, 'FD');

        doc.setFillColor(23, 55, 94);
        doc.rect(cardX, y, cardW, 6.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(255, 255, 255);
        const stageLabel = doc.splitTextToSize(
          `#${i + col + 1} · ${witness.stage}`,
          cardW - 4
        ) as string[];
        doc.text(stageLabel[0] ?? witness.stage, cardX + 2, y + 4.4);

        // Rasterize photo reliably to PNG for jsPDF embedding
        try {
          const rasterized = await rasterizeImageUrlToPngBytes(witness.dataUrl);
          if (rasterized) {
            const maxImgW = cardW - 4;
            const maxImgH = imgBoxH - 3;
            const ratio = Math.min(maxImgW / rasterized.width, maxImgH / rasterized.height);
            const drawW = Math.max(10, rasterized.width * ratio);
            const drawH = Math.max(10, rasterized.height * ratio);
            const drawX = cardX + (cardW - drawW) / 2;
            const drawY = y + 7.5 + (maxImgH - drawH) / 2;

            // Convert Uint8Array to base64 dataUrl PNG
            let binary = '';
            for (let b = 0; b < rasterized.bytes.length; b += 1) {
              binary += String.fromCharCode(rasterized.bytes[b]);
            }
            const pngDataUrl = `data:image/png;base64,${window.btoa(binary)}`;
            doc.addImage(pngDataUrl, 'PNG', drawX, drawY, drawW, drawH);
          }
        } catch {
          // Keep bordered placeholder if image rasterization fails
        }

        // Caption & timestamp strip
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
        doc.setTextColor(15, 23, 42);
        const capLines = doc.splitTextToSize(
          `${witness.caption || `Evidencia ${record.tankDisplayCode}`} (${witness.capturedAt.slice(0, 16).replace('T', ' ')})`,
          cardW - 4
        ) as string[];
        doc.text(capLines.slice(0, 2), cardX + 2, y + imgBoxH + 10);
      }

      y += cardTotalH + 4;
    }
  }

  // 8. Firmas de Elaboración, Revisión y Aprobación
  if (y + 38 > pageHeight - 18) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 55, 94);
  doc.text('8. FIRMAS DE ELABORACIÓN, REVISIÓN Y APROBACIÓN (EMPRESA / PDVSA)', marginX, y);
  y += 2.5;

  const sigColW = contentW / 5;
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'ELABORADO POR\n(ING. RESIDENTE)',
        'PLANIFICADO POR\n(PLANIFICACIÓN)',
        'REVISADO POR\n(OPERACIONES)',
        'AVALADO POR\n(SIAHO / HSE)',
        'APROBADO POR\n(CUSTODIO / PDVSA)',
      ],
    ],
    body: [
      [
        `\n\n_____________________\n${record.signatures.elaboradoPor}\nIngeniero Residente\nInversora La Experta B.G.`,
        `\n\n_____________________\n${plannerName}\nPlanificador Principal\nInversora La Experta B.G.`,
        `\n\n_____________________\n${record.signatures.revisadoPor}\nGerente de Operaciones\nInversora La Experta B.G.`,
        `\n\n_____________________\n${record.signatures.avaladoSiaho}\nInversora La Experta B.G.\nC.I.: ${record.signatures.avaladoSiahoCi || '______________'}`,
        `\n\n_____________________\n${record.signatures.aprobadoPdvsa}\nFecha: ${formatYmdSlash(record.executionDateYmd)}`,
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [226, 232, 240],
      textColor: [23, 55, 94],
      fontSize: 6.8,
      fontStyle: 'bold',
      halign: 'center',
    },
    styles: {
      fontSize: 6.7,
      cellPadding: 2,
      halign: 'center',
      textColor: [15, 23, 42],
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: sigColW },
      1: { cellWidth: sigColW },
      2: { cellWidth: sigColW },
      3: { cellWidth: sigColW },
      4: { cellWidth: sigColW },
    },
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Planta de Distribución y Llenado Guatire — Tanque ${record.tankDisplayCode} — ${record.ptsCode} / ${record.reportCode} — Sistema de Gestión HSE / API 650 / API 653`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  return doc.output('blob');
}

// ============================================================================
// WORD (.DOCX) GENERATOR — PTS + HYDROSTATIC REPORT + PHOTOGRAPHIC WITNESSES
// ============================================================================

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '334155',
} as const;

const ALL_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
};

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
} as const;

const NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
};

function makeDocxCell(opts: {
  text: string;
  widthTwips?: number;
  bold?: boolean;
  fontSizeHalfPt?: number;
  colorHex?: string;
  shadingHex?: string;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  colSpan?: number;
  borders?: typeof ALL_BORDERS | typeof NO_BORDERS;
}): TableCell {
  const lines = String(opts.text ?? '').split('\n');
  return new TableCell({
    width: opts.widthTwips ? { size: opts.widthTwips, type: WidthType.DXA } : undefined,
    columnSpan: opts.colSpan,
    verticalAlign: VerticalAlign.CENTER,
    borders: opts.borders ?? ALL_BORDERS,
    shading: opts.shadingHex
      ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.shadingHex }
      : undefined,
    margins: { top: 55, bottom: 55, left: 90, right: 90 },
    children: lines.map(
      (line) =>
        new Paragraph({
          alignment: opts.align ?? AlignmentType.LEFT,
          spacing: { before: 10, after: 10, line: 230 },
          children: [
            new TextRun({
              text: line,
              font: 'Arial',
              size: opts.fontSizeHalfPt ?? 17,
              bold: opts.bold ?? false,
              color: opts.colorHex ?? '0F172A',
            }),
          ],
        })
    ),
  });
}

function fitProportionallyPx(
  srcW: number,
  srcH: number,
  maxW: number,
  maxH: number
): { width: number; height: number } {
  if (!srcW || !srcH) return { width: maxW, height: maxH };
  const ratio = Math.min(maxW / srcW, maxH / srcH);
  return {
    width: Math.max(24, Math.round(srcW * ratio)),
    height: Math.max(24, Math.round(srcH * ratio)),
  };
}

export async function generateHydrostaticReportDocxBlob(
  record: HydrostaticTestReportRecord
): Promise<Blob> {
  const pageWidthTwips = 12240; // Letter width 8.5in
  const pageHeightTwips = 15840; // Letter height 11in
  const marginTwips = 620;
  const contentWidthTwips = pageWidthTwips - marginTwips * 2; // 11000 twips

  const [contratistaLogoBin, pdvsaLogoBin] = await Promise.all([
    rasterizeImageUrlToPngBytes(DEFAULT_CONTRATISTA_LOGO_DATA_URL),
    rasterizeImageUrlToPngBytes(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildDefaultPdvsaLogoSvgString())}`
    ),
  ]);

  const logoLeftW = Math.round(contentWidthTwips * 0.28);
  const titleMidW = Math.round(contentWidthTwips * 0.48);
  const logoRightW = contentWidthTwips - logoLeftW - titleMidW;

  const headerLogosTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [logoLeftW, titleMidW, logoRightW],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: logoLeftW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                children: contratistaLogoBin
                  ? [
                      new ImageRun({
                        type: 'png',
                        data: contratistaLogoBin.bytes,
                        transformation: fitProportionallyPx(
                          contratistaLogoBin.width,
                          contratistaLogoBin.height,
                          135,
                          52
                        ),
                      }),
                    ]
                  : [
                      new TextRun({
                        text: 'INVERSORA LA EXPERTA B.G., C.A.',
                        font: 'Arial',
                        size: 16,
                        bold: true,
                      }),
                    ],
              }),
            ],
          }),
          new TableCell({
            width: { size: titleMidW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: 'INVERSORA LA EXPERTA B.G., C.A.',
                    font: 'Arial',
                    size: 18,
                    bold: true,
                    color: '17375E',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: 'REPORTE Y PROCEDIMIENTO DE TRABAJO SEGURO (PTS)',
                    font: 'Arial',
                    size: 19,
                    bold: true,
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `PRUEBA HIDROSTÁTICA ${record.circuitTested.toUpperCase()} — ${record.tankDisplayCode}`,
                    font: 'Arial',
                    size: 16,
                    bold: true,
                    color: '0369A1',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: logoRightW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: pdvsaLogoBin
                  ? [
                      new ImageRun({
                        type: 'png',
                        data: pdvsaLogoBin.bytes,
                        transformation: fitProportionallyPx(
                          pdvsaLogoBin.width,
                          pdvsaLogoBin.height,
                          120,
                          45
                        ),
                      }),
                    ]
                  : [new TextRun({ text: 'PDVSA', font: 'Arial', size: 22, bold: true })],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const plannerName =
    record.signatures.planificadorPor?.trim() || INSTITUTIONAL_META.planificador;

  // Control Metadata 4-Col Table
  const qW = Math.round(contentWidthTwips / 4);
  const metaTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [qW, qW, qW, contentWidthTwips - qW * 3],
    rows: [
      new TableRow({
        children: [
          makeDocxCell({
            text: `Código PTS / Reporte:\n${record.ptsCode} · ${record.reportCode}`,
            widthTwips: qW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            shadingHex: 'F1F5F9',
          }),
          makeDocxCell({
            text: `Fecha Ejecución:\n${formatYmdLongEs(record.executionDateYmd)}`,
            widthTwips: qW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
          }),
          makeDocxCell({
            text: `Instalación / Planificador:\n${record.installation}\nPlanificador: ${plannerName}`,
            widthTwips: qW,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
          }),
          makeDocxCell({
            text: `Equipo / Servicio:\nTanque ${record.tankDisplayCode} (${record.fuelType})\n${record.testResult}`,
            widthTwips: contentWidthTwips - qW * 3,
            bold: true,
            fontSizeHalfPt: 16,
            align: AlignmentType.CENTER,
            shadingHex: 'EFF6FF',
          }),
        ],
      }),
    ],
  });

  const sectionHeading = (title: string) =>
    new Paragraph({
      spacing: { before: 160, after: 60 },
      children: [
        new TextRun({
          text: title,
          font: 'Arial',
          size: 20,
          bold: true,
          color: '17375E',
        }),
      ],
    });

  // Section 1: Objetivo y Alcance
  const labelW = 2000;
  const bodyW = contentWidthTwips - labelW;
  const objectiveTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [labelW, bodyW],
    rows: [
      new TableRow({
        children: [
          makeDocxCell({ text: 'Objetivo:', widthTwips: labelW, bold: true, shadingHex: 'F1F5F9', fontSizeHalfPt: 17 }),
          makeDocxCell({ text: record.objective, widthTwips: bodyW, fontSizeHalfPt: 17 }),
        ],
      }),
      new TableRow({
        children: [
          makeDocxCell({ text: 'Alcance:', widthTwips: labelW, bold: true, shadingHex: 'F1F5F9', fontSizeHalfPt: 17 }),
          makeDocxCell({ text: record.scope, widthTwips: bodyW, fontSizeHalfPt: 17 }),
        ],
      }),
    ],
  });

  // Section 3: Ficha Técnica 4 cols
  const fL = 2200;
  const fV = Math.round(contentWidthTwips / 2) - fL;
  const fR = contentWidthTwips - (fL * 2 + fV);
  const techTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [fL, fV, fL, fR],
    rows: [
      [
        ['Identificación / Placa:', record.plateId],
        ['Tipo de Techo / Servicio:', `Techo ${record.roofType} / ${record.fuelType}`],
      ],
      [
        ['Norma / Año / Contrato:', record.normYearContract],
        ['Diámetro / Radio:', record.diameterLabel],
      ],
      [
        ['Altura del Tanque:', record.heightLabel],
        ['Volumen Geométrico:', record.volumeLabel],
      ],
      [
        ['Capacidad en Barriles:', record.barrelsLabel],
        ['Temp. Máx. / Gravedad Esp.:', record.maxTempSpGr],
      ],
      [
        ['Circuito a Probar:', record.circuitTested],
        ['Presión / Fluido de Prueba:', `${record.testPressurePsi} psi sostenidos | ${record.testFluid}`],
      ],
      [
        ['Manómetro TQ / Calibración:', `${record.manometerSerial} (Cal: ${formatYmdSlash(record.manometerCalibrationDate)})`],
        ['Telemetría / Gases:', `Ini: ${record.initialPressurePsi} psi → Fin: ${record.finalPressurePsi} psi (${record.holdDurationMin} min) | LEL: ${record.lelReadingPct} | O₂: ${record.o2ReadingPct}`],
      ],
    ].map(
      ([left, right]) =>
        new TableRow({
          children: [
            makeDocxCell({ text: left[0], widthTwips: fL, bold: true, shadingHex: 'F1F5F9', fontSizeHalfPt: 16 }),
            makeDocxCell({ text: left[1], widthTwips: fV, fontSizeHalfPt: 16 }),
            makeDocxCell({ text: right[0], widthTwips: fL, bold: true, shadingHex: 'F1F5F9', fontSizeHalfPt: 16 }),
            makeDocxCell({ text: right[1], widthTwips: fR, fontSizeHalfPt: 16 }),
          ],
        })
    ),
  });

  // Section 4: Roles & Equipos
  const rolesTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [2400, contentWidthTwips - 2400],
    rows: [
      ['Ing. Residente en Planta', record.roles.residente],
      [
        'Planificación y Control',
        record.roles.planificador ||
          `${plannerName}: Planificación EDT, programación en cronograma, asignación en planificador diario y seguimiento de ejecución en el Tanque ${record.tankDisplayCode}.`,
      ],
      ['Gerente de Operaciones', record.roles.operaciones],
      ['Supervisor / Inspector SIAHO', record.roles.siaho],
      ['Técnicos Mecánicos / Tuberos', record.roles.tecnicos],
      ['Equipos, Herramientas y EPP', record.roles.equiposEpp],
    ].map(
      ([roleLabel, desc]) =>
        new TableRow({
          children: [
            makeDocxCell({ text: roleLabel, widthTwips: 2400, bold: true, shadingHex: 'F1F5F9', fontSizeHalfPt: 16 }),
            makeDocxCell({ text: desc, widthTwips: contentWidthTwips - 2400, fontSizeHalfPt: 16 }),
          ],
        })
    ),
  });

  // Section 5: 7 Steps Table
  const sCol1 = 1750;
  const sCol2 = 3100;
  const sCol3 = 2100;
  const sCol4 = 2500;
  const sCol5 = contentWidthTwips - sCol1 - sCol2 - sCol3 - sCol4;

  const stepsTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [sCol1, sCol2, sCol3, sCol4, sCol5],
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeDocxCell({ text: 'Etapa / Actividad', widthTwips: sCol1, bold: true, colorHex: 'FFFFFF', shadingHex: '17375E', fontSizeHalfPt: 16 }),
          makeDocxCell({ text: 'Descripción Técnica del Procedimiento', widthTwips: sCol2, bold: true, colorHex: 'FFFFFF', shadingHex: '17375E', fontSizeHalfPt: 16 }),
          makeDocxCell({ text: 'Peligros y Riesgos', widthTwips: sCol3, bold: true, colorHex: 'FFFFFF', shadingHex: '17375E', fontSizeHalfPt: 16 }),
          makeDocxCell({ text: 'Medidas Preventivas y de Control', widthTwips: sCol4, bold: true, colorHex: 'FFFFFF', shadingHex: '17375E', fontSizeHalfPt: 16 }),
          makeDocxCell({ text: 'Estado / Obs.', widthTwips: sCol5, bold: true, colorHex: 'FFFFFF', shadingHex: '17375E', fontSizeHalfPt: 16 }),
        ],
      }),
      ...record.steps.map(
        (st) =>
          new TableRow({
            children: [
              makeDocxCell({ text: st.stage, widthTwips: sCol1, bold: true, shadingHex: 'F8FAFC', fontSizeHalfPt: 15 }),
              makeDocxCell({ text: st.technicalDesc, widthTwips: sCol2, fontSizeHalfPt: 15 }),
              makeDocxCell({ text: st.hazards, widthTwips: sCol3, fontSizeHalfPt: 15 }),
              makeDocxCell({ text: st.controls, widthTwips: sCol4, fontSizeHalfPt: 15 }),
              makeDocxCell({
                text: `${st.verified ? 'VERIFICADO' : 'PENDIENTE'}${st.observation ? `\n${st.observation}` : ''}`,
                widthTwips: sCol5,
                bold: true,
                colorHex: st.verified ? '047857' : 'B45309',
                fontSizeHalfPt: 15,
              }),
            ],
          })
      ),
    ],
  });

  // Section 6: Stop Work Table
  const stopWorkTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [contentWidthTwips],
    rows: [
      new TableRow({
        children: [
          makeDocxCell({
            text: `SUSPENSIÓN INMEDIATA DE LA ACTIVIDAD (STOP WORK): Detener inmediatamente el bombeo y despresurizar de forma controlada si se presenta:\n${record.stopWorkRules.join(' ')}`,
            widthTwips: contentWidthTwips,
            bold: true,
            colorHex: '78350F',
            shadingHex: 'FEF3C7',
            fontSizeHalfPt: 16,
          }),
        ],
      }),
    ],
  });

  // Section 7: Photographic Witnesses 2-Column Grid
  const halfW = Math.round(contentWidthTwips / 2);
  const witnessRows: TableRow[] = [];

  if (record.witnesses.length === 0) {
    witnessRows.push(
      new TableRow({
        children: [
          makeDocxCell({
            text: `Sin testigos fotográficos adjuntos al momento de emitir este documento. Adjunte fotografías desde el módulo de Reportes (Prueba Hidrostática PTS) para incluirlas en el registro de campo del Tanque ${record.tankDisplayCode}.`,
            widthTwips: contentWidthTwips,
            colSpan: 2,
            shadingHex: 'F8FAFC',
            fontSizeHalfPt: 16,
          }),
        ],
      })
    );
  } else {
    for (let i = 0; i < record.witnesses.length; i += 2) {
      const pair = record.witnesses.slice(i, i + 2);
      const rowCells: TableCell[] = [];

      for (let col = 0; col < 2; col += 1) {
        const w = pair[col];
        if (!w) {
          rowCells.push(
            makeDocxCell({
              text: '',
              widthTwips: col === 0 ? halfW : contentWidthTwips - halfW,
              shadingHex: 'F8FAFC',
            })
          );
          continue;
        }

        const bin = await rasterizeImageUrlToPngBytes(w.dataUrl);
        const cellW = col === 0 ? halfW : contentWidthTwips - halfW;
        const imgRun = bin
          ? new ImageRun({
              type: 'png',
              data: bin.bytes,
              transformation: fitProportionallyPx(bin.width, bin.height, 300, 195),
            })
          : null;

        rowCells.push(
          new TableCell({
            width: { size: cellW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: ALL_BORDERS,
            margins: { top: 80, bottom: 80, left: 90, right: 90 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 60 },
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: '17375E' },
                children: [
                  new TextRun({
                    text: `  #${i + col + 1} · ${w.stage}`,
                    font: 'Arial',
                    size: 16,
                    bold: true,
                    color: 'FFFFFF',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 60 },
                children: imgRun
                  ? [imgRun]
                  : [
                      new TextRun({
                        text: '[Imagen no disponible]',
                        font: 'Arial',
                        size: 16,
                      }),
                    ],
              }),
              new Paragraph({
                spacing: { before: 20, after: 0 },
                children: [
                  new TextRun({
                    text: `${w.caption || `Evidencia ${record.tankDisplayCode}`}`,
                    font: 'Arial',
                    size: 16,
                    bold: true,
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 10, after: 0 },
                children: [
                  new TextRun({
                    text: `Tanque: ${record.tankDisplayCode} · Fecha/Hora: ${w.capturedAt.slice(0, 16).replace('T', ' ')}`,
                    font: 'Arial',
                    size: 14,
                    color: '475569',
                  }),
                ],
              }),
            ],
          })
        );
      }

      witnessRows.push(new TableRow({ children: rowCells }));
    }
  }

  const witnessesTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [halfW, contentWidthTwips - halfW],
    rows: witnessRows,
  });

  // Section 8: Signatures 5-col Table
  const sigW = Math.round(contentWidthTwips / 5);
  const sigLastW = contentWidthTwips - sigW * 4;
  const sigTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [sigW, sigW, sigW, sigW, sigLastW],
    rows: [
      new TableRow({
        children: [
          makeDocxCell({ text: 'ELABORADO POR\n(ING. RESIDENTE)', widthTwips: sigW, bold: true, align: AlignmentType.CENTER, shadingHex: 'E2E8F0', colorHex: '17375E', fontSizeHalfPt: 15 }),
          makeDocxCell({ text: 'PLANIFICADO POR\n(PLANIFICACIÓN)', widthTwips: sigW, bold: true, align: AlignmentType.CENTER, shadingHex: 'E2E8F0', colorHex: '17375E', fontSizeHalfPt: 15 }),
          makeDocxCell({ text: 'REVISADO POR\n(OPERACIONES)', widthTwips: sigW, bold: true, align: AlignmentType.CENTER, shadingHex: 'E2E8F0', colorHex: '17375E', fontSizeHalfPt: 15 }),
          makeDocxCell({ text: 'AVALADO POR\n(SIAHO / HSE)', widthTwips: sigW, bold: true, align: AlignmentType.CENTER, shadingHex: 'E2E8F0', colorHex: '17375E', fontSizeHalfPt: 15 }),
          makeDocxCell({ text: 'APROBADO POR\n(CUSTODIO / PDVSA)', widthTwips: sigLastW, bold: true, align: AlignmentType.CENTER, shadingHex: 'E2E8F0', colorHex: '17375E', fontSizeHalfPt: 15 }),
        ],
      }),
      new TableRow({
        children: [
          makeDocxCell({
            text: `\n\n__________________\n${record.signatures.elaboradoPor}\nIngeniero Residente\nInversora La Experta B.G.`,
            widthTwips: sigW,
            align: AlignmentType.CENTER,
            fontSizeHalfPt: 14,
          }),
          makeDocxCell({
            text: `\n\n__________________\n${plannerName}\nPlanificador Principal\nInversora La Experta B.G.`,
            widthTwips: sigW,
            align: AlignmentType.CENTER,
            fontSizeHalfPt: 14,
          }),
          makeDocxCell({
            text: `\n\n__________________\n${record.signatures.revisadoPor}\nGerente de Operaciones\nInversora La Experta B.G.`,
            widthTwips: sigW,
            align: AlignmentType.CENTER,
            fontSizeHalfPt: 14,
          }),
          makeDocxCell({
            text: `\n\n__________________\n${record.signatures.avaladoSiaho}\nInversora La Experta B.G.\nC.I.: ${record.signatures.avaladoSiahoCi || '______________'}`,
            widthTwips: sigW,
            align: AlignmentType.CENTER,
            fontSizeHalfPt: 14,
          }),
          makeDocxCell({
            text: `\n\n__________________\n${record.signatures.aprobadoPdvsa}\nFecha: ${formatYmdSlash(record.executionDateYmd)}`,
            widthTwips: sigLastW,
            align: AlignmentType.CENTER,
            fontSizeHalfPt: 14,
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
            size: { width: pageWidthTwips, height: pageHeightTwips },
            margin: {
              top: marginTwips,
              bottom: marginTwips,
              left: marginTwips,
              right: marginTwips,
            },
          },
        },
        children: [
          headerLogosTable,
          new Paragraph({ spacing: { before: 80, after: 40 }, children: [] }),
          metaTable,
          sectionHeading(`1. OBJETIVO Y ALCANCE ESPECÍFICO (TANQUE ${record.tankDisplayCode})`),
          objectiveTable,
          sectionHeading('2. MARCO NORMATIVO Y REFERENCIAS TÉCNICAS'),
          ...record.normativeRefs.map(
            (ref) =>
              new Paragraph({
                spacing: { before: 20, after: 20 },
                children: [
                  new TextRun({ text: `• ${ref}`, font: 'Arial', size: 17, color: '1E293B' }),
                ],
              })
          ),
          sectionHeading(`3. FICHA TÉCNICA, DATOS MÉTRICOS Y PARÁMETROS DE PRUEBA (${record.tankDisplayCode})`),
          techTable,
          sectionHeading('4. ROLES, RESPONSABILIDADES, EQUIPOS Y EPP OBLIGATORIO'),
          rolesTable,
          sectionHeading(`5. SECUENCIA OPERACIONAL PASO A PASO Y VERIFICACIÓN (${record.tankDisplayCode})`),
          stepsTable,
          sectionHeading('6. REGLAS DE ORO Y ACTUACIÓN EN CASO DE EMERGENCIA'),
          stopWorkTable,
          sectionHeading(
            `7. TESTIGOS FOTOGRÁFICOS DE LA PRUEBA HIDROSTÁTICA (${record.witnesses.length})`
          ),
          witnessesTable,
          sectionHeading('8. FIRMAS DE ELABORACIÓN, REVISIÓN Y APROBACIÓN (EMPRESA / PDVSA)'),
          sigTable,
        ],
      },
    ],
  });

  return await Packer.toBlob(doc);
}

export async function saveHydrostaticReportToArchiver(
  record: HydrostaticTestReportRecord,
  format: 'pdf' | 'docx'
): Promise<string> {
  const blob =
    format === 'pdf'
      ? await generateHydrostaticReportPdfBlob(record)
      : await generateHydrostaticReportDocxBlob(record);

  const ext = format === 'pdf' ? 'PDF' : 'DOCX';
  const fileName = `Reporte_Prueba_Hidrostatica_${record.tankId}_${record.ptsCode}.${format}`;

  const folders = loadLocalArchiveFolders();
  const targetFolderId = folders.some((f) => f.id === '07_prueba_hidro')
    ? '07_prueba_hidro'
    : folders[0]?.id ?? '07_prueba_hidro';

  const fileId = generateUniqueArchiveId(`hidro_${format}`);
  await saveLocalArchiveBlob(fileId, blob);

  const nowIso = new Date().toISOString();
  const newArchiveRecord: ArchiveFileRecord = {
    id: fileId,
    ownerId: 'dispositivo',
    folderId: targetFolderId,
    name: fileName,
    extension: ext,
    mimeType:
      format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    fileCategory: format === 'pdf' ? 'document' : 'word',
    sizeBytes: blob.size,
    chunkCount: 1,
    tankTag: record.tankId,
    otCode: record.ptsCode,
    notes: `Reporte y PTS de Prueba Hidrostática (${record.circuitTested}) del Tanque ${record.tankDisplayCode} a ${record.testPressurePsi} psi con ${record.witnesses.length} testigo(s) fotográfico(s).`,
    sourceType: 'system_sync',
    uploadedByEmail: 'Módulo Reportes PTS Prueba Hidrostática',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    syncedToCloud: true,
  };

  const existingFiles = loadLocalArchiveFiles().filter((f) => f.name !== fileName);
  saveLocalArchiveFiles([newArchiveRecord, ...existingFiles]);
  recordArchiveMovement(
    'file_upload',
    `Reporte Prueba Hidrostática ${record.tankDisplayCode} archivado (${ext})`,
    `Guardado en carpeta "${targetFolderId}" (${fileName}) con ${record.witnesses.length} testigo(s) fotográfico(s).`
  );

  return fileName;
}
