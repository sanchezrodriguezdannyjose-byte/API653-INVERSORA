export type FiberLaneDirection = 'south_to_north' | 'north_to_south';
export type FiberDiagramTheme = 'estudio' | 'plano';

export const FIBER_REMOVAL_STORAGE_KEY = 'sgm_api653_fiber_removal_t2301_v3';
const LEGACY_FIBER_REMOVAL_STORAGE_KEY_V2 = 'sgm_api653_fiber_removal_t2301_v2';
const LEGACY_FIBER_REMOVAL_STORAGE_KEY_V1 = 'sgm_api653_fiber_removal_t2301_v1';

export const T2301_DEFAULT_DIAMETER_M = 33.528;
export const T2301_DEFAULT_CENTER_BAND_M = 7.0;
export const T2301_REFERENCE_CENTER_BAND_M = 14.0;
export const T2301_DEFAULT_LANE_COUNT = 5;
export const T2301_DEFAULT_BIG_BAGS = 9;
export const T2301_DEFAULT_LANE_PCTS: readonly number[] = [0, 95, 95, 60, 0];

export interface FiberRemovalState {
  tankCode: string;
  diameterM: number;
  centerBandWidthM: number;
  laneCount: number;
  lanePcts: number[];
  leftWingPct: number;
  rightWingPct: number;
  direction: FiberLaneDirection;
  bigBagsFilled: number;
  reportDate: string;
  showColumns: boolean;
  showMidlineCallout: boolean;
  visualTheme: FiberDiagramTheme;
}

export interface FiberLaneMetric {
  index: number; // 1-based (1..5)
  x1M: number;
  x2M: number;
  xMidM: number;
  widthM: number;
  chordMidM: number;
  chordMinM: number;
  chordMaxM: number;
  fullAreaM2: number;
  pct: number; // 0..100
  doneAreaM2: number;
  pendingAreaM2: number;
  shareOfTankPct: number;
  doneShareOfTankPct: number;
  /** Cut line y-coordinate in meters (y > 0 North, y < 0 South, y = 0 horizontal midline). */
  yCutM: number;
  /** Signed distance from horizontal midline in the direction of travel (+ means past center). */
  pastMidlineM: number;
  /** Approximate vertical advance measured along lane centerline from starting arc. */
  reachFromStartMidM: number;
  /** Starting arc y-coordinate at lane centerline. */
  startMidYM: number;
}

export interface FiberRemovalMetrics {
  diameterM: number;
  radiusM: number;
  centerBandWidthM: number;
  halfBandM: number;
  laneCount: number;
  laneWidthM: number;
  totalAreaM2: number;
  leftWingFullM2: number;
  leftWingDoneM2: number;
  leftWingPct: number;
  leftWingSharePct: number;
  leftWingYCutM: number;
  rightWingFullM2: number;
  rightWingDoneM2: number;
  rightWingPct: number;
  rightWingSharePct: number;
  rightWingYCutM: number;
  wingsFullM2: number;
  wingsDoneM2: number;
  wingsDoneSharePct: number;
  centerFullM2: number;
  centerDoneM2: number;
  centerPendingM2: number;
  centerProgressPct: number;
  centerDoneSharePct: number;
  totalDoneM2: number;
  totalPendingM2: number;
  totalProgressPct: number;
  totalPendingPct: number;
  lanes: FiberLaneMetric[];
  activeLanes: FiberLaneMetric[];
  activeLanesFullM2: number;
  activeLanesDoneM2: number;
  activeLanesCombinedPct: number;
  activeLanesWidthM: number;
  activeLanesLabel: string;
  /** Reference horizontal cut for the primary active cluster (average of active lanes). */
  primaryFrontYM: number | null;
  primaryPastMidlineM: number | null;
  primaryReachFromStartM: number | null;
  bigBagsFilled: number;
  m2PerBigBag: number | null;
  estimatedRemainingBigBags: number | null;
  estimatedTotalBigBags: number | null;
  /** Exact 22-column API 650 (1 + 7 + 14) coordinates in meters for optional overlay. */
  columnsM: Array<{ x: number; y: number; ring: 0 | 1 | 2 }>;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Exact antiderivative of sqrt(R^2 - x^2) dx.
 */
function circleUpperIntegral(x: number, r: number): number {
  const c = clamp(x, -r, r);
  const root = Math.sqrt(Math.max(0, r * r - c * c));
  return 0.5 * (c * root + r * r * Math.asin(c / r));
}

/**
 * Exact area of full vertical strip [x1, x2] inside circle centered at origin of radius r.
 */
export function exactVerticalStripArea(x1: number, x2: number, r: number): number {
  const a = clamp(Math.min(x1, x2), -r, r);
  const b = clamp(Math.max(x1, x2), -r, r);
  if (b <= a) return 0;
  return 2 * (circleUpperIntegral(b, r) - circleUpperIntegral(a, r));
}

/**
 * Exact closed-form area of circle inside vertical strip [x1, x2] with y <= yCut.
 * Splits [x1, x2] at intersections x = ±sqrt(r^2 - yCut^2) so each sub-interval
 * has a smooth, branch-free integrand.
 */
export function exactStripAreaBelowY(x1: number, x2: number, yCut: number, r: number): number {
  const a = clamp(Math.min(x1, x2), -r, r);
  const b = clamp(Math.max(x1, x2), -r, r);
  if (b <= a) return 0;
  if (yCut <= -r) return 0;
  if (yCut >= r) return exactVerticalStripArea(a, b, r);

  const xInt = Math.sqrt(Math.max(0, r * r - yCut * yCut));
  const cuts = [a];
  if (-xInt > a && -xInt < b) cuts.push(-xInt);
  if (xInt > a && xInt < b && Math.abs(xInt) > 1e-12) cuts.push(xInt);
  cuts.push(b);

  let total = 0;
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const u = cuts[i];
    const v = cuts[i + 1];
    if (v - u <= 1e-12) continue;
    const mid = 0.5 * (u + v);
    const hMid = Math.sqrt(Math.max(0, r * r - mid * mid));
    const upperInt = circleUpperIntegral(v, r) - circleUpperIntegral(u, r);
    if (yCut >= hMid) {
      total += 2 * upperInt;
    } else if (yCut <= -hMid) {
      // completely empty
    } else {
      total += yCut * (v - u) + upperInt;
    }
  }
  return Math.max(0, total);
}

/**
 * Exact area of circle inside vertical strip [x1, x2] progressed along direction to yCut.
 */
export function exactStripAreaProgressed(
  x1: number,
  x2: number,
  yCut: number,
  r: number,
  direction: FiberLaneDirection
): number {
  const full = exactVerticalStripArea(x1, x2, r);
  if (full <= 0) return 0;
  if (direction === 'south_to_north') {
    return exactStripAreaBelowY(x1, x2, yCut, r);
  }
  return Math.max(0, full - exactStripAreaBelowY(x1, x2, yCut, r));
}

/**
 * Solves exact horizontal cut coordinate yCut (in meters) such that the progressed
 * area of vertical strip [x1, x2] equals frac * fullArea (sub-micrometer accuracy).
 */
export function findYCutForFraction(
  x1: number,
  x2: number,
  frac: number,
  r: number,
  direction: FiberLaneDirection
): number {
  const f = clamp(frac, 0, 1);
  const full = exactVerticalStripArea(x1, x2, r);
  const xClosest = x1 <= 0 && x2 >= 0 ? 0 : Math.min(Math.abs(x1), Math.abs(x2));
  const yMax = Math.sqrt(Math.max(0, r * r - xClosest * xClosest));

  if (f <= 0 || full <= 0) return direction === 'south_to_north' ? -yMax : yMax;
  if (f >= 1) return direction === 'south_to_north' ? yMax : -yMax;

  const target = f * full;
  let lo = -yMax;
  let hi = yMax;

  for (let it = 0; it < 64; it += 1) {
    const mid = 0.5 * (lo + hi);
    const area = exactStripAreaProgressed(x1, x2, mid, r, direction);
    if (direction === 'south_to_north') {
      if (area < target) lo = mid;
      else hi = mid;
    } else if (area < target) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return 0.5 * (lo + hi);
}

function buildT2301Columns(radiusM: number): Array<{ x: number; y: number; ring: 0 | 1 | 2 }> {
  const cols: Array<{ x: number; y: number; ring: 0 | 1 | 2 }> = [{ x: 0, y: 0, ring: 0 }];
  // API 650 supported cone 1 + 7 + 14 reference rings
  const rInner = radiusM * 0.42;
  const rOuter = radiusM * 0.78;
  for (let i = 0; i < 7; i += 1) {
    const angle = (Math.PI / 2) + (i * 2 * Math.PI) / 7;
    cols.push({ x: rInner * Math.cos(angle), y: rInner * Math.sin(angle), ring: 1 });
  }
  for (let i = 0; i < 14; i += 1) {
    const angle = (Math.PI / 2) + ((i + 0.5) * 2 * Math.PI) / 14;
    cols.push({ x: rOuter * Math.cos(angle), y: rOuter * Math.sin(angle), ring: 2 });
  }
  return cols;
}

function formatLaneIndexList(indices: number[]): string {
  if (indices.length === 0) return 'Sin avance central';
  if (indices.length === 1) return `Franja ${indices[0]}`;
  if (indices.length === 2) return `Franjas ${indices[0]} y ${indices[1]}`;
  const head = indices.slice(0, -1).join(', ');
  return `Franjas ${head} y ${indices[indices.length - 1]}`;
}

export function formatFiberEsNumber(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatBandWidthEs(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) return formatFiberEsNumber(rounded, 0);
  const tenths = Math.round(rounded * 10) / 10;
  return Math.abs(rounded - tenths) < 1e-6
    ? formatFiberEsNumber(rounded, 1)
    : formatFiberEsNumber(rounded, 2);
}

export function formatYmdToEsDate(ymd: string): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '17/12/2026';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

export function createDefaultFiberRemovalState(todayYmd?: string): FiberRemovalState {
  const safeDate =
    todayYmd && /^\d{4}-\d{2}-\d{2}$/.test(todayYmd) ? todayYmd : '2026-12-17';
  return {
    tankCode: 'T23-01',
    diameterM: T2301_DEFAULT_DIAMETER_M,
    centerBandWidthM: T2301_DEFAULT_CENTER_BAND_M,
    laneCount: T2301_DEFAULT_LANE_COUNT,
    lanePcts: [...T2301_DEFAULT_LANE_PCTS],
    leftWingPct: 100,
    rightWingPct: 100,
    direction: 'south_to_north',
    bigBagsFilled: T2301_DEFAULT_BIG_BAGS,
    reportDate: safeDate,
    showColumns: false,
    showMidlineCallout: true,
    visualTheme: 'estudio',
  };
}

export function loadFiberRemovalState(todayYmd?: string): FiberRemovalState {
  const fallback = createDefaultFiberRemovalState(todayYmd);
  if (typeof window === 'undefined') return fallback;
  try {
    const rawV3 = window.localStorage.getItem(FIBER_REMOVAL_STORAGE_KEY);
    if (!rawV3) {
      const rawV2 = window.localStorage.getItem(LEGACY_FIBER_REMOVAL_STORAGE_KEY_V2);
      if (rawV2) {
        const legacyV2 = JSON.parse(rawV2) as Partial<FiberRemovalState>;
        const legacyLanes = Array.from({ length: 5 }, (_, idx) => {
          const candidate = Array.isArray(legacyV2.lanePcts) ? Number(legacyV2.lanePcts[idx]) : NaN;
          return Number.isFinite(candidate)
            ? clamp(Math.round(candidate * 10) / 10, 0, 100)
            : fallback.lanePcts[idx];
        });
        // Migrate lines 2 & 3 (indices 1 & 2) to 95% on v2 -> v3 upgrade while preserving user preferences
        const migratedLanes = [...legacyLanes];
        migratedLanes[1] = Math.max(95, migratedLanes[1]);
        migratedLanes[2] = Math.max(95, migratedLanes[2]);
        const legacyDate =
          typeof legacyV2.reportDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(legacyV2.reportDate)
            ? legacyV2.reportDate
            : fallback.reportDate;
        const diameterM = clamp(Number(legacyV2.diameterM ?? fallback.diameterM), 5, 80);
        const centerBandWidthM = clamp(
          Number(legacyV2.centerBandWidthM ?? fallback.centerBandWidthM),
          2,
          diameterM - 1
        );
        return {
          ...fallback,
          tankCode:
            typeof legacyV2.tankCode === 'string' && legacyV2.tankCode.trim()
              ? legacyV2.tankCode.trim()
              : fallback.tankCode,
          diameterM,
          centerBandWidthM,
          lanePcts: migratedLanes,
          leftWingPct: clamp(Number(legacyV2.leftWingPct ?? fallback.leftWingPct), 0, 100),
          rightWingPct: clamp(Number(legacyV2.rightWingPct ?? fallback.rightWingPct), 0, 100),
          direction: legacyV2.direction === 'north_to_south' ? 'north_to_south' : 'south_to_north',
          bigBagsFilled: Math.max(
            0,
            Math.round(Number(legacyV2.bigBagsFilled ?? fallback.bigBagsFilled) * 4) / 4
          ),
          reportDate: legacyDate <= '2026-12-16' ? '2026-12-17' : legacyDate,
          showColumns: Boolean(legacyV2.showColumns),
          showMidlineCallout: legacyV2.showMidlineCallout !== false,
          visualTheme: legacyV2.visualTheme === 'plano' ? 'plano' : 'estudio',
        };
      }
      const rawV1 = window.localStorage.getItem(LEGACY_FIBER_REMOVAL_STORAGE_KEY_V1);
      if (!rawV1) return fallback;
      const legacy = JSON.parse(rawV1) as Partial<FiberRemovalState>;
      return {
        ...fallback,
        direction: legacy.direction === 'north_to_south' ? 'north_to_south' : fallback.direction,
        bigBagsFilled: Math.max(
          0,
          Math.round(Number(legacy.bigBagsFilled ?? fallback.bigBagsFilled) * 4) / 4
        ),
        reportDate: fallback.reportDate,
        showColumns: Boolean(legacy.showColumns),
        showMidlineCallout: legacy.showMidlineCallout !== false,
        visualTheme: legacy.visualTheme === 'plano' ? 'plano' : 'estudio',
      };
    }
    const parsed = JSON.parse(rawV3) as Partial<FiberRemovalState>;
    const laneCount = 5;
    const lanePcts = Array.from({ length: laneCount }, (_, idx) => {
      const candidate = Array.isArray(parsed.lanePcts) ? Number(parsed.lanePcts[idx]) : NaN;
      return Number.isFinite(candidate)
        ? clamp(Math.round(candidate * 10) / 10, 0, 100)
        : fallback.lanePcts[idx];
    });
    const diameterM = clamp(Number(parsed.diameterM ?? fallback.diameterM), 5, 80);
    const centerBandWidthM = clamp(
      Number(parsed.centerBandWidthM ?? fallback.centerBandWidthM),
      2,
      diameterM - 1
    );
    return {
      tankCode: typeof parsed.tankCode === 'string' && parsed.tankCode.trim() ? parsed.tankCode.trim() : fallback.tankCode,
      diameterM,
      centerBandWidthM,
      laneCount,
      lanePcts,
      leftWingPct: clamp(Number(parsed.leftWingPct ?? fallback.leftWingPct), 0, 100),
      rightWingPct: clamp(Number(parsed.rightWingPct ?? fallback.rightWingPct), 0, 100),
      direction: parsed.direction === 'north_to_south' ? 'north_to_south' : 'south_to_north',
      bigBagsFilled: Math.max(0, Math.round(Number(parsed.bigBagsFilled ?? fallback.bigBagsFilled) * 4) / 4),
      reportDate:
        typeof parsed.reportDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.reportDate)
          ? parsed.reportDate
          : fallback.reportDate,
      showColumns: Boolean(parsed.showColumns),
      showMidlineCallout: parsed.showMidlineCallout !== false,
      visualTheme: parsed.visualTheme === 'plano' ? 'plano' : 'estudio',
    };
  } catch {
    return fallback;
  }
}

export function saveFiberRemovalState(state: FiberRemovalState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FIBER_REMOVAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function computeFiberRemovalMetrics(state: FiberRemovalState): FiberRemovalMetrics {
  const diameterM = clamp(state.diameterM, 5, 80);
  const radiusM = diameterM / 2;
  const centerBandWidthM = clamp(state.centerBandWidthM, 1, Math.max(1, diameterM - 0.5));
  const halfBandM = centerBandWidthM / 2;
  const laneCount = 5;
  const laneWidthM = centerBandWidthM / laneCount;
  const totalAreaM2 = Math.PI * radiusM * radiusM;

  const leftWingFullM2 = exactVerticalStripArea(-radiusM, -halfBandM, radiusM);
  const rightWingFullM2 = exactVerticalStripArea(halfBandM, radiusM, radiusM);
  const leftWingPct = clamp(state.leftWingPct, 0, 100);
  const rightWingPct = clamp(state.rightWingPct, 0, 100);
  const leftWingDoneM2 = leftWingFullM2 * (leftWingPct / 100);
  const rightWingDoneM2 = rightWingFullM2 * (rightWingPct / 100);
  const leftWingYCutM = findYCutForFraction(-radiusM, -halfBandM, leftWingPct / 100, radiusM, state.direction);
  const rightWingYCutM = findYCutForFraction(halfBandM, radiusM, rightWingPct / 100, radiusM, state.direction);

  const wingsFullM2 = leftWingFullM2 + rightWingFullM2;
  const wingsDoneM2 = leftWingDoneM2 + rightWingDoneM2;

  const lanes: FiberLaneMetric[] = [];
  for (let i = 0; i < laneCount; i += 1) {
    const x1M = -halfBandM + i * laneWidthM;
    const x2M = x1M + laneWidthM;
    const xMidM = 0.5 * (x1M + x2M);
    const h1 = Math.sqrt(Math.max(0, radiusM * radiusM - x1M * x1M));
    const h2 = Math.sqrt(Math.max(0, radiusM * radiusM - x2M * x2M));
    const hMid = Math.sqrt(Math.max(0, radiusM * radiusM - xMidM * xMidM));
    const hMax = x1M <= 0 && x2M >= 0 ? radiusM : Math.max(h1, h2);
    const hMin = Math.min(h1, h2);

    const fullAreaM2 = exactVerticalStripArea(x1M, x2M, radiusM);
    const pct = clamp(Number(state.lanePcts[i] ?? 0), 0, 100);
    const doneAreaM2 = fullAreaM2 * (pct / 100);
    const pendingAreaM2 = Math.max(0, fullAreaM2 - doneAreaM2);
    const yCutM = findYCutForFraction(x1M, x2M, pct / 100, radiusM, state.direction);
    const pastMidlineM = state.direction === 'south_to_north' ? yCutM : -yCutM;
    const startMidYM = state.direction === 'south_to_north' ? -hMid : hMid;
    const reachFromStartMidM =
      pct <= 0
        ? 0
        : pct >= 100
          ? 2 * hMid
          : Math.max(0, state.direction === 'south_to_north' ? yCutM - -hMid : hMid - yCutM);

    lanes.push({
      index: i + 1,
      x1M,
      x2M,
      xMidM,
      widthM: laneWidthM,
      chordMidM: 2 * hMid,
      chordMinM: 2 * hMin,
      chordMaxM: 2 * hMax,
      fullAreaM2,
      pct,
      doneAreaM2,
      pendingAreaM2,
      shareOfTankPct: totalAreaM2 > 0 ? (fullAreaM2 / totalAreaM2) * 100 : 0,
      doneShareOfTankPct: totalAreaM2 > 0 ? (doneAreaM2 / totalAreaM2) * 100 : 0,
      yCutM,
      pastMidlineM,
      reachFromStartMidM,
      startMidYM,
    });
  }

  const centerFullM2 = lanes.reduce((acc, l) => acc + l.fullAreaM2, 0);
  const centerDoneM2 = lanes.reduce((acc, l) => acc + l.doneAreaM2, 0);
  const centerPendingM2 = Math.max(0, centerFullM2 - centerDoneM2);
  const centerProgressPct = centerFullM2 > 0 ? (centerDoneM2 / centerFullM2) * 100 : 0;

  const totalDoneM2 = wingsDoneM2 + centerDoneM2;
  const totalPendingM2 = Math.max(0, totalAreaM2 - totalDoneM2);
  const totalProgressPct = totalAreaM2 > 0 ? (totalDoneM2 / totalAreaM2) * 100 : 0;
  const totalPendingPct = Math.max(0, 100 - totalProgressPct);

  const activeLanes = lanes.filter((l) => l.pct > 0);
  const activeLanesFullM2 = activeLanes.reduce((acc, l) => acc + l.fullAreaM2, 0);
  const activeLanesDoneM2 = activeLanes.reduce((acc, l) => acc + l.doneAreaM2, 0);
  const activeLanesCombinedPct =
    activeLanesFullM2 > 0 ? (activeLanesDoneM2 / activeLanesFullM2) * 100 : 0;
  const activeLanesWidthM = activeLanes.length * laneWidthM;
  const activeLanesLabel = formatLaneIndexList(activeLanes.map((l) => l.index));

  const primaryFrontYM =
    activeLanes.length > 0
      ? activeLanes.reduce((acc, l) => acc + l.yCutM, 0) / activeLanes.length
      : null;
  const primaryPastMidlineM =
    primaryFrontYM !== null
      ? state.direction === 'south_to_north'
        ? primaryFrontYM
        : -primaryFrontYM
      : null;
  const primaryReachFromStartM =
    activeLanes.length > 0
      ? activeLanes.reduce((acc, l) => acc + l.reachFromStartMidM, 0) / activeLanes.length
      : null;

  const bigBagsFilled = Math.max(0, state.bigBagsFilled);
  const m2PerBigBag = bigBagsFilled > 0 && totalDoneM2 > 0 ? totalDoneM2 / bigBagsFilled : null;
  const estimatedRemainingBigBags =
    m2PerBigBag && m2PerBigBag > 0 ? totalPendingM2 / m2PerBigBag : null;
  const estimatedTotalBigBags =
    estimatedRemainingBigBags !== null ? bigBagsFilled + estimatedRemainingBigBags : null;

  return {
    diameterM,
    radiusM,
    centerBandWidthM,
    halfBandM,
    laneCount,
    laneWidthM,
    totalAreaM2,
    leftWingFullM2,
    leftWingDoneM2,
    leftWingPct,
    leftWingSharePct: totalAreaM2 > 0 ? (leftWingDoneM2 / totalAreaM2) * 100 : 0,
    leftWingYCutM,
    rightWingFullM2,
    rightWingDoneM2,
    rightWingPct,
    rightWingSharePct: totalAreaM2 > 0 ? (rightWingDoneM2 / totalAreaM2) * 100 : 0,
    rightWingYCutM,
    wingsFullM2,
    wingsDoneM2,
    wingsDoneSharePct: totalAreaM2 > 0 ? (wingsDoneM2 / totalAreaM2) * 100 : 0,
    centerFullM2,
    centerDoneM2,
    centerPendingM2,
    centerProgressPct,
    centerDoneSharePct: totalAreaM2 > 0 ? (centerDoneM2 / totalAreaM2) * 100 : 0,
    totalDoneM2,
    totalPendingM2,
    totalProgressPct,
    totalPendingPct,
    lanes,
    activeLanes,
    activeLanesFullM2,
    activeLanesDoneM2,
    activeLanesCombinedPct,
    activeLanesWidthM,
    activeLanesLabel,
    primaryFrontYM,
    primaryPastMidlineM,
    primaryReachFromStartM,
    bigBagsFilled,
    m2PerBigBag,
    estimatedRemainingBigBags,
    estimatedTotalBigBags,
    columnsM: buildT2301Columns(radiusM),
  };
}

export function buildFiberRemovalTextSummary(
  state: FiberRemovalState,
  metrics: FiberRemovalMetrics
): string {
  const dateEs = formatYmdToEsDate(state.reportDate);
  const bagCountLabel = Number.isInteger(metrics.bigBagsFilled)
    ? String(metrics.bigBagsFilled)
    : formatFiberEsNumber(metrics.bigBagsFilled, 2);

  const activeSummary =
    metrics.activeLanes.length > 0
      ? `• Activo (${metrics.activeLanesLabel}): ~${formatFiberEsNumber(metrics.activeLanesCombinedPct, 0)}% (${formatFiberEsNumber(metrics.activeLanesDoneM2, 2)} m²)`
      : '• Zona central: sin avance registrado';

  return [
    `AVANCE DE REMOCIÓN DE FIBRA — TANQUE ${state.tankCode}`,
    `Corte: ${dateEs} · Ø ${formatFiberEsNumber(metrics.diameterM, 3)} m`,
    `• Avance total aprox.: ~${formatFiberEsNumber(metrics.totalProgressPct, 1)}% (${formatFiberEsNumber(metrics.totalDoneM2, 2)} / ${formatFiberEsNumber(metrics.totalAreaM2, 2)} m²)`,
    activeSummary,
    `• Pendiente: ${formatFiberEsNumber(metrics.totalPendingM2, 2)} m² (${formatFiberEsNumber(metrics.totalPendingPct, 1)}%)`,
    `• Acopio: ${bagCountLabel} ${metrics.bigBagsFilled === 1 ? 'Big-Bag lleno' : 'Big-Bags llenos'}`,
  ].join('\n');
}
