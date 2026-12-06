import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import {
  FieldStateMap,
  evaluateOrderExpiry48h,
  getDailyPlannedOrders,
  getOrderStatus,
} from '../types/fieldState';
import { resolveMm001Binding } from '../data/mmMantApi001Catalog';

export type RouteOptimizationMode = 'balanceado' | 'criticidad' | 'proximidad';
export type RouteTaskScope = 'cola_diaria' | 'ventana_dia';
export type YardLocationId = 'BASE' | TankId;

export interface TankYardNodeMeta {
  id: YardLocationId;
  label: string;
  shortLabel: string;
  sector: string;
  x: number;
  y: number;
}

export const YARD_NODES: Record<YardLocationId, TankYardNodeMeta> = {
  BASE: {
    id: 'BASE',
    label: 'Taller Central / Permisos SIAHO',
    shortLabel: 'Base SIAHO',
    sector: 'Zona Administrativa Guatire',
    x: 78,
    y: 148,
  },
  'T-23-01': {
    id: 'T-23-01',
    label: 'Tanque T 23-01 (Diésel · Cónico)',
    shortLabel: 'T-23-01',
    sector: 'Cubeto Diésel Norte · 33.53 m',
    x: 200,
    y: 66,
  },
  'T-23-02': {
    id: 'T-23-02',
    label: 'Tanque T 23-02 (Diésel · Cónico)',
    shortLabel: 'T-23-02',
    sector: 'Cubeto Diésel Este · 39.62 m',
    x: 332,
    y: 66,
  },
  'T-23-03': {
    id: 'T-23-03',
    label: 'Tanque T 23-03 (Gasolina · Flotante)',
    shortLabel: 'T-23-03',
    sector: 'Cubeto Gasolina Noreste · 42.67 m',
    x: 472,
    y: 66,
  },
  'T-23-04': {
    id: 'T-23-04',
    label: 'Tanque T 23-04 (Gasolina · Flotante)',
    shortLabel: 'T-23-04',
    sector: 'Cubeto Gasolina Oeste · 36.58 m',
    x: 200,
    y: 148,
  },
  'T-23-05': {
    id: 'T-23-05',
    label: 'Tanque T 23-05 (Gasolina · Flotante)',
    shortLabel: 'T-23-05',
    sector: 'Cubeto Gasolina Central · 36.58 m',
    x: 332,
    y: 148,
  },
  'T-23-06': {
    id: 'T-23-06',
    label: 'Tanque T 23-06 (Gasolina · Flotante)',
    shortLabel: 'T-23-06',
    sector: 'Cubeto Gasolina Sureste · 36.58 m',
    x: 472,
    y: 148,
  },
  'T-23-07': {
    id: 'T-23-07',
    label: 'Tanque T 23-07 (Gasolina · Flotante)',
    shortLabel: 'T-23-07',
    sector: 'Cubeto Gasolina Sur · 27.43 m',
    x: 332,
    y: 226,
  },
  'T-23-08': {
    id: 'T-23-08',
    label: 'Tanque T 23-08 (Recuperación · Cónico)',
    shortLabel: 'T-23-08',
    sector: 'Área Recuperación Suroeste · 7.62 m',
    x: 200,
    y: 226,
  },
};

const ALL_YARD_LOCS: YardLocationId[] = ['BASE', ...INSTITUTIONAL_META.tanques];

/**
 * Matriz simétrica de distancias operativas reales en metros dentro del patio de tanques
 * de Planta Guatire (accesos peatonales, escaleras de diques/cubetos y traslado de equipos).
 */
export const YARD_DISTANCE_METERS: Record<YardLocationId, Record<YardLocationId, number>> = (() => {
  const matrix = {} as Record<YardLocationId, Record<YardLocationId, number>>;
  ALL_YARD_LOCS.forEach((from) => {
    matrix[from] = {} as Record<YardLocationId, number>;
    ALL_YARD_LOCS.forEach((to) => {
      if (from === to) {
        matrix[from][to] = 0;
      } else {
        const dx = YARD_NODES[to].x - YARD_NODES[from].x;
        const dy = YARD_NODES[to].y - YARD_NODES[from].y;
        matrix[from][to] = Math.max(35, Math.round((Math.hypot(dx, dy) * 0.55) / 5) * 5);
      }
    });
  });
  return matrix;
})();

export function getYardDistanceMeters(from: YardLocationId, to: YardLocationId): number {
  return YARD_DISTANCE_METERS[from][to];
}

export function estimateTransitMinutes(meters: number): number {
  if (meters <= 0) return 0;
  return Math.max(1, Math.ceil(meters / 24));
}

export interface TaskCriticalityEvaluation {
  score: number;
  level: 'Extrema' | 'Alta' | 'Media' | 'Normal';
  reasons: string[];
  unlockedSuccessorsCount: number;
  isOverdueOr48h: boolean;
}

export interface OptimizedRouteStep {
  stepNumber: number;
  wo: WorkOrder;
  arch: ActivityArchetype | undefined;
  criticality: TaskCriticalityEvaluation;
  fromLocation: YardLocationId;
  distanceFromPrevMeters: number;
  transitMinutesFromPrev: number;
  isTankSwitch: boolean;
  rationale: string;
}

export interface RouteMetricsSummary {
  totalTasks: number;
  totalHh: number;
  totalDistanceMeters: number;
  totalTransitMinutes: number;
  tankSwitches: number;
  criticalEarlySharePct: number;
  tankOrderSequence: TankId[];
}

export interface WorkRouteOptimizationResult {
  targetDate: string;
  mode: RouteOptimizationMode;
  scopeUsed: RouteTaskScope;
  dailyQueuePendingCount: number;
  windowPendingCount: number;
  steps: OptimizedRouteStep[];
  optimizedMetrics: RouteMetricsSummary;
  baselineMetrics: RouteMetricsSummary;
  distanceSavedMeters: number;
  distanceSavedPct: number;
  minutesSaved: number;
  switchesSaved: number;
  tankTaskBreakdown: Record<
    TankId,
    { count: number; hh: number; peakCriticality: number }
  >;
}

function parsePredecessorTokens(raw?: string): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '—' || trimmed === '-') return [];
  return trimmed
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== '—' && part !== '-');
}

function evaluateMetricsForSequence(
  orderedItems: Array<{ wo: WorkOrder; criticality: TaskCriticalityEvaluation }>
): RouteMetricsSummary {
  let prev: YardLocationId = 'BASE';
  let totalDistanceMeters = 0;
  let totalTransitMinutes = 0;
  let tankSwitches = 0;
  let totalHh = 0;
  const tankOrderSequence: TankId[] = [];

  orderedItems.forEach(({ wo }, index) => {
    totalHh += wo.hh;
    const dist = getYardDistanceMeters(prev, wo.tank);
    totalDistanceMeters += dist;
    totalTransitMinutes += estimateTransitMinutes(dist);
    if (index > 0 && prev !== wo.tank) {
      tankSwitches += 1;
    }
    if (tankOrderSequence[tankOrderSequence.length - 1] !== wo.tank) {
      tankOrderSequence.push(wo.tank);
    }
    prev = wo.tank;
  });

  // Measure what % of Extrema/Alta tasks appear in the first half of the sequence
  const highCriticalTotal = orderedItems.filter(
    (item) => item.criticality.level === 'Extrema' || item.criticality.level === 'Alta'
  ).length;
  const firstHalfCount = Math.ceil(orderedItems.length / 2);
  const highCriticalInFirstHalf = orderedItems
    .slice(0, firstHalfCount)
    .filter(
      (item) => item.criticality.level === 'Extrema' || item.criticality.level === 'Alta'
    ).length;

  const criticalEarlySharePct =
    highCriticalTotal > 0
      ? Math.round((highCriticalInFirstHalf / highCriticalTotal) * 100)
      : 100;

  return {
    totalTasks: orderedItems.length,
    totalHh,
    totalDistanceMeters,
    totalTransitMinutes,
    tankSwitches,
    criticalEarlySharePct,
    tankOrderSequence,
  };
}

export function getPendingCandidatesForScope(
  workOrders: WorkOrder[],
  fieldStateMap: FieldStateMap,
  targetDate: string,
  scope: RouteTaskScope,
  isProgramStarted: boolean = true
): {
  dailyPending: WorkOrder[];
  windowPending: WorkOrder[];
  selected: WorkOrder[];
} {
  const now = new Date();
  const dailyPending = getDailyPlannedOrders(workOrders, fieldStateMap, targetDate)
    .map((entry) => entry.wo)
    .filter((wo) => getOrderStatus(fieldStateMap[wo.otCode]) !== 'Completada');

  const windowPending = workOrders.filter((wo) => {
    const st = fieldStateMap[wo.otCode];
    if (getOrderStatus(st) === 'Completada') return false;
    const inWindow = wo.startDate <= targetDate && targetDate <= wo.endDate;
    const exp = evaluateOrderExpiry48h(wo, st, now, isProgramStarted);
    return inWindow || exp.isOverdue || exp.isExpiringUnder48h || Boolean(st?.needsReview);
  });

  return {
    dailyPending,
    windowPending,
    selected: scope === 'cola_diaria' ? dailyPending : windowPending,
  };
}

export function optimizeWorkRoute(params: {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  targetDate: string;
  mode: RouteOptimizationMode;
  scope: RouteTaskScope;
  isProgramStarted?: boolean;
}): WorkRouteOptimizationResult {
  const {
    workOrders,
    archetypes,
    fieldStateMap,
    targetDate,
    mode,
    scope,
    isProgramStarted = true,
  } = params;

  const now = new Date();
  const archByCode = new Map<string, ActivityArchetype>();
  archetypes.forEach((a) => archByCode.set(a.code, a));

  const { dailyPending, windowPending, selected } = getPendingCandidatesForScope(
    workOrders,
    fieldStateMap,
    targetDate,
    scope,
    isProgramStarted
  );

  // Build same-tank precedence graph among the selected pending orders
  const edtTokensByTank = new Map<string, Set<string>>();
  const pendingByOt = new Map<string, WorkOrder>();
  selected.forEach((wo) => {
    pendingByOt.set(wo.otCode, wo);
    const key = `${wo.tank}::${wo.edt}`;
    if (!edtTokensByTank.has(key)) edtTokensByTank.set(key, new Set());
    edtTokensByTank.get(key)!.add(wo.otCode);
  });

  const prerequisitesByOt = new Map<string, Set<string>>();
  const successorsCountByOt = new Map<string, number>();

  selected.forEach((wo) => {
    prerequisitesByOt.set(wo.otCode, new Set());
    successorsCountByOt.set(wo.otCode, 0);
  });

  selected.forEach((wo) => {
    const arch = archByCode.get(wo.archetypeCode);
    const predTokens = parsePredecessorTokens(arch?.predecessors);
    predTokens.forEach((token) => {
      const matchedPreds = edtTokensByTank.get(`${wo.tank}::${token}`);
      if (!matchedPreds) return;
      matchedPreds.forEach((predOt) => {
        if (predOt !== wo.otCode) {
          prerequisitesByOt.get(wo.otCode)!.add(predOt);
          successorsCountByOt.set(
            predOt,
            (successorsCountByOt.get(predOt) ?? 0) + 1
          );
        }
      });
    });
  });

  // Evaluate multi-factor criticality for each selected OT
  const evalByOt = new Map<string, TaskCriticalityEvaluation>();
  selected.forEach((wo) => {
    const st = fieldStateMap[wo.otCode];
    const status = getOrderStatus(st);
    const exp = evaluateOrderExpiry48h(wo, st, now, isProgramStarted);
    const unlockedSuccessorsCount = successorsCountByOt.get(wo.otCode) ?? 0;

    let score = 0;
    const reasons: string[] = [];

    if (exp.isOverdue) {
      score += 42;
      reasons.push('Vencida');
    } else if (exp.isExpiringUnder48h) {
      score += 36;
      reasons.push('Vence <48h');
    } else if (wo.endDate === targetDate) {
      score += 18;
      reasons.push('Cierra hoy');
    } else if (wo.startDate <= targetDate && targetDate <= wo.endDate) {
      score += 8;
      reasons.push('En ventana activa');
    }

    if (wo.priority === 'Crítica') {
      score += 25;
      reasons.push('Prioridad Crítica');
    } else if (wo.priority === 'Alta') {
      score += 15;
      reasons.push('Prioridad Alta');
    } else {
      score += 6;
    }

    if (st?.needsReview) {
      score += 14;
      reasons.push('En Revisión QA');
    }
    if (status === 'En Ejecución') {
      score += 10;
      reasons.push('En Ejecución');
    }

    if (unlockedSuccessorsCount > 0) {
      score += Math.min(12, unlockedSuccessorsCount * 4);
      reasons.push(`Predecesora (${unlockedSuccessorsCount})`);
    }

    const permitLower = wo.permitType.toLowerCase();
    if (permitLower.includes('confinado') || permitLower.includes('caliente')) {
      score += 5;
      reasons.push('Permiso SIAHO crítico');
    }

    const mm = resolveMm001Binding(wo.archetypeCode, {
      phaseId: wo.phaseId,
      modality: wo.modality,
      name: wo.name,
      mmSystemGroup: wo.mmSystemGroup,
      mmProgramCodes: wo.mmProgramCodes,
      mmFrequencyCode: wo.mmFrequencyCode,
    });
    if (
      mm.mmProgramCodes.includes('SCI-01') ||
      mm.mmProgramCodes.includes('INS-01') ||
      mm.mmProgramCodes.includes('MPD-01') ||
      mm.mmProgramCodes.includes('MPD-02')
    ) {
      score += 6;
      reasons.push(`MM-001 (${mm.mmProgramCodes[0]})`);
    }

    const clamped = Math.min(100, Math.max(0, score));
    const level: TaskCriticalityEvaluation['level'] =
      clamped >= 62
        ? 'Extrema'
        : clamped >= 40
          ? 'Alta'
          : clamped >= 22
            ? 'Media'
            : 'Normal';

    evalByOt.set(wo.otCode, {
      score: clamped,
      level,
      reasons,
      unlockedSuccessorsCount,
      isOverdueOr48h: exp.isOverdue || exp.isExpiringUnder48h,
    });
  });

  // Baseline order = input order (for cola_diaria it's existing queue order; for ventana_dia it's chronological/OT order)
  const baselineItems = selected.map((wo) => ({
    wo,
    criticality: evalByOt.get(wo.otCode)!,
  }));
  const baselineMetrics = evaluateMetricsForSequence(baselineItems);

  // Tank anchor urgency (helps select optimal starting tank and reward finishing critical clusters)
  const tankAnchorScore = {} as Record<TankId, number>;
  const tankTaskBreakdown = {} as WorkRouteOptimizationResult['tankTaskBreakdown'];
  INSTITUTIONAL_META.tanques.forEach((tankId) => {
    tankAnchorScore[tankId] = 0;
    tankTaskBreakdown[tankId] = { count: 0, hh: 0, peakCriticality: 0 };
  });

  selected.forEach((wo) => {
    const crit = evalByOt.get(wo.otCode)!;
    tankTaskBreakdown[wo.tank].count += 1;
    tankTaskBreakdown[wo.tank].hh += wo.hh;
    tankTaskBreakdown[wo.tank].peakCriticality = Math.max(
      tankTaskBreakdown[wo.tank].peakCriticality,
      crit.score
    );
    tankAnchorScore[wo.tank] += crit.score * (crit.isOverdueOr48h ? 1.25 : 1);
  });

  // Greedy Precedence-Constrained Nearest-Neighbor + Criticality Insertion
  const remaining = new Set(selected.map((wo) => wo.otCode));
  const steps: OptimizedRouteStep[] = [];
  let currentLoc: YardLocationId = 'BASE';

  while (remaining.size > 0) {
    const remainingOts = Array.from(remaining);
    let eligible = remainingOts.filter((otCode) => {
      const preds = prerequisitesByOt.get(otCode);
      if (!preds || preds.size === 0) return true;
      for (const predOt of preds) {
        if (remaining.has(predOt)) return false;
      }
      return true;
    });

    // Cycle safety fallback
    if (eligible.length === 0) {
      eligible = remainingOts;
    }

    let bestOt = eligible[0];
    let bestUtility = -Infinity;

    for (const otCode of eligible) {
      const wo = pendingByOt.get(otCode)!;
      const crit = evalByOt.get(otCode)!;
      const dist = getYardDistanceMeters(currentLoc, wo.tank);
      const isSameTank = currentLoc === wo.tank;
      const isAdjacentTank = currentLoc !== 'BASE' && !isSameTank && dist <= 50;

      let utility = 0;

      if (mode === 'proximidad') {
        const proximityReward = isSameTank
          ? 240
          : isAdjacentTank
            ? 140
            : Math.max(0, 90 - dist * 0.4);
        utility = proximityReward + crit.score * 0.55;
      } else if (mode === 'criticidad') {
        const proximityTieBreak = isSameTank
          ? 14
          : isAdjacentTank
            ? 7
            : Math.max(0, 4 - dist * 0.02);
        utility = crit.score * 1.65 + proximityTieBreak;
      } else {
        // 'balanceado': equilibrar proximidad de cubetos y criticidad operativa
        let proximityReward = 0;
        if (currentLoc === 'BASE') {
          // Primer salto: preferir el frente con mayor urgencia agregada descontando distancia inicial
          proximityReward =
            Math.max(0, 14 - dist * 0.06) +
            Math.min(18, tankAnchorScore[wo.tank] * 0.08);
        } else if (isSameTank) {
          proximityReward = 44;
        } else if (isAdjacentTank) {
          proximityReward = 24;
        } else {
          proximityReward = Math.max(0, 10 - dist * 0.045);
        }

        // Bonus extra por cerrar frente si quedan pocas tareas en el tanque actual
        const sameTankRemaining = remainingOts.filter(
          (id) => pendingByOt.get(id)?.tank === wo.tank
        ).length;
        const clusterFinishBonus = isSameTank && sameTankRemaining <= 3 ? 6 : 0;

        utility = crit.score + proximityReward + clusterFinishBonus;
      }

      if (utility > bestUtility) {
        bestUtility = utility;
        bestOt = otCode;
      } else if (utility === bestUtility) {
        const currentBestWo = pendingByOt.get(bestOt)!;
        const cmp =
          wo.endDay - currentBestWo.endDay ||
          wo.edt.localeCompare(currentBestWo.edt) ||
          wo.otCode.localeCompare(currentBestWo.otCode);
        if (cmp < 0) bestOt = otCode;
      }
    }

    const chosenWo = pendingByOt.get(bestOt)!;
    const chosenArch = archByCode.get(chosenWo.archetypeCode);
    const chosenCrit = evalByOt.get(bestOt)!;
    const dist = getYardDistanceMeters(currentLoc, chosenWo.tank);
    const transitMins = estimateTransitMinutes(dist);
    const isSwitch = currentLoc !== 'BASE' && currentLoc !== chosenWo.tank;

    const topReasons = chosenCrit.reasons.slice(0, 2).join(' · ');
    let locationExplain = '';
    if (currentLoc === 'BASE') {
      locationExplain = `Inicio en ${chosenWo.tank} (${dist} m desde Base SIAHO)`;
    } else if (currentLoc === chosenWo.tank) {
      locationExplain = `Mismo frente ${chosenWo.tank} (0 m de traslado)`;
    } else if (dist <= 50) {
      locationExplain = `Cubeto adyacente ${currentLoc} → ${chosenWo.tank} (${dist} m)`;
    } else {
      locationExplain = `Traslado ${currentLoc} → ${chosenWo.tank} (${dist} m)`;
    }

    const rationale = topReasons
      ? `${locationExplain} · ${topReasons}`
      : locationExplain;

    steps.push({
      stepNumber: steps.length + 1,
      wo: chosenWo,
      arch: chosenArch,
      criticality: chosenCrit,
      fromLocation: currentLoc,
      distanceFromPrevMeters: dist,
      transitMinutesFromPrev: transitMins,
      isTankSwitch: isSwitch,
      rationale,
    });

    remaining.delete(bestOt);
    currentLoc = chosenWo.tank;
  }

  const optimizedMetrics = evaluateMetricsForSequence(
    steps.map((s) => ({ wo: s.wo, criticality: s.criticality }))
  );

  const distanceSavedMeters = Math.max(
    0,
    baselineMetrics.totalDistanceMeters - optimizedMetrics.totalDistanceMeters
  );
  const distanceSavedPct =
    baselineMetrics.totalDistanceMeters > 0
      ? Math.round((distanceSavedMeters / baselineMetrics.totalDistanceMeters) * 100)
      : 0;

  return {
    targetDate,
    mode,
    scopeUsed: scope,
    dailyQueuePendingCount: dailyPending.length,
    windowPendingCount: windowPending.length,
    steps,
    optimizedMetrics,
    baselineMetrics,
    distanceSavedMeters,
    distanceSavedPct,
    minutesSaved: Math.max(
      0,
      baselineMetrics.totalTransitMinutes - optimizedMetrics.totalTransitMinutes
    ),
    switchesSaved: Math.max(
      0,
      baselineMetrics.tankSwitches - optimizedMetrics.tankSwitches
    ),
    tankTaskBreakdown,
  };
}
