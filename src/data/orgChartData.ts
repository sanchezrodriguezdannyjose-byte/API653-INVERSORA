import { CONSOLIDATED_HH_ROWS, INSTITUTIONAL_META } from './activitiesData';

export type OrgChartRoleId =
  | 'ORG-ING-RESIDENTE'
  | 'ORG-PLANIFICACION'
  | 'ORG-SUPV-MANT'
  | 'ORG-OBREROS'
  | 'ORG-PERSONAL-TEC'
  | 'ORG-COORD-CALIDAD'
  | 'ORG-SUPV-SIAHO'
  | 'ORG-CHOFER-AMB'
  | 'ORG-PARAMEDICO'
  | 'ORG-SUPV-AMBIENTAL'
  | 'ORG-SUPV-LOGISTICA'
  | 'ORG-APOYO-LOGISTICO';

export type OrgChartLevelString =
  | 'Nivel I · Dirección Técnica'
  | 'Nivel II · Seguridad SIAHO'
  | 'Nivel III · Control de Calidad'
  | 'Nivel IV · Supervisión y Especialistas'
  | 'Nivel V · Apoyo y Logística';

export type OrgChartTier = 'direccion' | 'staff' | 'supervision' | 'operativo';

export type OperationalProfileKey = 'planificacion' | 'procura' | 'siaho' | 'reportes';

export type AccessPrivilegeLevel = 'Lectura y Emisión' | 'Edición Operativa' | 'Control Total';

export interface PersonnelAccessPermissions {
  planificacion: boolean;
  procura: boolean;
  siaho: boolean;
  reportes: boolean;
  direccion?: boolean;
  operaciones?: boolean;
  nivelAcceso?: AccessPrivilegeLevel;
}

export const OPERATIONAL_PROFILE_META: Array<{
  key: OperationalProfileKey;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    key: 'planificacion',
    label: 'Planificación',
    shortLabel: 'Planif.',
    description: 'EDT, Cronograma Gantt, Planificador Diario, Mapa de Calor e Informes de Planificación.',
  },
  {
    key: 'procura',
    label: 'Procura',
    shortLabel: 'Procura',
    description: 'Gestión de Procura, Stock de Consumibles, Órdenes de Compra y Cómputos/Presupuesto.',
  },
  {
    key: 'siaho',
    label: 'SIAHO',
    shortLabel: 'SIAHO',
    description: 'Permisología, Control Atmosférico, Incidentes/Actos Inseguros, EPP y Personal.',
  },
  {
    key: 'reportes',
    label: 'Reportes',
    shortLabel: 'Reportes',
    description: 'Reportes Diarios Preventivos (Limpieza e Inspección), Hidrostática PTS, Testigos Fotográficos PDF/Word, QA/QC y KPIs.',
  },
];

export interface OrgChartNodeDefinition {
  id: OrgChartRoleId;
  code: string;
  title: string;
  shortTitle: string;
  tier: OrgChartTier;
  branchIndex: 0 | 1 | 2 | 3 | 4 | 5;
  reportsTo: OrgChartRoleId | null;
  defaultSpecialty: string;
  defaultLevel: OrgChartLevelString;
  defaultCargo: string;
  allowMultiple: boolean;
  areaId: 'direccion' | 'planificacion' | 'procura' | 'siaho' | 'reportes' | 'operaciones';
  scope: string;
}

export const ORG_CHART_TITLE = 'ESTRUCTURA ORGANIZACIONAL MANTENIMIENTO TANQUE';
export const ORG_CHART_IMAGE_PATH = INSTITUTIONAL_META.imgOrganigramaPath;

export const ORG_CHART_NODES: OrgChartNodeDefinition[] = [
  {
    id: 'ORG-ING-RESIDENTE',
    code: 'ORG-01',
    title: 'ING. RESIDENTE',
    shortTitle: 'Ing. Residente',
    tier: 'direccion',
    branchIndex: 0,
    reportsTo: null,
    defaultSpecialty: CONSOLIDATED_HH_ROWS[0].especialidad,
    defaultLevel: 'Nivel I · Dirección Técnica',
    defaultCargo: 'Ing. Residente — Director de Campaña API 653',
    allowMultiple: false,
    areaId: 'direccion',
    scope:
      'Dirección técnica permanente en obra, aprobación de ruta crítica Fast-Tracking, firma de permisología, PTS y cierre técnico ante PDVSA.',
  },
  {
    id: 'ORG-PLANIFICACION',
    code: 'ORG-02',
    title: 'PLANIFICACIÓN Y GESTIÓN',
    shortTitle: 'Planificación y Gestión',
    tier: 'staff',
    branchIndex: 0,
    reportsTo: 'ORG-ING-RESIDENTE',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[0].especialidad,
    defaultLevel: 'Nivel I · Dirección Técnica',
    defaultCargo: 'Planificadora Principal — Planificación y Gestión (EDT / Cronograma / Reportes)',
    allowMultiple: false,
    areaId: 'planificacion',
    scope:
      'Control del EDT, programación en Cronograma Gantt y Planificador Diario, seguimiento de Horas-Hombre, reportes semanales/mensuales y métricas de avance.',
  },
  {
    id: 'ORG-SUPV-MANT',
    code: 'ORG-03',
    title: 'SUPV. DE EJECUCIÓN DE MANTENIMIENTO',
    shortTitle: 'Supv. Ejecución Mantenimiento',
    tier: 'supervision',
    branchIndex: 1,
    reportsTo: 'ORG-ING-RESIDENTE',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[3].especialidad,
    defaultLevel: 'Nivel IV · Supervisión y Especialistas',
    defaultCargo: 'Supervisor de Ejecución de Mantenimiento',
    allowMultiple: false,
    areaId: 'operaciones',
    scope:
      'Coordinación directa de frentes de trabajo mecánico, soldadura 6G, fabricación, limpieza interna, granallado y pintura industrial en tanques.',
  },
  {
    id: 'ORG-OBREROS',
    code: 'ORG-04',
    title: 'OBREROS',
    shortTitle: 'Obreros',
    tier: 'operativo',
    branchIndex: 1,
    reportsTo: 'ORG-SUPV-MANT',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[7].especialidad,
    defaultLevel: 'Nivel V · Apoyo y Logística',
    defaultCargo: 'Obrero de Mantenimiento y Saneamiento de Tanques',
    allowMultiple: true,
    areaId: 'operaciones',
    scope:
      'Apoyo en saneamiento, remoción manual de borra y sedimentos, limpieza de áreas, manejo de residuos y soporte operativo en frentes de tanque.',
  },
  {
    id: 'ORG-PERSONAL-TEC',
    code: 'ORG-05',
    title: 'PERSONAL TÉCNICO',
    shortTitle: 'Personal Técnico',
    tier: 'operativo',
    branchIndex: 1,
    reportsTo: 'ORG-SUPV-MANT',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[5].especialidad,
    defaultLevel: 'Nivel IV · Supervisión y Especialistas',
    defaultCargo: 'Personal Técnico (Soldador / Tubero / Arenador / Pintor)',
    allowMultiple: true,
    areaId: 'operaciones',
    scope:
      'Especialistas certificados en soldadura ASME IX, calderería/tubería, sellos de techo flotante, drenajes articulados, pruebas hidrostáticas, granallado y recubrimientos.',
  },
  {
    id: 'ORG-COORD-CALIDAD',
    code: 'ORG-06',
    title: '** COORD. GESTIÓN DE LA CALIDAD',
    shortTitle: 'Coord. Gestión de la Calidad',
    tier: 'supervision',
    branchIndex: 2,
    reportsTo: 'ORG-ING-RESIDENTE',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[2].especialidad,
    defaultLevel: 'Nivel III · Control de Calidad',
    defaultCargo: 'Coordinador de Gestión de la Calidad (QA/QC)',
    allowMultiple: true,
    areaId: 'reportes',
    scope:
      'Aseguramiento y control de calidad ISO 9001 / API 653, ensayos no destructivos (UT, MFL, MT, PT, Vacuum Box, Holiday Test), trazabilidad de materiales y Dossier As-Built.',
  },
  {
    id: 'ORG-SUPV-SIAHO',
    code: 'ORG-07',
    title: 'SUPV. SEGURIDAD E HIGIENE OCUPACIONAL',
    shortTitle: 'Supv. Seguridad e Higiene (SIAHO)',
    tier: 'supervision',
    branchIndex: 3,
    reportsTo: 'ORG-ING-RESIDENTE',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[1].especialidad,
    defaultLevel: 'Nivel II · Seguridad SIAHO',
    defaultCargo: 'Supervisor de Seguridad e Higiene Ocupacional (SIAHO)',
    allowMultiple: true,
    areaId: 'siaho',
    scope:
      'Gestión de permisos de trabajo PDVSA IR-S-04, ART IR-S-17, pruebas continuas de gases (LEL/O₂/H₂S/CO), verificación de EPP, rescate y respuesta ante emergencias.',
  },
  {
    id: 'ORG-CHOFER-AMB',
    code: 'ORG-08',
    title: 'CHOFER DE AMBULANCIA',
    shortTitle: 'Chofer de Ambulancia',
    tier: 'operativo',
    branchIndex: 3,
    reportsTo: 'ORG-SUPV-SIAHO',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[1].especialidad,
    defaultLevel: 'Nivel II · Seguridad SIAHO',
    defaultCargo: 'Chofer de Ambulancia — Respuesta Médica en Sitio',
    allowMultiple: true,
    areaId: 'siaho',
    scope:
      'Operación permanente de unidad ambulancia en dique/planta, verificación diaria de ruta de evacuación y traslado inmediato ante emergencias.',
  },
  {
    id: 'ORG-PARAMEDICO',
    code: 'ORG-09',
    title: 'TÉCNICO PARAMÉDICO',
    shortTitle: 'Técnico Paramédico',
    tier: 'operativo',
    branchIndex: 3,
    reportsTo: 'ORG-SUPV-SIAHO',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[1].especialidad,
    defaultLevel: 'Nivel II · Seguridad SIAHO',
    defaultCargo: 'Técnico Paramédico — Atención Prehospitalaria SIAHO',
    allowMultiple: true,
    areaId: 'siaho',
    scope:
      'Atención prehospitalaria en campo, control de signos vitales previo a ingreso a espacios confinados, dotación médica de ambulancia y primeros auxilios.',
  },
  {
    id: 'ORG-SUPV-AMBIENTAL',
    code: 'ORG-10',
    title: 'SUPV. GESTIÓN AMBIENTAL',
    shortTitle: 'Supv. Gestión Ambiental',
    tier: 'supervision',
    branchIndex: 4,
    reportsTo: 'ORG-ING-RESIDENTE',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[1].especialidad,
    defaultLevel: 'Nivel II · Seguridad SIAHO',
    defaultCargo: 'Supervisor de Gestión Ambiental',
    allowMultiple: true,
    areaId: 'siaho',
    scope:
      'Control ambiental de borra petrolizada, disposición de aguas de lavado y prueba hidrostática, contención secundaria antiderrames y cumplimiento normativo RACDA.',
  },
  {
    id: 'ORG-SUPV-LOGISTICA',
    code: 'ORG-11',
    title: 'SUPV. LOGÍSTICA OPERACIONAL',
    shortTitle: 'Supv. Logística Operacional',
    tier: 'supervision',
    branchIndex: 5,
    reportsTo: 'ORG-ING-RESIDENTE',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[8].especialidad,
    defaultLevel: 'Nivel V · Apoyo y Logística',
    defaultCargo: 'Supervisor de Logística Operacional',
    allowMultiple: false,
    areaId: 'procura',
    scope:
      'Coordinación de procura, suministro de consumibles, transporte, camión cisterna, maquinaria, herramientas calibradas y control de almacén en sitio.',
  },
  {
    id: 'ORG-APOYO-LOGISTICO',
    code: 'ORG-12',
    title: 'PERSONAL DE APOYO LOGÍSTICO',
    shortTitle: 'Personal de Apoyo Logístico',
    tier: 'operativo',
    branchIndex: 5,
    reportsTo: 'ORG-SUPV-LOGISTICA',
    defaultSpecialty: CONSOLIDATED_HH_ROWS[8].especialidad,
    defaultLevel: 'Nivel V · Apoyo y Logística',
    defaultCargo: 'Personal de Apoyo Logístico / Almacén / Traslados',
    allowMultiple: true,
    areaId: 'procura',
    scope:
      'Entrega oportuna de materiales y consumibles a frentes de trabajo, control FME de herramientas, soporte de hidratación, logística de cuadrillas y orden.',
  },
];

export const ORG_CHART_NODE_BY_ID: Record<OrgChartRoleId, OrgChartNodeDefinition> =
  ORG_CHART_NODES.reduce(
    (acc, node) => {
      acc[node.id] = node;
      return acc;
    },
    {} as Record<OrgChartRoleId, OrgChartNodeDefinition>
  );

export function isValidOrgChartRoleId(value: unknown): value is OrgChartRoleId {
  return typeof value === 'string' && value in ORG_CHART_NODE_BY_ID;
}

export function inferOrgRoleIdFromMember(member: {
  id?: string;
  orgRoleId?: unknown;
  cargoEspecifico?: string;
  especialidad?: string;
  level?: string;
}): OrgChartRoleId {
  if (isValidOrgChartRoleId(member.orgRoleId)) {
    return member.orgRoleId;
  }
  if (member.id === 'PER-001') return 'ORG-ING-RESIDENTE';
  if (member.id === 'PER-002') return 'ORG-PLANIFICACION';

  const cargo = (member.cargoEspecifico || '').toLowerCase();
  const esp = (member.especialidad || '').toLowerCase();

  if (cargo.includes('planific')) return 'ORG-PLANIFICACION';
  if (cargo.includes('residente') || esp.includes('residente')) return 'ORG-ING-RESIDENTE';
  if (cargo.includes('paramédic') || cargo.includes('paramedic')) return 'ORG-PARAMEDICO';
  if (cargo.includes('ambulancia') || cargo.includes('chofer')) return 'ORG-CHOFER-AMB';
  if (cargo.includes('ambiental') || cargo.includes('ambiente')) return 'ORG-SUPV-AMBIENTAL';
  if (cargo.includes('calidad') || cargo.includes('qa/qc') || esp.includes('qa/qc')) {
    return 'ORG-COORD-CALIDAD';
  }
  if (cargo.includes('siaho') || cargo.includes('higiene') || cargo.includes('seguridad')) {
    return 'ORG-SUPV-SIAHO';
  }
  if (cargo.includes('supv') && cargo.includes('logíst')) return 'ORG-SUPV-LOGISTICA';
  if (cargo.includes('apoyo logíst') || esp.includes('logística')) return 'ORG-APOYO-LOGISTICO';
  if (cargo.includes('obrero')) return 'ORG-OBREROS';
  if (cargo.includes('supervisor') || cargo.includes('supv') || esp.includes('supervisores')) {
    return 'ORG-SUPV-MANT';
  }
  return 'ORG-PERSONAL-TEC';
}

export function getDefaultAccessPermissionsForRole(
  roleId: OrgChartRoleId
): PersonnelAccessPermissions {
  switch (roleId) {
    case 'ORG-ING-RESIDENTE':
      return {
        planificacion: true,
        procura: true,
        siaho: true,
        reportes: true,
        direccion: true,
        operaciones: true,
        nivelAcceso: 'Control Total',
      };
    case 'ORG-PLANIFICACION':
      return {
        planificacion: true,
        procura: false,
        siaho: false,
        reportes: true,
        direccion: false,
        operaciones: false,
        nivelAcceso: 'Edición Operativa',
      };
    case 'ORG-SUPV-MANT':
      return {
        planificacion: true,
        procura: false,
        siaho: false,
        reportes: true,
        direccion: false,
        operaciones: true,
        nivelAcceso: 'Edición Operativa',
      };
    case 'ORG-COORD-CALIDAD':
      return {
        planificacion: false,
        procura: false,
        siaho: false,
        reportes: true,
        direccion: false,
        operaciones: true,
        nivelAcceso: 'Edición Operativa',
      };
    case 'ORG-SUPV-SIAHO':
    case 'ORG-SUPV-AMBIENTAL':
      return {
        planificacion: false,
        procura: false,
        siaho: true,
        reportes: true,
        direccion: false,
        operaciones: false,
        nivelAcceso: 'Edición Operativa',
      };
    case 'ORG-CHOFER-AMB':
    case 'ORG-PARAMEDICO':
      return {
        planificacion: false,
        procura: false,
        siaho: true,
        reportes: false,
        direccion: false,
        operaciones: false,
        nivelAcceso: 'Lectura y Emisión',
      };
    case 'ORG-SUPV-LOGISTICA':
      return {
        planificacion: false,
        procura: true,
        siaho: false,
        reportes: true,
        direccion: false,
        operaciones: false,
        nivelAcceso: 'Edición Operativa',
      };
    case 'ORG-APOYO-LOGISTICO':
      return {
        planificacion: false,
        procura: true,
        siaho: false,
        reportes: false,
        direccion: false,
        operaciones: false,
        nivelAcceso: 'Lectura y Emisión',
      };
    case 'ORG-OBREROS':
    case 'ORG-PERSONAL-TEC':
    default:
      return {
        planificacion: false,
        procura: false,
        siaho: false,
        reportes: false,
        direccion: false,
        operaciones: true,
        nivelAcceso: 'Lectura y Emisión',
      };
  }
}

export function resolveMemberAccessPermissions(
  roleId: OrgChartRoleId,
  existing?: Partial<PersonnelAccessPermissions> | null
): PersonnelAccessPermissions {
  const defaults = getDefaultAccessPermissionsForRole(roleId);
  if (!existing || typeof existing !== 'object') {
    return defaults;
  }
  return {
    planificacion:
      typeof existing.planificacion === 'boolean' ? existing.planificacion : defaults.planificacion,
    procura: typeof existing.procura === 'boolean' ? existing.procura : defaults.procura,
    siaho: typeof existing.siaho === 'boolean' ? existing.siaho : defaults.siaho,
    reportes: typeof existing.reportes === 'boolean' ? existing.reportes : defaults.reportes,
    direccion: typeof existing.direccion === 'boolean' ? existing.direccion : defaults.direccion,
    operaciones:
      typeof existing.operaciones === 'boolean' ? existing.operaciones : defaults.operaciones,
    nivelAcceso: existing.nivelAcceso ?? defaults.nivelAcceso,
  };
}

export function formatAccessPermissionsSummary(perms: PersonnelAccessPermissions): string {
  const active = OPERATIONAL_PROFILE_META.filter((p) => Boolean(perms[p.key])).map((p) => p.label);
  return active.length > 0 ? active.join(', ') : 'Solo Campo / Consulta';
}
