import { useMemo } from 'react';
import {
  ActivityArchetype,
  Modality,
  PhaseId,
  WorkOrder,
} from '../data/activitiesData';
import {
  ComputoMetricChapter,
  ComputoMetricItem,
} from '../data/computosMetricosData';
import {
  GTEC_CHAPTER_PROFILES,
  GtecChapterProfile,
} from '../data/gtecCorrectiveIntegration';
import { useLivePartidasCatalog } from './livePartidasCatalog';
import { FieldStateMap, getOrderStatus } from '../types/fieldState';

/**
 * Supplemental chapter bindings for the 4 predictive/routine master archetypes
 * not listed inside GTEC_CHAPTER_PROFILES.linkedArchetypeCodes, ensuring 100%
 * coverage across all 32 master archetypes (P01–P24 + 8 CBM/RUT).
 */
const SUPPLEMENTAL_ARCHETYPE_CHAPTERS: Record<string, string[]> = {
  'CBM-IRT': ['6.18', '6.10'],
  'CBM-VIB': ['6.5', '6.17'],
  'RUT-STAA': ['6.18', '6.20'],
  'RUT-HID01': ['6.16', '6.17'],
};

/**
 * Fallback phase -> chapter mapping for custom user-added activities.
 */
const PHASE_FALLBACK_CHAPTERS: Record<PhaseId, string[]> = {
  FASE_I: ['6.1', '6.2'],
  FASE_II: ['6.10', '6.15'],
  FASE_III: ['6.9', '6.10', '6.11', '6.14'],
  FASE_IV: ['6.3', '6.4', '6.5', '6.6', '6.7', '6.13', '6.17', '6.18'],
  FASE_V: ['6.8', '6.12'],
  FASE_VI: ['6.16', '6.19', '6.20'],
  RUTINAS: ['6.5', '6.10', '6.15', '6.17'],
};

export interface ArchetypeComputosSummary {
  chapterCodes: string[];
  chapters: ComputoMetricChapter[];
  totalPartidas: number;
  newPartidasCount: number;
  samplePartidaCodes: string[];
  label: string;
}

export interface ChapterAlignmentRow {
  codigo: string;
  titulo: string;
  tituloCorto: string;
  phaseId: PhaseId;
  modality: Modality;
  normasAplicables: string;
  permitType: GtecChapterProfile['permitType'];
  partidas: ComputoMetricItem[];
  newPartidaCodes: string[];
  archetypeCodes: string[];
  archetypes: ActivityArchetype[];
  workOrdersCount: number;
  totalHh: number;
  completedOtCount: number;
  inProgressOtCount: number;
  progressPct: number;
}

export function getLinkedChapterCodesForArchetype(
  archetypeCode: string,
  fallbackPhaseId?: PhaseId
): string[] {
  const matched = new Set<string>();

  Object.entries(GTEC_CHAPTER_PROFILES).forEach(([chapCode, profile]) => {
    if (profile.linkedArchetypeCodes.includes(archetypeCode)) {
      matched.add(chapCode);
    }
  });

  const supplemental = SUPPLEMENTAL_ARCHETYPE_CHAPTERS[archetypeCode];
  if (supplemental) {
    supplemental.forEach((c) => matched.add(c));
  }

  if (matched.size === 0 && fallbackPhaseId) {
    (PHASE_FALLBACK_CHAPTERS[fallbackPhaseId] ?? []).forEach((c) => matched.add(c));
  }

  return Array.from(matched).sort((a, b) => {
    const na = Number(a.split('.')[1] ?? 0);
    const nb = Number(b.split('.')[1] ?? 0);
    return na - nb;
  });
}

export function getArchetypeComputosSummary(
  archetypeCode: string,
  liveChapters: ComputoMetricChapter[],
  newCodeSet: Set<string>,
  fallbackPhaseId?: PhaseId
): ArchetypeComputosSummary {
  const chapterCodes = getLinkedChapterCodesForArchetype(archetypeCode, fallbackPhaseId);
  const chapMap = new Map(liveChapters.map((c) => [c.codigo, c]));
  const chapters = chapterCodes
    .map((code) => chapMap.get(code))
    .filter((c): c is ComputoMetricChapter => Boolean(c));

  const seenPartidas = new Set<string>();
  const samplePartidaCodes: string[] = [];
  let newPartidasCount = 0;

  chapters.forEach((ch) => {
    ch.items.forEach((it) => {
      if (seenPartidas.has(it.codigo)) return;
      seenPartidas.add(it.codigo);
      if (newCodeSet.has(it.codigo.toLowerCase())) {
        newPartidasCount += 1;
      }
      if (samplePartidaCodes.length < 4) {
        samplePartidaCodes.push(it.codigo);
      }
    });
  });

  const label =
    chapterCodes.length > 0
      ? `Cap. ${chapterCodes.join(', ')} · ${seenPartidas.size} part.`
      : 'Sin capítulo vinculado';

  return {
    chapterCodes,
    chapters,
    totalPartidas: seenPartidas.size,
    newPartidasCount,
    samplePartidaCodes,
    label,
  };
}

export function useComputosAlignment(
  archetypes: ActivityArchetype[],
  workOrders: WorkOrder[],
  fieldStateMap?: FieldStateMap
) {
  const live = useLivePartidasCatalog();

  return useMemo(() => {
    const archByCode = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => archByCode.set(a.code, a));

    const summaryByArchetype = new Map<string, ArchetypeComputosSummary>();
    archetypes.forEach((a) => {
      summaryByArchetype.set(
        a.code,
        getArchetypeComputosSummary(a.code, live.chapters, live.newCodeSet, a.phaseId)
      );
    });

    const chapterRows: ChapterAlignmentRow[] = live.chapters.map((chapter) => {
      const profile = GTEC_CHAPTER_PROFILES[chapter.codigo];
      const linkedCodeSet = new Set<string>(profile?.linkedArchetypeCodes ?? []);

      // Include supplemental predictive/routine bindings
      Object.entries(SUPPLEMENTAL_ARCHETYPE_CHAPTERS).forEach(([archCode, chaps]) => {
        if (chaps.includes(chapter.codigo)) {
          linkedCodeSet.add(archCode);
        }
      });

      const linkedArchs = Array.from(linkedCodeSet)
        .map((code) => archByCode.get(code))
        .filter((a): a is ActivityArchetype => Boolean(a));

      const linkedWos = workOrders.filter((wo) => linkedCodeSet.has(wo.archetypeCode));
      const totalHh = linkedWos.reduce((acc, w) => acc + w.hh, 0);
      let completedOtCount = 0;
      let inProgressOtCount = 0;
      if (fieldStateMap) {
        linkedWos.forEach((wo) => {
          const st = getOrderStatus(fieldStateMap[wo.otCode]);
          if (st === 'Completada') completedOtCount += 1;
          else if (st === 'En Ejecución') inProgressOtCount += 1;
        });
      }
      const progressPct =
        linkedWos.length > 0 ? Math.round((completedOtCount / linkedWos.length) * 100) : 0;

      const newPartidaCodes = chapter.items
        .filter((it) => live.newCodeSet.has(it.codigo.toLowerCase()))
        .map((it) => it.codigo);

      return {
        codigo: chapter.codigo,
        titulo: chapter.titulo,
        tituloCorto: profile?.tituloCorto ?? chapter.titulo,
        phaseId: profile?.phaseId ?? 'FASE_IV',
        modality: profile?.modality ?? 'Preventivo',
        normasAplicables: profile?.normasAplicables ?? 'GTEC-IM-ET-2023-009 Rev. 4',
        permitType: profile?.permitType ?? 'Frío',
        partidas: chapter.items,
        newPartidaCodes,
        archetypeCodes: linkedArchs.map((a) => a.code),
        archetypes: linkedArchs,
        workOrdersCount: linkedWos.length,
        totalHh,
        completedOtCount,
        inProgressOtCount,
        progressPct,
      };
    });

    const totalPartidas = live.items.length;
    const basePartidas = totalPartidas - live.newCount;
    const totalChapters = live.chapters.length;
    const coveredArchetypesCount = archetypes.filter(
      (a) => (summaryByArchetype.get(a.code)?.chapterCodes.length ?? 0) > 0
    ).length;

    const getArchetypeChapters = (code: string, fallbackPhaseId?: PhaseId) =>
      summaryByArchetype.get(code)?.chapterCodes ??
      getLinkedChapterCodesForArchetype(code, fallbackPhaseId);

    const getArchetypeSummary = (code: string, fallbackPhaseId?: PhaseId) =>
      summaryByArchetype.get(code) ??
      getArchetypeComputosSummary(code, live.chapters, live.newCodeSet, fallbackPhaseId);

    return {
      chapters: live.chapters,
      items: live.items,
      newCodeSet: live.newCodeSet,
      newPartidasCount: live.newCount,
      basePartidasCount: basePartidas,
      totalPartidas,
      totalChapters,
      coveredArchetypesCount,
      chapterRows,
      getArchetypeChapters,
      getArchetypeSummary,
    };
  }, [live, archetypes, workOrders, fieldStateMap]);
}
