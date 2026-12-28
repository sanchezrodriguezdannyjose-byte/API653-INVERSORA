import { useEffect, useMemo, useState } from 'react';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_METRICOS_CHAPTERS,
  type ComputoMetricChapter,
  type ComputoMetricItem,
} from '../data/computosMetricosData';

export const EETT_VOLUMETRIA_STORAGE_KEY = 'sgm_api653_eett_volumetria_v1';
export const EETT_VOLUMETRIA_UPDATED_EVENT = 'sgm-eett-volumetria-updated';

export interface LiveNewPartidaSnapshot {
  id: string;
  codigo: string;
  capituloCodigo: string;
  refEvaluacion: string;
  sourceProposedId?: string;
  admissibility: 'dentro_alcance' | 'adicional_eett' | 'requiere_evaluacion';
  descripcion: string;
  unidad: string;
  cantidad: number;
  alcanceCompleto: string;
  eettRef: string;
  api653Ref: string;
  medicion: string;
  formaPago: string;
  soportesExigidos: string[];
  normasAplicables: string[];
  justificacionTecnica: string;
  formulaBase?: string;
  createdAtIso: string;
}

/**
 * Shared Tailwind visual helpers so new EETT partidas are consistently
 * shaded in yellow across every module where partida numbers appear.
 */
export const NEW_PARTIDA_YELLOW_BG = 'bg-yellow-200/80 hover:bg-yellow-200';
export const NEW_PARTIDA_YELLOW_ROW =
  'border-l-4 border-l-yellow-500 bg-yellow-200/80 hover:bg-yellow-200';
export const NEW_PARTIDA_YELLOW_BADGE =
  'bg-yellow-300 text-yellow-950 border border-yellow-500/70';

export function emitLivePartidasUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(EETT_VOLUMETRIA_UPDATED_EVENT));
  } catch {
    // Ignore event dispatch errors
  }
}

export function subscribeLivePartidasUpdated(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onLocal = () => cb();
  const onStorage = (e: StorageEvent) => {
    if (e.key === EETT_VOLUMETRIA_STORAGE_KEY || e.key === null) {
      cb();
    }
  };
  window.addEventListener(EETT_VOLUMETRIA_UPDATED_EVENT, onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EETT_VOLUMETRIA_UPDATED_EVENT, onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

export function loadLiveAddedNewPartidas(): LiveNewPartidaSnapshot[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(EETT_VOLUMETRIA_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { addedNewPartidas?: unknown };
    if (!Array.isArray(parsed.addedNewPartidas)) return [];
    return parsed.addedNewPartidas.filter(
      (entry): entry is LiveNewPartidaSnapshot =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as LiveNewPartidaSnapshot).codigo === 'string' &&
        typeof (entry as LiveNewPartidaSnapshot).capituloCodigo === 'string'
    );
  } catch {
    return [];
  }
}

export function getLiveNewPartidaMap(): Map<string, LiveNewPartidaSnapshot> {
  const map = new Map<string, LiveNewPartidaSnapshot>();
  for (const entry of loadLiveAddedNewPartidas()) {
    map.set(entry.codigo, entry);
  }
  return map;
}

export function isLiveNewPartidaCode(code: string): boolean {
  if (!code) return false;
  const clean = code.trim().toLowerCase();
  return loadLiveAddedNewPartidas().some((entry) => entry.codigo.toLowerCase() === clean);
}

export function toComputoMetricItemFromNew(entry: LiveNewPartidaSnapshot): ComputoMetricItem {
  return {
    codigo: entry.codigo,
    capituloCodigo: entry.capituloCodigo,
    descripcion: entry.descripcion,
    unidad: entry.unidad,
    cantidad: entry.cantidad,
    alcanceTecnico: entry.alcanceCompleto,
    formaPagoNota: entry.formaPago,
  };
}

/**
 * Returns all 20 chapters with base items + any newly added EETT partidas
 * appended chronologically inside their respective chapter.
 */
export function getLiveComputosChapters(): ComputoMetricChapter[] {
  const added = loadLiveAddedNewPartidas();
  if (added.length === 0) return COMPUTOS_METRICOS_CHAPTERS;

  const byChapter = new Map<string, ComputoMetricItem[]>();
  for (const entry of added) {
    const list = byChapter.get(entry.capituloCodigo) ?? [];
    list.push(toComputoMetricItemFromNew(entry));
    byChapter.set(entry.capituloCodigo, list);
  }

  return COMPUTOS_METRICOS_CHAPTERS.map((chap) => {
    const extras = byChapter.get(chap.codigo);
    if (!extras || extras.length === 0) return chap;
    extras.sort((a, b) => {
      const na = Number(a.codigo.split('.').pop());
      const nb = Number(b.codigo.split('.').pop());
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return a.codigo.localeCompare(b.codigo);
    });
    return {
      ...chap,
      items: [...chap.items, ...extras],
    };
  });
}

/**
 * Flat chronologically ordered list of all base + newly added EETT partidas.
 */
export function getLiveAllComputosItems(): ComputoMetricItem[] {
  const added = loadLiveAddedNewPartidas();
  if (added.length === 0) return ALL_COMPUTOS_METRICOS_ITEMS;
  return getLiveComputosChapters().flatMap((ch) => ch.items);
}

/**
 * Builds a PartidaEettDetail-compatible object for a newly added partida.
 */
export function getLiveNewPartidaEettDetail(code: string) {
  const entry = loadLiveAddedNewPartidas().find(
    (a) => a.codigo.toLowerCase() === code.trim().toLowerCase()
  );
  if (!entry) return null;
  return {
    codigo: entry.codigo,
    codigoDocumentoAlcance: entry.refEvaluacion,
    paginaAlcanceRef: entry.eettRef,
    alcanceCompleto: entry.alcanceCompleto,
    medicion: entry.medicion,
    formaPago: entry.formaPago,
    hitosPago: [{ id: 'h100', label: '100% — Nueva partida evaluada y aprobada', pct: 100 }],
    soportesExigidos:
      entry.soportesExigidos && entry.soportesExigidos.length > 0
        ? entry.soportesExigidos
        : ['Cómputos métricos firmados', 'Informe fotográfico'],
    normasAplicables:
      entry.normasAplicables && entry.normasAplicables.length > 0
        ? entry.normasAplicables
        : ['GTEC-IM-ET-2023-009 Rev. 4'],
    alertaNota: `NUEVA PARTIDA EETT (${entry.refEvaluacion}): ${entry.justificacionTecnica}`,
    justificacionTecnica: entry.justificacionTecnica,
    refEvaluacion: entry.refEvaluacion,
    admissibility: entry.admissibility,
    api653Ref: entry.api653Ref,
  };
}

export function useLivePartidasCatalog() {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    return subscribeLivePartidasUpdated(() => {
      setVersion((v) => v + 1);
    });
  }, []);

  return useMemo(() => {
    const newPartidas = loadLiveAddedNewPartidas();
    const chapters = getLiveComputosChapters();
    const items = chapters.flatMap((c) => c.items);
    const newPartidaMap = new Map<string, LiveNewPartidaSnapshot>();
    const newCodeSet = new Set<string>();
    for (const p of newPartidas) {
      newPartidaMap.set(p.codigo, p);
      newCodeSet.add(p.codigo);
      newCodeSet.add(p.codigo.toLowerCase());
    }
    const isNewCode = (code?: string | null): boolean =>
      Boolean(code && newCodeSet.has(code.trim().toLowerCase()));

    return {
      version,
      chapters,
      items,
      newPartidas,
      newPartidaMap,
      newCodeSet,
      isNewCode,
      newCount: newPartidas.length,
    };
  }, [version]);
}
