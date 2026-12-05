export type AreaId =
  | 'direccion'
  | 'planificacion'
  | 'procura'
  | 'siaho'
  | 'reportes'
  | 'operaciones';

export type AreaModuleLinkId =
  | 'tanques'
  | 'programa'
  | 'planificacion'
  | 'ordenes_trabajo'
  | 'ordenes_compra'
  | 'presupuesto'
  | 'personal'
  | 'indicadores'
  | 'seguimiento'
  | 'formatos'
  | 'galeria_multimedia'
  | 'manual_integral'
  | 'pareto_analisis'
  | 'automatizacion_scada'
  | 'siaho'
  | 'kanban_critico'
  | 'archivador_registro'
  | 'gestion_procura'
  | 'centro_comunicaciones'
  | 'historial_correctivo'
  | 'testigos_valuacion'
  | 'auditoria_tpm'
  | 'area_portal';

export interface AreaDefinition {
  id: AreaId;
  label: string;
  shortLabel: string;
  description: string;
  linkedModules: Array<{ id: AreaModuleLinkId; label: string }>;
  defaultActivityTypes: string[];
}

export const AREA_DEFINITIONS: AreaDefinition[] = [
  {
    id: 'direccion',
    label: 'Dirección Técnica y Residencia',
    shortLabel: 'Dirección',
    description:
      'Supervisión general de campaña API 653, aprobación ejecutiva, firmas Nivel I y administración de usuarios.',
    linkedModules: [
      { id: 'tanques', label: 'Tanques' },
      { id: 'indicadores', label: 'Indicadores KPI' },
      { id: 'kanban_critico', label: 'Kanban Crítico' },
      { id: 'auditoria_tpm', label: 'Auditoría TPM (7 Pruebas)' },
      { id: 'centro_comunicaciones', label: 'Chat / Video' },
    ],
    defaultActivityTypes: [
      'Revisión Ejecutiva de Campaña',
      'Aprobación Técnica API 653',
      'Minuta de Coordinación',
    ],
  },
  {
    id: 'planificacion',
    label: 'Planificación, OT y Seguimiento',
    shortLabel: 'Planificación',
    description:
      'Control de cronograma EDT, programación diaria de frentes, avance de Órdenes de Trabajo y ruta crítica.',
    linkedModules: [
      { id: 'planificacion', label: 'Planificación EDT' },
      { id: 'ordenes_trabajo', label: 'Órdenes de Trabajo' },
      { id: 'seguimiento', label: 'Seguimiento' },
      { id: 'programa', label: 'Programa MP/MPd/MC' },
      { id: 'testigos_valuacion', label: 'Testigos Word PDVSA' },
    ],
    defaultActivityTypes: [
      'Parte Diario de Planificación',
      'Reprogramación de Frentes / EDT',
      'Control de Avance y Horas-Hombre',
    ],
  },
  {
    id: 'procura',
    label: 'Procura, Materiales y Presupuesto',
    shortLabel: 'Procura',
    description:
      'Gestión de variables de procura, stock de consumibles, órdenes de compra, proveedores ISO 9001 y costos.',
    linkedModules: [
      { id: 'gestion_procura', label: 'Gestión de Procura' },
      { id: 'ordenes_compra', label: 'Órdenes de Compra' },
      { id: 'presupuesto', label: 'Presupuesto' },
    ],
    defaultActivityTypes: [
      'Solicitud / Seguimiento de Procura',
      'Control de Stock e Insumos',
      'Recepción y Certificados MTR 3.1',
    ],
  },
  {
    id: 'siaho',
    label: 'Seguridad Industrial (SIAHO) y Personal',
    shortLabel: 'SIAHO',
    description:
      'Permisología de trabajo, charlas diarias, control atmosférico, inspecciones EPP, actos inseguros y cuadrillas.',
    linkedModules: [
      { id: 'siaho', label: 'Seguridad SIAHO' },
      { id: 'formatos', label: 'Formatos IR-S / 10x' },
      { id: 'personal', label: 'Personal y Cuadrillas' },
    ],
    defaultActivityTypes: [
      'Charla y Control SIAHO-A',
      'Inspección EPP / Espacio Confinado',
      'Apertura y Cierre de Permisología',
    ],
  },
  {
    id: 'reportes',
    label: 'Reportes, QA/QC y Correctivo',
    shortLabel: 'Reportes',
    description:
      'Historial de mantenimiento correctivo, movimiento de lodos, dosieres QA/QC, ultrasonido y archivador global.',
    linkedModules: [
      { id: 'historial_correctivo', label: 'Historial Correctivo' },
      { id: 'indicadores', label: 'Reportes KPI' },
      { id: 'archivador_registro', label: 'Archivador Global' },
      { id: 'galeria_multimedia', label: 'Galería Testigos' },
      { id: 'testigos_valuacion', label: 'Testigos Word PDVSA' },
      { id: 'auditoria_tpm', label: 'Auditoría TPM (7 Pruebas)' },
    ],
    defaultActivityTypes: [
      'Reporte Diario de Saneamiento / Lodos',
      'Reporte de Ensayos END / QA-QC',
      'Informe Consolidado de Cierre',
    ],
  },
  {
    id: 'operaciones',
    label: 'Ejecución de Campo y SCADA',
    shortLabel: 'Operaciones',
    description:
      'Ejecución mecánica, soldadura, recubrimientos O-201, monitoreo SCADA/PLC y coordinación en campo.',
    linkedModules: [
      { id: 'ordenes_trabajo', label: 'Órdenes de Trabajo' },
      { id: 'automatizacion_scada', label: 'SCADA / PLC' },
      { id: 'formatos', label: 'Formatos Campo' },
      { id: 'centro_comunicaciones', label: 'Chat / Video' },
    ],
    defaultActivityTypes: [
      'Parte Operativo de Cuadrilla',
      'Avance Mecánico / Recubrimientos',
      'Novedad de Instrumentación / SCADA',
    ],
  },
];

export const AREA_BY_ID: Record<AreaId, AreaDefinition> = AREA_DEFINITIONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AreaId, AreaDefinition>
);

export const VALID_AREA_IDS = new Set<AreaId>(AREA_DEFINITIONS.map((a) => a.id));

export interface PublicAreaUser {
  id: string;
  username: string;
  fullName: string;
  roleTitle: string;
  primaryArea: AreaId;
  allowedAreas: AreaId[];
  isAdmin: boolean;
  active: boolean;
  hasPassword: boolean;
  linkedProfileId: string;
  createdAtIso: string;
  lastLoginAtIso?: string;
}

export type AreaRecordStatus =
  | 'Borrador'
  | 'En Progreso'
  | 'Completado'
  | 'Requiere Revisión';

export interface AreaRecordEditAudit {
  editedAtIso: string;
  editorUserId: string;
  editorName: string;
  summary: string;
}

export interface AreaActivityReportRecord {
  id: string;
  clientMutationId?: string;
  areaId: AreaId;
  authorUserId: string;
  authorName: string;
  authorRole: string;
  title: string;
  activityType: string;
  tankRef: string;
  otRef: string;
  dateYmd: string;
  status: AreaRecordStatus;
  progressPct: number;
  hoursSpent: number;
  summary: string;
  findingsOrNotes: string;
  correctiveActions: string;
  revision: number;
  createdAtIso: string;
  updatedAtIso: string;
  updatedByName: string;
  editHistory: AreaRecordEditAudit[];
}

export interface AreaSeedUserBlueprint {
  id: string;
  username: string;
  fullName: string;
  roleTitle: string;
  primaryArea: AreaId;
  allowedAreas: AreaId[];
  isAdmin: boolean;
  linkedProfileId: string;
}

export const INITIAL_AREA_USER_BLUEPRINTS: AreaSeedUserBlueprint[] = [
  {
    id: 'PER-001',
    username: 'danny.sanchez',
    fullName: 'Ing. Danny José Sánchez Rodríguez',
    roleTitle: 'Ing. Residente · Dirección Técnica / Administrador Maestro',
    primaryArea: 'direccion',
    allowedAreas: ['direccion', 'planificacion', 'procura', 'siaho', 'reportes', 'operaciones'],
    isAdmin: true,
    linkedProfileId: 'PER-001',
  },
  {
    id: 'USR-PLAN',
    username: 'planificacion.sgm',
    fullName: 'Ing. Yrania Blanco',
    roleTitle: 'Planificadora Principal · Planificación, EDT e Informes de Gestión',
    primaryArea: 'planificacion',
    allowedAreas: ['planificacion', 'reportes'],
    isAdmin: false,
    linkedProfileId: 'PER-002',
  },
  {
    id: 'USR-PROC',
    username: 'procura.sgm',
    fullName: 'Coordinador de Procura y Materiales',
    roleTitle: 'Supv. Logística Operacional y Procura de Materiales',
    primaryArea: 'procura',
    allowedAreas: ['procura'],
    isAdmin: false,
    linkedProfileId: 'USR-PROC',
  },
  {
    id: 'USR-SIAHO',
    username: 'siaho.sgm',
    fullName: 'Supervisor SIAHO / Seguridad',
    roleTitle: 'Supv. Seguridad e Higiene Ocupacional / Gestión Ambiental',
    primaryArea: 'siaho',
    allowedAreas: ['siaho'],
    isAdmin: false,
    linkedProfileId: 'USR-SIAHO',
  },
  {
    id: 'USR-QAQC',
    username: 'reportes.qaqc',
    fullName: 'Inspector QA/QC y Reportes',
    roleTitle: 'Coord. Gestión de la Calidad · Reportes, END y Dosier',
    primaryArea: 'reportes',
    allowedAreas: ['reportes'],
    isAdmin: false,
    linkedProfileId: 'USR-QAQC',
  },
  {
    id: 'USR-MEC',
    username: 'campo.operaciones',
    fullName: 'Supervisor de Campo y Mecánica',
    roleTitle: 'Supv. de Ejecución de Mantenimiento · Obreros y Personal Técnico',
    primaryArea: 'operaciones',
    allowedAreas: ['operaciones'],
    isAdmin: false,
    linkedProfileId: 'USR-MEC',
  },
];
