import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Calculator,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  Copy,
  Download,
  FileDown,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitBranch,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Menu,
  Printer,
  RotateCcw,
  Scale,
  Search,
  Sigma,
  X,
  Zap,
} from 'lucide-react';
import { ActivityArchetype, TankId } from '../../data/activitiesData';
import {
  API653_BRITTLE_FRACTURE_STEPS,
  API653_CHECKLISTS_DATA,
  API653_DOC_FORMATS,
  API653_FORMULAS_DATA,
  API653_GLOSSARY_DATA,
  API653_NDT_MATRIX,
  API653_PROCEDURES_DATA,
  API653_REFERENCE_CODES,
  API653_SECTIONS_DATA,
  API653_TABLE_4_1_STRESS,
  API653_TABLE_4_2_EFFICIENCY,
  API653_TANK_ZONES,
  QuickCalcId,
} from '../../data/api653MasterReferenceData';
import {
  ALL_MEASUREMENT_DIAGRAM_CATALOG,
  Api653MeasurementDiagramSvg,
  DiagramCategory,
  MeasurementDiagramCase,
  getMeasurementDiagramMeta,
} from '../Api653MeasurementDiagram';
import { TouchInteractiveViewer } from '../TouchInteractiveViewer';
import { UnitSystem } from '../../utils/api653CalculatorEngine';
import {
  exportApi653ChecklistDocx,
  exportApi653ChecklistPdf,
  exportApi653MasterDocx,
  exportApi653MasterPdf,
  rasterizeDiagramsFromContainer,
} from '../../utils/api653MasterExports';
import { PROPOSED_NEW_PARTIDAS } from '../../data/api653EettScopeData';
import { ALL_COMPUTOS_METRICOS_ITEMS } from '../../data/computosMetricosData';
import {
  NEW_PARTIDA_YELLOW_BADGE,
  useLivePartidasCatalog,
} from '../../utils/livePartidasCatalog';
import { Api653EettVolumetriaView } from './Api653EettVolumetriaView';
import { Api653NewPartidasView } from './Api653NewPartidasView';
import { Api653QuickCalculators } from './Api653QuickCalculators';

type HubTab =
  | 'inicio'
  | 'computos_eett'
  | 'partidas'
  | 'secciones'
  | 'esquemas'
  | 'calculadoras'
  | 'formulas'
  | 'procedimientos'
  | 'normativa'
  | 'documentacion'
  | 'glosario';

type BookmarkKind = 'section' | 'formula' | 'term';

const STORAGE_BOOKMARKS = 'sgm_api653_hub_bookmarks_v1';
const STORAGE_CHECKLIST = 'sgm_api653_hub_checklist_v1';
const STORAGE_PROC_STEPS = 'sgm_api653_hub_proc_steps_v1';

function loadStringArray(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveStringArray(key: string, values: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // ignore storage errors
  }
}

interface SearchHit {
  id: string;
  kindLabel: string;
  title: string;
  subtitle: string;
  tab: HubTab;
  targetId: string;
}

interface Api653MasterHubModuleViewProps {
  archetypes: ActivityArchetype[];
  onSelectArchetype: (arch: ActivityArchetype, tank?: TankId) => void;
  onOpenApi653Calculator?: (initialStep?: 1 | 2 | 3 | 4 | 5) => void;
  onOpenDocumentLibrary?: () => void;
  onOpenTechSuite?: () => void;
}

const NAV_ITEMS: Array<{ id: HubTab; label: string; count?: string; icon: typeof Compass }> = [
  { id: 'inicio', label: 'Inicio y Alcance', icon: Compass },
  {
    id: 'computos_eett',
    label: 'Cómputos y Volumetría EETT',
    count: `${ALL_COMPUTOS_METRICOS_ITEMS.length}`,
    icon: FileSpreadsheet,
  },
  { id: 'partidas', label: 'Partidas Nuevas EETT', count: `${PROPOSED_NEW_PARTIDAS.length}`, icon: FilePlus2 },
  { id: 'secciones', label: 'Secciones 1–13 y Anexos', count: `${API653_SECTIONS_DATA.length}`, icon: BookOpen },
  { id: 'esquemas', label: 'Esquemas y Planos', count: `${ALL_MEASUREMENT_DIAGRAM_CATALOG.length}`, icon: ImageIcon },
  { id: 'calculadoras', label: 'Calculadoras Rápidas', count: '6', icon: Calculator },
  { id: 'formulas', label: 'Catálogo de Fórmulas', count: `${API653_FORMULAS_DATA.length}`, icon: Sigma },
  { id: 'procedimientos', label: 'Procedimientos (8 Etapas)', count: '8', icon: ClipboardList },
  { id: 'normativa', label: 'Normativa y Tablas', icon: Scale },
  { id: 'documentacion', label: 'Documentación y Checklists', icon: FileText },
  { id: 'glosario', label: 'Glosario Técnico', count: `${API653_GLOSSARY_DATA.length}`, icon: Layers },
];

export function Api653MasterHubModuleView({
  archetypes,
  onSelectArchetype,
  onOpenApi653Calculator,
  onOpenDocumentLibrary,
  onOpenTechSuite,
}: Api653MasterHubModuleViewProps) {
  const livePartidasCatalog = useLivePartidasCatalog();
  const navItems = useMemo(
    () =>
      NAV_ITEMS.map((item) =>
        item.id === 'computos_eett'
          ? {
              ...item,
              count:
                livePartidasCatalog.newCount > 0
                  ? `${livePartidasCatalog.items.length} (+${livePartidasCatalog.newCount})`
                  : `${livePartidasCatalog.items.length}`,
            }
          : item
      ),
    [livePartidasCatalog.items.length, livePartidasCatalog.newCount]
  );
  const [activeTab, setActiveTab] = useState<HubTab>('inicio');
  const [globalQuery, setGlobalQuery] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(API653_SECTIONS_DATA[0].id);
  const [sectionFilter, setSectionFilter] = useState<'all' | 'seccion' | 'anexo'>('all');
  const [selectedZoneId, setSelectedZoneId] = useState<string>(API653_TANK_ZONES[1].id);
  const [selectedFormulaCat, setSelectedFormulaCat] = useState<string>('Todas');
  const [activeCalc, setActiveCalc] = useState<QuickCalcId>('shell_tmin');
  const [selectedStageId, setSelectedStageId] = useState<string>(API653_PROCEDURES_DATA[0].id);
  const [normaSubTab, setNormaSubTab] = useState<'codigos' | 'tabla41' | 'tabla42' | 'ndt' | 'fragil'>('codigos');
  const [docSubTab, setDocSubTab] = useState<'C1' | 'C2' | 'DOSSIER' | 'FORMATOS'>('C1');
  const [glossaryCat, setGlossaryCat] = useState<string>('Todas');
  const [diagramCategory, setDiagramCategory] = useState<'all' | DiagramCategory>('all');
  const [diagramUnits, setDiagramUnits] = useState<UnitSystem>('US');
  const [tankMapExpanded, setTankMapExpanded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [galleryModalVariant, setGalleryModalVariant] = useState<MeasurementDiagramCase | null>(null);
  const [exportBusy, setExportBusy] = useState<'pdf' | 'docx' | 'chk-pdf' | 'chk-docx' | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [showBookmarksOnly, setShowBookmarksOnly] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [partidasQuerySeed, setPartidasQuerySeed] = useState('');

  // Brittle fracture interactive decision state
  const [bfCurrentId, setBfCurrentId] = useState<string>('bf-1');
  const [bfResult, setBfResult] = useState<{ status: 'exempt' | 'required'; text: string } | null>(null);
  const [bfTrail, setBfTrail] = useState<Array<{ step: number; answer: string }>>([]);

  // Persisted state
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadStringArray(STORAGE_BOOKMARKS));
  const [checkedItems, setCheckedItems] = useState<string[]>(() => loadStringArray(STORAGE_CHECKLIST));
  const [checkedProcSteps, setCheckedProcSteps] = useState<string[]>(() =>
    loadStringArray(STORAGE_PROC_STEPS)
  );

  const searchInputRef = useRef<HTMLInputElement>(null);
  const exportCaptureRef = useRef<HTMLDivElement>(null);
  const mobileTabRefs = useRef<Partial<Record<HubTab, HTMLButtonElement | null>>>({});

  const filteredDiagrams = useMemo(
    () =>
      ALL_MEASUREMENT_DIAGRAM_CATALOG.filter(
        (entry) => diagramCategory === 'all' || entry.category === diagramCategory
      ),
    [diagramCategory]
  );

  const galleryIndex = galleryModalVariant
    ? filteredDiagrams.findIndex((d) => d.variant === galleryModalVariant)
    : -1;

  const goGalleryPrev = () => {
    if (filteredDiagrams.length === 0 || galleryIndex < 0) return;
    const nextIdx = (galleryIndex - 1 + filteredDiagrams.length) % filteredDiagrams.length;
    setGalleryModalVariant(filteredDiagrams[nextIdx].variant);
  };

  const goGalleryNext = () => {
    if (filteredDiagrams.length === 0 || galleryIndex < 0) return;
    const nextIdx = (galleryIndex + 1) % filteredDiagrams.length;
    setGalleryModalVariant(filteredDiagrams[nextIdx].variant);
  };

  useEffect(() => {
    const activeBtn = mobileTabRefs.current[activeTab];
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeTab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (galleryModalVariant) setGalleryModalVariant(null);
        else if (tankMapExpanded) setTankMapExpanded(false);
        else if (mobileMenuOpen) setMobileMenuOpen(false);
      } else if (galleryModalVariant && e.key === 'ArrowLeft') {
        goGalleryPrev();
      } else if (galleryModalVariant && e.key === 'ArrowRight') {
        goGalleryNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tankMapExpanded, mobileMenuOpen, galleryModalVariant, galleryIndex, filteredDiagrams]);

  const showTransientExportMessage = (msg: string) => {
    setExportFeedback(msg);
    window.setTimeout(() => setExportFeedback((cur) => (cur === msg ? null : cur)), 3200);
  };

  const handleExportMaster = async (format: 'pdf' | 'docx') => {
    if (exportBusy) return;
    setExportBusy(format);
    setExportFeedback(null);
    try {
      // Allow hidden capture SVGs to mount and settle cleanly
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      const container = exportCaptureRef.current;
      const diagrams = container ? await rasterizeDiagramsFromContainer(container) : [];
      if (format === 'pdf') {
        exportApi653MasterPdf({ unitSystem: diagramUnits, diagrams, checkedItems });
        showTransientExportMessage(`PDF oficial descargado (${diagrams.length} esquemas incluidos).`);
      } else {
        await exportApi653MasterDocx({ unitSystem: diagramUnits, diagrams, checkedItems });
        showTransientExportMessage(`Word oficial descargado (${diagrams.length} esquemas incluidos).`);
      }
    } catch {
      showTransientExportMessage('No se pudo generar el documento. Intente nuevamente.');
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportChecklistOfficial = async (format: 'pdf' | 'docx') => {
    if (docSubTab === 'FORMATOS' || exportBusy) return;
    setExportBusy(format === 'pdf' ? 'chk-pdf' : 'chk-docx');
    try {
      if (format === 'pdf') {
        exportApi653ChecklistPdf({ group: docSubTab, checkedItems });
        showTransientExportMessage(`Checklist ${docSubTab} descargado en PDF oficial.`);
      } else {
        await exportApi653ChecklistDocx({ group: docSubTab, checkedItems });
        showTransientExportMessage(`Checklist ${docSubTab} descargado en Word oficial.`);
      }
    } catch {
      showTransientExportMessage('Error al exportar el checklist oficial.');
    } finally {
      setExportBusy(null);
    }
  };

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const toggleBookmark = (kind: BookmarkKind, id: string) => {
    const key = `${kind}:${id}`;
    setBookmarks((prev) => {
      const next = prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key];
      saveStringArray(STORAGE_BOOKMARKS, next);
      return next;
    });
  };

  const isBookmarked = (kind: BookmarkKind, id: string) => bookmarks.includes(`${kind}:${id}`);

  const toggleChecklist = (id: string) => {
    setCheckedItems((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveStringArray(STORAGE_CHECKLIST, next);
      return next;
    });
  };

  const toggleProcStep = (stepKey: string) => {
    setCheckedProcSteps((prev) => {
      const next = prev.includes(stepKey) ? prev.filter((x) => x !== stepKey) : [...prev, stepKey];
      saveStringArray(STORAGE_PROC_STEPS, next);
      return next;
    });
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // ignore clipboard restriction
    }
  };

  const globalHits = useMemo<SearchHit[]>(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const hits: SearchHit[] = [];

    for (const s of API653_SECTIONS_DATA) {
      if (
        s.code.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.technicalDetails.some((d) => d.toLowerCase().includes(q)) ||
        s.keyCriteria.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `sec-${s.id}`,
          kindLabel: s.group === 'anexo' ? 'Anexo' : 'Sección',
          title: `${s.code} · ${s.title}`,
          subtitle: s.summary,
          tab: 'secciones',
          targetId: s.id,
        });
      }
    }

    for (const f of API653_FORMULAS_DATA) {
      if (
        f.title.toLowerCase().includes(q) ||
        f.equationUs.toLowerCase().includes(q) ||
        f.sectionRef.toLowerCase().includes(q) ||
        f.notes.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `frm-${f.id}`,
          kindLabel: 'Fórmula',
          title: f.title,
          subtitle: `${f.sectionRef} · ${f.equationUs}`,
          tab: 'formulas',
          targetId: f.id,
        });
      }
    }

    for (const st of API653_PROCEDURES_DATA) {
      if (
        st.stageNum.toLowerCase().includes(q) ||
        st.title.toLowerCase().includes(q) ||
        st.normaRefs.toLowerCase().includes(q) ||
        st.steps.some((p) => p.toLowerCase().includes(q))
      ) {
        hits.push({
          id: `proc-${st.id}`,
          kindLabel: 'Procedimiento',
          title: `${st.stageNum} · ${st.title}`,
          subtitle: st.normaRefs,
          tab: 'procedimientos',
          targetId: st.id,
        });
      }
    }

    for (const r of API653_REFERENCE_CODES) {
      if (
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.usageInApi653.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `ref-${r.id}`,
          kindLabel: 'Norma',
          title: `${r.code} — ${r.title}`,
          subtitle: r.usageInApi653,
          tab: 'normativa',
          targetId: 'codigos',
        });
      }
    }

    for (const g of API653_GLOSSARY_DATA) {
      if (
        g.term.toLowerCase().includes(q) ||
        (g.abbr && g.abbr.toLowerCase().includes(q)) ||
        g.definition.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `glo-${g.id}`,
          kindLabel: 'Glosario',
          title: g.abbr ? `${g.term} (${g.abbr})` : g.term,
          subtitle: g.definition,
          tab: 'glosario',
          targetId: g.id,
        });
      }
    }

    for (const d of API653_DOC_FORMATS) {
      if (
        d.code.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.purpose.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `doc-${d.id}`,
          kindLabel: 'Formato',
          title: `${d.code} · ${d.title}`,
          subtitle: d.normaRef,
          tab: 'documentacion',
          targetId: 'FORMATOS',
        });
      }
    }

    for (const diag of ALL_MEASUREMENT_DIAGRAM_CATALOG) {
      const meta = getMeasurementDiagramMeta(diag.variant, diagramUnits);
      if (
        diag.shortTitle.toLowerCase().includes(q) ||
        diag.sectionRef.toLowerCase().includes(q) ||
        meta.title.toLowerCase().includes(q) ||
        meta.targetZone.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `diag-${diag.variant}`,
          kindLabel: 'Esquema',
          title: diag.shortTitle,
          subtitle: `${diag.sectionRef} · ${meta.targetZone}`,
          tab: 'esquemas',
          targetId: diag.category,
        });
      }
    }

    for (const p of PROPOSED_NEW_PARTIDAS) {
      if (
        p.suggestedCode.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.eettRef.toLowerCase().includes(q) ||
        p.api653Ref.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `pn-${p.id}`,
          kindLabel: 'Partida Nueva',
          title: `${p.suggestedCode} · ${p.title}`,
          subtitle: `${p.eettRef} · ${p.api653Ref}`,
          tab: 'partidas',
          targetId: p.suggestedCode,
        });
      }
    }

    return hits.slice(0, 28);
  }, [globalQuery, diagramUnits]);

  const jumpToHit = (hit: SearchHit) => {
    setActiveTab(hit.tab);
    if (hit.tab === 'partidas') {
      setPartidasQuerySeed(hit.targetId);
    } else if (hit.tab === 'secciones') {
      setSelectedSectionId(hit.targetId);
      setSectionFilter('all');
    } else if (hit.tab === 'esquemas') {
      setDiagramCategory((hit.targetId as DiagramCategory) || 'all');
    } else if (hit.tab === 'procedimientos') {
      setSelectedStageId(hit.targetId);
    } else if (hit.tab === 'normativa') {
      setNormaSubTab('codigos');
    } else if (hit.tab === 'documentacion') {
      setDocSubTab('FORMATOS');
    }
    setGlobalQuery('');
  };

  const filteredSections = useMemo(() => {
    return API653_SECTIONS_DATA.filter((s) => {
      if (sectionFilter !== 'all' && s.group !== sectionFilter) return false;
      if (showBookmarksOnly && !isBookmarked('section', s.id)) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionFilter, showBookmarksOnly, bookmarks]);

  const activeSection =
    filteredSections.find((s) => s.id === selectedSectionId) ??
    filteredSections[0] ??
    API653_SECTIONS_DATA[0];

  const activeZone =
    API653_TANK_ZONES.find((z) => z.id === selectedZoneId) ?? API653_TANK_ZONES[0];

  const activeStage =
    API653_PROCEDURES_DATA.find((st) => st.id === selectedStageId) ?? API653_PROCEDURES_DATA[0];

  const formulaCategories = useMemo(
    () => ['Todas', ...Array.from(new Set(API653_FORMULAS_DATA.map((f) => f.category)))],
    []
  );

  const visibleFormulas = useMemo(() => {
    return API653_FORMULAS_DATA.filter((f) => {
      if (selectedFormulaCat !== 'Todas' && f.category !== selectedFormulaCat) return false;
      if (showBookmarksOnly && !isBookmarked('formula', f.id)) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFormulaCat, showBookmarksOnly, bookmarks]);

  const glossaryCats = useMemo(
    () => ['Todas', ...Array.from(new Set(API653_GLOSSARY_DATA.map((g) => g.category)))],
    []
  );

  const visibleGlossary = useMemo(() => {
    return API653_GLOSSARY_DATA.filter((g) => {
      if (glossaryCat !== 'Todas' && g.category !== glossaryCat) return false;
      if (showBookmarksOnly && !isBookmarked('term', g.id)) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glossaryCat, showBookmarksOnly, bookmarks]);

  const checklistByGroup = useMemo(() => {
    if (docSubTab === 'FORMATOS') return [];
    return API653_CHECKLISTS_DATA.filter((item) => item.group === docSubTab);
  }, [docSubTab]);

  const exportChecklistTxt = () => {
    if (docSubTab === 'FORMATOS') return;
    const rows = API653_CHECKLISTS_DATA.filter((item) => item.group === docSubTab);
    const label =
      docSubTab === 'C1'
        ? 'Anexo C.1 — Inspección en Servicio'
        : docSubTab === 'C2'
        ? 'Anexo C.2 — Inspección Fuera de Servicio'
        : 'Sección 13.2 — Dossier Permanente As-Built';
    const lines = [
      `LISTA DE VERIFICACIÓN API STD 653 — ${label}`,
      `Fecha de exportación: ${new Date().toLocaleString('es-VE')}`,
      '--------------------------------------------------------------------',
      ...rows.map(
        (r) =>
          `[${checkedItems.includes(r.id) ? 'X' : ' '}] ${r.codeRef} | ${r.category}: ${r.description}\n    Acción: ${r.verifyAction}`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `API653_Checklist_${docSubTab}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderLinkedCodes = (codes: string[]) => {
    const valid = codes
      .map((c) => archetypeByCode.get(c))
      .filter((a): a is ActivityArchetype => Boolean(a));
    if (valid.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5 pt-2">
        <span className="text-[11px] font-medium text-slate-500">Actividades del proyecto:</span>
        {valid.map((arch) => (
          <button
            key={arch.code}
            type="button"
            onClick={() => onSelectArchetype(arch)}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700"
          >
            <span>{arch.code}</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
        ))}
      </div>
    );
  };

  const currentBfStep =
    API653_BRITTLE_FRACTURE_STEPS.find((s) => s.id === bfCurrentId) ??
    API653_BRITTLE_FRACTURE_STEPS[0];

  const handleBfAnswer = (answer: 'yes' | 'no') => {
    const step = currentBfStep;
    setBfTrail((prev) => [...prev, { step: step.stepNum, answer: answer === 'yes' ? 'Sí' : 'No' }]);
    if (answer === 'yes') {
      if (step.nextOnYes) {
        setBfCurrentId(step.nextOnYes);
      } else {
        setBfResult({ status: 'exempt', text: step.yesOutcome });
      }
    } else {
      if (step.nextOnNo) {
        setBfCurrentId(step.nextOnNo);
      } else {
        setBfResult({ status: 'required', text: step.noOutcome });
      }
    }
  };

  const resetBfTree = () => {
    setBfCurrentId('bf-1');
    setBfResult(null);
    setBfTrail([]);
  };

  const c1Done = API653_CHECKLISTS_DATA.filter((i) => i.group === 'C1' && checkedItems.includes(i.id)).length;
  const c1Total = API653_CHECKLISTS_DATA.filter((i) => i.group === 'C1').length;
  const c2Done = API653_CHECKLISTS_DATA.filter((i) => i.group === 'C2' && checkedItems.includes(i.id)).length;
  const c2Total = API653_CHECKLISTS_DATA.filter((i) => i.group === 'C2').length;

  return (
    <div className="min-w-0 space-y-4">
      {/* Top Global Search & Quick Actions Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              Compendio Maestro API Standard 653
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Secciones 1–13 · Anexos B, C, D, F, G · Fórmulas y calculadoras · Procedimientos · Tablas · Documentación y checklists
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportMaster('pdf')}
              disabled={exportBusy !== null}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-300 bg-rose-50 px-3.5 text-xs font-semibold text-rose-800 transition-colors active:scale-[0.98] hover:bg-rose-100 disabled:opacity-60"
            >
              {exportBusy === 'pdf' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              <span>{exportBusy === 'pdf' ? 'Generando PDF...' : 'PDF Oficial'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportMaster('docx')}
              disabled={exportBusy !== null}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-300 bg-sky-50 px-3.5 text-xs font-semibold text-sky-900 transition-colors active:scale-[0.98] hover:bg-sky-100 disabled:opacity-60"
            >
              {exportBusy === 'docx' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              <span>{exportBusy === 'docx' ? 'Generando Word...' : 'Word Oficial'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBookmarksOnly((v) => !v)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 text-xs font-semibold transition-colors active:scale-[0.98] ${
                showBookmarksOnly
                  ? 'border-sky-600 bg-sky-50 text-sky-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-sky-600 hover:text-sky-700'
              }`}
            >
              <BookmarkCheck className="h-4 w-4" />
              <span>Guardados</span>
              <span className="font-mono text-[11px] tabular-nums">{bookmarks.length}</span>
            </button>

            {onOpenTechSuite && (
              <button
                type="button"
                onClick={onOpenTechSuite}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-300 bg-teal-50 px-3.5 text-xs font-semibold text-teal-900 transition-colors active:scale-[0.98] hover:border-teal-500 hover:bg-teal-100"
              >
                <Zap className="h-4 w-4 text-teal-700" />
                <span>API 651 / Pararrayos / C.2</span>
              </button>
            )}

            {onOpenDocumentLibrary && (
              <button
                type="button"
                onClick={onOpenDocumentLibrary}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors active:scale-[0.98] hover:border-sky-600 hover:text-sky-700"
              >
                <FolderOpen className="h-4 w-4 text-sky-700" />
                <span>Centro Documental</span>
              </button>
            )}

            {onOpenApi653Calculator && (
              <button
                type="button"
                onClick={() => onOpenApi653Calculator(1)}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-3.5 text-xs font-semibold text-white transition-colors active:scale-[0.98] hover:bg-sky-800"
              >
                <Calculator className="h-4 w-4" />
                <span>Calculadora 5 Pasos</span>
              </button>
            )}
          </div>
        </div>

        {exportFeedback && (
          <div className="mt-2.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800">
            {exportFeedback}
          </div>
        )}

        {/* Instant Global Search */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="Buscar en toda API 653: t_min, zona crítica, MRT, peaking, ASTM A36, Vacuum Box, fractura frágil, Anexo B... (Ctrl+K)"
            className="w-full rounded-md border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-9 text-xs text-slate-900 placeholder:text-slate-500 focus:border-sky-600 focus:bg-white focus:outline-none sm:text-sm"
          />
          {globalQuery && (
            <button
              type="button"
              onClick={() => setGlobalQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {globalQuery.trim().length >= 2 && (
            <div className="mt-2 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
              {globalHits.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">
                  Sin resultados para «{globalQuery}». Prueba con términos como «t_min», «MRT», «picaduras», «E7018», «Anexo C» o «LOTO».
                </div>
              ) : (
                globalHits.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    onClick={() => jumpToHit(hit)}
                    className="flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-semibold text-sky-700">{hit.kindLabel}</span>
                      </div>
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {hit.title}
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-600">
                        {hit.subtitle}
                      </div>
                    </div>
                    <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Tablet Touch Navigation Bar + Swipeable Snap Rail */}
      <div className="sticky top-14 z-20 -mx-1 space-y-2 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-xs backdrop-blur-sm lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 pl-1">
            {(() => {
              const cur = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];
              const CurIcon = cur.icon;
              return (
                <>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-700 text-white">
                    <CurIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                      Módulo activo
                    </div>
                    <div className="truncate text-xs font-bold text-slate-900">{cur.label}</div>
                  </div>
                </>
              );
            })()}
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-bold text-white active:scale-[0.98] hover:bg-slate-800"
          >
            <Menu className="h-4 w-4" />
            <span>Menú ({NAV_ITEMS.length})</span>
          </button>
        </div>

        <nav
          aria-label="Navegación rápida API 653"
          className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] touch-pan-x [&::-webkit-scrollbar]:hidden"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  mobileTabRefs.current[item.id] = el;
                }}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[42px] shrink-0 snap-center items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 text-xs font-semibold transition-colors active:scale-[0.98] ${
                  active
                    ? 'border-sky-700 bg-sky-700 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.count && (
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-sky-100' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Split Layout: Sticky Sidebar on Desktop */}
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Desktop Navigation Sidebar */}
        <aside className="hidden rounded-xl border border-slate-200 bg-white p-2.5 lg:sticky lg:top-20 lg:block lg:self-start">
          <nav aria-label="Secciones del Compendio API 653" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-sky-700 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.count && (
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? 'text-sky-100' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-3 space-y-2 border-t border-slate-100 px-2 pt-3 text-[11px] text-slate-600">
            <div>
              <div className="flex items-center justify-between">
                <span>Checklist C.1</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {c1Done}/{c1Total}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${c1Total ? (c1Done / c1Total) * 100 : 0}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <span>Checklist C.2</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {c2Done}/{c2Total}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-sky-600 transition-all"
                  style={{ width: `${c2Total ? (c2Done / c2Total) * 100 : 0}%` }}
                />
              </div>
            </div>
          </div>
        </aside>

        {/* Active Panel */}
        <main className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          {/* 1. INICIO Y ALCANCE */}
          {activeTab === 'inicio' && (
            <div className="space-y-6">
              <div className="grid gap-5 xl:grid-cols-12">
                <div className="space-y-3 xl:col-span-6">
                  <div className="text-xs font-semibold text-sky-700">
                    Estándar API 653 · Integridad de Tanques Atmosféricos
                  </div>
                  <h3 className="text-lg font-bold tracking-tight text-slate-900">
                    Mapa interactivo por zona del tanque
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Haz clic en cualquier zona estructural del esquema para consultar las secciones normativas, reglas críticas y ecuaciones aplicables.
                  </p>

                  {/* Clean interactive tank cross-section SVG with generous padding and zoom */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Vista de corte estructural API 653
                      </span>
                      <button
                        type="button"
                        onClick={() => setTankMapExpanded(true)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                      >
                        <Maximize2 className="h-3 w-3" />
                        <span>Ver completo</span>
                      </button>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2">
                      <svg
                        viewBox="-14 10 492 246"
                        preserveAspectRatio="xMidYMid meet"
                        className="block h-auto w-full max-w-full select-none"
                        role="img"
                        aria-label="Esquema interactivo de zonas de un tanque API 653"
                      >
                        {/* Foundation */}
                        <rect
                          x="50"
                          y="206"
                          width="360"
                          height="28"
                          rx="3"
                          onClick={() => setSelectedZoneId('cimentacion')}
                          className={`cursor-pointer transition-colors ${
                            selectedZoneId === 'cimentacion'
                              ? 'fill-sky-200 stroke-sky-700'
                              : 'fill-slate-200 stroke-slate-400 hover:fill-sky-100'
                          }`}
                          strokeWidth="2"
                        />
                        <text x="230" y="224" textAnchor="middle" className="pointer-events-none fill-slate-800 text-[11px] font-semibold">
                          Cimentación / Anillo / Anexo B
                        </text>

                        {/* Bottom plate */}
                        <rect
                          x="72"
                          y="194"
                          width="316"
                          height="12"
                          onClick={() => setSelectedZoneId('fondo')}
                          className={`cursor-pointer transition-colors ${
                            selectedZoneId === 'fondo'
                              ? 'fill-sky-500 stroke-sky-800'
                              : 'fill-slate-400 stroke-slate-600 hover:fill-sky-400'
                          }`}
                          strokeWidth="1.5"
                        />

                        {/* Shell */}
                        <rect
                          x="80"
                          y="70"
                          width="300"
                          height="124"
                          onClick={() => setSelectedZoneId('envolvente')}
                          className={`cursor-pointer transition-colors ${
                            selectedZoneId === 'envolvente'
                              ? 'fill-sky-100 stroke-sky-700'
                              : 'fill-white stroke-slate-500 hover:fill-sky-50'
                          }`}
                          strokeWidth="2"
                        />
                        {/* Course lines */}
                        <line x1="80" y1="101" x2="380" y2="101" stroke="#cbd5e1" strokeDasharray="4 4" />
                        <line x1="80" y1="132" x2="380" y2="132" stroke="#cbd5e1" strokeDasharray="4 4" />
                        <line x1="80" y1="163" x2="380" y2="163" stroke="#cbd5e1" strokeDasharray="4 4" />
                        <text x="230" y="138" textAnchor="middle" className="pointer-events-none fill-slate-800 text-[12px] font-bold">
                          Envolvente / Virolas (t_min · H_max)
                        </text>
                        <text x="230" y="155" textAnchor="middle" className="pointer-events-none fill-slate-500 text-[10px]">
                          Sec. 4.3 · 5 · 9 · 10.5
                        </text>

                        {/* Roof */}
                        <polygon
                          points="74,70 230,26 386,70"
                          onClick={() => setSelectedZoneId('techo')}
                          className={`cursor-pointer transition-colors ${
                            selectedZoneId === 'techo'
                              ? 'fill-sky-300 stroke-sky-800'
                              : 'fill-slate-200 stroke-slate-500 hover:fill-sky-100'
                          }`}
                          strokeWidth="2"
                        />
                        <text x="230" y="60" textAnchor="middle" className="pointer-events-none fill-slate-800 text-[11px] font-semibold">
                          Techo / Sellos (≥ 0.090&quot;)
                        </text>

                        {/* Critical Zone markers */}
                        <rect
                          x="80"
                          y="184"
                          width="28"
                          height="16"
                          onClick={() => setSelectedZoneId('zona_critica')}
                          className={`cursor-pointer transition-colors ${
                            selectedZoneId === 'zona_critica'
                              ? 'fill-amber-400 stroke-amber-800'
                              : 'fill-amber-200 stroke-amber-600 hover:fill-amber-300'
                          }`}
                          strokeWidth="1.5"
                        />
                        <rect
                          x="352"
                          y="184"
                          width="28"
                          height="16"
                          onClick={() => setSelectedZoneId('zona_critica')}
                          className={`cursor-pointer transition-colors ${
                            selectedZoneId === 'zona_critica'
                              ? 'fill-amber-400 stroke-amber-800'
                              : 'fill-amber-200 stroke-amber-600 hover:fill-amber-300'
                          }`}
                          strokeWidth="1.5"
                        />
                        <line x1="56" y1="191" x2="78" y2="191" stroke="#b45309" strokeWidth="1.2" />
                        <text x="53" y="194" textAnchor="end" className="pointer-events-none fill-amber-900 text-[10px] font-bold">
                          Zona 3&quot;
                        </text>

                        {/* Nozzle */}
                        <rect
                          x="380"
                          y="148"
                          width="36"
                          height="20"
                          rx="2"
                          onClick={() => setSelectedZoneId('boquillas')}
                          className={`cursor-pointer transition-colors ${
                            selectedZoneId === 'boquillas'
                              ? 'fill-sky-500 stroke-sky-800'
                              : 'fill-slate-300 stroke-slate-600 hover:fill-sky-300'
                          }`}
                          strokeWidth="1.5"
                        />
                        <text x="422" y="161" textAnchor="start" className="pointer-events-none fill-slate-800 text-[10px] font-semibold">
                          Boquilla
                        </text>
                      </svg>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('esquemas')}
                      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-50"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>Ver los {ALL_MEASUREMENT_DIAGRAM_CATALOG.length} esquemas técnicos completos</span>
                    </button>
                  </div>
                </div>

                {/* Selected Zone Detail */}
                <div className="flex flex-col justify-between space-y-4 rounded-lg border border-slate-200 bg-white p-4 xl:col-span-6">
                  <div className="space-y-3">
                    <div className="text-[11px] font-semibold text-sky-700">
                      Zona seleccionada
                    </div>
                    <h4 className="text-base font-bold text-slate-900">{activeZone.label}</h4>
                    <p className="text-xs leading-relaxed text-slate-600">{activeZone.description}</p>
                    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                      <span className="font-bold">Criterio clave: </span>
                      {activeZone.criticalRule}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-500">Secciones aplicables</div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeZone.sectionIds.map((sid) => {
                          const sec = API653_SECTIONS_DATA.find((s) => s.id === sid);
                          if (!sec) return null;
                          return (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => {
                                setSelectedSectionId(sid);
                                setSectionFilter('all');
                                setActiveTab('secciones');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                            >
                              <span>{sec.code} · {sec.shortLabel}</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {activeZone.formulaIds.length > 0 && (
                    <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          const firstF = API653_FORMULAS_DATA.find((f) =>
                            activeZone.formulaIds.includes(f.id)
                          );
                          if (firstF?.calculatorTab) {
                            setActiveCalc(firstF.calculatorTab);
                            setActiveTab('calculadoras');
                          } else {
                            setActiveTab('formulas');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                        <span>Abrir calculadora de esta zona</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('formulas')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                      >
                        <Sigma className="h-3.5 w-3.5" />
                        <span>Ver fórmulas</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Zone quick cards */}
              <div className="grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <button
                  type="button"
                  onClick={() => setActiveTab('computos_eett')}
                  className={`rounded-lg border p-3.5 text-left transition-colors ${
                    livePartidasCatalog.newCount > 0
                      ? 'border-yellow-500 border-l-4 bg-yellow-100/80 hover:bg-yellow-100'
                      : 'border-emerald-300 bg-emerald-50/75 hover:border-emerald-600 hover:bg-emerald-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-xl font-bold text-emerald-800 tabular-nums">
                    <span className={livePartidasCatalog.newCount > 0 ? 'text-yellow-950' : ''}>
                      {livePartidasCatalog.items.length}
                    </span>
                    {livePartidasCatalog.newCount > 0 && (
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${NEW_PARTIDA_YELLOW_BADGE}`}>
                        +{livePartidasCatalog.newCount} nueva{livePartidasCatalog.newCount === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900">
                    Cómputos y Volumetría
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    Cálculos, alcance y Excel (.xlsx)
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('partidas')}
                  className="rounded-lg border border-sky-300 bg-sky-50/70 p-3.5 text-left transition-colors hover:border-sky-600 hover:bg-sky-50"
                >
                  <div className="font-mono text-xl font-bold text-sky-800 tabular-nums">
                    {PROPOSED_NEW_PARTIDAS.length}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900">Partidas Nuevas EETT</div>
                  <div className="mt-0.5 text-[11px] text-slate-600">T23-01 · Sec. 8 + API 653</div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('secciones')}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-sky-600 hover:bg-white"
                >
                  <div className="font-mono text-xl font-bold text-slate-900 tabular-nums">13 + 5</div>
                  <div className="mt-1 text-xs font-semibold text-slate-800">Secciones y Anexos</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Alcance, diseño, soldadura, NDT y placa</div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('calculadoras')}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-sky-600 hover:bg-white"
                >
                  <div className="font-mono text-xl font-bold text-sky-700 tabular-nums">6</div>
                  <div className="mt-1 text-xs font-semibold text-slate-800">Calculadoras US / SI</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">t_min, MRT, intervalos y tolerancias</div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('procedimientos')}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-sky-600 hover:bg-white"
                >
                  <div className="font-mono text-xl font-bold text-slate-900 tabular-nums">8 Etapas</div>
                  <div className="mt-1 text-xs font-semibold text-slate-800">Procedimiento Integral</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Desde LOTO hasta Dossier Sec. 13</div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('documentacion')}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-sky-600 hover:bg-white"
                >
                  <div className="font-mono text-xl font-bold text-slate-900 tabular-nums">C.1 / C.2</div>
                  <div className="mt-1 text-xs font-semibold text-slate-800">Checklists y Dossier</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Verificación interactiva exportable</div>
                </button>
              </div>
            </div>
          )}

          {/* 1A. CÓMPUTOS, VOLUMETRÍA, ALCANCE Y MEMORIA DE CÁLCULO EETT */}
          {activeTab === 'computos_eett' && <Api653EettVolumetriaView />}

          {/* 1B. PARTIDAS NUEVAS EETT (GTEC-IM-ET-2023-009 Rev. 4 + API 653) */}
          {activeTab === 'partidas' && (
            <Api653NewPartidasView initialQuery={partidasQuerySeed} />
          )}

          {/* 2. SECCIONES 1-13 Y ANEXOS */}
          {activeTab === 'secciones' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
                  {(
                    [
                      ['all', 'Todas'],
                      ['seccion', 'Secciones 1–13'],
                      ['anexo', 'Anexos B–G'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSectionFilter(val)}
                      className={`rounded-md px-3 py-1.5 transition-colors ${
                        sectionFilter === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {filteredSections.length} elementos mostrados
                </div>
              </div>

              {filteredSections.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                  No tienes secciones guardadas en favoritos. Desactiva el filtro «Guardados» o guarda alguna con el ícono de marcador.
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
                  <div className="max-h-[560px] space-y-1 overflow-y-auto pr-1">
                    {filteredSections.map((sec) => {
                      const active = sec.id === activeSection.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setSelectedSectionId(sec.id)}
                          className={`w-full rounded-md border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-sky-600 bg-sky-50 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                            <span className={active ? 'text-sky-700' : 'text-slate-500'}>
                              {sec.code}
                            </span>
                            {isBookmarked('section', sec.id) && (
                              <BookmarkCheck className="h-3.5 w-3.5 text-sky-700" />
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-xs font-semibold text-slate-900">
                            {sec.shortLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <article className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-sky-700">
                          {activeSection.code} · {activeSection.scopeTag}
                        </div>
                        <h3 className="mt-0.5 text-base font-bold text-slate-900">
                          {activeSection.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void copyText(
                              activeSection.id,
                              `API 653 ${activeSection.code}: ${activeSection.title}\n${activeSection.summary}\nCriterio clave: ${activeSection.keyCriteria}`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                        >
                          {copiedId === activeSection.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedId === activeSection.id ? 'Copiado' : 'Copiar'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBookmark('section', activeSection.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                        >
                          {isBookmarked('section', activeSection.id) ? (
                            <BookmarkCheck className="h-3.5 w-3.5 text-sky-700" />
                          ) : (
                            <Bookmark className="h-3.5 w-3.5" />
                          )}
                          <span>{isBookmarked('section', activeSection.id) ? 'Guardado' : 'Guardar'}</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
                      {activeSection.summary}
                    </p>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-slate-900">Requisitos técnicos detallados</h4>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700">
                        {activeSection.technicalDetails.map((d, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-0.5 font-mono text-[10px] font-bold text-sky-700">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span>{d}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1.5 border-t border-slate-200 pt-3">
                      <h4 className="text-xs font-bold text-slate-900">Recursos y soportes requeridos</h4>
                      <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {activeSection.requiredResources.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                      <span className="font-bold">Criterio de aceptación / control: </span>
                      {activeSection.keyCriteria}
                    </div>

                    {activeSection.relatedFormulaIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-slate-500">Fórmulas vinculadas:</span>
                        {activeSection.relatedFormulaIds.map((fid) => {
                          const frm = API653_FORMULAS_DATA.find((f) => f.id === fid);
                          if (!frm) return null;
                          return (
                            <button
                              key={fid}
                              type="button"
                              onClick={() => {
                                if (frm.calculatorTab) {
                                  setActiveCalc(frm.calculatorTab);
                                  setActiveTab('calculadoras');
                                } else {
                                  setActiveTab('formulas');
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-50"
                            >
                              <Calculator className="h-3 w-3" />
                              <span>{frm.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {renderLinkedCodes(activeSection.linkedCodes)}

                    {/* Touch-friendly Previous / Next Section Navigation */}
                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
                      {(() => {
                        const idx = filteredSections.findIndex((s) => s.id === activeSection.id);
                        const prev = idx > 0 ? filteredSections[idx - 1] : null;
                        const next = idx >= 0 && idx < filteredSections.length - 1 ? filteredSections[idx + 1] : null;
                        return (
                          <>
                            <button
                              type="button"
                              disabled={!prev}
                              onClick={() => prev && setSelectedSectionId(prev.id)}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 active:scale-[0.98] hover:border-sky-600 disabled:opacity-40"
                            >
                              <ChevronLeft className="h-4 w-4" />
                              <span>{prev ? prev.code : 'Inicio'}</span>
                            </button>
                            <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500">
                              {idx + 1} / {filteredSections.length}
                            </span>
                            <button
                              type="button"
                              disabled={!next}
                              onClick={() => next && setSelectedSectionId(next.id)}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-sky-700 px-3 text-xs font-semibold text-white active:scale-[0.98] hover:bg-sky-800 disabled:opacity-40"
                            >
                              <span>{next ? next.code : 'Fin'}</span>
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </>
                        );
                      })()}
                    </div>
                  </article>
                </div>
              )}
            </div>
          )}

          {/* 3. CALCULADORAS RÁPIDAS */}
          {activeTab === 'calculadoras' && (
            <Api653QuickCalculators
              activeCalc={activeCalc}
              onChangeCalc={setActiveCalc}
              onOpenFullCalculator={onOpenApi653Calculator}
            />
          )}

          {/* 4. CATÁLOGO DE FÓRMULAS */}
          {activeTab === 'formulas' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                {formulaCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedFormulaCat(cat)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      selectedFormulaCat === cat
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {visibleFormulas.map((frm) => (
                  <div
                    key={frm.id}
                    className="flex flex-col justify-between space-y-3 rounded-lg border border-slate-200 bg-white p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-semibold text-sky-700">
                            {frm.sectionRef} · {frm.category}
                          </div>
                          <h4 className="mt-0.5 text-sm font-bold text-slate-900">{frm.title}</h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleBookmark('formula', frm.id)}
                          aria-label="Guardar fórmula"
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-sky-700"
                        >
                          {isBookmarked('formula', frm.id) ? (
                            <BookmarkCheck className="h-4 w-4 text-sky-700" />
                          ) : (
                            <Bookmark className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      <div className="space-y-1 rounded-md border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-900">
                        <div>
                          <span className="font-sans text-[10px] font-semibold text-slate-500">US: </span>
                          {frm.equationUs}
                        </div>
                        <div>
                          <span className="font-sans text-[10px] font-semibold text-slate-500">SI: </span>
                          {frm.equationSi}
                        </div>
                      </div>

                      <div className="space-y-1 text-[11px] text-slate-600">
                        {frm.variables.map((v) => (
                          <div key={v.symbol} className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1 last:border-b-0">
                            <span>
                              <strong className="font-mono text-slate-800">{v.symbol}</strong>: {v.desc}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-slate-400">
                              {v.unitUs} / {v.unitSi}
                            </span>
                          </div>
                        ))}
                      </div>

                      <p className="text-[11px] leading-relaxed text-slate-600">{frm.notes}</p>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => void copyText(frm.id, `${frm.title} (${frm.sectionRef})\nUS: ${frm.equationUs}\nSI: ${frm.equationSi}`)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-sky-700"
                      >
                        {copiedId === frm.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedId === frm.id ? 'Copiada' : 'Copiar ecuación'}</span>
                      </button>

                      {frm.calculatorTab ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCalc(frm.calculatorTab!);
                            setActiveTab('calculadoras');
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-800"
                        >
                          <Calculator className="h-3 w-3" />
                          <span>Calcular</span>
                        </button>
                      ) : (
                        onOpenApi653Calculator && (
                          <button
                            type="button"
                            onClick={() => onOpenApi653Calculator(4)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                          >
                            <span>Abrir en 5 Pasos</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. PROCEDIMIENTOS 8 ETAPAS */}
          {activeTab === 'procedimientos' && (
            <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
              <div className="space-y-1">
                {API653_PROCEDURES_DATA.map((st) => {
                  const doneCount = st.steps.filter((_, i) =>
                    checkedProcSteps.includes(`${st.id}:${i}`)
                  ).length;
                  const active = st.id === activeStage.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStageId(st.id)}
                      className={`w-full rounded-md border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-sky-600 bg-sky-50 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className={active ? 'text-sky-700' : 'text-slate-500'}>
                          {st.stageNum}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {doneCount}/{st.steps.length}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs font-semibold text-slate-900">
                        {st.title}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <div className="text-[11px] font-semibold text-sky-700">
                      {activeStage.stageNum} · {activeStage.normaRefs}
                    </div>
                    <h3 className="mt-0.5 text-base font-bold text-slate-900">
                      {activeStage.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckedProcSteps((prev) => {
                        const prefix = `${activeStage.id}:`;
                        const next = prev.filter((k) => !k.startsWith(prefix));
                        saveStringArray(STORAGE_PROC_STEPS, next);
                        return next;
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-sky-600 hover:text-sky-700"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Limpiar marcas</span>
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-slate-700">
                  <strong>Objetivo: </strong>
                  {activeStage.objective}
                </p>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-900">
                    Pasos de ejecución (interactivos, guardados en este navegador)
                  </div>
                  <div className="space-y-1.5">
                    {activeStage.steps.map((step, idx) => {
                      const key = `${activeStage.id}:${idx}`;
                      const checked = checkedProcSteps.includes(key);
                      return (
                        <label
                          key={key}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors ${
                            checked
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                              : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleProcStep(key)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-700"
                          />
                          <span className={checked ? 'line-through opacity-80' : ''}>
                            {step}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
                  <div className="rounded-md border border-slate-200 bg-white p-3 text-xs">
                    <div className="font-bold text-slate-900">Personal requerido</div>
                    <div className="mt-1 text-slate-600">{activeStage.requiredPersonnel}</div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-white p-3 text-xs">
                    <div className="font-bold text-slate-900">Entregables</div>
                    <div className="mt-1 text-slate-600">{activeStage.deliverables}</div>
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3 text-xs">
                  <div className="font-bold text-slate-900">Equipos, instrumentos y materiales</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">
                    {activeStage.equipmentAndMaterials.map((eq, i) => (
                      <li key={i}>{eq}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <span className="font-bold">Criterio de aceptación: </span>
                  {activeStage.acceptanceCriteria}
                </div>

                {renderLinkedCodes(activeStage.linkedCodes)}

                {/* Touch-friendly Previous / Next Stage Navigation */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
                  {(() => {
                    const idx = API653_PROCEDURES_DATA.findIndex((st) => st.id === activeStage.id);
                    const prev = idx > 0 ? API653_PROCEDURES_DATA[idx - 1] : null;
                    const next =
                      idx >= 0 && idx < API653_PROCEDURES_DATA.length - 1
                        ? API653_PROCEDURES_DATA[idx + 1]
                        : null;
                    return (
                      <>
                        <button
                          type="button"
                          disabled={!prev}
                          onClick={() => prev && setSelectedStageId(prev.id)}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 active:scale-[0.98] hover:border-sky-600 disabled:opacity-40"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          <span>{prev ? prev.stageNum : 'Inicio'}</span>
                        </button>
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500">
                          Etapa {idx + 1} / {API653_PROCEDURES_DATA.length}
                        </span>
                        <button
                          type="button"
                          disabled={!next}
                          onClick={() => next && setSelectedStageId(next.id)}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-sky-700 px-3 text-xs font-semibold text-white active:scale-[0.98] hover:bg-sky-800 disabled:opacity-40"
                        >
                          <span>{next ? next.stageNum : 'Fin'}</span>
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* 6. NORMATIVA Y TABLAS */}
          {activeTab === 'normativa' && (
            <div className="space-y-4">
              <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto rounded-lg bg-slate-100 p-1.5 touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {(
                  [
                    ['codigos', 'Normas de Referencia'],
                    ['tabla41', 'Tabla 4.1 (Esfuerzo S)'],
                    ['tabla42', 'Tabla 4.2 (Eficiencia E)'],
                    ['ndt', 'Matriz NDT (Anexo F)'],
                    ['fragil', 'Fractura Frágil (Fig. 5.1)'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setNormaSubTab(id)}
                    className={`min-h-[40px] shrink-0 snap-center whitespace-nowrap rounded-md px-3.5 text-xs font-semibold transition-colors ${
                      normaSubTab === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {normaSubTab === 'codigos' && (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Código</th>
                        <th className="px-3 py-2.5">Org.</th>
                        <th className="px-3 py-2.5">Título</th>
                        <th className="px-3 py-2.5">Aplicación en API 653</th>
                        <th className="px-3 py-2.5">Secciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {API653_REFERENCE_CODES.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-slate-900">
                            {row.code}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">{row.org}</td>
                          <td className="px-3 py-2.5 font-medium text-slate-800">{row.title}</td>
                          <td className="px-3 py-2.5 text-slate-600">{row.usageInApi653}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-sky-700">
                            {row.mandatorySections}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {normaSubTab === 'tabla41' && (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Material</th>
                        <th className="px-3 py-2.5">Estándar</th>
                        <th className="px-3 py-2.5 text-right">Fluencia (psi)</th>
                        <th className="px-3 py-2.5 text-right">S (psi)</th>
                        <th className="px-3 py-2.5 text-right">S (MPa)</th>
                        <th className="px-3 py-2.5">Observaciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {API653_TABLE_4_1_STRESS.map((row) => (
                        <tr key={row.material} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-slate-900">
                            {row.material}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">{row.standard}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                            {row.yieldPsi}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-sky-700">
                            {row.allowableSPsi.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                            {row.allowableSMpa}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{row.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {normaSubTab === 'tabla42' && (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Edición / Época</th>
                        <th className="px-3 py-2.5">Tipo de junta / construcción</th>
                        <th className="px-3 py-2.5 text-right">Factor E</th>
                        <th className="px-3 py-2.5">Notas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {API653_TABLE_4_2_EFFICIENCY.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-900">
                            {row.standardPeriod}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">{row.constructionType}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-sm font-bold tabular-nums text-sky-700">
                            {row.jointEfficiencyE.toFixed(2)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{row.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {normaSubTab === 'ndt' && (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Componente</th>
                        <th className="px-3 py-2.5">Junta / Zona</th>
                        <th className="px-3 py-2.5">Sección</th>
                        <th className="px-3 py-2.5">Métodos</th>
                        <th className="px-3 py-2.5">Extensión</th>
                        <th className="px-3 py-2.5">Criterio de aceptación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {API653_NDT_MATRIX.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-900">
                            {row.component}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">{row.weldOrArea}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-sky-700">
                            {row.sectionRef}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-slate-800">
                            {row.methods}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{row.extent}</td>
                          <td className="px-3 py-2.5 text-slate-600">{row.acceptanceBasis}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {normaSubTab === 'fragil' && (
                <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <GitBranch className="h-4 w-4 text-sky-700" />
                      <h4 className="text-sm font-bold text-slate-900">
                        Evaluador Interactivo de Fractura Frágil (API 653 Sec. 5 · Fig. 5.1)
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={resetBfTree}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reiniciar árbol</span>
                    </button>
                  </div>

                  {bfTrail.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      {bfTrail.map((item, idx) => (
                        <span key={idx}>
                          Paso {item.step}: <strong>{item.answer}</strong>
                          {idx < bfTrail.length - 1 ? ' →' : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  {bfResult ? (
                    <div
                      className={`rounded-lg border p-4 text-xs ${
                        bfResult.status === 'exempt'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                          : 'border-rose-300 bg-rose-50 text-rose-950'
                      }`}
                    >
                      <div className="text-sm font-bold">
                        {bfResult.status === 'exempt' ? 'Resultado: EXENTO' : 'Resultado: NO EXENTO'}
                      </div>
                      <p className="mt-1 leading-relaxed">{bfResult.text}</p>
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
                      <div className="text-[11px] font-semibold text-sky-700">
                        Paso {currentBfStep.stepNum} de 5 · {currentBfStep.criteria}
                      </div>
                      <p className="text-sm font-semibold text-slate-900">
                        {currentBfStep.question}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleBfAnswer('yes')}
                          className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Sí
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBfAnswer('no')}
                          className="rounded-md bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900"
                        >
                          No
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 7. DOCUMENTACIÓN Y CHECKLISTS */}
          {activeTab === 'documentacion' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto rounded-lg bg-slate-100 p-1.5 touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {(
                    [
                      ['C1', 'Anexo C.1 (En Servicio)'],
                      ['C2', 'Anexo C.2 (Fuera de Servicio)'],
                      ['DOSSIER', 'Dossier Sec. 13.2'],
                      ['FORMATOS', 'Formatos FMT-SGM'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDocSubTab(id)}
                      className={`min-h-[40px] shrink-0 snap-center whitespace-nowrap rounded-md px-3.5 text-xs font-semibold transition-colors ${
                        docSubTab === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {docSubTab !== 'FORMATOS' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleExportChecklistOfficial('pdf')}
                      disabled={exportBusy !== null}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-60"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>PDF Oficial</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportChecklistOfficial('docx')}
                      disabled={exportBusy !== null}
                      className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-60"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Word Oficial</span>
                    </button>
                    <button
                      type="button"
                      onClick={exportChecklistTxt}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>TXT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Imprimir</span>
                    </button>
                  </div>
                )}
              </div>

              {docSubTab === 'FORMATOS' ? (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Código FMT</th>
                        <th className="px-3 py-2.5">Documento</th>
                        <th className="px-3 py-2.5">Disciplina</th>
                        <th className="px-3 py-2.5">Normativa</th>
                        <th className="px-3 py-2.5">Propósito</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {API653_DOC_FORMATS.map((fmt) => (
                        <tr key={fmt.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-sky-700">
                            {fmt.code}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">{fmt.title}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                            {fmt.discipline}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-slate-600">
                            {fmt.normaRef}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{fmt.purpose}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <CheckSquare className="h-4 w-4 text-sky-700" />
                      <span>
                        Avance verificado:{' '}
                        <span className="font-mono tabular-nums">
                          {checklistByGroup.filter((i) => checkedItems.includes(i.id)).length} /{' '}
                          {checklistByGroup.length}
                        </span>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const groupIds = new Set(checklistByGroup.map((i) => i.id));
                        setCheckedItems((prev) => {
                          const next = prev.filter((id) => !groupIds.has(id));
                          saveStringArray(STORAGE_CHECKLIST, next);
                          return next;
                        });
                      }}
                      className="text-[11px] font-semibold text-slate-500 hover:text-sky-700"
                    >
                      Desmarcar todo
                    </button>
                  </div>

                  <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                    {checklistByGroup.map((item) => {
                      const done = checkedItems.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex cursor-pointer items-start gap-3 px-3.5 py-3 text-xs transition-colors ${
                            done ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={() => toggleChecklist(item.id)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-700"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span className="font-mono font-bold text-sky-700">
                                {item.codeRef}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{item.category}</span>
                            </div>
                            <div className={`mt-0.5 font-medium ${done ? 'text-emerald-950 line-through' : 'text-slate-900'}`}>
                              {item.description}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              Acción: {item.verifyAction}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 8. GLOSARIO TÉCNICO */}
          {activeTab === 'glosario' && (
            <div className="space-y-4">
              <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto rounded-lg bg-slate-100 p-1.5 touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {glossaryCats.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setGlossaryCat(cat)}
                    className={`min-h-[40px] shrink-0 snap-center whitespace-nowrap rounded-md px-3.5 text-xs font-semibold transition-colors ${
                      glossaryCat === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {visibleGlossary.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No hay términos guardados en esta categoría.
                  </div>
                ) : (
                  visibleGlossary.map((g) => (
                    <div key={g.id} className="flex items-start justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <h4 className="text-sm font-bold text-slate-900">
                            {g.term}
                            {g.abbr && (
                              <span className="ml-1.5 font-mono text-xs font-semibold text-sky-700">
                                ({g.abbr})
                              </span>
                            )}
                          </h4>
                          <span className="text-[11px] text-slate-500">
                            {g.category} · {g.sectionRef}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {g.definition}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleBookmark('term', g.id)}
                        aria-label="Guardar término"
                        className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-sky-700"
                      >
                        {isBookmarked('term', g.id) ? (
                          <BookmarkCheck className="h-4 w-4 text-sky-700" />
                        ) : (
                          <Bookmark className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
          {/* 2B. GALERÍA COMPLETA DE ESQUEMAS TÉCNICOS (14 LÁMINAS API 653) */}
          {activeTab === 'esquemas' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Esquemas y Planos Técnicos API 653 ({ALL_MEASUREMENT_DIAGRAM_CATALOG.length} láminas)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Toca cualquier lámina para abrirla a pantalla completa con zoom táctil (pellizcar / doble toque), arrastre y deslizamiento entre esquemas.
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1 self-start rounded-lg bg-slate-100 p-1">
                  {(['US', 'SI'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setDiagramUnits(u)}
                      className={`min-h-[40px] rounded-md px-3.5 text-xs font-semibold transition-colors ${
                        diagramUnits === u ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {u === 'US' ? 'US (in/ft)' : 'SI (mm/m)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto rounded-lg bg-slate-100 p-1.5 touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {(
                  [
                    ['all', `Todos (${ALL_MEASUREMENT_DIAGRAM_CATALOG.length})`],
                    ['general', 'General / Anclajes'],
                    ['envolvente', 'Envolvente / Picaduras'],
                    ['fondo', 'Fondo / Zona Crítica'],
                    ['asentamientos', 'Asentamientos / Plomada'],
                    ['soldaduras', 'Soldaduras / Hot Tap'],
                  ] as const
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDiagramCategory(cat)}
                    className={`min-h-[40px] shrink-0 snap-center whitespace-nowrap rounded-md px-3.5 text-xs font-semibold transition-colors ${
                      diagramCategory === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {filteredDiagrams.map((entry, idx) => {
                  const meta = getMeasurementDiagramMeta(entry.variant, diagramUnits);
                  const vb = meta.viewBox.split(/\s+/).map(Number);
                  const vbW = vb[2] || 600;
                  const vbH = vb[3] || 240;
                  return (
                    <div
                      key={entry.variant}
                      className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-sky-400"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-mono font-bold text-sky-700">
                              Lámina {idx + 1}/{filteredDiagrams.length}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{entry.sectionRef}</span>
                          </div>
                          <h4 className="mt-0.5 text-xs font-bold leading-snug text-slate-900">
                            {entry.shortTitle}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => setGalleryModalVariant(entry.variant)}
                          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-sky-700 px-3 text-xs font-semibold text-white active:scale-[0.98] hover:bg-sky-800"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>Abrir</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setGalleryModalVariant(entry.variant)}
                        className="mt-2.5 block w-full cursor-zoom-in rounded-lg border border-slate-200 bg-slate-50/50 p-2 text-left transition-colors active:scale-[0.995] hover:border-sky-400"
                        aria-label={`Abrir esquema completo: ${entry.shortTitle}`}
                      >
                        <div className="mx-auto w-full" style={{ aspectRatio: `${vbW} / ${vbH}` }}>
                          <Api653MeasurementDiagramSvg
                            variant={entry.variant}
                            unitSystem={diagramUnits}
                            tankTag="TK-REF"
                            className="pointer-events-none block h-full w-full select-none"
                          />
                        </div>
                      </button>

                      <div className="mt-2.5 space-y-1 text-[11px] text-slate-600">
                        <p className="line-clamp-2 leading-snug">{meta.subtitle}</p>
                        <div className="pt-1 text-slate-700">
                          <strong className="font-semibold text-slate-900">Zona:</strong> {meta.targetZone}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Touch Slide-Up Bottom Sheet Menu (Mobile / Tablet) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-[75] flex flex-col justify-end bg-slate-950/60 backdrop-blur-[2px] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación Compendio API 653"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-slate-200 bg-white p-4 pb-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300" />
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Compendio Maestro API 653</h3>
                <p className="text-[11px] text-slate-500">Selecciona una sección para navegar</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-slate-700"
                aria-label="Cerrar menú"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[64px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors active:scale-[0.98] ${
                      active
                        ? 'border-sky-700 bg-sky-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.count && (
                        <span
                          className={`font-mono text-[11px] font-semibold tabular-nums ${
                            active ? 'text-sky-100' : 'text-slate-400'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </div>
                    <span className="mt-1.5 text-xs font-bold leading-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <div className="rounded-lg bg-slate-50 p-2.5 text-[11px]">
                <div className="flex justify-between font-semibold text-slate-700">
                  <span>Checklist C.1</span>
                  <span className="font-mono tabular-nums">{c1Done}/{c1Total}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-emerald-600"
                    style={{ width: `${c1Total ? (c1Done / c1Total) * 100 : 0}%` }}
                  />
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5 text-[11px]">
                <div className="flex justify-between font-semibold text-slate-700">
                  <span>Checklist C.2</span>
                  <span className="font-mono tabular-nums">{c2Done}/{c2Total}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-sky-600"
                    style={{ width: `${c2Total ? (c2Done / c2Total) * 100 : 0}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Touch-Interactive Gallery Lightbox (All 14 Diagrams) */}
      {galleryModalVariant && galleryIndex >= 0 && (() => {
        const entry = filteredDiagrams[galleryIndex];
        const meta = getMeasurementDiagramMeta(entry.variant, diagramUnits);
        return (
          <div
            className="fixed inset-0 z-[80] flex items-stretch justify-stretch bg-slate-950/95 p-0"
            role="dialog"
            aria-modal="true"
            aria-label={`Visor táctil: ${meta.title}`}
            onClick={() => setGalleryModalVariant(null)}
          >
            <div
              className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-3 py-2.5 text-white sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-sky-300">
                    <span className="font-mono tabular-nums">
                      Lámina {galleryIndex + 1} / {filteredDiagrams.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{entry.sectionRef}</span>
                  </div>
                  <h3 className="truncate text-sm font-bold">{entry.shortTitle}</h3>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDiagramUnits((u) => (u === 'US' ? 'SI' : 'US'))}
                    className="min-h-[42px] rounded-lg border border-slate-600 bg-slate-800 px-3 font-mono text-xs font-bold text-white active:scale-[0.98] hover:bg-slate-700"
                  >
                    {diagramUnits}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryModalVariant(null)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3.5 text-xs font-bold text-white active:scale-[0.98] hover:bg-rose-700"
                  >
                    <X className="h-4 w-4" />
                    <span>Cerrar</span>
                  </button>
                </div>
              </div>

              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-slate-100 p-2 sm:p-4">
                <TouchInteractiveViewer
                  resetKey={`${entry.variant}-${diagramUnits}`}
                  onPrev={filteredDiagrams.length > 1 ? goGalleryPrev : undefined}
                  onNext={filteredDiagrams.length > 1 ? goGalleryNext : undefined}
                  counterLabel={`${galleryIndex + 1} / ${filteredDiagrams.length}`}
                  hintText="Pellizca o doble toque para zoom · Desliza para cambiar lámina"
                >
                  <Api653MeasurementDiagramSvg
                    variant={entry.variant}
                    unitSystem={diagramUnits}
                    tankTag="TK-REF"
                    className="pointer-events-none block h-full max-h-full w-full max-w-full select-none"
                  />
                </TouchInteractiveViewer>

                <div className="grid shrink-0 grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="font-bold text-slate-900">Zona: </span>
                    {meta.targetZone}
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="font-bold text-slate-900">Qué medir: </span>
                    {meta.points}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Full-screen Touch-Interactive Modal for Tank Cross-Section Map */}
      {tankMapExpanded && (
        <div
          className="fixed inset-0 z-[80] flex items-stretch justify-stretch bg-slate-950/95 p-0"
          role="dialog"
          aria-modal="true"
          aria-label="Mapa estructural ampliado API 653"
          onClick={() => setTankMapExpanded(false)}
        >
          <div
            className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-3 py-2.5 text-white sm:px-5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold">Mapa Estructural Interactivo — Tanque API 653</h3>
                <p className="hidden text-xs text-slate-300 sm:block">Pellizca para zoom o selecciona cualquier zona debajo.</p>
              </div>
              <button
                type="button"
                onClick={() => setTankMapExpanded(false)}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3.5 text-xs font-bold text-white active:scale-[0.98] hover:bg-rose-700"
              >
                <X className="h-4 w-4" />
                <span>Cerrar</span>
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden bg-slate-100 p-2 sm:p-4">
              <TouchInteractiveViewer
                allowInteractiveChildren
                hintText="Pellizca o doble toque para zoom · Arrastra para mover"
              >
                <svg
                  viewBox="-14 10 492 246"
                  preserveAspectRatio="xMidYMid meet"
                  className="block h-full max-h-full w-full max-w-full select-none"
                  role="img"
                  aria-label="Mapa ampliado de zonas del tanque API 653"
                >
                  <rect
                    x="50"
                    y="206"
                    width="360"
                    height="28"
                    rx="3"
                    onClick={() => setSelectedZoneId('cimentacion')}
                    className={`cursor-pointer transition-colors ${selectedZoneId === 'cimentacion' ? 'fill-sky-200 stroke-sky-700' : 'fill-slate-200 stroke-slate-400 hover:fill-sky-100'}`}
                    strokeWidth="2"
                  />
                  <text x="230" y="224" textAnchor="middle" className="pointer-events-none fill-slate-800 text-[11px] font-semibold">
                    Cimentación / Anillo / Anexo B
                  </text>
                  <rect
                    x="72"
                    y="194"
                    width="316"
                    height="12"
                    onClick={() => setSelectedZoneId('fondo')}
                    className={`cursor-pointer transition-colors ${selectedZoneId === 'fondo' ? 'fill-sky-500 stroke-sky-800' : 'fill-slate-400 stroke-slate-600 hover:fill-sky-400'}`}
                    strokeWidth="1.5"
                  />
                  <rect
                    x="80"
                    y="70"
                    width="300"
                    height="124"
                    onClick={() => setSelectedZoneId('envolvente')}
                    className={`cursor-pointer transition-colors ${selectedZoneId === 'envolvente' ? 'fill-sky-100 stroke-sky-700' : 'fill-white stroke-slate-500 hover:fill-sky-50'}`}
                    strokeWidth="2"
                  />
                  <line x1="80" y1="101" x2="380" y2="101" stroke="#cbd5e1" strokeDasharray="4 4" />
                  <line x1="80" y1="132" x2="380" y2="132" stroke="#cbd5e1" strokeDasharray="4 4" />
                  <line x1="80" y1="163" x2="380" y2="163" stroke="#cbd5e1" strokeDasharray="4 4" />
                  <text x="230" y="138" textAnchor="middle" className="pointer-events-none fill-slate-800 text-[12px] font-bold">
                    Envolvente / Virolas (t_min · H_max)
                  </text>
                  <text x="230" y="155" textAnchor="middle" className="pointer-events-none fill-slate-500 text-[10px]">
                    Sec. 4.3 · 5 · 9 · 10.5
                  </text>
                  <polygon
                    points="74,70 230,26 386,70"
                    onClick={() => setSelectedZoneId('techo')}
                    className={`cursor-pointer transition-colors ${selectedZoneId === 'techo' ? 'fill-sky-300 stroke-sky-800' : 'fill-slate-200 stroke-slate-500 hover:fill-sky-100'}`}
                    strokeWidth="2"
                  />
                  <text x="230" y="60" textAnchor="middle" className="pointer-events-none fill-slate-800 text-[11px] font-semibold">
                    Techo / Sellos (≥ 0.090&quot;)
                  </text>
                  <rect
                    x="80"
                    y="184"
                    width="28"
                    height="16"
                    onClick={() => setSelectedZoneId('zona_critica')}
                    className={`cursor-pointer transition-colors ${selectedZoneId === 'zona_critica' ? 'fill-amber-400 stroke-amber-800' : 'fill-amber-200 stroke-amber-600 hover:fill-amber-300'}`}
                    strokeWidth="1.5"
                  />
                  <rect
                    x="352"
                    y="184"
                    width="28"
                    height="16"
                    onClick={() => setSelectedZoneId('zona_critica')}
                    className={`cursor-pointer transition-colors ${selectedZoneId === 'zona_critica' ? 'fill-amber-400 stroke-amber-800' : 'fill-amber-200 stroke-amber-600 hover:fill-amber-300'}`}
                    strokeWidth="1.5"
                  />
                  <line x1="56" y1="191" x2="78" y2="191" stroke="#b45309" strokeWidth="1.2" />
                  <text x="53" y="194" textAnchor="end" className="pointer-events-none fill-amber-900 text-[10px] font-bold">
                    Zona 3&quot;
                  </text>
                  <rect
                    x="380"
                    y="148"
                    width="36"
                    height="20"
                    rx="2"
                    onClick={() => setSelectedZoneId('boquillas')}
                    className={`cursor-pointer transition-colors ${selectedZoneId === 'boquillas' ? 'fill-sky-500 stroke-sky-800' : 'fill-slate-300 stroke-slate-600 hover:fill-sky-300'}`}
                    strokeWidth="1.5"
                  />
                  <text x="422" y="161" textAnchor="start" className="pointer-events-none fill-slate-800 text-[10px] font-semibold">
                    Boquilla
                  </text>
                </svg>
              </TouchInteractiveViewer>

              {/* Touch-friendly Zone Selector Pills right below the map */}
              <div className="flex shrink-0 snap-x gap-1.5 overflow-x-auto pb-0.5 touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {API653_TANK_ZONES.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setSelectedZoneId(z.id)}
                    className={`min-h-[38px] shrink-0 snap-center whitespace-nowrap rounded-lg border px-3 text-[11px] font-semibold transition-colors ${
                      selectedZoneId === z.id
                        ? 'border-sky-700 bg-sky-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              <div className="shrink-0 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <strong>{activeZone.label}:</strong> {activeZone.criticalRule}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Offscreen SVG capture container for official Word & PDF diagram embedding */}
      {exportBusy && (exportBusy === 'pdf' || exportBusy === 'docx') && (
        <div
          ref={exportCaptureRef}
          aria-hidden="true"
          className="pointer-events-none fixed -left-[9999px] top-0 h-auto w-[900px] opacity-0"
        >
          {ALL_MEASUREMENT_DIAGRAM_CATALOG.map((entry) => (
            <Api653MeasurementDiagramSvg
              key={entry.variant}
              variant={entry.variant}
              unitSystem={diagramUnits}
              tankTag="TK-REF"
              svgId={`export-svg-${entry.variant}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
