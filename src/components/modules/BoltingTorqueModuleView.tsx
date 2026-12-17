import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Database,
  Download,
  FileText,
  Info,
  Pause,
  Play,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { INSTITUTIONAL_META, TankId } from '../../data/activitiesData';
import {
  AssemblyCategory,
  BOLT_MATERIALS,
  BOLT_SIZES_IMPERIAL,
  BOLT_SIZES_METRIC,
  CATEGORY_LABELS,
  FLANGE_ASSEMBLY_MAP,
  GASKET_TYPES,
  GUATIRE_FIELD_PRESETS,
  GuatireBoltingPreset,
  LUBRICANTS,
  PCC1_ALIGNMENT_TOLERANCES,
  TIGHTENING_STAGES,
  TORQUE_TOOL_ACCURACY,
} from '../../data/boltingTorqueData';
import {
  InsertAddonType,
  SavedTorqueLogRecord,
  SequenceMode,
  StressMode,
  TorqueCalculationInput,
  TorqueUnit,
  buildBoltingCatalogCsv,
  computeBoltTorque,
  createDefaultTorqueInput,
  formatTorqueByUnit,
  formatTorqueNum,
  generateBoltSequence,
  loadSavedTorqueLogs,
  saveTorqueLogs,
} from '../../utils/boltingTorqueEngine';
import {
  exportBoltingTorquePdf,
  renderSvgElementToPngDataUrl,
} from '../../utils/boltingTorquePdfExport';
import { BoltFlangeSequenceSvg } from '../BoltFlangeSequenceSvg';
import { T2307RetorqueSheetView } from './T2307RetorqueSheetView';

export interface BoltingTorqueModuleViewProps {
  initialTankId?: TankId;
  activeUserName?: string;
  todayYmd?: string;
}

type ModuleTab = 'hoja_t2307' | 'calculo' | 'catalogo' | 'materiales' | 'retorqueo' | 'registros';
type DiagramStageId = '0' | '1' | '2' | '3' | '4' | 'disassembly';

const TANK_OPTIONS: TankId[] = [
  'T-23-01',
  'T-23-02',
  'T-23-03',
  'T-23-04',
  'T-23-05',
  'T-23-06',
  'T-23-07',
  'T-23-08',
];

const CATEGORY_ORDER: AssemblyCategory[] = [
  'manhole_cuerpo',
  'manhole_techo',
  'cleanout',
  'brida_b165',
  'brida_b1647',
  'valvula',
  'techo_accesorio',
  'anclaje',
];

const RETORQUE_STATUS_CYCLE: SavedTorqueLogRecord['retorqueStatus'][] = [
  'Pendiente retorque',
  'Retorqueado 24 h',
  'No requiere retorque',
];

const ALL_ASSEMBLIES = Object.values(FLANGE_ASSEMBLY_MAP);

function getDefaultYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function BoltingTorqueModuleView({
  initialTankId = 'T-23-01',
  activeUserName = INSTITUTIONAL_META.residente,
  todayYmd,
}: BoltingTorqueModuleViewProps) {
  const resolvedToday = todayYmd || getDefaultYmd();
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [activeTab, setActiveTab] = useState<ModuleTab>('hoja_t2307');
  const [unit, setUnit] = useState<TorqueUnit>('ft-lb');
  const [input, setInput] = useState<TorqueCalculationInput>(() =>
    createDefaultTorqueInput('mh_shell_24_api650')
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>('gt_t2301_mh24');
  const [assemblyFilter, setAssemblyFilter] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<AssemblyCategory | 'all'>('all');

  // Diagram state
  const [diagramStage, setDiagramStage] = useState<DiagramStageId>('3');
  const [activeStep, setActiveStep] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showStarLines, setShowStarLines] = useState<boolean>(true);
  const [checkedSteps, setCheckedSteps] = useState<Set<number>>(() => new Set());

  // Catalog tab state
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [catalogCategory, setCatalogCategory] = useState<AssemblyCategory | 'all'>('all');
  const [catalogMaterialOverride, setCatalogMaterialOverride] = useState<string>('');
  const [catalogLubricantOverride, setCatalogLubricantOverride] = useState<string>('');

  // Field log / PDF form metadata
  const [tankId, setTankId] = useState<TankId>(initialTankId);
  const [equipmentTag, setEquipmentTag] = useState<string>('MH-24-N / S');
  const [otCode, setOtCode] = useState<string>('');
  const [wrenchSerial, setWrenchSerial] = useState<string>('');
  const [wrenchCalDue, setWrenchCalDue] = useState<string>('');
  const [technician, setTechnician] = useState<string>('');
  const [inspector, setInspector] = useState<string>(activeUserName);
  const [retorqueStatus, setRetorqueStatus] =
    useState<SavedTorqueLogRecord['retorqueStatus']>('Pendiente retorque');
  const [notes, setNotes] = useState<string>('');

  const [savedLogs, setSavedLogs] = useState<SavedTorqueLogRecord[]>(() => loadSavedTorqueLogs());
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const result = useMemo(() => computeBoltTorque(input), [input]);

  const sequenceMode: SequenceMode =
    diagramStage === 'disassembly'
      ? 'disassembly'
      : diagramStage === '4'
        ? 'circular'
        : 'crisscross';

  const rectAspect = useMemo(() => {
    if (result.assembly.rectWidthIn && result.assembly.rectHeightIn) {
      return result.assembly.rectWidthIn / result.assembly.rectHeightIn;
    }
    return 1.35;
  }, [result.assembly.rectWidthIn, result.assembly.rectHeightIn]);

  const sequencePoints = useMemo(
    () =>
      generateBoltSequence(
        result.boltCount,
        result.assembly.patternShape,
        sequenceMode,
        rectAspect
      ),
    [result.boltCount, result.assembly.patternShape, sequenceMode, rectAspect]
  );

  const activePoint = useMemo(() => {
    if (activeStep <= 0) return null;
    return sequencePoints.find((p) => p.step === activeStep) ?? null;
  }, [sequencePoints, activeStep]);

  const nextPoint = useMemo(() => {
    if (activeStep <= 0 || activeStep >= result.boltCount) return null;
    return sequencePoints.find((p) => p.step === activeStep + 1) ?? null;
  }, [sequencePoints, activeStep, result.boltCount]);

  // Step playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveStep((prev) => {
        if (prev >= result.boltCount) {
          setIsPlaying(false);
          return result.boltCount;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying, result.boltCount]);

  // Auto-dismiss feedback banner
  useEffect(() => {
    if (!feedbackBanner) return;
    const t = window.setTimeout(() => setFeedbackBanner(null), 4500);
    return () => window.clearTimeout(t);
  }, [feedbackBanner]);

  const activeRoundObj = useMemo(() => {
    if (diagramStage === 'disassembly') return null;
    const idx = Number(diagramStage);
    return result.rounds[idx] ?? result.rounds[3];
  }, [diagramStage, result.rounds]);

  const diagramTargetTorqueLabel =
    diagramStage === 'disassembly'
      ? 'AFLOJAR'
      : formatTorqueByUnit(activeRoundObj ? activeRoundObj.torque : result.finalTorque, unit);

  const diagramRoundLabel =
    diagramStage === 'disassembly'
      ? 'Desmontaje seguro'
      : activeRoundObj
        ? activeRoundObj.label
        : 'Ronda 3 · 100%';

  const filteredAssembliesForSelect = useMemo(() => {
    const q = assemblyFilter.trim().toLowerCase();
    return ALL_ASSEMBLIES.filter((asm) => {
      if (selectedCategoryFilter !== 'all' && asm.category !== selectedCategoryFilter) return false;
      if (!q) return true;
      return (
        asm.name.toLowerCase().includes(q) ||
        asm.code.toLowerCase().includes(q) ||
        asm.nominalSize.toLowerCase().includes(q) ||
        asm.subType.toLowerCase().includes(q) ||
        asm.standardRef.toLowerCase().includes(q)
      );
    });
  }, [assemblyFilter, selectedCategoryFilter]);

  const groupedAssemblies = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      label: CATEGORY_LABELS[cat],
      items: filteredAssembliesForSelect.filter((a) => a.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [filteredAssembliesForSelect]);

  // Precomputed catalog rows (filtered)
  const catalogRows = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return ALL_ASSEMBLIES.filter((asm) => {
      if (catalogCategory !== 'all' && asm.category !== catalogCategory) return false;
      if (!q) return true;
      return (
        asm.name.toLowerCase().includes(q) ||
        asm.code.toLowerCase().includes(q) ||
        asm.nominalSize.toLowerCase().includes(q) ||
        asm.dnLabel.toLowerCase().includes(q) ||
        asm.ratingClass.toLowerCase().includes(q) ||
        asm.subType.toLowerCase().includes(q) ||
        asm.standardRef.toLowerCase().includes(q) ||
        asm.boltSizeId.toLowerCase().includes(q)
      );
    }).map((asm) => {
      const cfg = createDefaultTorqueInput(asm.id);
      if (catalogMaterialOverride) cfg.materialId = catalogMaterialOverride;
      if (catalogLubricantOverride) cfg.lubricantId = catalogLubricantOverride;
      return { asm, calc: computeBoltTorque(cfg) };
    });
  }, [catalogSearch, catalogCategory, catalogMaterialOverride, catalogLubricantOverride]);

  const handleSelectAssembly = (assemblyId: string) => {
    const next = createDefaultTorqueInput(assemblyId);
    setInput(next);
    setSelectedPresetId('');
    setActiveStep(0);
    setIsPlaying(false);
    setCheckedSteps(new Set());
    const asm = FLANGE_ASSEMBLY_MAP[assemblyId];
    if (asm) {
      setEquipmentTag(asm.code);
      setNotes(asm.notes);
    }
  };

  const handleApplyPreset = (preset: GuatireBoltingPreset) => {
    const next = createDefaultTorqueInput(preset.assemblyId);
    if (preset.boltCountOverride) next.boltCount = preset.boltCountOverride;
    next.materialId = preset.materialId;
    next.gasketId = preset.gasketId;
    next.lubricantId = preset.lubricantId;
    setInput(next);
    setSelectedPresetId(preset.id);
    setTankId(preset.tankId);
    setEquipmentTag(preset.tag);
    setNotes(preset.extraNote);
    setActiveStep(0);
    setIsPlaying(false);
    setCheckedSteps(new Set());
  };

  const handleToggleBolt = (step: number) => {
    setCheckedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(step)) {
        next.delete(step);
      } else {
        next.add(step);
      }
      return next;
    });
  };

  const handleStageChange = (stage: DiagramStageId) => {
    setDiagramStage(stage);
    setActiveStep(0);
    setIsPlaying(false);
    setCheckedSteps(new Set());
  };

  const handleExportCsv = () => {
    try {
      const csv = buildBoltingCatalogCsv(
        catalogRows.map((r) => r.asm),
        {
          materialId: catalogMaterialOverride || undefined,
          lubricantId: catalogLubricantOverride || undefined,
        }
      );
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Base_Datos_Tornilleria_Torque_API650_653_${resolvedToday}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        kind: 'success',
        text: `Catálogo exportado en CSV (${catalogRows.length} juntas).`,
      });
    } catch {
      setFeedbackBanner({
        kind: 'error',
        text: 'No se pudo generar el archivo CSV en este navegador.',
      });
    }
  };

  const handleExportPdf = async (overrideRecord?: SavedTorqueLogRecord) => {
    setIsExportingPdf(true);
    try {
      const targetResult = overrideRecord
        ? computeBoltTorque(overrideRecord.inputSnapshot)
        : result;
      const shouldEmbedLiveSvg = !overrideRecord && activeTab === 'calculo';
      const diagramPngDataUrl = shouldEmbedLiveSvg
        ? await renderSvgElementToPngDataUrl(svgRef.current)
        : null;

      const fileName = await exportBoltingTorquePdf(targetResult, {
        tankId: overrideRecord ? overrideRecord.tankId : tankId,
        equipmentTag: overrideRecord ? overrideRecord.equipmentTag : equipmentTag,
        otCode: overrideRecord ? overrideRecord.otCode : otCode,
        dateYmd: overrideRecord ? overrideRecord.dateYmd : resolvedToday,
        wrenchSerial: overrideRecord ? overrideRecord.wrenchSerial : wrenchSerial,
        wrenchCalDue: overrideRecord ? overrideRecord.wrenchCalDue : wrenchCalDue,
        technician: overrideRecord ? overrideRecord.technician : technician,
        inspector: overrideRecord ? overrideRecord.inspector : inspector,
        retorqueStatus: overrideRecord ? overrideRecord.retorqueStatus : retorqueStatus,
        notes: overrideRecord ? overrideRecord.notes : notes,
        unit,
        diagramPngDataUrl,
      });
      setFeedbackBanner({
        kind: 'success',
        text: `Protocolo PDF descargado: ${fileName}`,
      });
    } catch {
      setFeedbackBanner({
        kind: 'error',
        text: 'No se pudo exportar el PDF del protocolo de torqueo.',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    const record: SavedTorqueLogRecord = {
      id: `tq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAtIso: new Date().toISOString(),
      dateYmd: resolvedToday,
      tankId,
      equipmentTag: equipmentTag.trim() || result.assembly.code,
      otCode: otCode.trim(),
      assemblyId: result.assembly.id,
      assemblyName: result.assembly.name,
      boltSummary: `${result.boltCount} × ${result.bolt.label}`,
      wrenchAfLabel: `${result.bolt.heavyHexNutAfLabel} (${result.bolt.heavyHexNutAfMm} mm)`,
      materialCode: result.material.shortName,
      gasketName: result.gasket.shortName,
      lubricantShort: result.lubricant.shortName,
      kFactor: result.effectiveK,
      finalTorqueFtLb: result.finalTorque.ftLb,
      finalTorqueNm: result.finalTorque.nM,
      finalTorqueKgfM: result.finalTorque.kgfM,
      selectedYieldPct: result.selectedYieldPct,
      governingFactor: result.governingFactor,
      studLengthLabel: result.studLength.recommendedLabel,
      wrenchSerial: wrenchSerial.trim(),
      wrenchCalDue: wrenchCalDue.trim(),
      technician: technician.trim(),
      inspector: inspector.trim() || activeUserName,
      retorqueStatus,
      notes: notes.trim(),
      inputSnapshot: { ...input },
    };
    const updated = [record, ...savedLogs];
    setSavedLogs(updated);
    saveTorqueLogs(updated);
    setFeedbackBanner({
      kind: 'success',
      text: `Registro guardado localmente para ${record.tankId} · ${record.equipmentTag}.`,
    });
  };

  const handleCycleRetorqueStatus = (id: string) => {
    const updated = savedLogs.map((log) => {
      if (log.id !== id) return log;
      const idx = RETORQUE_STATUS_CYCLE.indexOf(log.retorqueStatus);
      const nextStatus = RETORQUE_STATUS_CYCLE[(idx + 1) % RETORQUE_STATUS_CYCLE.length];
      return { ...log, retorqueStatus: nextStatus };
    });
    setSavedLogs(updated);
    saveTorqueLogs(updated);
  };

  const handleLoadLog = (log: SavedTorqueLogRecord) => {
    setInput({ ...log.inputSnapshot });
    setTankId(log.tankId);
    setEquipmentTag(log.equipmentTag);
    setOtCode(log.otCode);
    setWrenchSerial(log.wrenchSerial);
    setWrenchCalDue(log.wrenchCalDue);
    setTechnician(log.technician);
    setInspector(log.inspector);
    setRetorqueStatus(log.retorqueStatus);
    setNotes(log.notes);
    setSelectedPresetId('');
    setActiveStep(0);
    setIsPlaying(false);
    setCheckedSteps(new Set());
    setActiveTab('calculo');
    setFeedbackBanner({
      kind: 'info',
      text: `Cargado cálculo guardado: ${log.tankId} · ${log.equipmentTag}.`,
    });
  };

  const handleDeleteLog = (id: string) => {
    const updated = savedLogs.filter((l) => l.id !== id);
    setSavedLogs(updated);
    saveTorqueLogs(updated);
    setPendingDeleteId(null);
    setFeedbackBanner({
      kind: 'info',
      text: 'Registro de torqueo eliminado.',
    });
  };

  const handleOpenT2307InCalculator = (payload: {
    assemblyId: string;
    materialId: string;
    gasketId: string;
    lubricantId: string;
    tag: string;
    note: string;
  }) => {
    const next = createDefaultTorqueInput(payload.assemblyId);
    next.materialId = payload.materialId;
    next.gasketId = payload.gasketId;
    next.lubricantId = payload.lubricantId;
    setInput(next);
    setSelectedPresetId('');
    setTankId('T-23-07');
    setEquipmentTag(payload.tag);
    setNotes(payload.note);
    setActiveStep(0);
    setIsPlaying(false);
    setCheckedSteps(new Set());
    setActiveTab('calculo');
    setFeedbackBanner({
      kind: 'info',
      text: `Junta cargada en la calculadora: ${payload.tag}.`,
    });
  };

  const tabs: Array<{ id: ModuleTab; label: string; icon: React.ReactNode }> = [
    { id: 'hoja_t2307', label: 'Hoja T23-07 (Hoy)', icon: <ClipboardCheck className="h-4 w-4 shrink-0" /> },
    { id: 'calculo', label: 'Calculadora y Secuencia', icon: <Calculator className="h-4 w-4 shrink-0" /> },
    { id: 'catalogo', label: `Base de Datos (${ALL_ASSEMBLIES.length})`, icon: <Database className="h-4 w-4 shrink-0" /> },
    { id: 'materiales', label: 'Tornillería y K', icon: <Wrench className="h-4 w-4 shrink-0" /> },
    { id: 'retorqueo', label: 'Protocolo de Retorqueo', icon: <BookOpen className="h-4 w-4 shrink-0" /> },
    { id: 'registros', label: `Registro de Campo (${savedLogs.length})`, icon: <ClipboardList className="h-4 w-4 shrink-0" /> },
  ];

  const odLabel =
    result.assembly.patternShape === 'rectangular'
      ? `${result.assembly.rectWidthIn}" × ${result.assembly.rectHeightIn}"`
      : `${result.assembly.flangeOdIn}" (${Math.round(result.assembly.flangeOdIn * 25.4)} mm)`;

  const bcLabel =
    result.assembly.patternShape === 'rectangular'
      ? `${result.boltCount} pernos perimetrales`
      : `${result.assembly.boltCircleIn}" (${Math.round(result.assembly.boltCircleIn * 25.4)} mm)`;

  const yieldBarPct = Math.max(0, Math.min(100, result.selectedYieldPct));
  const gasketBarPct = Math.max(0, Math.min(100, result.gasketUtilizationPct));
  const maxYieldPct = result.material.maxPermissibleYieldPct;

  return (
    <div className="w-full max-w-[1440px] mx-auto space-y-4 text-slate-900">
      {/* Module Header */}
      <div
        className={`bg-white border border-slate-200 rounded-lg p-4 sm:p-5 ${
          activeTab === 'hoja_t2307' ? 'print:hidden' : ''
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <span>API 650 / API 653</span>
              <span>·</span>
              <span>ASME B16.5 / B16.47</span>
              <span>·</span>
              <span>ASME PCC-1-2022</span>
              <span>·</span>
              <span>{ALL_ASSEMBLIES.length} juntas normadas</span>
            </div>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Tornillería, Torque y Retorqueo
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Base de datos de espárragos, llaves, longitudes y cálculo exacto de apriete en estrella para manholes, bridas, válvulas y anclajes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="inline-flex items-center border border-slate-200 rounded-md bg-slate-50 p-0.5"
              role="group"
              aria-label="Unidad de torque"
            >
              {(['ft-lb', 'N-m', 'kgf-m'] as TorqueUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    unit === u
                      ? 'bg-[#0F3D56] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {u === 'ft-lb' ? 'ft·lb' : u === 'N-m' ? 'N·m' : 'kgf·m'}
                </button>
              ))}
            </div>

            {activeTab !== 'hoja_t2307' && (
              <>
                <button
                  type="button"
                  onClick={() => void handleExportPdf()}
                  disabled={isExportingPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  {isExportingPdf ? 'Generando PDF…' : 'Exportar PDF'}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('registros')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5 shrink-0" />
                  Guardar en registro
                </button>
              </>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 pt-3 border-t border-slate-200 flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                  isActive
                    ? 'bg-[#0F3D56] text-white border-[#0F3D56]'
                    : 'bg-white text-slate-600 border-transparent hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedbackBanner && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm border rounded-md ${
            feedbackBanner.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedbackBanner.kind === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedbackBanner.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : feedbackBanner.kind === 'error' ? (
              <AlertOctagon className="h-4 w-4 shrink-0 text-red-700" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-sky-700" />
            )}
            <span className="font-medium truncate">{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs font-semibold underline shrink-0 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* ==================== TAB 0: HOJA T23-07 (HOY) ==================== */}
      {activeTab === 'hoja_t2307' && (
        <T2307RetorqueSheetView
          unit={unit}
          activeUserName={activeUserName}
          todayYmd={resolvedToday}
          onOpenInCalculator={handleOpenT2307InCalculator}
        />
      )}

      {/* ==================== TAB 1: CALCULADORA Y SECUENCIA ==================== */}
      {activeTab === 'calculo' && (
        <div className="space-y-4">
          {/* Guatire Plant Quick Presets */}
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Accesos rápidos · Equipos Planta Guatire
              </span>
              <span className="text-[11px] text-slate-500">
                1 clic carga geometría, material, empacadura y lubricante
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {GUATIRE_FIELD_PRESETS.map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`px-3 py-1.5 text-left border rounded-md shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-50 border-sky-600 text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="text-[11px] font-bold font-mono tabular-nums text-[#0F3D56] whitespace-nowrap">
                      {preset.tankId} · {preset.tag}
                    </div>
                    <div className="text-xs font-medium text-slate-700 whitespace-nowrap">
                      {preset.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2-Column Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT COLUMN: Parameters + KPIs + Rounds + Breakdown */}
            <div className="lg:col-span-7 space-y-4 min-w-0">
              {/* Input Controls Panel */}
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                {/* Assembly Selector */}
                <div className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900">1. Selección de junta / elemento</h2>
                    <span className="text-xs font-mono text-slate-500">
                      {result.assembly.code} · {result.assembly.standardRef}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-4">
                      <label htmlFor="bt-cat-filter" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Categoría
                      </label>
                      <select
                        id="bt-cat-filter"
                        value={selectedCategoryFilter}
                        onChange={(e) =>
                          setSelectedCategoryFilter(e.target.value as AssemblyCategory | 'all')
                        }
                        className="w-full h-9 px-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        <option value="all">Todas ({ALL_ASSEMBLIES.length})</option>
                        {CATEGORY_ORDER.map((cat) => (
                          <option key={cat} value={cat}>
                            {CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-8">
                      <label htmlFor="bt-asm-search" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Filtrar por nombre, tamaño o clase
                      </label>
                      <div className="relative">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="bt-asm-search"
                          type="text"
                          value={assemblyFilter}
                          onChange={(e) => setAssemblyFilter(e.target.value)}
                          placeholder="Ej. 24, compuerta, Cl. 300, cleanout, B16.47..."
                          className="w-full h-9 pl-8 pr-3 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="bt-asm-select" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                      Elemento ({filteredAssembliesForSelect.length} disponibles)
                    </label>
                    <select
                      id="bt-asm-select"
                      value={input.assemblyId}
                      onChange={(e) => handleSelectAssembly(e.target.value)}
                      className="w-full h-10 px-3 text-sm font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      {groupedAssemblies.map((grp) => (
                        <optgroup key={grp.category} label={grp.label}>
                          {grp.items.map((asm) => (
                            <option key={asm.id} value={asm.id}>
                              {`${asm.code} — ${asm.name} (${asm.boltCount} × ${asm.boltSizeId}")`}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                      {!filteredAssembliesForSelect.some((a) => a.id === input.assemblyId) && (
                        <option value={result.assembly.id}>
                          {`${result.assembly.code} — ${result.assembly.name}`}
                        </option>
                      )}
                    </select>
                  </div>

                  <p className="text-xs text-slate-600">
                    {result.assembly.notes}
                    <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                      [{result.assembly.api653Ref}]
                    </span>
                  </p>
                </div>

                {/* Fastener, Material, Gasket, Lubricant */}
                <div className="p-4 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900">2. Tornillería, material, empacadura y fricción</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label htmlFor="bt-bolt-size" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Ø Espárrago
                      </label>
                      <select
                        id="bt-bolt-size"
                        value={input.boltSizeId}
                        onChange={(e) => {
                          setSelectedPresetId('');
                          setInput((p) => ({ ...p, boltSizeId: e.target.value }));
                        }}
                        className="w-full h-9 px-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        {BOLT_SIZES_IMPERIAL.map((b) => (
                          <option key={b.id} value={b.id}>
                            {`${b.label} (${b.tpi} ${b.threadSeries})`}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="bt-bolt-count" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Cantidad pernos
                      </label>
                      <input
                        id="bt-bolt-count"
                        type="number"
                        min={4}
                        max={80}
                        step={1}
                        value={input.boltCount}
                        onChange={(e) => {
                          const val = Math.max(4, Math.min(80, Number(e.target.value) || 4));
                          setSelectedPresetId('');
                          setActiveStep(0);
                          setCheckedSteps(new Set());
                          setInput((p) => ({ ...p, boltCount: val }));
                        }}
                        className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div className="col-span-2">
                      <label htmlFor="bt-material" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Material ASTM / SAE
                      </label>
                      <select
                        id="bt-material"
                        value={input.materialId}
                        onChange={(e) => {
                          const mat = BOLT_MATERIALS.find((m) => m.id === e.target.value);
                          setSelectedPresetId('');
                          setInput((p) => ({
                            ...p,
                            materialId: e.target.value,
                            manualYieldPct: mat ? mat.defaultTargetYieldPct : p.manualYieldPct,
                          }));
                        }}
                        className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        {BOLT_MATERIALS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {`${m.code} (Sy ${formatTorqueNum(m.yieldPsiBase)} psi)`}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="bt-gasket" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Empacadura / Junta
                      </label>
                      <select
                        id="bt-gasket"
                        value={input.gasketId}
                        onChange={(e) => {
                          setSelectedPresetId('');
                          setInput((p) => ({ ...p, gasketId: e.target.value }));
                        }}
                        className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        {GASKET_TYPES.map((g) => (
                          <option key={g.id} value={g.id}>
                            {`${g.shortName} · ${g.compatibleFacings.join('/')}`}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="bt-lubricant" className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Lubricante / Factor K
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={input.useCustomK}
                            onChange={(e) =>
                              setInput((p) => ({
                                ...p,
                                useCustomK: e.target.checked,
                                customK: result.lubricant.kFactor,
                              }))
                            }
                            className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                          />
                          K manual
                        </label>
                      </div>
                      {input.useCustomK ? (
                        <input
                          id="bt-lubricant"
                          type="number"
                          min={0.08}
                          max={0.4}
                          step={0.01}
                          value={input.customK}
                          onChange={(e) =>
                            setInput((p) => ({
                              ...p,
                              customK: Number(e.target.value) || 0.15,
                            }))
                          }
                          className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      ) : (
                        <select
                          id="bt-lubricant"
                          value={input.lubricantId}
                          onChange={(e) => {
                            setSelectedPresetId('');
                            setInput((p) => ({ ...p, lubricantId: e.target.value }));
                          }}
                          className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                        >
                          {LUBRICANTS.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.shortName}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                </div>

                {/* Stress Calculation Mode */}
                <div className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900">3. Criterio de esfuerzo objetivo</h2>
                    <div className="inline-flex border border-slate-200 rounded-md bg-slate-50 p-0.5">
                      {(
                        [
                          { id: 'auto_pcc1', label: 'ASME PCC-1 Auto' },
                          { id: 'yield_pct', label: '% Fluencia (Sy)' },
                          { id: 'target_psi', label: 'Esfuerzo (psi)' },
                        ] as Array<{ id: StressMode; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setInput((p) => ({
                              ...p,
                              stressMode: m.id,
                              manualTargetPsi:
                                m.id === 'target_psi'
                                  ? Math.round(result.selectedBoltStressPsi)
                                  : p.manualTargetPsi,
                            }))
                          }
                          className={`px-2.5 py-1 text-xs font-semibold rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            input.stressMode === m.id
                              ? 'bg-[#0F3D56] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {input.stressMode === 'yield_pct' && (
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={15}
                        max={75}
                        step={1}
                        value={input.manualYieldPct}
                        onChange={(e) =>
                          setInput((p) => ({ ...p, manualYieldPct: Number(e.target.value) }))
                        }
                        className="flex-1 accent-sky-600"
                        aria-label="Porcentaje de fluencia objetivo"
                      />
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900 w-16 text-right">
                        {input.manualYieldPct}% Sy
                      </span>
                    </div>
                  )}

                  {input.stressMode === 'target_psi' && (
                    <div className="flex items-center gap-3">
                      <label htmlFor="bt-target-psi" className="text-xs font-semibold text-slate-600 shrink-0">
                        Esfuerzo objetivo en perno (psi):
                      </label>
                      <input
                        id="bt-target-psi"
                        type="number"
                        min={3000}
                        max={85000}
                        step={500}
                        value={input.manualTargetPsi}
                        onChange={(e) =>
                          setInput((p) => ({
                            ...p,
                            manualTargetPsi: Number(e.target.value) || 45000,
                          }))
                        }
                        className="w-36 h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <span className="text-xs text-slate-500">
                        (Máx. {formatTorqueNum(result.sbMaxBoltPsi)} psi)
                      </span>
                    </div>
                  )}

                  {input.stressMode === 'auto_pcc1' && (
                    <p className="text-xs text-slate-600">
                      Equilibra automáticamente sellado mínimo/óptimo de empacadura, límite de aplastamiento, rigidez de brida/tapa y fluencia del perno (ASME PCC-1 Apéndice O).
                    </p>
                  )}
                </div>
              </div>

              {/* Primary KPI Strip */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                  <div className="p-4 bg-[#0F3D56] text-white col-span-2 sm:col-span-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200">
                      Torque final (100%)
                    </div>
                    <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums tracking-tight">
                      {formatTorqueByUnit(result.finalTorque, unit)}
                    </div>
                    <div className="mt-1 text-[11px] font-mono tabular-nums text-sky-100">
                      {unit !== 'ft-lb' && `${formatTorqueNum(result.finalTorque.ftLb)} ft·lb · `}
                      {unit !== 'N-m' && `${formatTorqueNum(result.finalTorque.nM)} N·m · `}
                      {unit !== 'kgf-m' && `${formatTorqueNum(result.finalTorque.kgfM, 1)} kgf·m`}
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Rango (dispersión K)
                    </div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                      {formatTorqueByUnit(result.torqueRangeLow, unit)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-600">
                      a {formatTorqueByUnit(result.torqueRangeHigh, unit)} (K={result.effectiveK.toFixed(2)})
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Esfuerzo / Precarga
                    </div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                      {formatTorqueNum(result.selectedBoltStressPsi)} psi
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-600">
                      {result.selectedYieldPct.toFixed(1)}% Sy · {formatTorqueNum(result.preloadPerBoltLbf)} lbf
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Llave hex. pesada
                    </div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                      {result.bolt.heavyHexNutAfLabel}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-600">
                      {result.bolt.heavyHexNutAfMm} mm · L: {result.studLength.recommendedLabel}
                    </div>
                  </div>
                </div>

                {/* Governing factor + compact utilization gauges (pure SVG, zero inline styles) */}
                <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                      <span>Uso de fluencia del perno</span>
                      <span className="font-mono tabular-nums">
                        {result.selectedYieldPct.toFixed(1)}% / máx. {maxYieldPct}%
                      </span>
                    </div>
                    <svg viewBox="0 0 200 8" className="w-full h-2 block" aria-hidden="true">
                      <rect x="0" y="0" width="200" height="8" rx="2" fill="#E2E8F0" />
                      <rect
                        x="0"
                        y="0"
                        width={Math.min(200, yieldBarPct * 2)}
                        height="8"
                        rx="2"
                        fill={
                          result.selectedYieldPct > maxYieldPct
                            ? '#DC2626'
                            : result.selectedYieldPct > maxYieldPct * 0.88
                              ? '#D97706'
                              : '#0284C7'
                        }
                      />
                      <line
                        x1={maxYieldPct * 2}
                        y1="0"
                        x2={maxYieldPct * 2}
                        y2="8"
                        stroke="#0F172A"
                        strokeWidth="1.5"
                      />
                    </svg>
                  </div>

                  <div>
                    <div className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                      <span>Compresión de empacadura</span>
                      <span className="font-mono tabular-nums">
                        {result.gasketAreaIn2 > 0
                          ? `${formatTorqueNum(result.resultingGasketStressPsi)} / ${formatTorqueNum(result.gasket.sgMaxCrushPsi)} psi`
                          : 'Contacto metálico'}
                      </span>
                    </div>
                    <svg viewBox="0 0 200 8" className="w-full h-2 block" aria-hidden="true">
                      <rect x="0" y="0" width="200" height="8" rx="2" fill="#E2E8F0" />
                      <rect
                        x="0"
                        y="0"
                        width={Math.min(200, gasketBarPct * 2)}
                        height="8"
                        rx="2"
                        fill={
                          result.gasketAreaIn2 === 0
                            ? '#64748B'
                            : result.resultingGasketStressPsi > result.gasket.sgMaxCrushPsi * 1.02
                              ? '#DC2626'
                              : result.resultingGasketStressPsi < result.gasket.sgMinSeatingPsi * 0.95
                                ? '#D97706'
                                : '#059669'
                        }
                      />
                    </svg>
                  </div>

                  <div className="sm:col-span-2 text-slate-600 pt-1 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong className="text-slate-800">Criterio gobernante:</strong> {result.governingFactor}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      T = {result.effectiveK.toFixed(2)} × {result.bolt.diameterIn}&quot; × {formatTorqueNum(result.preloadPerBoltLbf)} lbf / 12
                    </span>
                  </div>
                </div>
              </div>

              {/* Safety Alerts */}
              {result.alerts.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                  {result.alerts.map((alert, idx) => (
                    <div
                      key={idx}
                      className={`px-4 py-3 flex items-start gap-2.5 text-xs ${
                        alert.level === 'danger'
                          ? 'bg-red-50/70 text-red-950'
                          : alert.level === 'warning'
                            ? 'bg-amber-50/70 text-amber-950'
                            : 'bg-sky-50/50 text-slate-800'
                      }`}
                    >
                      {alert.level === 'danger' ? (
                        <AlertOctagon className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      ) : alert.level === 'warning' ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-bold">
                          <span className="uppercase tracking-wide mr-1.5">
                            {alert.level === 'danger'
                              ? 'Crítico ·'
                              : alert.level === 'warning'
                                ? 'Atención ·'
                                : 'Nota ·'}
                          </span>
                          {alert.title}
                        </div>
                        <p className="mt-0.5 text-slate-700 leading-relaxed">{alert.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 5-Round Staging Table */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    Secuencia escalonada por rondas (ASME PCC-1)
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    Clic en una ronda para proyectarla en el diagrama
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="py-2 px-3 text-left font-semibold">Etapa</th>
                        <th className="py-2 px-3 text-right font-semibold">%</th>
                        <th className="py-2 px-3 text-left font-semibold">Patrón</th>
                        <th className="py-2 px-3 text-right font-semibold">ft·lb</th>
                        <th className="py-2 px-3 text-right font-semibold">N·m</th>
                        <th className="py-2 px-3 text-right font-semibold">kgf·m</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {result.rounds.map((r) => {
                        const isSelected = diagramStage === String(r.round);
                        return (
                          <tr
                            key={r.round}
                            onClick={() => handleStageChange(String(r.round) as DiagramStageId)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-sky-50 font-semibold' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-2 px-3 text-slate-900 whitespace-nowrap">{r.label}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                              {r.pct}%
                            </td>
                            <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{r.pattern}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                              {formatTorqueNum(r.torque.ftLb, r.torque.ftLb < 20 ? 1 : 0)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                              {formatTorqueNum(r.torque.nM, r.torque.nM < 20 ? 1 : 0)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                              {formatTorqueNum(r.torque.kgfM, 1)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Stud Length & ASME PCC-1 Breakdown */}
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                <div className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900">
                      Calculadora de longitud de espárrago
                    </h2>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#0F3D56]">
                      {result.studLength.recommendedLabel} ({result.studLength.recommendedMm} mm)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label htmlFor="bt-insert-addon" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Accesorio entre bridas
                      </label>
                      <select
                        id="bt-insert-addon"
                        value={input.insertAddon}
                        onChange={(e) =>
                          setInput((p) => ({
                            ...p,
                            insertAddon: e.target.value as InsertAddonType,
                          }))
                        }
                        className="w-full h-9 px-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        <option value="none">Ninguno (junta estándar)</option>
                        <option value="spectacle_blind">Brida figura 8 / ciega inserta</option>
                        <option value="wafer_custom">Cuerpo wafer (espesor manual)</option>
                        <option value="spacer_ring">Anillo espaciador / carreto</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="bt-custom-tf" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Espesor 1 brida tf (in)
                      </label>
                      <input
                        id="bt-custom-tf"
                        type="number"
                        step={0.0625}
                        min={0.25}
                        max={8}
                        placeholder={String(result.assembly.flangeThicknessIn)}
                        value={input.customFlangeThicknessIn ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          setInput((p) => ({
                            ...p,
                            customFlangeThicknessIn: raw === '' ? null : Number(raw) || null,
                          }));
                        }}
                        className="w-full h-9 px-2.5 font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div className="flex flex-col justify-end">
                      <label className="inline-flex items-center gap-2 h-9 px-2.5 border border-slate-300 rounded-md bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={input.includeHardenedWashers}
                          onChange={(e) =>
                            setInput((p) => ({ ...p, includeHardenedWashers: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                        <span className="font-medium text-slate-700 whitespace-nowrap">
                          Arandelas ASTM F436
                        </span>
                      </label>
                    </div>
                  </div>

                  {(input.insertAddon === 'wafer_custom' || input.insertAddon === 'spacer_ring') && (
                    <div className="flex items-center gap-3 text-xs">
                      <label htmlFor="bt-insert-thk" className="font-semibold text-slate-600">
                        Espesor cara a cara del inserto (in):
                      </label>
                      <input
                        id="bt-insert-thk"
                        type="number"
                        step={0.125}
                        min={0.125}
                        max={24}
                        value={input.customInsertThicknessIn}
                        onChange={(e) =>
                          setInput((p) => ({
                            ...p,
                            customInsertThicknessIn: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-28 h-8 px-2 font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                  )}

                  <p className="text-[11px] font-mono text-slate-600">
                    {result.studLength.formulaText}
                  </p>
                </div>

                {/* Engineering Summary Table */}
                <div className="p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Desglose ASME PCC-1 Apéndice O y compatibilidad
                  </h3>
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <dt className="text-slate-500">Tuerca recomendada</dt>
                      <dd className="font-semibold text-slate-900">{result.material.matchingNut}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Fluencia Sy ({result.bolt.label})</dt>
                      <dd className="font-mono tabular-nums font-semibold text-slate-900">
                        {formatTorqueNum(result.materialYieldPsi)} psi
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Área tensil As</dt>
                      <dd className="font-mono tabular-nums font-semibold text-slate-900">
                        {result.bolt.tensileAreaIn2} in² ({result.bolt.stdHoleLabel} aguj.)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Carga total conjunta</dt>
                      <dd className="font-mono tabular-nums font-semibold text-slate-900">
                        {formatTorqueNum(result.totalClampLoadLbf)} lbf ({formatTorqueNum(result.totalClampLoadKn, 1)} kN)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Área empacadura Ag</dt>
                      <dd className="font-mono tabular-nums font-semibold text-slate-900">
                        {result.gasketAreaIn2 > 0 ? `${result.gasketAreaIn2.toFixed(1)} in²` : 'N/A'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Límite brida / tapa</dt>
                      <dd className="font-mono tabular-nums font-semibold text-slate-900">
                        {formatTorqueNum(result.sbFlangeMaxPsi)} psi
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Sb mín. sellado</dt>
                      <dd className="font-mono tabular-nums text-slate-800">
                        {result.gasketAreaIn2 > 0 ? `${formatTorqueNum(result.sbGasketMinPsi)} psi` : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Sb óptimo empac.</dt>
                      <dd className="font-mono tabular-nums text-slate-800">
                        {result.gasketAreaIn2 > 0 ? `${formatTorqueNum(result.sbGasketOptPsi)} psi` : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Sb aplastamiento</dt>
                      <dd className="font-mono tabular-nums text-slate-800">
                        {Number.isFinite(result.sbGasketMaxPsi) && result.sbGasketMaxPsi < 900000
                          ? `${formatTorqueNum(result.sbGasketMaxPsi)} psi`
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Sticky Interactive Sequence Diagram */}
            <div className="lg:col-span-5 lg:sticky lg:top-4 space-y-3 min-w-0">
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                {/* Round / Mode selector */}
                <div className="p-3 border-b border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Diagrama interactivo de secuencia
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showStarLines}
                        onChange={(e) => setShowStarLines(e.target.checked)}
                        className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                      Trazos guía
                    </label>
                  </div>

                  <div className="grid grid-cols-6 gap-1">
                    {(
                      [
                        { id: '0', label: 'R0 15%' },
                        { id: '1', label: 'R1 30%' },
                        { id: '2', label: 'R2 60%' },
                        { id: '3', label: 'R3 100%' },
                        { id: '4', label: 'R4 Circ.' },
                        { id: 'disassembly', label: 'Desm.' },
                      ] as Array<{ id: DiagramStageId; label: string }>
                    ).map((st) => {
                      const active = diagramStage === st.id;
                      const isDis = st.id === 'disassembly';
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => handleStageChange(st.id)}
                          className={`py-1.5 px-1 text-[11px] font-semibold rounded border whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? isDis
                                ? 'bg-amber-600 text-white border-amber-700'
                                : 'bg-[#0F3D56] text-white border-[#0F3D56]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                          }`}
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* SVG Canvas */}
                <div className="p-2 bg-slate-50">
                  <BoltFlangeSequenceSvg
                    ref={svgRef}
                    boltCount={result.boltCount}
                    shape={result.assembly.patternShape}
                    rectAspect={rectAspect}
                    mode={sequenceMode}
                    activeStep={activeStep}
                    showStarLines={showStarLines}
                    checkedSteps={checkedSteps}
                    onToggleBolt={handleToggleBolt}
                    title={result.assembly.name}
                    subtitle={`${result.assembly.code} · ${result.material.shortName} · ${result.gasket.shortName}`}
                    odLabel={odLabel}
                    bcLabel={bcLabel}
                    targetTorqueLabel={diagramTargetTorqueLabel}
                    roundLabel={diagramRoundLabel}
                    boltSummary={`${result.boltCount} × ${result.bolt.label} (${result.bolt.tpi} ${result.bolt.threadSeries})`}
                    wrenchLabel={`${result.bolt.heavyHexNutAfLabel} / ${result.bolt.heavyHexNutAfMm} mm`}
                  />
                </div>

                {/* Playback & Step Readout */}
                <div className="p-3 border-t border-slate-200 space-y-2.5 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      {activePoint ? (
                        <span className="font-semibold text-slate-900">
                          Paso{' '}
                          <span className="font-mono tabular-nums text-sky-700">
                            {activePoint.step}/{result.boltCount}
                          </span>{' '}
                          · Posición reloj{' '}
                          <span className="font-mono tabular-nums">{activePoint.clockLabel}</span>
                          {nextPoint && (
                            <span className="text-slate-500 font-normal">
                              {' '}
                              → Siguiente: #{nextPoint.step} ({nextPoint.clockLabel})
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-600">
                          Vista completa · {result.boltCount} pernos ({sequenceMode === 'crisscross' ? 'estrella opuesta' : sequenceMode === 'circular' ? 'horario' : 'desmontaje seguro'})
                        </span>
                      )}
                    </div>
                    <span className="font-mono tabular-nums text-[11px] font-semibold text-emerald-700">
                      {checkedSteps.size}/{result.boltCount} listos
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setActiveStep((s) => Math.max(0, s - 1));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      <SkipBack className="h-3.5 w-3.5" />
                      Anterior
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPlaying && activeStep >= result.boltCount) {
                          setActiveStep(1);
                        } else if (!isPlaying && activeStep === 0) {
                          setActiveStep(1);
                        }
                        setIsPlaying((p) => !p);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {isPlaying ? 'Pausar' : 'Reproducir'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setActiveStep((s) => Math.min(result.boltCount, s + 1));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      Siguiente
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setActiveStep(0);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reiniciar
                    </button>

                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCheckedSteps(
                            new Set(Array.from({ length: result.boltCount }, (_, i) => i + 1))
                          )
                        }
                        className="px-2 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        Marcar todos
                      </button>
                      <button
                        type="button"
                        onClick={() => setCheckedSteps(new Set())}
                        className="px-2 py-1.5 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        Limpiar
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: BASE DE DATOS ==================== */}
      {activeTab === 'catalogo' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Base de datos completa de juntas normadas
                </h2>
                <p className="text-xs text-slate-600">
                  Torques calculados en tiempo real según ASME PCC-1-2022 ({unit === 'ft-lb' ? 'ft·lb' : unit === 'N-m' ? 'N·m' : 'kgf·m'}). Use los selectores para simular un mismo material o lubricante en toda la tabla.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F3D56] hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar CSV ({catalogRows.length})
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5 relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Buscar código, tamaño, DN, válvula, brida, Ø perno..."
                  className="w-full h-9 pl-8 pr-3 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="sm:col-span-4">
                <select
                  value={catalogMaterialOverride}
                  onChange={(e) => setCatalogMaterialOverride(e.target.value)}
                  aria-label="Material para toda la tabla"
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="">Material: predeterminado por elemento</option>
                  {BOLT_MATERIALS.map((m) => (
                    <option key={m.id} value={m.id}>
                      Forzar: {m.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <select
                  value={catalogLubricantOverride}
                  onChange={(e) => setCatalogLubricantOverride(e.target.value)}
                  aria-label="Lubricante para toda la tabla"
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="">Factor K: predeterminado</option>
                  {LUBRICANTS.map((l) => (
                    <option key={l.id} value={l.id}>
                      Forzar: {l.shortName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setCatalogCategory('all')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded border whitespace-nowrap shrink-0 cursor-pointer ${
                  catalogCategory === 'all'
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                }`}
              >
                Todas ({ALL_ASSEMBLIES.length})
              </button>
              {CATEGORY_ORDER.map((cat) => {
                const count = ALL_ASSEMBLIES.filter((a) => a.category === cat).length;
                const active = catalogCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatalogCategory(cat)}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded border whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Código</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Elemento / Norma</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Tamaño / Clase</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">Cant. × Ø</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Llave AF</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">Long.</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Mat. / Empac.</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">30%</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">60%</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">100%</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">% Sy</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {catalogRows.map(({ asm, calc }) => (
                  <tr key={asm.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono font-semibold text-[#0F3D56] whitespace-nowrap">
                      {asm.code}
                    </td>
                    <td className="py-2 px-3 min-w-[210px]">
                      <div className="font-semibold text-slate-900">{asm.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {asm.standardRef}
                        {asm.isFieldVerified ? ' · Verificado Guatire' : ''}
                      </div>
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-slate-700">
                      <span className="font-mono font-semibold">{asm.nominalSize}</span> · {asm.ratingClass} ({asm.facing})
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-900">
                      {calc.boltCount} × {calc.bolt.label}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {calc.bolt.heavyHexNutAfLabel} ({calc.bolt.heavyHexNutAfMm} mm)
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {calc.studLength.recommendedLabel}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                      <div>{calc.material.shortName}</div>
                      <div className="text-[11px] text-slate-500">{calc.gasket.shortName}</div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-600">
                      {formatTorqueByUnit(calc.rounds[1].torque, unit)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatTorqueByUnit(calc.rounds[2].torque, unit)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap text-slate-900">
                      {formatTorqueByUnit(calc.finalTorque, unit)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {calc.selectedYieldPct.toFixed(0)}%
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectAssembly(asm.id);
                          setActiveTab('calculo');
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded cursor-pointer"
                      >
                        Calcular
                      </button>
                    </td>
                  </tr>
                ))}
                {catalogRows.length === 0 && (
                  <tr>
                    <td colSpan={12} className="py-10 text-center text-sm text-slate-500">
                      No se encontraron juntas con ese criterio de búsqueda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: TORNILLERÍA Y FACTOR K ==================== */}
      {activeTab === 'materiales' && (
        <div className="space-y-4">
          {/* Imperial Bolts */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">
                Pernos imperiales ASME B1.1 y tuercas hexagonales pesadas ASME B18.2.2
              </h2>
              <p className="text-xs text-slate-600">
                Serie UNC hasta 1&quot; y serie 8-UN desde 1-1/8&quot; en adelante (estándar API / ASME B16.5).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-3 text-left font-semibold">Ø Nominal</th>
                    <th className="py-2 px-3 text-right font-semibold">Ø (mm)</th>
                    <th className="py-2 px-3 text-left font-semibold">Rosca</th>
                    <th className="py-2 px-3 text-right font-semibold">Área tensil As (in²)</th>
                    <th className="py-2 px-3 text-right font-semibold">Área raíz (in²)</th>
                    <th className="py-2 px-3 text-left font-semibold">Llave AF (in / mm)</th>
                    <th className="py-2 px-3 text-right font-semibold">Alt. tuerca (in)</th>
                    <th className="py-2 px-3 text-right font-semibold">Arand. F436 (in)</th>
                    <th className="py-2 px-3 text-right font-semibold">Agujero est.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {BOLT_SIZES_IMPERIAL.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-bold text-slate-900">{b.label}</td>
                      <td className="py-2 px-3 text-right text-slate-700">{b.diameterMm.toFixed(2)}</td>
                      <td className="py-2 px-3 text-slate-700">{b.tpi} {b.threadSeries}</td>
                      <td className="py-2 px-3 text-right text-slate-900">{b.tensileAreaIn2.toFixed(4)}</td>
                      <td className="py-2 px-3 text-right text-slate-600">{b.rootAreaIn2.toFixed(4)}</td>
                      <td className="py-2 px-3 font-semibold text-[#0F3D56]">
                        {b.heavyHexNutAfLabel} ({b.heavyHexNutAfMm} mm)
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">{b.heavyHexNutHeightIn.toFixed(3)}</td>
                      <td className="py-2 px-3 text-right text-slate-700">{b.washerThicknessIn.toFixed(3)}</td>
                      <td className="py-2 px-3 text-right text-slate-700">{b.stdHoleLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Materials */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">
                Materiales ASTM / SAE y tuercas compatibles
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-3 text-left font-semibold">Grado</th>
                    <th className="py-2 px-3 text-right font-semibold">Sy base (psi)</th>
                    <th className="py-2 px-3 text-right font-semibold">Su (psi)</th>
                    <th className="py-2 px-3 text-left font-semibold">Tuerca compatible</th>
                    <th className="py-2 px-3 text-left font-semibold">Dureza máx.</th>
                    <th className="py-2 px-3 text-right font-semibold">% Sy obj. / máx.</th>
                    <th className="py-2 px-3 text-left font-semibold">Alcance API / Notas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {BOLT_MATERIALS.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50 align-top">
                      <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {m.code}
                        <div className="text-[11px] font-normal text-slate-500">{m.family} · {m.tempRangeC}</div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                        {formatTorqueNum(m.yieldPsiBase)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatTorqueNum(m.tensilePsiBase)}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {m.matchingNut}
                        <div className="text-[11px] text-slate-500">{m.matchingWasher}</div>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">{m.maxHardness}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {m.defaultTargetYieldPct}% / {m.maxPermissibleYieldPct}%
                      </td>
                      <td className="py-2 px-3 text-slate-600 min-w-[240px]">
                        <div className="font-semibold text-slate-800 text-[11px]">{m.apiScope}</div>
                        <div>{m.notes}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Lubricants / Nut Factor K */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">
                Factores de fricción (Nut Factor K) y lubricantes
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-3 text-left font-semibold">Condición / Lubricante</th>
                    <th className="py-2 px-3 text-right font-semibold">K nominal</th>
                    <th className="py-2 px-3 text-right font-semibold">Rango K</th>
                    <th className="py-2 px-3 text-right font-semibold">Dispersión</th>
                    <th className="py-2 px-3 text-left font-semibold">Temperatura</th>
                    <th className="py-2 px-3 text-left font-semibold">Recomendación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {LUBRICANTS.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50 align-top">
                      <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {l.name}
                        <span className={`ml-2 text-[10px] font-bold uppercase ${l.recommended ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {l.recommended ? 'Recomendado' : 'Restringido'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#0F3D56]">
                        {l.kFactor.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        {l.kMin.toFixed(2)}–{l.kMax.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        ±{l.scatterPct}%
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">{l.tempRangeC}</td>
                      <td className="py-2 px-3 text-slate-600 min-w-[260px]">{l.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Gaskets */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">
                Empacaduras y límites ASME PCC-1 Apéndice O / ASME VIII-1
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-3 text-left font-semibold">Empacadura</th>
                    <th className="py-2 px-3 text-left font-semibold">Caras</th>
                    <th className="py-2 px-3 text-right font-semibold">Sg mín / ópt / máx (psi)</th>
                    <th className="py-2 px-3 text-right font-semibold">m / y</th>
                    <th className="py-2 px-3 text-left font-semibold">Hidrocarburos</th>
                    <th className="py-2 px-3 text-left font-semibold">Ventana de retorqueo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {GASKET_TYPES.filter((g) => g.id !== 'metal_none').map((g) => (
                    <tr key={g.id} className="hover:bg-slate-50 align-top">
                      <td className="py-2 px-3 font-semibold text-slate-900 min-w-[210px]">
                        {g.name}
                        <div className="text-[11px] font-normal text-slate-500">
                          {g.standard} · {g.thicknessMm} mm ({g.thicknessIn}&quot;)
                        </div>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {g.compatibleFacings.join(' / ')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-900">
                        {formatTorqueNum(g.sgMinSeatingPsi)} / {formatTorqueNum(g.sgOptPsi)} / {formatTorqueNum(g.sgMaxCrushPsi)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                        {g.mFactor} / {formatTorqueNum(g.yFactorPsi)}
                      </td>
                      <td className="py-2 px-3 text-slate-700">{g.hydrocarbonOk}</td>
                      <td className="py-2 px-3 text-slate-600 min-w-[220px]">{g.retorqueWindow}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Metric Reference */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">
                Referencia métrica ISO 898-1 (válvulas e instrumentación auxiliar)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-sans">
                    <th className="py-2 px-3 text-left font-semibold">Designación</th>
                    <th className="py-2 px-3 text-right font-semibold">Área tensil (mm²)</th>
                    <th className="py-2 px-3 text-right font-semibold">Llave AF (mm)</th>
                    <th className="py-2 px-3 text-right font-semibold">Alt. tuerca (mm)</th>
                    <th className="py-2 px-3 text-left font-semibold">Equivalente imperial aprox.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {BOLT_SIZES_METRIC.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-bold text-slate-900">{m.label}</td>
                      <td className="py-2 px-3 text-right text-slate-700">{m.tensileAreaMm2}</td>
                      <td className="py-2 px-3 text-right font-semibold text-[#0F3D56]">{m.wrenchAfMm} mm</td>
                      <td className="py-2 px-3 text-right text-slate-700">{m.nutHeightMm}</td>
                      <td className="py-2 px-3 text-slate-600 font-sans">{m.closestImperial} (no intercambiar roscas)</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: PROTOCOLO DE RETORQUEO ==================== */}
      {activeTab === 'retorqueo' && (
        <div className="space-y-4">
          {/* Normative Scope */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-base font-bold text-slate-900">
              Alcance normativo: API 650 vs. API 653 vs. ASME PCC-1-2022
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
              Ni API 650 ni API 653 publican una tabla única de valores de torque en ft·lb. Cada código cumple una función complementaria en el armado y cierre de tanques atmosféricos de almacenamiento:
            </p>
            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-200 pt-4 text-xs leading-relaxed">
              <div>
                <div className="font-bold text-[#0F3D56] uppercase tracking-wide text-[11px]">
                  API 650 (Diseño y construcción)
                </div>
                <p className="mt-1 text-slate-700">
                  Define materiales de pernería (§4.9), diámetros, cantidades, círculos de pernos y espesores de tapas para manholes de cuerpo (Tablas 5.3b/5.5b), boquillas (Tabla 5.8b), cleanout (Tabla 5.9b), manholes de techo (Tabla 5.13b) y pernos de anclaje (§5.12). Exige agujeros a horcajadas del eje vertical (§5.7.5).
                </p>
              </div>
              <div>
                <div className="font-bold text-[#0F3D56] uppercase tracking-wide text-[11px]">
                  API 653 (Inspección y reparación)
                </div>
                <p className="mt-1 text-slate-700">
                  Gobierna la integridad de juntas en servicio (§6.4), sustitución o modificación de boquillas y manholes (§9.7/§9.8), evaluación de pernería corroída o deteriorada y prueba hidrostática posterior a reparaciones mayores (§12.3). Toda empacadura desmontada debe reemplazarse por una nueva.
                </p>
              </div>
              <div>
                <div className="font-bold text-[#0F3D56] uppercase tracking-wide text-[11px]">
                  ASME PCC-1-2022 (Armado y torque)
                </div>
                <p className="mt-1 text-slate-700">
                  Es el estándar de referencia para calcular el esfuerzo de montaje (Apéndice O), convertirlo a torque (<span className="font-mono">T = K·D·F/12</span>), controlar tolerancias de alineación (Apéndice E), ejecutar la secuencia en estrella escalonada (30%–60%–100% + circular) y gestionar el retorqueo seguro.
                </p>
              </div>
            </div>
          </div>

          {/* 5 Tightening Stages */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">
                Método correcto de apriete en 5 etapas (ASME PCC-1)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">Etapa</th>
                    <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">Patrón</th>
                    <th className="py-2 px-3 text-left font-semibold">Acción operativa</th>
                    <th className="py-2 px-3 text-left font-semibold">Verificación QA en campo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {TIGHTENING_STAGES.map((s) => (
                    <tr key={s.round} className="align-top">
                      <td className="py-2.5 px-3 font-bold text-[#0F3D56] whitespace-nowrap">{s.label}</td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{s.pattern}</td>
                      <td className="py-2.5 px-3 text-slate-800 leading-relaxed">{s.action}</td>
                      <td className="py-2.5 px-3 text-slate-600 leading-relaxed">{s.verification}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* When YES vs NO Retorque */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Cuándo SÍ se debe retorquear</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span><strong>A las 4–24 horas en frío (antes de entrar en servicio):</strong> obligatorio en empacaduras blandas de fibra CNA 1/8&quot;, PTFE expandido (ePTFE) y SWG con relleno PTFE debido a la relajación por fluencia fría (creep).</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span><strong>Inmediatamente en la Ronda 4 (circular):</strong> repetir vueltas horarias completas al 100% hasta que ninguna tuerca gire (en manholes de 28–42 pernos suelen requerirse 2 o 3 vueltas).</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span><strong>Pernos de anclaje post-llenado (API 653 §12.3):</strong> tras la prueba hidrostática y asentamiento del fondo, verificar ajuste firme (snug-tight) y asegurar la contratuerca.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span><strong>Cómo ejecutar el retorqueo:</strong> aplicar el <strong>mismo</strong> torque objetivo del 100% en 1 vuelta circular horaria. No aflojar previamente la tuerca y no aumentar el torque por encima del calculado.</span>
                </li>
              </ul>
            </div>

            <div className="bg-red-50/40 border border-red-200 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-red-900 font-bold text-sm">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Cuándo NO se debe retorquear (seguridad crítica)</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-800 leading-relaxed">
                <li className="flex items-start gap-2">
                  <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                  <span><strong>Nunca bajo presión con fuga activa:</strong> en tanques con combustible o durante prueba hidrostática (API 653 §12.3), está prohibido retorquear o golpear bridas presurizadas que presenten goteo. Despresurizar, drenar y evaluar la causa.</span>
                </li>
                <li className="flex items-start gap-2">
                  <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                  <span><strong>No retorquear empacaduras elastoméricas (Buna-N / Viton) en exceso:</strong> si la goma ya se comprimió 25–30%, seguir apretando la corta y la extruye hacia afuera.</span>
                </li>
                <li className="flex items-start gap-2">
                  <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                  <span><strong>No retorquear juntas en servicio caliente con grafito/CNA envejecido:</strong> una empacadura endurecida tras meses de operación puede fracturarse al perturbarla. Reemplazar la junta en parada.</span>
                </li>
                <li className="flex items-start gap-2">
                  <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                  <span><strong>No usar «un poco más de torque» para compensar fuga:</strong> si la junta fugó con el 100% correcto, el problema suele ser cara picada, desalineación, empacadura dañada o rosca seca.</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Alignment Tolerances */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">
                Tolerancias de alineación y caras (ASME PCC-1 Apéndice E)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-3 text-left font-semibold">Verificación</th>
                    <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">Referencia</th>
                    <th className="py-2 px-3 text-left font-semibold">Límite admisible</th>
                    <th className="py-2 px-3 text-left font-semibold">Acción correctiva en campo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {PCC1_ALIGNMENT_TOLERANCES.map((t, i) => (
                    <tr key={i} className="align-top">
                      <td className="py-2 px-3 font-semibold text-slate-900">{t.check}</td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">{t.reference}</td>
                      <td className="py-2 px-3 text-slate-800">{t.limit}</td>
                      <td className="py-2 px-3 text-slate-600">{t.fieldAction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Safe Disassembly + Tool Accuracy */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Desmontaje seguro de manholes y bridas
              </h2>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-700 leading-relaxed">
                <li>Confirmar permiso de trabajo, aislamiento (LOTO), drenaje total, despresurización y prueba de gases (0% LEL, O₂ 20,9%, H₂S/CO 0 ppm).</li>
                <li>Enganchar la tapa del manhole en su pescante (davit) o bisagra antes de aflojar el primer espárrago (una tapa de 24&quot; pesa 65–110 kg).</li>
                <li>Aflojar siempre el <strong>primer perno en el lado opuesto al operario</strong> (posición 12h o más lejana) y avanzar hacia atrás de forma alternada. Use el modo <strong>Desm.</strong> del diagrama.</li>
                <li>Dejar <strong>2 a 4 pernos retenedores</strong> flojos (1–2 vueltas) hasta comprobar que no existe presión residual ni líquido atrapado al despegar la junta.</li>
                <li>Retirar y descartar la empacadura usada; limpiar caras sin rayar radialmente; inspeccionar roscas y descartar espárragos con corrosión o estiramiento.</li>
              </ol>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">
                  Precisión y calibración de herramientas de torque
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2 px-3 text-left font-semibold">Herramienta</th>
                      <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Precisión</th>
                      <th className="py-2 px-3 text-left font-semibold">Uso / Calibración</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {TORQUE_TOOL_ACCURACY.map((t, i) => (
                      <tr key={i} className="align-top">
                        <td className="py-2 px-3 font-semibold text-slate-900">{t.tool}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {t.accuracy}
                        </td>
                        <td className="py-2 px-3 text-slate-600 leading-relaxed">
                          <div className="text-slate-800">{t.bestUse}</div>
                          <div className="text-[11px] mt-0.5">{t.calibrationNote}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: REGISTRO DE CAMPO ==================== */}
      {activeTab === 'registros' && (
        <div className="space-y-4">
          {/* Save Current Calculation Form */}
          <form
            onSubmit={handleSaveLog}
            className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Registrar protocolo del cálculo activo
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {result.assembly.code} · {result.assembly.name} ·{' '}
                  <span className="font-mono font-semibold text-[#0F3D56]">
                    {result.boltCount} × {result.bolt.label} · {formatTorqueByUnit(result.finalTorque, unit)}
                  </span>
                </p>
              </div>
              <span className="text-[11px] text-slate-500">
                Guardado local offline en este dispositivo
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label htmlFor="log-tank" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Tanque
                </label>
                <select
                  id="log-tank"
                  value={tankId}
                  onChange={(e) => setTankId(e.target.value as TankId)}
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                >
                  {TANK_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="log-tag" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Tag / Junta
                </label>
                <input
                  id="log-tag"
                  type="text"
                  value={equipmentTag}
                  onChange={(e) => setEquipmentTag(e.target.value)}
                  placeholder="Ej. MH-01, H69, N-04"
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="log-ot" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Orden de trabajo (OT)
                </label>
                <input
                  id="log-ot"
                  type="text"
                  value={otCode}
                  onChange={(e) => setOtCode(e.target.value)}
                  placeholder="Ej. OT-2026-0412"
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="log-status" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Estado de retorqueo
                </label>
                <select
                  id="log-status"
                  value={retorqueStatus}
                  onChange={(e) =>
                    setRetorqueStatus(e.target.value as SavedTorqueLogRecord['retorqueStatus'])
                  }
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                >
                  {RETORQUE_STATUS_CYCLE.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="log-serial" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Serial torquímetro
                </label>
                <input
                  id="log-serial"
                  type="text"
                  value={wrenchSerial}
                  onChange={(e) => setWrenchSerial(e.target.value)}
                  placeholder="Ej. TQ-SNAP-014"
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="log-cal" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Venc. calibración
                </label>
                <input
                  id="log-cal"
                  type="date"
                  value={wrenchCalDue}
                  onChange={(e) => setWrenchCalDue(e.target.value)}
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="log-tech" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Técnico ejecutor
                </label>
                <input
                  id="log-tech"
                  type="text"
                  value={technician}
                  onChange={(e) => setTechnician(e.target.value)}
                  placeholder="Nombre y apellido"
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="log-insp" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Inspector QA / API 653
                </label>
                <input
                  id="log-insp"
                  type="text"
                  value={inspector}
                  onChange={(e) => setInspector(e.target.value)}
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <label htmlFor="log-notes" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Observaciones de campo
                </label>
                <input
                  id="log-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Condición de caras, reemplazo de espárragos, lote de empacadura, etc."
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleExportPdf()}
                disabled={isExportingPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                Exportar PDF con estos datos
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D56] hover:bg-slate-800 rounded-md whitespace-nowrap cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Guardar registro
              </button>
            </div>
          </form>

          {/* Saved Logs Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Historial de protocolos guardados ({savedLogs.length})
              </h2>
            </div>

            {savedLogs.length === 0 ? (
              <div className="py-12 px-4 text-center text-sm text-slate-500">
                Aún no hay protocolos de torqueo guardados. Complete el formulario superior para archivar el cálculo activo y hacer seguimiento al retorqueo de 24 h.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">Fecha</th>
                      <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">Tanque / Tag</th>
                      <th className="py-2 px-3 text-left font-semibold">Elemento / Pernería</th>
                      <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Torque 100%</th>
                      <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">Torquímetro</th>
                      <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">Estado retorque</th>
                      <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {savedLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50 align-top">
                        <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                          {log.dateYmd}
                          {log.otCode && <div className="text-[11px] text-slate-500">{log.otCode}</div>}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold font-mono text-[#0F3D56]">{log.tankId}</div>
                          <div className="text-slate-700">{log.equipmentTag}</div>
                        </td>
                        <td className="py-2.5 px-3 min-w-[210px]">
                          <div className="font-semibold text-slate-900">{log.assemblyName}</div>
                          <div className="text-[11px] text-slate-600 font-mono">
                            {log.boltSummary} · Llave {log.wrenchAfLabel} · {log.materialCode} · K={log.kFactor.toFixed(2)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap font-bold text-slate-900">
                          {formatTorqueByUnit(
                            {
                              ftLb: log.finalTorqueFtLb,
                              nM: log.finalTorqueNm,
                              kgfM: log.finalTorqueKgfM,
                            },
                            unit
                          )}
                          <div className="text-[11px] font-normal text-slate-500">
                            {log.selectedYieldPct.toFixed(0)}% Sy
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {log.wrenchSerial || '—'}
                          {log.wrenchCalDue && (
                            <div className="text-[11px] text-slate-500 font-mono">Vence {log.wrenchCalDue}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleCycleRetorqueStatus(log.id)}
                            title="Clic para cambiar el estado de retorqueo"
                            className={`px-2 py-1 text-[11px] font-semibold rounded border cursor-pointer ${
                              log.retorqueStatus === 'Retorqueado 24 h'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : log.retorqueStatus === 'Pendiente retorque'
                                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {log.retorqueStatus}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleExportPdf(log)}
                              className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
                            >
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLoadLog(log)}
                              className="px-2 py-1 text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded cursor-pointer"
                            >
                              Cargar
                            </button>
                            {pendingDeleteId === log.id ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteLog(log.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(log.id)}
                                aria-label={`Eliminar registro ${log.equipmentTag}`}
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
