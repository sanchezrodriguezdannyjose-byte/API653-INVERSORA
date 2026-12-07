export type GeneralInventoryCondition = 'Nuevo' | 'Operativo' | 'En Revisión';

export interface GeneralInventoryItem {
  id: string;
  code: string;
  description: string;
  category: string;
  unit: string;
  currentStock: number;
  minStock: number;
  location: string;
  condition: GeneralInventoryCondition;
  lastCountDateYmd: string;
  notes: string;
  updatedAtIso: string;
}

export interface InventoryCoverageMatch {
  matchedSource: 'general' | 'consumible' | null;
  matchedItemId: string | null;
  matchedItemCode: string | null;
  matchedItemName: string | null;
  matchedLocation: string | null;
  availableStock: number;
  netToBuyQty: number;
  coveredQty: number;
  coverageStatus: 'sin_stock' | 'parcial' | 'cubierto';
}

export const GENERAL_INVENTORY_STORAGE_KEY = 'sgm_api653_general_inventory_v1';

export const GENERAL_INVENTORY_CATEGORIES = [
  'Ferretería',
  'Materiales Industriales',
  'Eléctrico',
  'Repuestos',
  'Herramienta',
  'Lubricantes',
  'Filtros',
  'Instrumentación',
  'SIHO',
  'Materiales de Limpieza',
  'Uniformes',
  'Mobiliario',
  'Servicio',
  'Otros',
];

const STOP_WORDS = new Set([
  'de',
  'del',
  'la',
  'las',
  'el',
  'los',
  'para',
  'con',
  'sin',
  'por',
  'en',
  'y',
  'o',
  'a',
  'un',
  'una',
  'tipo',
  'marca',
  'incluye',
  'nuevo',
  'nueva',
  'uso',
  'general',
  'industrial',
  'planta',
  'equipo',
]);

function normalizeText(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9./-]+/g, ' ')
    .trim();
}

function extractSignificantTokens(value: string): string[] {
  return normalizeText(value)
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
}

function extractPartCodes(value: string): string[] {
  const normalized = (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  // Match alphanumeric part/filter/spec codes like 51792, P551000, LF9009, 15W-40, E7018, ILE-00395, MAT-EL-7018
  const matches = normalized.match(/[A-Z0-9]{2,}(?:[-/.][A-Z0-9]{2,})*|\b\d{4,}\b/g) ?? [];
  return matches.filter((m) => /\d/.test(m) && m.length >= 4);
}

export function loadGeneralInventory(): GeneralInventoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GENERAL_INVENTORY_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(GENERAL_INVENTORY_STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as GeneralInventoryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveGeneralInventory(items: GeneralInventoryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GENERAL_INVENTORY_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetGeneralInventoryToZero(): GeneralInventoryItem[] {
  saveGeneralInventory([]);
  return [];
}

export function formatNextGeneralInventoryCode(items: GeneralInventoryItem[]): string {
  let maxNum = 0;
  items.forEach((it) => {
    const m = it.code.match(/(\d+)$/);
    if (m) {
      maxNum = Math.max(maxNum, Number(m[1]));
    }
  });
  return `INV-${String(maxNum + 1).padStart(4, '0')}`;
}

export interface MatchableConsumableItem {
  def: {
    id: string;
    code: string;
    name: string;
    keywords: RegExp[];
  };
  currentStock: number;
  stockInitialized?: boolean;
}

export function matchRequirementAgainstInventory(params: {
  description: string;
  partNumber?: string;
  requiredQty: number;
  generalItems: GeneralInventoryItem[];
  criticalConsumables?: MatchableConsumableItem[];
}): InventoryCoverageMatch {
  const {
    description,
    partNumber = '',
    requiredQty,
    generalItems,
    criticalConsumables = [],
  } = params;

  const safeReqQty = Math.max(0, Number(requiredQty) || 0);
  const normDesc = normalizeText(description);
  const normPart = normalizeText(partNumber);
  const reqPartCodes = new Set([
    ...extractPartCodes(description),
    ...extractPartCodes(partNumber),
  ]);
  const reqTokens = extractSignificantTokens(description);

  let bestGeneral: { item: GeneralInventoryItem; score: number } | null = null;

  for (const inv of generalItems) {
    if (inv.currentStock <= 0) continue;
    const invCodeNorm = normalizeText(inv.code);
    const invDescNorm = normalizeText(inv.description);

    // 1. Exact code / part number match
    if (invCodeNorm && (invCodeNorm === normPart || (normDesc && normDesc.includes(invCodeNorm)))) {
      const score = 100;
      if (!bestGeneral || score > bestGeneral.score) {
        bestGeneral = { item: inv, score };
      }
      continue;
    }

    // 2. Exact full description match
    if (invDescNorm && normDesc && invDescNorm === normDesc) {
      const score = 95;
      if (!bestGeneral || score > bestGeneral.score) {
        bestGeneral = { item: inv, score };
      }
      continue;
    }

    // 3. Shared technical part code (e.g. WIX 51792, 15W-40, E7018, 900AP)
    const invCodes = [
      ...extractPartCodes(inv.code),
      ...extractPartCodes(inv.description),
    ];
    let sharedCodeHit = false;
    for (const c of invCodes) {
      if (reqPartCodes.has(c)) {
        sharedCodeHit = true;
        break;
      }
    }

    // 4. Token overlap
    const invTokens = extractSignificantTokens(inv.description);
    if (invTokens.length === 0 || reqTokens.length === 0) continue;
    const invTokenSet = new Set(invTokens);
    const sharedTokens = reqTokens.filter((t) => invTokenSet.has(t));
    const overlapRatio =
      sharedTokens.length / Math.max(1, Math.min(reqTokens.length, invTokens.length));

    const score =
      (sharedCodeHit ? 65 : 0) +
      Math.round(overlapRatio * 35) +
      Math.min(10, sharedTokens.length * 2);

    if ((sharedCodeHit && sharedTokens.length >= 1) || (sharedTokens.length >= 2 && overlapRatio >= 0.55)) {
      if (!bestGeneral || score > bestGeneral.score) {
        bestGeneral = { item: inv, score };
      }
    }
  }

  if (bestGeneral) {
    const avail = Math.max(0, Math.round(bestGeneral.item.currentStock * 100) / 100);
    const netToBuyQty = Math.max(0, Math.round((safeReqQty - avail) * 100) / 100);
    const coveredQty = Math.min(safeReqQty, avail);
    const coverageStatus: InventoryCoverageMatch['coverageStatus'] =
      avail <= 0 ? 'sin_stock' : netToBuyQty === 0 ? 'cubierto' : 'parcial';

    return {
      matchedSource: 'general',
      matchedItemId: bestGeneral.item.id,
      matchedItemCode: bestGeneral.item.code,
      matchedItemName: bestGeneral.item.description,
      matchedLocation: bestGeneral.item.location || 'Almacén General',
      availableStock: avail,
      netToBuyQty,
      coveredQty,
      coverageStatus,
    };
  }

  // Fallback: check initialized Critical Consumables with stock > 0
  for (const cons of criticalConsumables) {
    if (cons.currentStock <= 0) continue;
    if (cons.stockInitialized === false) continue;
    const codeUpper = cons.def.code.toUpperCase();
    const matched =
      (normPart && cons.def.code.toLowerCase() === normPart) ||
      description.toUpperCase().includes(codeUpper) ||
      cons.def.keywords.some((rx) => rx.test(description));
    if (matched) {
      const avail = Math.max(0, Math.round(cons.currentStock * 100) / 100);
      const netToBuyQty = Math.max(0, Math.round((safeReqQty - avail) * 100) / 100);
      const coveredQty = Math.min(safeReqQty, avail);
      const coverageStatus: InventoryCoverageMatch['coverageStatus'] =
        avail <= 0 ? 'sin_stock' : netToBuyQty === 0 ? 'cubierto' : 'parcial';
      return {
        matchedSource: 'consumible',
        matchedItemId: cons.def.id,
        matchedItemCode: cons.def.code,
        matchedItemName: cons.def.name,
        matchedLocation: 'Almacén Consumibles Críticos',
        availableStock: avail,
        netToBuyQty,
        coveredQty,
        coverageStatus,
      };
    }
  }

  return {
    matchedSource: null,
    matchedItemId: null,
    matchedItemCode: null,
    matchedItemName: null,
    matchedLocation: null,
    availableStock: 0,
    netToBuyQty: safeReqQty,
    coveredQty: 0,
    coverageStatus: 'sin_stock',
  };
}
