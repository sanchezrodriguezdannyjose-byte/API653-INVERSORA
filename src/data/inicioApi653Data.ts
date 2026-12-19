import { INSTITUTIONAL_META, TANK_INFO, TankId } from './activitiesData';
import type { DigitalSignatureRecord, MinutaAttendee, MinutaSignatureSlot } from './cierreT2307Data';

export const INICIO_API653_STORAGE_KEY = 'sgm_api653_inicio_mantenimiento_v1';
export const INICIO_API653_SCHEMA_VERSION = 1;

export const CONTRACT_META = {
  company: INSTITUTIONAL_META.empresa,
  rif: INSTITUTIONAL_META.rif,
  projectCode: '4600141942',
  specCode: 'GTEC-IM-ET-2023-009 (Rev. 4)',
  scopeTitle: 'Mantenimiento Preventivo (Limpieza e Inspección) de Tanques Atmosféricos',
  plant: 'Planta de Distribución y Llenado Guatire, Estado Miranda',
  client: 'PDVSA — Gerencia Técnica / Operaciones Guatire',
  durationMonths: 7,
  maxParallelFronts: 3,
  normativeRef: 'API Std 653 (§4, §6, §12) · API 2015 / 2016 · API RP 575 · OSHA 1910.147',
  contractBoundaryStatement:
    'El alcance de las actividades iniciales y de ejecución en cada tanque se ciñe estrictamente a los límites establecidos en el Contrato vigente (Proyecto 4600141942 · Especificación GTEC-IM-ET-2023-009 Rev. 4: Mantenimiento Preventivo — Limpieza e Inspección). Ninguna reparación mayor, soldadura estructural no prevista, modificación de diseño u obra civil fuera de cómputos contractuales será iniciada sin evaluación de ingeniería, respaldo normativo API Std 653 y autorización escrita previa de PDVSA.',
};

export type InicioChecklistStatus = 'conforme' | 'en_proceso' | 'pendiente' | 'na';

export type InicioChecklistGroupId =
  | 'aislamiento_siho'
  | 'inertizacion_lodos'
  | 'apertura_api653'
  | 'accesorios_proteccion'
  | 'documentacion_contrato';

export type InicioTankPhaseStatus =
  | 'planificado'
  | 'en_alistamiento'
  | 'en_ejecucion'
  | 'cierre_completado';

export interface ContractBoundaryItem {
  id: string;
  chapter: string;
  activity: string;
  classification: 'incluido' | 'fuera_alcance';
  normRef: string;
  detail: string;
}

export const CONTRACT_BOUNDARY_MATRIX: ContractBoundaryItem[] = [
  {
    id: 'cb-01',
    chapter: 'Cap. 6.1',
    activity: 'Movilización, facilidades e instalaciones provisionales',
    classification: 'incluido',
    normRef: 'GTEC 6.1.1 – 6.1.3',
    detail:
      'Traslado, posicionamiento, aterramiento y verificación de equipos, tráileres de inspección/contratista y baños portátiles.',
  },
  {
    id: 'cb-02',
    chapter: 'Cap. 6.2',
    activity: 'Aislamiento LOTO, bridas ciegas y permisos SIAHO',
    classification: 'incluido',
    normRef: 'API 2015 · OSHA 1910.147',
    detail:
      'Bloqueo positivo de líneas de entrada, salida, espuma y drenajes, apertura de permisos y medición atmosférica inicial (O₂, LEL, H₂S, CO).',
  },
  {
    id: 'cb-03',
    chapter: 'Cap. 6.2',
    activity: 'Desgasificación, ventilación forzada y extracción de lodos',
    classification: 'incluido',
    normRef: 'API 2015 / 2016 · GTEC 6.2',
    detail:
      'Ventilación forzada continua, caracterización fisicoquímica de lodos, extracción en vacío, transporte/disposición y limpieza SSPC-SP1.',
  },
  {
    id: 'cb-04',
    chapter: 'Cap. 6.3–6.5',
    activity: 'Juntas bridadas, aislamiento catódico y válvulas contempladas',
    classification: 'incluido',
    normRef: 'GTEC 6.3 – 6.5 · ASME PCC-1',
    detail:
      'Suministro de empacaduras/espárragos, kits de aislamiento catódico y desmontaje/mantenimiento de válvulas listadas en cómputos.',
  },
  {
    id: 'cb-05',
    chapter: 'API 653',
    activity: 'Inspección inicial visual, geométrica y registro UT preliminar',
    classification: 'incluido',
    normRef: 'API Std 653 §4 y §6.4',
    detail:
      'Apertura de bocas de visita, limpieza para inspección, verificación de fondo, virolas, sellos/techo, drenajes, puesta a tierra y registro de hallazgos.',
  },
  {
    id: 'cb-06',
    chapter: 'Fuera Cap.',
    activity: 'Reparaciones estructurales mayores no previstas en cómputos',
    classification: 'fuera_alcance',
    normRef: 'API Std 653 §9 (Adenda)',
    detail:
      'Reemplazo completo de láminas de fondo, anillo anular, virolas de envolvente o miembros primarios de techo requiere orden de cambio aprobada por PDVSA.',
  },
  {
    id: 'cb-07',
    chapter: 'Fuera Cap.',
    activity: 'Modificación de diseño de boquillas, drenajes o diques',
    classification: 'fuera_alcance',
    normRef: 'API 650 / 653 §9.10',
    detail:
      'Reubicación o redimensionamiento de boquillas, alteración de geometría de sumidero o recrecimiento de cubeto no incluidos en mantenimiento preventivo.',
  },
  {
    id: 'cb-08',
    chapter: 'Fuera Cap.',
    activity: 'Obras civiles mayores, rediseño eléctrico o instrumentación SCADA',
    classification: 'fuera_alcance',
    normRef: 'Ingeniería Mayor PDVSA',
    detail:
      'Recalce de fundaciones, sustitución integral de losa de concreto, repotenciación eléctrica o automatización adicional quedan excluidos hasta adenda.',
  },
  {
    id: 'cb-09',
    chapter: 'Fuera Cap.',
    activity: 'Sustitución total de techo flotante o sistema contra incendio',
    classification: 'fuera_alcance',
    normRef: 'Adenda Contractual',
    detail:
      'Sólo se ejecutan las partidas expresamente descritas en la especificación vigente; cualquier alcance correctivo adicional se reporta como hallazgo preliminar.',
  },
];

export interface InicioApi653FoundationRow {
  area: string;
  section: string;
  requirement: string;
  contractRelation: string;
}

export const INICIO_API653_FOUNDATION: InicioApi653FoundationRow[] = [
  {
    area: 'Preparación y entrada segura',
    section: 'API 2015 / 2016 · API 653 §6.4',
    requirement:
      'Aislamiento positivo (LOTO/bridas ciegas), desgasificación, monitoreo 4 gases (O₂ 19,5–23,5%, LEL 0%, H₂S 0 ppm, CO <25 ppm) y ventilación forzada continua antes del ingreso.',
    contractRelation: 'Incluido — Cap. 6.2.1 y 6.2.2',
  },
  {
    area: 'Evaluación inicial de envolvente y fondo',
    section: 'API Std 653 §4.3 y §4.4',
    requirement:
      'Inspección visual y mapeo de espesores (UT) tras limpieza interna para identificar corrosión localizada, deformaciones, picaduras o asentamiento diferencial.',
    contractRelation: 'Incluido (diagnóstico inicial) · Reparación mayor sujeta a adenda',
  },
  {
    area: 'Techo, sellos y accesorios (Cónico / Flotante)',
    section: 'API Std 653 §4.2 · API 650 Apéndice C/H',
    requirement:
      'Revisión de estructura, drenaje de techo, pontones, sellos primario/secundario (si aplica techo flotante), patas de soporte y placas de desgaste.',
    contractRelation: 'Incluido (inspección y limpieza) · Sustitución total fuera de contrato',
  },
  {
    area: 'Igualación de potencial y puesta a tierra',
    section: 'API RP 2003 · NFPA 780 · API 653 §6.3',
    requirement:
      'Verificación de continuidad de cables flexibles de enlace equipotencial (techo/escalera rodante) y terminales/orejas de puesta a tierra del tanque.',
    contractRelation: 'Incluido (verificación visual y continuidad básica)',
  },
  {
    area: 'Válvulas, boquillas y drenaje de fondo',
    section: 'API Std 653 §6.3 y §9.10 · ASME PCC-1',
    requirement:
      'Inventario de condición mecánica, estado de bridas/espárragos, operatividad de válvulas, altura de drenaje de fondo y estanqueidad previa a intervención.',
    contractRelation: 'Incluido según listado Cap. 6.3–6.5',
  },
];

export interface InicioChecklistPhoto {
  id: string;
  group: InicioChecklistGroupId;
  title: string;
  caption: string;
  capturedAt: string;
  dataUrl: string;
}

export interface InicioChecklistItem {
  id: string;
  code: string;
  group: InicioChecklistGroupId;
  groupLabel: string;
  description: string;
  normRef: string;
  contractTag: 'Dentro de Contrato' | 'Condicionado a Adenda';
  status: InicioChecklistStatus;
  observation: string;
}

export interface InicioCommitmentItem {
  id: string;
  description: string;
  responsible: string;
  dueDate: string;
  scopeType: 'Dentro de Contrato' | 'Escalamiento PDVSA';
  status: 'Pendiente' | 'En Proceso' | 'Cumplido';
}

export interface InicioConditionFinding {
  id: string;
  component: string;
  finding: string;
  normRef: string;
  severity: 'Baja' | 'Media' | 'Alta';
  actionClassification: 'Preventivo en Contrato' | 'Escalar a Ingeniería / Adenda';
  recommendedAction: string;
}

export interface InicioTankRecord {
  tankId: TankId;
  tankStatus: InicioTankPhaseStatus;
  revision: string;
  issueDateYmd: string;
  // Document codes
  orderCode: string;
  minutaCode: string;
  checklistCode: string;
  reportCode: string;
  // Acta / Orden de Inicio (FOR-INI-01)
  order: {
    processArea: string;
    startTime: string;
    deliveryCondition: string;
    scopeSummary: string;
    exclusionsNote: string;
    contractLimitConfirmed: boolean;
    lotoVerified: boolean;
    sihoPermitNumber: string;
    residentEngineer: string;
    operationsManager: string;
    planningSiho: string;
  };
  // Minuta de Apertura (FOR-INI-02)
  minuta: {
    subject: string;
    location: string;
    startTime: string;
    endTime: string;
    executiveSummary: string;
    agenda: string[];
    agreements: Array<{ id: string; title: string; body: string }>;
    commitments: InicioCommitmentItem[];
    generalRemarks: string;
    attendees: MinutaAttendee[];
  };
  // Checklist de Alistamiento Inicial (FOR-INI-03)
  checklist: InicioChecklistItem[];
  checklistPhotos: InicioChecklistPhoto[];
  checklistRemarks: string;
  // Informe Técnico Preliminar (FOR-INI-04)
  preliminaryReport: {
    executiveSummary: string;
    currentProductLevel: string;
    sludgeEstimateM3: string;
    atmosphereO2: string;
    atmosphereLel: string;
    atmosphereH2s: string;
    atmosphereCo: string;
    roofConditionSummary: string;
    findings: InicioConditionFinding[];
    contractualConclusion: string;
  };
  // Shared official approval signatures across all 4 controlled documents
  signatures: MinutaSignatureSlot[];
  updatedAt: string;
}

export interface InicioApi653Store {
  version: number;
  tanks: Record<TankId, InicioTankRecord>;
}

export const CHECKLIST_GROUP_LABELS: Record<InicioChecklistGroupId, string> = {
  aislamiento_siho: 'Aislamiento Positivo, LOTO y SIAHO',
  inertizacion_lodos: 'Inertización, Ventilación y Lodos (Cap. 6.2)',
  apertura_api653: 'Apertura e Inspección Inicial API Std 653',
  accesorios_proteccion: 'Válvulas, Sellos, Equipotencial y Puesta a Tierra',
  documentacion_contrato: 'Control Documental y Límites del Contrato',
};

const TANK_CODE_COMPACT = (tankId: TankId) => tankId.replace(/-/g, '');

function buildDefaultAttendees(tankId: TankId): MinutaAttendee[] {
  return [
    {
      id: `ini-att-1-${tankId}`,
      name: 'Ing. Danny Sánchez',
      role: 'Ingeniero Residente en Planta',
      organization: CONTRACT_META.company,
      attendance: 'Presencial',
    },
    {
      id: `ini-att-2-${tankId}`,
      name: 'Ing. Samuel Gill',
      role: 'Gerente de Operaciones',
      organization: CONTRACT_META.company,
      attendance: 'Presencial',
    },
    {
      id: `ini-att-3-${tankId}`,
      name: 'Ing. Yrania Blanco',
      role: 'Planificación y Control de Obra',
      organization: CONTRACT_META.company,
      attendance: 'Presencial',
    },
    {
      id: `ini-att-4-${tankId}`,
      name: 'Juan Álvarez',
      role: 'Coordinador SIHO-A',
      organization: CONTRACT_META.company,
      attendance: 'Presencial',
    },
    {
      id: `ini-att-5-${tankId}`,
      name: 'Ing. Gustavo Fajardo',
      role: 'Inspección Técnica / Operaciones',
      organization: 'PDVSA — Planta Guatire',
      attendance: 'Presencial',
    },
  ];
}

function buildDefaultSignatures(tankId: TankId): MinutaSignatureSlot[] {
  return [
    {
      id: `ini-sig-1-${tankId}`,
      label: 'Elaborado por:',
      name: 'Ing. Danny Sánchez',
      role: 'Ingeniero Residente',
      organization: CONTRACT_META.company,
    },
    {
      id: `ini-sig-2-${tankId}`,
      label: 'Revisado por:',
      name: 'Ing. Yrania Blanco / Juan Álvarez',
      role: 'Planificación / SIHO-A',
      organization: CONTRACT_META.company,
    },
    {
      id: `ini-sig-3-${tankId}`,
      label: 'Aprobado por:',
      name: 'Ing. Samuel Gill',
      role: 'Gerente de Operaciones',
      organization: CONTRACT_META.company,
    },
    {
      id: `ini-sig-4-${tankId}`,
      label: 'Por PDVSA / Inspección:',
      name: 'Ing. Gustavo Fajardo',
      role: 'Inspección Técnica',
      organization: 'PDVSA — Planta Guatire',
    },
  ];
}

function buildDefaultChecklist(tankId: TankId, status: InicioTankPhaseStatus): InicioChecklistItem[] {
  const meta = TANK_INFO[tankId];
  const isFloating = meta.roofType === 'Flotante';
  const defaultState = (
    idx: number
  ): InicioChecklistStatus => {
    if (status === 'cierre_completado') return 'conforme';
    if (status === 'en_ejecucion') return idx <= 11 ? 'conforme' : idx <= 14 ? 'en_proceso' : 'pendiente';
    if (status === 'en_alistamiento') return idx <= 3 ? 'en_proceso' : 'pendiente';
    return 'pendiente';
  };

  const rows: Array<{
    code: string;
    group: InicioChecklistGroupId;
    description: string;
    normRef: string;
    contractTag: 'Dentro de Contrato' | 'Condicionado a Adenda';
    obs: string;
  }> = [
    {
      code: 'INI-01',
      group: 'aislamiento_siho',
      description: 'Recepción formal del tanque fuera de servicio y drenaje previo de producto por Operaciones.',
      normRef: 'API 2015 §5 · GTEC 6.2.1',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-02',
      group: 'aislamiento_siho',
      description: 'Aislamiento positivo (LOTO) y colocación de bridas ciegas en líneas de entrada, salida, espuma y drenajes.',
      normRef: 'OSHA 1910.147 · API 2015',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-03',
      group: 'aislamiento_siho',
      description: 'Charla preventiva SIHO, permisos de trabajo en espacio confinado/frío y validación de EPP completo.',
      normRef: 'API 2015 / 2016',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-04',
      group: 'aislamiento_siho',
      description: 'Monitoreo atmosférico inicial certificado (4 gases: O₂, LEL, H₂S, CO) previo a ingreso.',
      normRef: 'API 2015 §7 · API 653 §6.4',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-05',
      group: 'inertizacion_lodos',
      description: 'Movilización, posicionamiento y aterramiento de equipos de ventilación forzada, iluminación y vacío.',
      normRef: 'GTEC 6.1.1 · API RP 2003',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-06',
      group: 'inertizacion_lodos',
      description: 'Desgasificación y ventilación forzada continua manteniendo atmósfera segura en el interior.',
      normRef: 'GTEC 6.2.2 · API 2016',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-07',
      group: 'inertizacion_lodos',
      description: 'Captación de muestras y caracterización fisicoquímica de lodos antes de disposición final.',
      normRef: 'GTEC 6.2.3',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-08',
      group: 'inertizacion_lodos',
      description: 'Extracción en vacío, recolección en fosa/Big-Bags y plan de transporte a centro autorizado (Palmoriche).',
      normRef: 'GTEC 6.2.4 – 6.2.6',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-09',
      group: 'apertura_api653',
      description: 'Apertura controlada de bocas de visita (manholes) e inspección inicial de espárragos y asientos de brida.',
      normRef: 'API Std 653 §6.4 · PCC-1',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-10',
      group: 'apertura_api653',
      description: 'Limpieza preliminar e inspección visual de láminas de fondo, sumidero y zona pared–fondo.',
      normRef: 'API Std 653 §4.4 · GTEC 6.2.7',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-11',
      group: 'apertura_api653',
      description: isFloating
        ? 'Inspección preliminar de techo flotante, pontones, patas de soporte, placas de desgaste y drenaje de techo.'
        : 'Inspección preliminar de techo cónico, columnas internas, estructura soporte y boquillas superiores.',
      normRef: 'API Std 653 §4.2 · API 650',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-12',
      group: 'apertura_api653',
      description: 'Mapeo inicial de espesores por ultrasonido (UT) en virolas y fondo para evaluación de integridad.',
      normRef: 'API Std 653 §4.3 y §6.4',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-13',
      group: 'accesorios_proteccion',
      description: 'Inventario de condición física y alineación de válvulas de entrada, salida, drenaje y alivio (Cap. 6.4).',
      normRef: 'GTEC 6.4 – 6.5 · API 653 §6.3',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-14',
      group: 'accesorios_proteccion',
      description: isFloating
        ? 'Revisión inicial de sellos primario (zapata/pantógrafo) y secundario (limpiador elastomérico) del techo flotante.'
        : 'Revisión inicial de empaques de bocas de visita, respiraderos, arrestallamas y escotilla de medición.',
      normRef: isFloating ? 'API 650 Ap. H · API 653 §4.2' : 'API 2000 · API 653 §6.3',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-15',
      group: 'accesorios_proteccion',
      description: isFloating
        ? 'Verificación del sistema de igualación de potencial (cables flexibles / escalera rodante) y continuidad eléctrica.'
        : 'Verificación de continuidad y puentes equipotenciales en tuberías asociadas y boquillas del tanque.',
      normRef: 'API RP 2003 · NFPA 780',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-16',
      group: 'accesorios_proteccion',
      description: 'Inspección de orejas, cables, conectores y terminales del sistema de puesta a tierra.',
      normRef: 'NFPA 780 · API 653 §6.3',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-17',
      group: 'documentacion_contrato',
      description: 'Confirmación firmada de que el alcance inicial se ciñe estrictamente a mantenimiento preventivo (limpieza e inspección).',
      normRef: 'GTEC-IM-ET-2023-009 Rev. 4',
      contractTag: 'Dentro de Contrato',
      obs: '',
    },
    {
      code: 'INI-18',
      group: 'documentacion_contrato',
      description: 'Registro separado de hallazgos correctivos mayores o fuera de cómputos para escalamiento formal a PDVSA.',
      normRef: 'API Std 653 §9 (Adenda)',
      contractTag: 'Condicionado a Adenda',
      obs: 'No ejecutar trabajos fuera de contrato sin aprobación escrita previa.',
    },
  ];

  return rows.map((r, i) => ({
    id: `ini-chk-${tankId}-${String(i + 1).padStart(2, '0')}`,
    code: r.code,
    group: r.group,
    groupLabel: CHECKLIST_GROUP_LABELS[r.group],
    description: r.description,
    normRef: r.normRef,
    contractTag: r.contractTag,
    status: defaultState(i + 1),
    observation: r.obs,
  }));
}

function getDefaultStatusForTank(tankId: TankId): InicioTankPhaseStatus {
  if (tankId === 'T-23-07') return 'cierre_completado';
  if (tankId === 'T-23-01') return 'en_ejecucion';
  if (tankId === 'T-23-04') return 'en_alistamiento';
  return 'planificado';
}

function getDefaultIssueDate(tankId: TankId): string {
  if (tankId === 'T-23-04') return '2026-12-18';
  if (tankId === 'T-23-07') return '2026-12-17';
  return TANK_INFO[tankId].ventanaInicio <= '2026-12-18' ? TANK_INFO[tankId].ventanaInicio : '2026-12-18';
}

export function createInitialTankInicioRecord(tankId: TankId): InicioTankRecord {
  const meta = TANK_INFO[tankId];
  const compact = TANK_CODE_COMPACT(tankId);
  const status = getDefaultStatusForTank(tankId);
  const issueDateYmd = getDefaultIssueDate(tankId);

  const statusNote =
    tankId === 'T-23-04'
      ? 'Tanque priorizado para inicio de mantenimiento preventivo (limpieza e inspección inicial) conforme a directriz de Gerencia del 10/12/2026, ciñéndose estrictamente a los límites del contrato vigente.'
      : tankId === 'T-23-01'
        ? 'Frente activo en ejecución preventiva: saneamiento, extracción de lodos y remoción de fibra de vidrio dentro de la programación vigente.'
        : tankId === 'T-23-07'
          ? 'Tanque con cierre mecánico e inspección conjunta ejecutados el 17/12/2026 (ver módulo Cierre T23-07). Este expediente refleja su estructura normativa de referencia.'
          : `Tanque ${meta.displayCode} disponible en la ventana contractual (${meta.ventanaInicio} a ${meta.ventanaFin}). Expediente listo para activar actividades iniciales bajo alcance preventivo.`;

  const defaultFindings: InicioConditionFinding[] =
    tankId === 'T-23-07'
      ? [
          {
            id: `ini-fnd-${tankId}-1`,
            component: 'Válvula de bola drenaje de fondo Ø 6"',
            finding: 'Ausencia de palanca de accionamiento en vástago cuadrado (reportada 18/12/2026).',
            normRef: 'API Std 653 §6.3',
            severity: 'Baja',
            actionClassification: 'Preventivo en Contrato',
            recommendedAction: 'Reposición de palanca compatible y verificación de apertura/cierre.',
          },
        ]
      : tankId === 'T-23-01'
        ? [
            {
              id: `ini-fnd-${tankId}-1`,
              component: 'Fondo interno (fibra de vidrio)',
              finding: 'Revestimiento deteriorado en remoción mecánica progresiva (~83,5% en plano de control ref. 17/12/2026; 9 Big-Bags retirados el 18/12/2026).',
              normRef: 'API Std 653 §4.4 · GTEC 6.2',
              severity: 'Media',
              actionClassification: 'Preventivo en Contrato',
              recommendedAction: 'Concluir remoción y barrido del saldo pendiente y conciliar metraje final antes de inspección UT.',
            },
          ]
        : [
            {
              id: `ini-fnd-${tankId}-1`,
              component: 'Aislamiento y condición inicial',
              finding: 'Pendiente recorrido conjunto de apertura, LOTO, medición 4 gases y levantamiento fotográfico inicial.',
              normRef: 'API 2015 · API Std 653 §6.4',
              severity: 'Baja',
              actionClassification: 'Preventivo en Contrato',
              recommendedAction: 'Ejecutar checklist FOR-INI-03 antes de habilitar trabajos internos o solicitar partidas adicionales.',
            },
          ];

  return {
    tankId,
    tankStatus: status,
    revision: '00',
    issueDateYmd,
    orderCode: `FOR-INI-01-${compact}`,
    minutaCode: `FOR-INI-02-${compact}`,
    checklistCode: `FOR-INI-03-${compact}`,
    reportCode: `FOR-INI-04-${compact}`,
    order: {
      processArea: `${meta.planta} — Patio de Tanques (${meta.displayCode})`,
      startTime: '07:30 a. m.',
      deliveryCondition:
        status === 'cierre_completado'
          ? 'Cerrado mecánicamente (referencia documental)'
          : 'Por recibir / Fuera de servicio (verificar LOTO)',
      scopeSummary: `${statusNote} Incluye únicamente movilización (Cap. 6.1), aislamiento LOTO, desgasificación, extracción de lodos y limpieza interna SSPC-SP1 (Cap. 6.2), suministros de juntas/válvulas contemplados (Cap. 6.3–6.5) e inspección inicial de diagnóstico según API Std 653.`,
      exclusionsNote:
        'Quedan expresamente fuera de este inicio las reparaciones estructurales mayores no computadas, soldaduras de reemplazo de láminas/virolas, modificaciones de diseño de boquillas, obras civiles mayores y ampliaciones de alcance que no cuenten con adenda u orden de cambio escrita de PDVSA.',
      contractLimitConfirmed: true,
      lotoVerified: status === 'en_ejecucion' || status === 'cierre_completado',
      sihoPermitNumber: status === 'planificado' ? 'Por asignar en apertura' : `PT-${compact}-INI`,
      residentEngineer: 'Ing. Danny Sánchez',
      operationsManager: 'Ing. Samuel Gill',
      planningSiho: 'Ing. Yrania Blanco / Juan Álvarez',
    },
    minuta: {
      subject: `Reunión de Apertura e Inicio de Actividades Preventivas — Tanque ${meta.displayCode} (API Std 653)`,
      location: `${meta.planta} — Área Tanque ${meta.displayCode}`,
      startTime: '08:00 a. m.',
      endTime: '09:30 a. m.',
      executiveSummary: `Se convoca la apertura formal de actividades iniciales de mantenimiento preventivo (limpieza e inspección) del Tanque ${meta.displayCode} (Ø ${meta.diameterM.toFixed(3)} m · H ${meta.heightM.toFixed(3)} m · ${meta.fuelType} · Techo ${meta.roofType}), dejando constancia de los límites contractuales vigentes (${CONTRACT_META.projectCode} · ${CONTRACT_META.specCode}), los requisitos de seguridad industrial API 2015/2016 y los criterios de evaluación inicial API Std 653.`,
      agenda: [
        `Revisión del estado físico actual y entrega operativa del Tanque ${meta.displayCode}.`,
        'Confirmación de aislamiento positivo (LOTO/bridas ciegas), permisos SIAHO y plan de ventilación/4 gases.',
        `Delimitación estricta del alcance contractual (${CONTRACT_META.specCode}): limpieza e inspección preventiva.`,
        'Plan de inspección inicial API Std 653 (envolvente, fondo, techo, sellos, puesta a tierra y accesorios).',
        'Protocolo de reporte diario, hallazgos fuera de alcance y firmas de conformidad.',
      ],
      agreements: [
        {
          id: `ini-agr-1-${tankId}`,
          title: 'Límite Estricto del Alcance Contractual',
          body: CONTRACT_META.contractBoundaryStatement,
        },
        {
          id: `ini-agr-2-${tankId}`,
          title: 'Condición Previa de Seguridad (API 2015 / 2016)',
          body: 'Ningún personal ingresará al interior sin permisos vigentes, bridas ciegas verificadas, ventilación forzada operativa y lecturas certificadas de detector 4 gases (O₂ 19,5–23,5%, LEL 0%, H₂S 0 ppm, CO <25 ppm).',
        },
        {
          id: `ini-agr-3-${tankId}`,
          title: 'Tratamiento de Hallazgos API Std 653 Fuera de Cómputos',
          body: 'Todo defecto estructural, corrosión crítica o intervención mayor detectada durante la limpieza e inspección será documentado en el Informe Técnico Preliminar (FOR-INI-04) para evaluación y decisión escrita de PDVSA.',
        },
      ],
      commitments: [
        {
          id: `ini-com-1-${tankId}`,
          description: `Validar aislamiento LOTO, plan de bridas ciegas y permisos SIAHO de apertura para ${meta.displayCode}.`,
          responsible: 'Juan Álvarez / PDVSA Operaciones',
          dueDate: issueDateYmd,
          scopeType: 'Dentro de Contrato',
          status: status === 'planificado' ? 'Pendiente' : status === 'cierre_completado' ? 'Cumplido' : 'En Proceso',
        },
        {
          id: `ini-com-2-${tankId}`,
          description: 'Ejecutar inventario inicial de materiales, juntas, herramientas y equipos requeridos (sin partidas fuera de contrato).',
          responsible: 'Ing. Yrania Blanco / Ing. Danny Sánchez',
          dueDate: issueDateYmd,
          scopeType: 'Dentro de Contrato',
          status: status === 'en_ejecucion' || status === 'cierre_completado' ? 'Cumplido' : 'En Proceso',
        },
        {
          id: `ini-com-3-${tankId}`,
          description: 'Levantar registro fotográfico y diagnóstico preliminar API Std 653 al habilitar acceso seguro.',
          responsible: 'Ing. Danny Sánchez / Ing. Gustavo Fajardo',
          dueDate: meta.ventanaInicio,
          scopeType: 'Dentro de Contrato',
          status: status === 'cierre_completado' ? 'Cumplido' : 'Pendiente',
        },
      ],
      generalRemarks:
        'Las partes presentes firman en señal de conformidad y conocimiento de los límites del contrato vigente antes del inicio de cualquier labor en campo.',
      attendees: buildDefaultAttendees(tankId),
    },
    checklist: buildDefaultChecklist(tankId, status),
    checklistPhotos: [],
    checklistRemarks:
      'Adjuntar evidencia fotográfica por grupo conforme avance la apertura, limpieza e inspección inicial. Todo ítem marcado como «Condicionado a Adenda» no autoriza ejecución sin respaldo escrito de PDVSA.',
    preliminaryReport: {
      executiveSummary: `El presente informe preliminar establece la línea base técnica y contractual para las actividades iniciales de mantenimiento del Tanque ${meta.displayCode} (${meta.fuelType}, techo ${meta.roofType}, Ø ${meta.diameterM.toFixed(3)} m, altura ${meta.heightM.toFixed(3)} m, capacidad nominal ${meta.volumeBarrels.toLocaleString('es-VE', { maximumFractionDigits: 0 })} bls / ${meta.volumeM3.toLocaleString('es-VE', { maximumFractionDigits: 1 })} m³). Su propósito es documentar la condición inicial conforme a API Std 653 respetando estrictamente los límites del contrato vigente.`,
      currentProductLevel: status === 'planificado' ? 'Pendiente verificación en sitio' : 'Fuera de servicio / en drenaje',
      sludgeEstimateM3: tankId === 'T-23-01' ? '300 m³ extraídos (295 m³ dispuestos)' : 'Por caracterizar (Cap. 6.2.3)',
      atmosphereO2: tankId === 'T-23-01' || tankId === 'T-23-07' ? '20,9% VOL' : 'Pendiente medición',
      atmosphereLel: tankId === 'T-23-01' || tankId === 'T-23-07' ? '0% LEL' : 'Pendiente medición',
      atmosphereH2s: tankId === 'T-23-01' || tankId === 'T-23-07' ? '0 PPM' : 'Pendiente medición',
      atmosphereCo: tankId === 'T-23-01' || tankId === 'T-23-07' ? '0 PPM' : 'Pendiente medición',
      roofConditionSummary:
        meta.roofType === 'Flotante'
          ? 'Techo flotante externo: verificar pontones, sellos primario/secundario, patas de soporte, placas de desgaste, escalera rodante y cableado de igualación de potencial.'
          : 'Techo cónico fijo: verificar láminas superiores, columnas de soporte internas, ventilación/respiraderos, arrestallamas y drenajes de cubierta.',
      findings: defaultFindings,
      contractualConclusion:
        `Con base en el contrato vigente (${CONTRACT_META.projectCode} · ${CONTRACT_META.specCode}), las actividades autorizadas para el Tanque ${meta.displayCode} se limitan exclusivamente a mantenimiento preventivo (limpieza, inertización, inspección inicial API Std 653 y mantenimiento de accesorios expresamente contemplados en cómputos). Cualquier intervención correctiva o estructural adicional identificada en campo quedará documentada en este expediente y sometida a revisión y aprobación escrita de PDVSA antes de su ejecución.`,
    },
    signatures: buildDefaultSignatures(tankId),
    updatedAt: new Date().toISOString(),
  };
}

export function createInitialInicioApi653Store(): InicioApi653Store {
  const tanks = {} as Record<TankId, InicioTankRecord>;
  for (const id of INSTITUTIONAL_META.tanques) {
    tanks[id] = createInitialTankInicioRecord(id);
  }
  return {
    version: INICIO_API653_SCHEMA_VERSION,
    tanks,
  };
}

export function loadInicioApi653Store(): InicioApi653Store {
  if (typeof window === 'undefined') return createInitialInicioApi653Store();
  try {
    const raw = window.localStorage.getItem(INICIO_API653_STORAGE_KEY);
    if (!raw) return createInitialInicioApi653Store();
    const parsed = JSON.parse(raw) as Partial<InicioApi653Store>;
    const base = createInitialInicioApi653Store();
    if (!parsed || !parsed.tanks || typeof parsed.tanks !== 'object') {
      return base;
    }
    const mergedTanks = {} as Record<TankId, InicioTankRecord>;
    for (const id of INSTITUTIONAL_META.tanques) {
      const existing = (parsed.tanks as Partial<Record<TankId, InicioTankRecord>>)[id];
      const seed = base.tanks[id];
      if (!existing || typeof existing !== 'object') {
        mergedTanks[id] = seed;
      } else {
        mergedTanks[id] = {
          ...seed,
          ...existing,
          tankId: id,
          order: { ...seed.order, ...(existing.order ?? {}) },
          minuta: {
            ...seed.minuta,
            ...(existing.minuta ?? {}),
            attendees: Array.isArray(existing.minuta?.attendees)
              ? existing.minuta.attendees
              : seed.minuta.attendees,
            agenda: Array.isArray(existing.minuta?.agenda) ? existing.minuta.agenda : seed.minuta.agenda,
            agreements: Array.isArray(existing.minuta?.agreements)
              ? existing.minuta.agreements
              : seed.minuta.agreements,
            commitments: Array.isArray(existing.minuta?.commitments)
              ? existing.minuta.commitments
              : seed.minuta.commitments,
          },
          checklist:
            Array.isArray(existing.checklist) && existing.checklist.length === seed.checklist.length
              ? existing.checklist
              : seed.checklist,
          checklistPhotos: Array.isArray(existing.checklistPhotos)
            ? existing.checklistPhotos.filter(
                (p): p is InicioChecklistPhoto =>
                  Boolean(p) &&
                  typeof p.id === 'string' &&
                  typeof p.dataUrl === 'string' &&
                  p.dataUrl.startsWith('data:image/')
              )
            : [],
          preliminaryReport: {
            ...seed.preliminaryReport,
            ...(existing.preliminaryReport ?? {}),
            findings: Array.isArray(existing.preliminaryReport?.findings)
              ? existing.preliminaryReport.findings
              : seed.preliminaryReport.findings,
          },
          signatures:
            Array.isArray(existing.signatures) && existing.signatures.length > 0
              ? existing.signatures
              : seed.signatures,
        };
      }
    }
    return { version: INICIO_API653_SCHEMA_VERSION, tanks: mergedTanks };
  } catch {
    return createInitialInicioApi653Store();
  }
}

export function saveInicioApi653Store(store: InicioApi653Store): boolean {
  if (typeof window === 'undefined') return true;
  try {
    window.localStorage.setItem(INICIO_API653_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function computeInicioReadiness(rec: InicioTankRecord): {
  conformeCount: number;
  enProcesoCount: number;
  pendienteCount: number;
  totalActive: number;
  pct: number;
  signedCount: number;
  totalSignatures: number;
} {
  let conformeCount = 0;
  let enProcesoCount = 0;
  let pendienteCount = 0;
  let totalActive = 0;
  for (const item of rec.checklist) {
    if (item.status === 'na') continue;
    totalActive += 1;
    if (item.status === 'conforme') conformeCount += 1;
    else if (item.status === 'en_proceso') enProcesoCount += 1;
    else pendienteCount += 1;
  }
  const pct = totalActive > 0 ? Math.round(((conformeCount + enProcesoCount * 0.5) / totalActive) * 100) : 0;
  const signedCount = rec.signatures.filter((s) => Boolean(s.signature?.dataUrl)).length;
  return {
    conformeCount,
    enProcesoCount,
    pendienteCount,
    totalActive,
    pct,
    signedCount,
    totalSignatures: rec.signatures.length,
  };
}

export function getTankStatusLabel(status: InicioTankPhaseStatus): string {
  switch (status) {
    case 'cierre_completado':
      return 'Cierre Completado';
    case 'en_ejecucion':
      return 'En Ejecución';
    case 'en_alistamiento':
      return 'En Alistamiento';
    default:
      return 'Disponible / Planificado';
  }
}

export type InicioSignatureSlot = DigitalSignatureRecord;
