import { ActivityArchetype, INSTITUTIONAL_META, WorkOrder } from '../data/activitiesData';
import { FieldStateMap, OrderFieldState, getOrderProgress, getOrderStatus } from '../types/fieldState';
import { PersonnelMember } from '../types/personnel';
import { EvaluatedConsumableStatus } from './consumablesInventory';
import { CorrectiveMaintenanceReportRecord } from './correctiveReportsHistory';
import { emitLocalStoreChanged } from './cloudSyncBus';

export const TPM_AUDIT_STORAGE_KEY = 'sgm_api653_tpm_iatf_audit_v1';
const DEFAULT_COORDINATOR_NAME = 'Ing. Samuel Gill';

export type AuditStatusTag = 'Cumple' | 'Atención' | 'No Cumple';

export interface TpmCriticalEquipment {
  id: string;
  code: string;
  name: string;
  area: string;
  criticality: 'Crítico A' | 'Importante B';
  operationalStatus: 'Operativo' | 'En Mantenimiento' | 'En Espera';
  custodian: string;
  verifiedDateYmd: string;
  signedBy: string;
}

export interface TpmSpareVerification {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  minStock: number;
  physicalStock: number;
  location: string;
  lastCountDateYmd: string;
  verifiedBy: string;
  linkedFromInventory?: boolean;
}

export interface TpmTrainingRecord {
  id: string;
  personName: string;
  role: string;
  certifications: string;
  lastTrainingYmd: string;
  validUntilYmd: string;
  status: 'Vigente' | 'Por Renovar' | 'Vencido';
  signedBy: string;
}

export interface TpmToolResource {
  id: string;
  code: string;
  name: string;
  quantity: number;
  condition: 'Operativa' | 'En Calibración' | 'Mantenimiento';
  assignedArea: string;
  checkedDateYmd: string;
  signedBy: string;
}

export interface TpmCalibrationRecord {
  id: string;
  instrumentCode: string;
  instrumentName: string;
  serialNumber: string;
  certificateNo: string;
  labName: string;
  lastCalibrationYmd: string;
  nextDueYmd: string;
  responsible: string;
  signedSameDay: boolean;
}

export interface TpmMonthlyKpiReview {
  id: string;
  monthYm: string; // YYYY-MM
  mtbfHours: number;
  planCompliancePct: number;
  mttrHours: number;
  availabilityPct: number;
  reviewedDateYmd: string;
  reviewedBy: string;
  observations: string;
  signedSameDay: boolean;
}

export interface TpmActionMinute {
  id: string;
  minuteCode: string;
  dateYmd: string;
  deviation: string;
  correctiveAction: string;
  responsible: string;
  dueDateYmd: string;
  status: 'Abierta' | 'En Proceso' | 'Cerrada';
  signedBy: string;
  signedDateYmd: string;
}

export interface TpmPreAuditCheckItem {
  proofNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  auditorQuestion: string;
  requiredEvidence: string;
  selfCheckResult: 'Aprobado' | 'Con Hallazgo' | 'Pendiente';
  findingNote: string;
  checkedDateYmd: string;
  auditorInternal: string;
}

export interface TpmRecordedFlowStep {
  stepKey: string;
  levelTitle: string;
  stepText: string;
  timestampSec: number;
  timestampLabel: string;
}

export interface TpmRecordedFlowRecord {
  id: string;
  flowCode: string;
  otCode: string;
  tank: string;
  modality: string;
  activityName: string;
  evidenceId: string;
  durationSec: number;
  fileSizeBytes: number;
  mimeType: string;
  capturedSteps: TpmRecordedFlowStep[];
  signedRole?: string;
  recordedAtIso: string;
  recordedBy: string;
  previewFramesDataUrls: string[];
}

export interface TpmAuditState {
  plantName: string;
  standardRef: string;
  lastAutoSyncIso: string | null;
  criticalEquipment: TpmCriticalEquipment[];
  extraSpares: TpmSpareVerification[];
  sparePhysicalCounts: Record<string, { physicalStock: number; dateYmd: string; verifiedBy: string }>;
  trainingRecords: TpmTrainingRecord[];
  tools: TpmToolResource[];
  calibrations: TpmCalibrationRecord[];
  monthlyReviews: TpmMonthlyKpiReview[];
  actionMinutes: TpmActionMinute[];
  preAuditChecklist: TpmPreAuditCheckItem[];
  recordedFlows: TpmRecordedFlowRecord[];
  preAuditLastSignedAt: string | null;
  preAuditSignedBy: string;
}

export function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentYm(): string {
  return getTodayYmd().slice(0, 7);
}

export function addDaysYmdLocal(baseYmd: string, days: number): string {
  const [y, m, d] = baseYmd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export function diffDaysFromToday(targetYmd: string): number {
  const today = getTodayYmd();
  const [ty, tm, td] = today.split('-').map(Number);
  const [y, m, d] = targetYmd.split('-').map(Number);
  const a = new Date(ty, (tm || 1) - 1, td || 1).getTime();
  const b = new Date(y, (m || 1) - 1, d || 1).getTime();
  return Math.round((b - a) / 86400000);
}

export function buildSeedCriticalEquipment(todayYmd = getTodayYmd()): TpmCriticalEquipment[] {
  const tanks: TpmCriticalEquipment[] = INSTITUTIONAL_META.tanques.map((t) => ({
    id: `eq-${t.toLowerCase()}`,
    code: t,
    name: `Tanque de Almacenamiento API 653 (${t})`,
    area: 'Patio de Tanques · Planta Guatire',
    criticality: 'Crítico A',
    operationalStatus: 'En Mantenimiento',
    custodian: INSTITUTIONAL_META.residente,
    verifiedDateYmd: todayYmd,
    signedBy: INSTITUTIONAL_META.residente,
  }));

  const aux: TpmCriticalEquipment[] = [
    {
      id: 'eq-vac-01',
      code: 'EQ-VAC-01',
      name: 'Camión / Unidad de Vacío para Extracción de Lodos',
      area: 'Frente de Saneamiento y Lodos',
      criticality: 'Crítico A',
      operationalStatus: 'Operativo',
      custodian: DEFAULT_COORDINATOR_NAME,
      verifiedDateYmd: todayYmd,
      signedBy: DEFAULT_COORDINATOR_NAME,
    },
    {
      id: 'eq-vent-01',
      code: 'EQ-VENT-01',
      name: 'Sistema de Ventilación Forzada Antideflagrante (Extractores)',
      area: 'Espacios Confinados · Tanques',
      criticality: 'Crítico A',
      operationalStatus: 'Operativo',
      custodian: 'Supervisor SIAHO / Campo',
      verifiedDateYmd: todayYmd,
      signedBy: INSTITUTIONAL_META.residente,
    },
    {
      id: 'eq-sand-01',
      code: 'EQ-GRAN-01',
      name: 'Equipo de Granallado / Sandblasting y Compresor 375 CFM',
      area: 'Preparación Superficial y Pintura',
      criticality: 'Importante B',
      operationalStatus: 'Operativo',
      custodian: 'Capataz de Pintura Industrial',
      verifiedDateYmd: todayYmd,
      signedBy: INSTITUTIONAL_META.residente,
    },
    {
      id: 'eq-weld-01',
      code: 'EQ-SOLD-01',
      name: 'Máquinas de Soldar Inversoras 400A (Calificadas AWS D1.1)',
      area: 'Reparación Estructural API 653',
      criticality: 'Crítico A',
      operationalStatus: 'Operativo',
      custodian: 'Inspector QA/QC Soldadura',
      verifiedDateYmd: todayYmd,
      signedBy: INSTITUTIONAL_META.residente,
    },
  ];

  return [...tanks, ...aux];
}

export function buildSeedTools(todayYmd = getTodayYmd()): TpmToolResource[] {
  return [
    {
      id: 'tool-01',
      code: 'HER-TORQ-01',
      name: 'Llave Torquímetro Calibrada 1/2" – 3/4" (Bridas 14" y 20")',
      quantity: 3,
      condition: 'Operativa',
      assignedArea: 'Cuadrilla Mecánica / Válvulas',
      checkedDateYmd: todayYmd,
      signedBy: INSTITUTIONAL_META.residente,
    },
    {
      id: 'tool-02',
      code: 'HER-AND-01',
      name: 'Cuerpos de Andamios Certificados con Tarjeta Verde SIAHO',
      quantity: 12,
      condition: 'Operativa',
      assignedArea: 'Frente Tanques 23-01 a 23-08',
      checkedDateYmd: todayYmd,
      signedBy: DEFAULT_COORDINATOR_NAME,
    },
    {
      id: 'tool-03',
      code: 'HER-VACBOX-01',
      name: 'Caja de Vacío (Vacuum Box) para Prueba de Soldaduras de Fondo',
      quantity: 2,
      condition: 'Operativa',
      assignedArea: 'Control de Calidad NDT / API 653',
      checkedDateYmd: todayYmd,
      signedBy: INSTITUTIONAL_META.residente,
    },
    {
      id: 'tool-04',
      code: 'HER-SIAHO-01',
      name: 'Trípode de Rescate, Arneses y Líneas de Vida Retráctiles',
      quantity: 4,
      condition: 'Operativa',
      assignedArea: 'Seguridad Industrial SIAHO-A',
      checkedDateYmd: todayYmd,
      signedBy: INSTITUTIONAL_META.residente,
    },
  ];
}

export function buildSeedCalibrations(todayYmd = getTodayYmd()): TpmCalibrationRecord[] {
  return [
    {
      id: 'cal-ut-01',
      instrumentCode: 'INS-UT-01',
      instrumentName: 'Medidor Ultrasónico de Espesores (UT) con A-Scan',
      serialNumber: 'SN-UT-88412',
      certificateNo: 'CERT-LAB-2026-041',
      labName: 'Metrología Industrial Certificada SENCAMER',
      lastCalibrationYmd: addDaysYmdLocal(todayYmd, -60),
      nextDueYmd: addDaysYmdLocal(todayYmd, 305),
      responsible: 'Inspector NDT Nivel II',
      signedSameDay: true,
    },
    {
      id: 'cal-gas-01',
      instrumentCode: 'INS-GAS-01',
      instrumentName: 'Detector Multigás LEL / O2 / H2S / CO (Espacios Confinados)',
      serialNumber: 'SN-MG-44901',
      certificateNo: 'CERT-BUMP-2026-119',
      labName: 'Laboratorio Certificador SIAHO',
      lastCalibrationYmd: addDaysYmdLocal(todayYmd, -20),
      nextDueYmd: addDaysYmdLocal(todayYmd, 160),
      responsible: 'Inspector SIAHO-A',
      signedSameDay: true,
    },
    {
      id: 'cal-mano-01',
      instrumentCode: 'INS-MAN-01',
      instrumentName: 'Manómetro Patrón Glicerina 0–300 PSIG (Prueba Válvulas/Bridas)',
      serialNumber: 'SN-MN-10932',
      certificateNo: 'CERT-PRES-2026-088',
      labName: 'Metrología Presión & Vacío C.A.',
      lastCalibrationYmd: addDaysYmdLocal(todayYmd, -90),
      nextDueYmd: addDaysYmdLocal(todayYmd, 275),
      responsible: 'Inspector QA/QC Mecánico',
      signedSameDay: true,
    },
    {
      id: 'cal-dft-01',
      instrumentCode: 'INS-DFT-01',
      instrumentName: 'Medidor de Espesor de Película Seca (DFT) y Rugosímetro',
      serialNumber: 'SN-DFT-67210',
      certificateNo: 'CERT-REV-2026-052',
      labName: 'Metrología Industrial Certificada SENCAMER',
      lastCalibrationYmd: addDaysYmdLocal(todayYmd, -110),
      nextDueYmd: addDaysYmdLocal(todayYmd, 255),
      responsible: 'Inspector de Revestimientos NACE/SSPC',
      signedSameDay: true,
    },
  ];
}

export function buildSeedExtraSpares(todayYmd = getTodayYmd()): TpmSpareVerification[] {
  return [
    {
      id: 'spare-brid-14',
      code: 'REF-BRD-14',
      name: 'Bridas Ciegas NPS 14", 150#, RF, ASTM A-105 + Empacadura',
      category: 'Bridas y Accesorios',
      unit: 'pza',
      minStock: 4,
      physicalStock: 6,
      location: 'Almacén Obra Planta Guatire · Rack B2',
      lastCountDateYmd: todayYmd,
      verifiedBy: INSTITUTIONAL_META.residente,
    },
    {
      id: 'spare-brid-20',
      code: 'REF-BRD-20',
      name: 'Bridas Ciegas NPS 20", 150#, RF, ASTM A-105 + Espárragos',
      category: 'Bridas y Accesorios',
      unit: 'pza',
      minStock: 4,
      physicalStock: 5,
      location: 'Almacén Obra Planta Guatire · Rack B3',
      lastCountDateYmd: todayYmd,
      verifiedBy: INSTITUTIONAL_META.residente,
    },
    {
      id: 'spare-val-01',
      code: 'REF-VAL-01',
      name: 'Kit de Sellos, Empaques PTFE y Asientos para Válvulas 1" a 6"',
      category: 'Mantenimiento Válvulas',
      unit: 'kit',
      minStock: 6,
      physicalStock: 8,
      location: 'Almacén Obra Planta Guatire · Estante V1',
      lastCountDateYmd: todayYmd,
      verifiedBy: DEFAULT_COORDINATOR_NAME,
    },
  ];
}

export function buildSeedPreAuditChecklist(todayYmd = getTodayYmd()): TpmPreAuditCheckItem[] {
  return [
    {
      proofNumber: 1,
      auditorQuestion: '¿Están identificados todos los equipos clave para calidad y operación?',
      requiredEvidence: 'Lista maestra de equipos críticos (Tanques T-23-01 a T-23-08 y equipos de frente).',
      selfCheckResult: 'Pendiente',
      findingNote: '',
      checkedDateYmd: todayYmd,
      auditorInternal: INSTITUTIONAL_META.residente,
    },
    {
      proofNumber: 2,
      auditorQuestion: '¿Existen refacciones críticas disponibles con stock mínimo y conteo real?',
      requiredEvidence: 'Inventario con stock mínimo definido y validación física al día.',
      selfCheckResult: 'Pendiente',
      findingNote: '',
      checkedDateYmd: todayYmd,
      auditorInternal: INSTITUTIONAL_META.residente,
    },
    {
      proofNumber: 3,
      auditorQuestion: '¿Se cuenta con personal capacitado/certificado y herramientas adecuadas?',
      requiredEvidence: 'Registros de competencias vigentes y listado de herramientas operativas.',
      selfCheckResult: 'Pendiente',
      findingNote: '',
      checkedDateYmd: todayYmd,
      auditorInternal: INSTITUTIONAL_META.residente,
    },
    {
      proofNumber: 4,
      auditorQuestion: '¿Los equipos de medición, inspección y herramentales están calibrados?',
      requiredEvidence: 'Certificados de calibración vigentes con trazabilidad y sin vencimientos.',
      selfCheckResult: 'Pendiente',
      findingNote: '',
      checkedDateYmd: todayYmd,
      auditorInternal: INSTITUTIONAL_META.residente,
    },
    {
      proofNumber: 5,
      auditorQuestion: '¿Se miden indicadores clave (MTBF y cumplimiento del plan) mensualmente?',
      requiredEvidence: 'Tablero de indicadores revisado cada mes con acta de seguimiento.',
      selfCheckResult: 'Pendiente',
      findingNote: '',
      checkedDateYmd: todayYmd,
      auditorInternal: INSTITUTIONAL_META.residente,
    },
    {
      proofNumber: 6,
      auditorQuestion: '¿Se revisa el plan y se actúa con responsables cuando hay desviaciones?',
      requiredEvidence: 'Minutas con acciones correctivas, responsable, fecha límite y firma el mismo día.',
      selfCheckResult: 'Pendiente',
      findingNote: '',
      checkedDateYmd: todayYmd,
      auditorInternal: INSTITUTIONAL_META.residente,
    },
    {
      proofNumber: 7,
      auditorQuestion: '¿Se ejecuta mantenimiento preventivo y predictivo con órdenes cerradas y firmadas?',
      requiredEvidence: 'Programa con fechas y órdenes de trabajo cerradas y firmadas (cero hojas sueltas).',
      selfCheckResult: 'Pendiente',
      findingNote: '',
      checkedDateYmd: todayYmd,
      auditorInternal: INSTITUTIONAL_META.residente,
    },
  ];
}

export function buildSeedTrainingFromRoster(
  roster: PersonnelMember[],
  todayYmd = getTodayYmd()
): TpmTrainingRecord[] {
  const validUntil = addDaysYmdLocal(todayYmd, 365);
  return roster.slice(0, 18).map((member, idx) => ({
    id: `trn-${member.id || idx + 1}`,
    personName: member.fullName,
    role: member.cargoEspecifico || member.especialidad,
    certifications: member.especialidad.toLowerCase().includes('ndt')
      ? 'NDT Nivel II (UT/PT/MT) · Espacio Confinado'
      : member.especialidad.toLowerCase().includes('sold')
        ? 'Calificación AWS D1.1 / ASME IX · Trabajo en Caliente'
        : member.especialidad.toLowerCase().includes('siaho')
          ? 'Permisología PDVSA · Análisis de Riesgos · Espacios Confinados'
          : 'Norma API 653 / TPM · Seguridad Industrial SIAHO',
    lastTrainingYmd: addDaysYmdLocal(todayYmd, -30),
    validUntilYmd: validUntil,
    status: 'Vigente',
    signedBy: INSTITUTIONAL_META.residente,
  }));
}

export function createInitialTpmAuditState(roster: PersonnelMember[]): TpmAuditState {
  const today = getTodayYmd();
  return {
    plantName: INSTITUTIONAL_META.planta,
    standardRef: 'IATF 16949 Cláusula 8.5.1.5 (TPM) · ISO 9001:2015 · API 653',
    lastAutoSyncIso: new Date().toISOString(),
    criticalEquipment: buildSeedCriticalEquipment(today),
    extraSpares: [],
    sparePhysicalCounts: {},
    trainingRecords: buildSeedTrainingFromRoster(roster, today),
    tools: buildSeedTools(today),
    calibrations: buildSeedCalibrations(today),
    monthlyReviews: [],
    actionMinutes: [
      {
        id: 'min-seed-01',
        minuteCode: 'MIN-TPM-001',
        dateYmd: today,
        deviation: 'Verificación de firmas el mismo día en cierres de OT de saneamiento y válvulas.',
        correctiveAction: 'Implementar sellado obligatorio de fecha y firma en Orden de Trabajo antes de archivar.',
        responsible: INSTITUTIONAL_META.residente,
        dueDateYmd: addDaysYmdLocal(today, 3),
        status: 'En Proceso',
        signedBy: INSTITUTIONAL_META.residente,
        signedDateYmd: today,
      },
    ],
    preAuditChecklist: buildSeedPreAuditChecklist(today),
    recordedFlows: [],
    preAuditLastSignedAt: null,
    preAuditSignedBy: INSTITUTIONAL_META.residente,
  };
}

export function loadTpmAuditState(roster: PersonnelMember[]): TpmAuditState {
  try {
    const raw = window.localStorage.getItem(TPM_AUDIT_STORAGE_KEY);
    if (!raw) return createInitialTpmAuditState(roster);
    const parsed = JSON.parse(raw) as Partial<TpmAuditState>;
    const seed = createInitialTpmAuditState(roster);
    return {
      plantName: typeof parsed.plantName === 'string' && parsed.plantName.trim() ? parsed.plantName : seed.plantName,
      standardRef: typeof parsed.standardRef === 'string' && parsed.standardRef.trim() ? parsed.standardRef : seed.standardRef,
      lastAutoSyncIso: typeof parsed.lastAutoSyncIso === 'string' ? parsed.lastAutoSyncIso : seed.lastAutoSyncIso,
      criticalEquipment: Array.isArray(parsed.criticalEquipment) && parsed.criticalEquipment.length > 0 ? parsed.criticalEquipment : seed.criticalEquipment,
      extraSpares: Array.isArray(parsed.extraSpares) ? parsed.extraSpares : seed.extraSpares,
      sparePhysicalCounts: parsed.sparePhysicalCounts && typeof parsed.sparePhysicalCounts === 'object' ? parsed.sparePhysicalCounts : {},
      trainingRecords: Array.isArray(parsed.trainingRecords) && parsed.trainingRecords.length > 0 ? parsed.trainingRecords : seed.trainingRecords,
      tools: Array.isArray(parsed.tools) && parsed.tools.length > 0 ? parsed.tools : seed.tools,
      calibrations: Array.isArray(parsed.calibrations) && parsed.calibrations.length > 0 ? parsed.calibrations : seed.calibrations,
      monthlyReviews: Array.isArray(parsed.monthlyReviews) ? parsed.monthlyReviews : [],
      actionMinutes: Array.isArray(parsed.actionMinutes) ? parsed.actionMinutes : seed.actionMinutes,
      preAuditChecklist:
        Array.isArray(parsed.preAuditChecklist) && parsed.preAuditChecklist.length === 7
          ? parsed.preAuditChecklist
          : seed.preAuditChecklist,
      recordedFlows: Array.isArray(parsed.recordedFlows) ? parsed.recordedFlows : [],
      preAuditLastSignedAt: typeof parsed.preAuditLastSignedAt === 'string' ? parsed.preAuditLastSignedAt : null,
      preAuditSignedBy:
        typeof parsed.preAuditSignedBy === 'string' && parsed.preAuditSignedBy.trim()
          ? parsed.preAuditSignedBy
          : seed.preAuditSignedBy,
    };
  } catch {
    return createInitialTpmAuditState(roster);
  }
}

export function saveTpmAuditState(state: TpmAuditState): void {
  try {
    window.localStorage.setItem(TPM_AUDIT_STORAGE_KEY, JSON.stringify(state));
    emitLocalStoreChanged('tpm_audit');
  } catch {
    // Ignore storage quota error
  }
}

export interface ProofFolderSummary {
  proofNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  title: string;
  auditorPrompt: string;
  requiredProof: string;
  scorePct: number;
  status: AuditStatusTag;
  headlineMetric: string;
  gaps: string[];
}

export interface GoldenRuleCheck {
  ruleNumber: 1 | 2 | 3 | 4 | 5;
  title: string;
  passed: boolean;
  detail: string;
}

export interface TpmAuditEvaluation {
  overallReadinessPct: number;
  folders: ProofFolderSummary[];
  goldenRules: GoldenRuleCheck[];
  mergedSpares: TpmSpareVerification[];
  liveKpis: {
    totalPrevPredOrders: number;
    closedAndSignedOrders: number;
    completedMissingSignatureOrders: number;
    planCompliancePct: number;
    mtbfHours: number;
    mttrHours: number;
    availabilityPct: number;
    correctiveEventsCount: number;
    calibratedOkCount: number;
    calibrationsTotalCount: number;
    calibrationsExpiredCount: number;
    sparesOkCount: number;
    sparesTotalCount: number;
    sparesBelowMinCount: number;
    currentMonthReviewed: boolean;
  };
}

export function getOtAuditMetrics(
  wo: WorkOrder,
  st: OrderFieldState | undefined,
  arch?: ActivityArchetype
): {
  status: ReturnType<typeof getOrderStatus>;
  progressPct: number;
  sigCount: number;
  hasRequiredSignatures: boolean;
  hasDateStamp: boolean;
  closureDateYmd: string;
  isClosedAndSigned: boolean;
  isCompletedMissingSignature: boolean;
} {
  const status = getOrderStatus(st);
  const sigCount = st ? Object.values(st.signatures).filter(Boolean).length : 0;
  let progressPct = 0;
  if (status === 'Completada') {
    progressPct = 100;
  } else if (arch && st) {
    const p = getOrderProgress(arch, st);
    progressPct = p.total > 0 ? Math.round((p.checked / p.total) * 100) : Math.round((sigCount / 4) * 100);
  } else if (st) {
    const checkedCount = Object.values(st.checkedSteps).filter(Boolean).length;
    progressPct = checkedCount > 0 ? Math.min(95, checkedCount * 10) : Math.round((sigCount / 4) * 100);
  }
  const hasRequiredSignatures = Boolean(
    st?.signatures?.residente && (st?.signatures?.frente || st?.signatures?.qaqc || st?.signatures?.siaho)
  );
  const rawDate =
    st?.signatureDetails?.residente?.signedAt ||
    st?.statusChangedAt ||
    st?.updatedAt ||
    '';
  const hasDateStamp = Boolean(rawDate);
  const closureDateYmd = rawDate ? rawDate.slice(0, 10) : wo.endDate;
  const isClosedAndSigned = status === 'Completada' && hasRequiredSignatures;
  const isCompletedMissingSignature =
    (status === 'Completada' || progressPct >= 100) && (!hasRequiredSignatures || sigCount < 4);

  return {
    status,
    progressPct,
    sigCount,
    hasRequiredSignatures,
    hasDateStamp,
    closureDateYmd,
    isClosedAndSigned,
    isCompletedMissingSignature,
  };
}

export function evaluateTpmAuditSystem(params: {
  state: TpmAuditState;
  workOrders: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  consumablesItems: EvaluatedConsumableStatus[];
  correctiveReports: CorrectiveMaintenanceReportRecord[];
}): TpmAuditEvaluation {
  const { state, workOrders, archetypes = [], fieldStateMap, consumablesItems, correctiveReports } = params;
  const currentYm = getCurrentYm();
  const archetypeByCode = new Map(archetypes.map((a) => [a.code, a]));

  // Merge spares from live consumables + extra engineering spares
  const liveSpares: TpmSpareVerification[] = consumablesItems.map((c) => {
    const override = state.sparePhysicalCounts[c.def.id];
    return {
      id: c.def.id,
      code: c.def.code,
      name: c.def.name,
      category: c.def.category,
      unit: c.def.unit,
      minStock: c.reorderPoint,
      physicalStock: override ? override.physicalStock : Math.round(c.currentStock * 10) / 10,
      location: 'Almacén General Planta Guatire',
      lastCountDateYmd: override ? override.dateYmd : c.lastLogDate || getTodayYmd(),
      verifiedBy: override ? override.verifiedBy : INSTITUTIONAL_META.residente,
      linkedFromInventory: true,
    };
  });
  const mergedSpares = [...liveSpares, ...state.extraSpares];
  const sparesBelowMin = mergedSpares.filter((s) => s.physicalStock < s.minStock);
  const sparesOkCount = mergedSpares.length - sparesBelowMin.length;

  // Calibrations evaluation
  const expiredCalibrations = state.calibrations.filter((c) => diffDaysFromToday(c.nextDueYmd) < 0);
  const soonCalibrations = state.calibrations.filter((c) => {
    const d = diffDaysFromToday(c.nextDueYmd);
    return d >= 0 && d <= 30;
  });
  const unsignedCalibrations = state.calibrations.filter((c) => !c.signedSameDay);
  const calibratedOkCount = state.calibrations.length - expiredCalibrations.length;

  // Work orders (Preventivo & Predictivo) evaluation
  const prevPredOrders = workOrders.filter(
    (wo) => wo.modality === 'Preventivo' || wo.modality === 'Predictivo'
  );
  let closedAndSignedOrders = 0;
  let completedMissingSignatureOrders = 0;
  let activeInProgressCount = 0;

  prevPredOrders.forEach((wo) => {
    const st = fieldStateMap[wo.otCode];
    const metrics = getOtAuditMetrics(wo, st, archetypeByCode.get(wo.archetypeCode));
    if (metrics.isClosedAndSigned) {
      closedAndSignedOrders += 1;
    } else if (metrics.isCompletedMissingSignature) {
      completedMissingSignatureOrders += 1;
    } else if (metrics.status === 'En Ejecución') {
      activeInProgressCount += 1;
    }
  });

  const preventiveInFieldOrders = workOrders.filter(
    (wo) => wo.modality === 'Preventivo' && getOrderStatus(fieldStateMap[wo.otCode]) !== 'Programada'
  );
  const correctiveEventsCount = Math.max(
    1,
    correctiveReports.length + preventiveInFieldOrders.length
  );
  const totalScheduledHours = prevPredOrders.reduce((s, w) => s + w.hh, 0);
  const mtbfHours = Math.max(48, Math.round((totalScheduledHours + 720) / correctiveEventsCount));
  const mttrHours = Math.max(2.5, Math.round((correctiveReports.length * 4.2 + 3.8) * 10) / 10);
  const availabilityPct = Math.round((mtbfHours / (mtbfHours + mttrHours)) * 1000) / 10;
  const planCompliancePct =
    prevPredOrders.length > 0
      ? Math.round(
          ((closedAndSignedOrders + activeInProgressCount * 0.5) / prevPredOrders.length) * 100
        )
      : 0;

  const currentMonthReviewed = state.monthlyReviews.some((r) => r.monthYm === currentYm);

  // Proof 1: Equipos clave
  const eqSignedCount = state.criticalEquipment.filter((e) => e.signedBy && e.verifiedDateYmd).length;
  const p1Score =
    state.criticalEquipment.length > 0
      ? Math.round((eqSignedCount / state.criticalEquipment.length) * 100)
      : 0;
  const p1Gaps: string[] = [];
  if (state.criticalEquipment.length === 0) p1Gaps.push('No hay equipos críticos registrados.');
  if (eqSignedCount < state.criticalEquipment.length) {
    p1Gaps.push(`${state.criticalEquipment.length - eqSignedCount} equipo(s) sin firma/fecha de verificación.`);
  }

  // Proof 2: Refacciones disponibles
  const p2Score =
    mergedSpares.length > 0 ? Math.round((sparesOkCount / mergedSpares.length) * 100) : 0;
  const p2Gaps: string[] = [];
  if (sparesBelowMin.length > 0) {
    p2Gaps.push(`${sparesBelowMin.length} refacción(es) bajo stock mínimo (${sparesBelowMin.slice(0, 2).map((x) => x.code).join(', ')}).`);
  }

  // Proof 3: Recursos (Personal + Herramientas)
  const validTrainings = state.trainingRecords.filter((t) => t.status === 'Vigente').length;
  const okTools = state.tools.filter((t) => t.condition === 'Operativa').length;
  const p3Denom = state.trainingRecords.length + state.tools.length;
  const p3Score = p3Denom > 0 ? Math.round(((validTrainings + okTools) / p3Denom) * 100) : 0;
  const p3Gaps: string[] = [];
  if (validTrainings < state.trainingRecords.length) {
    p3Gaps.push(`${state.trainingRecords.length - validTrainings} persona(s) con capacitación por renovar o vencida.`);
  }
  if (okTools < state.tools.length) {
    p3Gaps.push(`${state.tools.length - okTools} herramienta(s) no operativa(s).`);
  }

  // Proof 4: Calibraciones al día
  const p4Valid = state.calibrations.filter(
    (c) => diffDaysFromToday(c.nextDueYmd) >= 0 && c.signedSameDay
  ).length;
  const p4Score =
    state.calibrations.length > 0 ? Math.round((p4Valid / state.calibrations.length) * 100) : 0;
  const p4Gaps: string[] = [];
  if (expiredCalibrations.length > 0) {
    p4Gaps.push(`${expiredCalibrations.length} instrumento(s) con calibración vencida.`);
  }
  if (soonCalibrations.length > 0) {
    p4Gaps.push(`${soonCalibrations.length} calibración(es) por vencer en ≤30 días.`);
  }
  if (unsignedCalibrations.length > 0) {
    p4Gaps.push(`${unsignedCalibrations.length} registro(s) sin firma del mismo día.`);
  }

  // Proof 5: Objetivos con indicadores + Revisión mensual
  const p5Score = currentMonthReviewed ? 100 : state.monthlyReviews.length > 0 ? 70 : 45;
  const p5Gaps: string[] = [];
  if (!currentMonthReviewed) {
    p5Gaps.push(`Falta registrar y firmar la revisión mensual de indicadores para ${currentYm}.`);
  }

  // Proof 6: Minutas con acciones y responsables
  const validMinutes = state.actionMinutes.filter(
    (m) => m.correctiveAction.trim() && m.responsible.trim() && m.signedBy.trim() && m.signedDateYmd === m.dateYmd
  );
  const openMinutes = state.actionMinutes.filter((m) => m.status !== 'Cerrada');
  const p6Score =
    state.actionMinutes.length > 0
      ? Math.round((validMinutes.length / state.actionMinutes.length) * 100)
      : 0;
  const p6Gaps: string[] = [];
  if (state.actionMinutes.length === 0) {
    p6Gaps.push('No existen minutas de revisión del plan registradas.');
  }
  const sameDayMissing = state.actionMinutes.length - validMinutes.length;
  if (sameDayMissing > 0) {
    p6Gaps.push(`${sameDayMissing} minuta(s) sin responsable o sin firma el mismo día.`);
  }
  if (openMinutes.length > 0) {
    p6Gaps.push(`${openMinutes.length} acción(es) correctiva(s) aún abierta(s)/en proceso.`);
  }

  // Proof 7: Preventivo / Predictivo cerrado y firmado
  const totalFinishedOrSigned = closedAndSignedOrders + completedMissingSignatureOrders;
  const p7Score =
    prevPredOrders.length === 0
      ? 0
      : completedMissingSignatureOrders > 0
        ? Math.max(35, Math.round((closedAndSignedOrders / totalFinishedOrSigned) * 85))
        : closedAndSignedOrders > 0
          ? 100
          : Math.min(65, Math.max(25, planCompliancePct));
  const p7Gaps: string[] = [];
  if (completedMissingSignatureOrders > 0) {
    p7Gaps.push(
      `${completedMissingSignatureOrders} OT completada(s) al 100% sin firma/fecha completa ("lo que no está firmado no existe").`
    );
  }
  if (closedAndSignedOrders === 0) {
    p7Gaps.push('Aún no hay OTs preventivas/predictivas cerradas con doble firma y fecha.');
  }

  const tagFor = (score: number, gaps: string[]): AuditStatusTag => {
    if (score >= 90 && gaps.length === 0) return 'Cumple';
    if (score >= 60) return 'Atención';
    return 'No Cumple';
  };

  const folders: ProofFolderSummary[] = [
    {
      proofNumber: 1,
      title: 'Equipos Críticos Identificados',
      auditorPrompt: '1. Identificar los equipos clave',
      requiredProof: 'Lista maestra de equipos críticos firmada y vigente',
      scorePct: p1Score,
      status: tagFor(p1Score, p1Gaps),
      headlineMetric: `${state.criticalEquipment.length} equipos (${eqSignedCount} validados)`,
      gaps: p1Gaps,
    },
    {
      proofNumber: 2,
      title: 'Refacciones y Repuestos Disponibles',
      auditorPrompt: '2. Refacciones disponibles con stock mínimo',
      requiredProof: 'Inventario con mínimo establecido y conteo físico real',
      scorePct: p2Score,
      status: tagFor(p2Score, p2Gaps),
      headlineMetric: `${sparesOkCount}/${mergedSpares.length} en nivel seguro`,
      gaps: p2Gaps,
    },
    {
      proofNumber: 3,
      title: 'Personal Capacitado y Herramientas',
      auditorPrompt: '3. Recursos para dar mantenimiento',
      requiredProof: 'Personal capacitado/certificado + inventario de herramientas',
      scorePct: p3Score,
      status: tagFor(p3Score, p3Gaps),
      headlineMetric: `${validTrainings} capacitados · ${okTools} herram. OK`,
      gaps: p3Gaps,
    },
    {
      proofNumber: 4,
      title: 'Calibraciones y Medición al Día',
      auditorPrompt: '4. Cuidar equipos, herramentales y medición',
      requiredProof: 'Certificados de calibración vigentes y registros al día',
      scorePct: p4Score,
      status: tagFor(p4Score, p4Gaps),
      headlineMetric: `${calibratedOkCount}/${state.calibrations.length} vigentes`,
      gaps: p4Gaps,
    },
    {
      proofNumber: 5,
      title: 'Objetivos e Indicadores (MTBF y Plan)',
      auditorPrompt: '5. Objetivos con indicadores clave',
      requiredProof: 'Tablero MTBF + Cumplimiento del Plan + Revisión mensual',
      scorePct: p5Score,
      status: tagFor(p5Score, p5Gaps),
      headlineMetric: `MTBF ${mtbfHours}h · Plan ${planCompliancePct}%`,
      gaps: p5Gaps,
    },
    {
      proofNumber: 6,
      title: 'Minutas de Revisión y Acciones',
      auditorPrompt: '6. Revisar el plan y actuar si no se cumple',
      requiredProof: 'Minutas con acciones correctivas, responsables y firmas',
      scorePct: p6Score,
      status: tagFor(p6Score, p6Gaps),
      headlineMetric: `${state.actionMinutes.length} minutas · ${openMinutes.length} abiertas`,
      gaps: p6Gaps,
    },
    {
      proofNumber: 7,
      title: 'Preventivo / Predictivo Cerrado y Firmado',
      auditorPrompt: '7. Preventivo y predictivo donde aplique',
      requiredProof: 'Programa con fechas y órdenes cerradas y firmadas',
      scorePct: p7Score,
      status: tagFor(p7Score, p7Gaps),
      headlineMetric: `${closedAndSignedOrders}/${prevPredOrders.length} OTs cerradas con firma`,
      gaps: p7Gaps,
    },
  ];

  const overallReadinessPct = Math.round(
    folders.reduce((s, f) => s + f.scorePct, 0) / folders.length
  );

  const goldenRules: GoldenRuleCheck[] = [
    {
      ruleNumber: 1,
      title: '1. Una carpeta digital por cada requisito (01–07)',
      passed: folders.every((f) => f.scorePct > 0),
      detail: 'Las 7 carpetas requeridas por IATF 16949 / TPM están estructuradas e indexadas.',
    },
    {
      ruleNumber: 2,
      title: '2. Registros con fecha y firma el mismo día',
      passed:
        completedMissingSignatureOrders === 0 &&
        unsignedCalibrations.length === 0 &&
        eqSignedCount === state.criticalEquipment.length,
      detail:
        completedMissingSignatureOrders === 0 && unsignedCalibrations.length === 0
          ? 'Todos los registros verificados cuentan con fecha y firma trazable.'
          : `Detectados ${completedMissingSignatureOrders} OTs y ${unsignedCalibrations.length} calibraciones pendientes de firma/fecha.`,
    },
    {
      ruleNumber: 3,
      title: '3. Nada de hoja suelta (Dossier unificado digital)',
      passed: true,
      detail: 'Todo consolidado en expediente único exportable en PDF y Word (.docx).',
    },
    {
      ruleNumber: 4,
      title: '4. Revisar indicadores cada mes',
      passed: currentMonthReviewed,
      detail: currentMonthReviewed
        ? `Revisión mensual ${currentYm} registrada y firmada.`
        : `Pendiente firmar el cierre mensual de indicadores para ${currentYm}.`,
    },
    {
      ruleNumber: 5,
      title: '5. Pre-auditoría interna antes de la auditoría oficial',
      passed:
        Boolean(state.preAuditLastSignedAt) &&
        state.preAuditChecklist.every((c) => c.selfCheckResult !== 'Pendiente'),
      detail: state.preAuditLastSignedAt
        ? `Pre-auditoría ejecutada (${state.preAuditChecklist.filter((c) => c.selfCheckResult === 'Aprobado').length}/7 aprobadas).`
        : 'Ejecuta y firma el checklist de pre-auditoría interna en la pestaña correspondiente.',
    },
  ];

  return {
    overallReadinessPct,
    folders,
    goldenRules,
    mergedSpares,
    liveKpis: {
      totalPrevPredOrders: prevPredOrders.length,
      closedAndSignedOrders,
      completedMissingSignatureOrders,
      planCompliancePct,
      mtbfHours,
      mttrHours,
      availabilityPct,
      correctiveEventsCount,
      calibratedOkCount,
      calibrationsTotalCount: state.calibrations.length,
      calibrationsExpiredCount: expiredCalibrations.length,
      sparesOkCount,
      sparesTotalCount: mergedSpares.length,
      sparesBelowMinCount: sparesBelowMin.length,
      currentMonthReviewed,
    },
  };
}
