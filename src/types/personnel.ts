import {
  ActivityArchetype,
  CONSOLIDATED_HH_ROWS,
  INSTITUTIONAL_META,
  normalizeTankId,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import {
  OrgChartRoleId,
  PersonnelAccessPermissions,
  inferOrgRoleIdFromMember,
  resolveMemberAccessPermissions,
} from '../data/orgChartData';
import { FieldStateMap, getOrderProgress, getOrderStatus } from './fieldState';
import { emitLocalStoreChanged } from '../utils/cloudSyncBus';

export type PersonnelLevel =
  | 'Nivel I · Dirección Técnica'
  | 'Nivel II · Seguridad SIAHO'
  | 'Nivel III · Control de Calidad'
  | 'Nivel IV · Supervisión y Especialistas'
  | 'Nivel V · Apoyo y Logística';

export type MedicalAptitude =
  | 'Apto SIAHO Vigente'
  | 'En Inducción / Trámite'
  | 'Reposo / No Disponible';

export type BloodType = 'O+' | 'O-' | 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'Por Confirmar';

export interface PersonnelMember {
  id: string;
  fullName: string;
  nationalId: string; // Cédula de Identidad
  phone: string;
  email: string;
  address: string;
  birthDate: string;
  bloodType: BloodType;
  emergencyContactName: string;
  emergencyContactPhone: string;
  especialidad: string;
  level: PersonnelLevel;
  orgRoleId?: OrgChartRoleId;
  cargoEspecifico: string;
  certificationCode: string;
  assignedTank: 'Multitanque (8 Activos)' | TankId;
  turno: 'Diurno (07:00-15:00)' | 'Mixto / Rotativo' | 'Permanencia Obra';
  hireDate: string;
  aptitude: MedicalAptitude;
  accessPermissions?: PersonnelAccessPermissions;
  notes: string;
  createdAt: string;
}

export const PERSONNEL_LEVELS: PersonnelLevel[] = [
  'Nivel I · Dirección Técnica',
  'Nivel II · Seguridad SIAHO',
  'Nivel III · Control de Calidad',
  'Nivel IV · Supervisión y Especialistas',
  'Nivel V · Apoyo y Logística',
];

export const SPECIALTY_NAMES: string[] = CONSOLIDATED_HH_ROWS.map((r) => r.especialidad);

export const PERSONNEL_STORAGE_KEY = 'sgm_api653_personnel_roster_v1';

export const DEFAULT_PERSONNEL_ROSTER: PersonnelMember[] = [
  {
    id: 'PER-001',
    fullName: INSTITUTIONAL_META.residente,
    nationalId: 'Por Registrar',
    phone: 'Por Registrar',
    email: 'Por Registrar',
    address: 'Sede Operativa Inversora La Experta B.G., C.A.',
    birthDate: '',
    bloodType: 'Por Confirmar',
    emergencyContactName: 'Por Registrar',
    emergencyContactPhone: 'Por Registrar',
    especialidad: CONSOLIDATED_HH_ROWS[0].especialidad,
    level: 'Nivel I · Dirección Técnica',
    orgRoleId: 'ORG-ING-RESIDENTE',
    cargoEspecifico: 'Ing. Residente y Director de Campaña API 653',
    certificationCode: 'CIV / Inspector & Dirección API 653',
    assignedTank: 'Multitanque (8 Activos)',
    turno: 'Permanencia Obra',
    hireDate: INSTITUTIONAL_META.inicioCampana,
    aptitude: 'Apto SIAHO Vigente',
    accessPermissions: {
      planificacion: true,
      procura: true,
      siaho: true,
      reportes: true,
      direccion: true,
      operaciones: true,
      nivelAcceso: 'Control Total',
    },
    notes: 'Responsable de autorización Fast-Tracking, aprobación técnica y cierre DOC-SGM-653-2026.',
    createdAt: '2026-11-10T07:00:00.000Z',
  },
  {
    id: 'PER-002',
    fullName: INSTITUTIONAL_META.planificador,
    nationalId: 'Por Registrar',
    phone: 'Por Registrar',
    email: 'Por Registrar',
    address: 'Sede Operativa Inversora La Experta B.G., C.A.',
    birthDate: '',
    bloodType: 'Por Confirmar',
    emergencyContactName: 'Por Registrar',
    emergencyContactPhone: 'Por Registrar',
    especialidad: CONSOLIDATED_HH_ROWS[0].especialidad,
    level: 'Nivel I · Dirección Técnica',
    orgRoleId: 'ORG-PLANIFICACION',
    cargoEspecifico: 'Planificadora Principal — Planificación y Gestión (EDT / Cronograma / Reportes)',
    certificationCode: 'CIV / Planificación Principal & Control de Gestión API 653',
    assignedTank: 'Multitanque (8 Activos)',
    turno: 'Diurno (07:00-15:00)',
    hireDate: INSTITUTIONAL_META.inicioCampana,
    aptitude: 'Apto SIAHO Vigente',
    accessPermissions: {
      planificacion: true,
      procura: false,
      siaho: false,
      reportes: true,
      direccion: false,
      operaciones: false,
      nivelAcceso: 'Edición Operativa',
    },
    notes: 'Planificadora principal responsable de EDT, cronograma Gantt, planificador diario, SAP PM e informes de gestión.',
    createdAt: '2026-11-10T07:05:00.000Z',
  },
];

export function loadPersonnelRoster(): PersonnelMember[] {
  try {
    const raw = window.localStorage.getItem(PERSONNEL_STORAGE_KEY);
    if (!raw) return DEFAULT_PERSONNEL_ROSTER;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const normalized: PersonnelMember[] = (parsed as PersonnelMember[]).map((m) => {
        const resolvedRoleId = inferOrgRoleIdFromMember(m);
        return {
          ...m,
          orgRoleId: resolvedRoleId,
          accessPermissions: resolveMemberAccessPermissions(resolvedRoleId, m.accessPermissions),
          assignedTank:
            (m.assignedTank as string) === 'Multitanque (3 Activos)' ||
            (m.assignedTank as string) === 'Multitanque (8 Activos)'
              ? 'Multitanque (8 Activos)'
              : normalizeTankId(m.assignedTank),
        };
      });
      const hasPlanner = normalized.some(
        (m) => m.id === 'PER-002' || m.fullName.toLowerCase().includes('yrania blanco')
      );
      if (!hasPlanner) {
        const plannerSeed = DEFAULT_PERSONNEL_ROSTER.find((m) => m.id === 'PER-002');
        if (plannerSeed) {
          return [...normalized, plannerSeed];
        }
      }
      return normalized;
    }
    return DEFAULT_PERSONNEL_ROSTER;
  } catch {
    return DEFAULT_PERSONNEL_ROSTER;
  }
}

export function savePersonnelRoster(list: PersonnelMember[]): void {
  try {
    window.localStorage.setItem(PERSONNEL_STORAGE_KEY, JSON.stringify(list));
    emitLocalStoreChanged('personnel');
  } catch {
    // Ignore storage quota errors
  }
}

/* ============================================================================
 * SPECIALTY HH PLANNED VS REAL CALCULATION (FOR RECHARTS COMPARATIVE ANALYSIS)
 * ============================================================================ */
export const REAL_HH_STORAGE_KEY = 'sgm_api653_real_hh_overrides_v1';

export type RealHhOverrideMap = Record<string, number | undefined>;

export function loadRealHhOverrides(): RealHhOverrideMap {
  try {
    const raw = window.localStorage.getItem(REAL_HH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as RealHhOverrideMap;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveRealHhOverrides(map: RealHhOverrideMap): void {
  try {
    window.localStorage.setItem(REAL_HH_STORAGE_KEY, JSON.stringify(map));
    emitLocalStoreChanged('real_hh_overrides');
  } catch {
    // Ignore storage quota errors
  }
}

export interface SpecialtyHhChartRow {
  especialidad: string;
  shortLabel: string;
  planificadas: number;
  reales: number;
  realesDerivadas: number;
  isManualOverride: boolean;
  variacion: number;
  eficienciaPct: number;
}

const SHORT_SPECIALTY_LABELS: Record<string, string> = {
  'Ingeniero Residente (Ing. Sánchez Danny)': 'Ing. Residente',
  'Supervisor SIAHO / Control Atmosférico': 'Sup. SIAHO',
  'Inspectores QA/QC (API 653 / Nivel II-III NDT)': 'QA/QC NDT',
  'Supervisores de Área (Mecánico / Limpieza / Pintura)': 'Sup. Área',
  'Soldadores Calificados (6G / Estructural ASME IX)': 'Soldadores 6G',
  'Fabricadores / Tuberos / Caldereros': 'Fab. / Tuberos',
  'Arenadores y Pintores Industriales': 'Aren. / Pintores',
  'Operadores de Limpieza y Técnicos Sistemas Críticos': 'Limp. / Sist. Crít.',
  'Ayudantes Técnicos y Logística de Campo': 'Ayudantes / Log.',
};

function computeOrderCompletionRatio(
  wo: WorkOrder,
  arch: ActivityArchetype | undefined,
  state: FieldStateMap[string]
): number {
  const status = getOrderStatus(state);
  if (status === 'Completada') return 1;
  if (status === 'Programada') return 0;
  if (!arch) return 0.25;
  const prog = getOrderProgress(arch, state);
  const stepRatio = prog.total > 0 ? prog.checked / prog.total : 0;
  const sigRatio = prog.signatures / 4;
  return Math.min(0.95, Math.max(0.1, stepRatio * 0.75 + sigRatio * 0.25));
}

function doesOrderMatchSpecialty(wo: WorkOrder, specialtyIdx: number): boolean {
  const code = wo.archetypeCode;
  switch (specialtyIdx) {
    case 0: // Ingeniero Residente -> transversal across all OTs
    case 1: // Supervisor SIAHO -> transversal across all OTs
    case 8: // Ayudantes Técnicos -> transversal across all OTs
      return true;
    case 2: // Inspectores QA/QC
      return (
        wo.phaseId === 'FASE_II' ||
        code === 'P21' ||
        code === 'P22' ||
        code === 'P24'
      );
    case 3: // Supervisores de Área
      return (
        wo.phaseId === 'FASE_I' ||
        wo.phaseId === 'FASE_III' ||
        wo.phaseId === 'FASE_IV' ||
        wo.phaseId === 'FASE_V' ||
        wo.phaseId === 'FASE_VI'
      );
    case 4: // Soldadores Calificados 6G
      return (
        wo.phaseId === 'FASE_III' ||
        code === 'P11' ||
        code === 'P12' ||
        code === 'P13' ||
        code === 'P14' ||
        code === 'P15'
      );
    case 5: // Fabricadores / Tuberos / Caldereros
      return (
        code === 'P01' ||
        wo.phaseId === 'FASE_III' ||
        code === 'P16' ||
        code === 'P17' ||
        code === 'P18'
      );
    case 6: // Arenadores y Pintores
      return wo.phaseId === 'FASE_V';
    case 7: // Operadores Limpieza y Sistemas Críticos
      return (
        wo.phaseId === 'FASE_I' ||
        wo.phaseId === 'FASE_IV' ||
        wo.phaseId === 'RUTINAS' ||
        code === 'P23'
      );
    default:
      return true;
  }
}

export type ChartTankScope = 'Campana8Tanques' | 'Base1Tanque' | TankId;

export function buildSpecialtyHhComparison(
  workOrders: WorkOrder[],
  archetypeByCode: Map<string, ActivityArchetype>,
  fieldStateMap: FieldStateMap,
  scope: ChartTankScope,
  realHhOverrides: RealHhOverrideMap,
  attendanceRecords: { especialidad: string; tank: TankId; workedHh: number; status: string }[] = []
): SpecialtyHhChartRow[] {
  const multiplier = scope === 'Campana8Tanques' ? INSTITUTIONAL_META.tanques.length : 1;
  const scopedOrders =
    scope === 'Campana8Tanques' || scope === 'Base1Tanque'
      ? workOrders
      : workOrders.filter((w) => w.tank === scope);

  const attendanceHhBySpec: Record<string, number> = {};
  attendanceRecords.forEach((rec) => {
    if (rec.status !== 'Completada' || rec.workedHh <= 0) return;
    if (scope !== 'Campana8Tanques' && scope !== 'Base1Tanque' && rec.tank !== scope) {
      return;
    }
    attendanceHhBySpec[rec.especialidad] =
      (attendanceHhBySpec[rec.especialidad] ?? 0) + rec.workedHh;
  });

  return CONSOLIDATED_HH_ROWS.map((row, idx) => {
    const planificadas = row.totalHh * multiplier;

    // Weighted execution ratio across orders involving this specialty
    const matchingOrders = scopedOrders.filter((w) => doesOrderMatchSpecialty(w, idx));
    let totalWeight = 0;
    let earnedWeight = 0;

    matchingOrders.forEach((wo) => {
      const arch = archetypeByCode.get(wo.archetypeCode);
      const state = fieldStateMap[wo.otCode];
      const ratio = computeOrderCompletionRatio(wo, arch, state);

      // For transversal roles (Residente/SIAHO/QAQC/Frente), include signature bonus if signed
      let effectiveRatio = ratio;
      if (idx === 0 && state?.signatures.residente) {
        effectiveRatio = Math.max(effectiveRatio, 0.85);
      } else if (idx === 1 && state?.signatures.siaho) {
        effectiveRatio = Math.max(effectiveRatio, 0.85);
      } else if (idx === 2 && state?.signatures.qaqc) {
        effectiveRatio = Math.max(effectiveRatio, 0.85);
      } else if (idx === 3 && state?.signatures.frente) {
        effectiveRatio = Math.max(effectiveRatio, 0.85);
      }

      const weight = Math.max(1, wo.hh);
      totalWeight += weight;
      earnedWeight += weight * effectiveRatio;
    });

    const overallRatio = totalWeight > 0 ? earnedWeight / totalWeight : 0;
    const qrHh = attendanceHhBySpec[row.especialidad] ?? 0;
    const realesDerivadas = Math.round((planificadas * overallRatio + qrHh) * 10) / 10;

    const overrideKey = `${scope}::${row.especialidad}`;
    const manualVal = realHhOverrides[overrideKey];
    const isManualOverride = typeof manualVal === 'number' && !Number.isNaN(manualVal);
    const reales = isManualOverride
      ? Math.max(0, Math.round(manualVal * 10) / 10)
      : realesDerivadas;
    const variacion = Math.round((reales - planificadas) * 10) / 10;
    const eficienciaPct =
      planificadas > 0 ? Math.round((reales / planificadas) * 100) : 0;

    return {
      especialidad: row.especialidad,
      shortLabel: SHORT_SPECIALTY_LABELS[row.especialidad] ?? row.especialidad,
      planificadas,
      reales,
      realesDerivadas,
      isManualOverride,
      variacion,
      eficienciaPct,
    };
  });
}
