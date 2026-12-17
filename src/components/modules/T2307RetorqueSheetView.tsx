import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Calculator,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Info,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, withBaseUrl } from '../../data/activitiesData';
import {
  AssemblyCategory,
  BOLT_MATERIALS,
  CATEGORY_LABELS,
  FLANGE_ASSEMBLY_MAP,
  GASKET_TYPES,
  LUBRICANTS,
  LUBRICANT_MAP,
} from '../../data/boltingTorqueData';
import {
  FindingSeverity,
  JointExecutionStatus,
  T2307_PHOTO_EVIDENCE,
  T2307_SPEC_DRAWINGS,
  T2307_TANK_SPEC,
  T2307JointRow,
  T2307SheetState,
  createInitialT2307SheetState,
  loadT2307SheetState,
  saveT2307SheetState,
} from '../../data/t2307RetorqueSheetData';
import {
  TorqueUnit,
  computeBoltTorque,
  createDefaultTorqueInput,
  formatTorqueByUnit,
  formatTorqueNum,
} from '../../utils/boltingTorqueEngine';
import { exportT2307RetorquePdf } from '../../utils/t2307RetorquePdfExport';

export interface T2307RetorqueSheetViewProps {
  unit: TorqueUnit;
  activeUserName: string;
  todayYmd: string;
  onOpenInCalculator: (payload: {
    assemblyId: string;
    materialId: string;
    gasketId: string;
    lubricantId: string;
    tag: string;
    note: string;
  }) => void;
}

const STATUS_OPTIONS: JointExecutionStatus[] = [
  'Pendiente',
  'Corregir antes',
  'Conforme',
  'No aplica',
];

const CATEGORY_ORDER: AssemblyCategory[] = [
  'manhole_cuerpo',
  'valvula',
  'brida_b165',
  'brida_b1647',
  'manhole_techo',
  'cleanout',
  'techo_accesorio',
  'anclaje',
];

const ALL_ASSEMBLIES = Object.values(FLANGE_ASSEMBLY_MAP);
const EVIDENCE_MAP = Object.fromEntries(
  [...T2307_PHOTO_EVIDENCE, ...T2307_SPEC_DRAWINGS].map((ev) => [ev.id, ev])
);

const QUICK_FINDINGS = [
  {
    code: '4A',
    tag: 'Crítico',
    evidenceId: 'ev_ball4',
    title: 'Bola 4" lado tanque',
    detail: '1 tuerca a ras (0 hilos) y óxido en los 8 espárragos. Reemplazar o centrar y lubricar antes.',
    tone: 'critico' as FindingSeverity,
  },
  {
    code: '5B',
    tag: 'Atención',
    evidenceId: 'ev_ball6',
    title: 'Bola 6" lado tubería',
    detail: 'Tuercas mezcladas (negras oxidadas y plateadas) y 1 casi a ras. Falta palanca.',
    tone: 'atencion' as FindingSeverity,
  },
  {
    code: '3A',
    tag: 'Atención',
    evidenceId: 'ev_cnv14',
    title: 'Compuerta CNV 14"',
    detail: '2 espárragos con óxido naranja y proyección larga (6–7 hilos). Falta volante.',
    tone: 'atencion' as FindingSeverity,
  },
  {
    code: '1',
    tag: 'Atención',
    evidenceId: 'ev_mh',
    title: 'Manhole 30" (42 ag.)',
    detail: 'Abierto con pintura en cara de junta. Limpiar e instalar empacadura nueva para gasolina.',
    tone: 'atencion' as FindingSeverity,
  },
];

function severityBadgeClass(sev: FindingSeverity): string {
  if (sev === 'critico') return 'bg-red-50 text-red-800 border-red-200';
  if (sev === 'atencion') return 'bg-amber-50 text-amber-800 border-amber-200';
  if (sev === 'verificar') return 'bg-sky-50 text-sky-800 border-sky-200';
  return 'bg-emerald-50 text-emerald-800 border-emerald-200';
}

function severityIcon(sev: FindingSeverity) {
  if (sev === 'critico') return <AlertOctagon className="h-3.5 w-3.5 shrink-0 text-red-700" />;
  if (sev === 'atencion') return <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />;
  if (sev === 'verificar') return <HelpCircle className="h-3.5 w-3.5 shrink-0 text-sky-700" />;
  return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />;
}

function statusSelectClass(status: JointExecutionStatus): string {
  if (status === 'Corregir antes') return 'bg-red-50 border-red-300 text-red-900 font-semibold';
  if (status === 'Conforme') return 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold';
  if (status === 'No aplica') return 'bg-slate-100 border-slate-200 text-slate-500';
  return 'bg-white border-slate-300 text-slate-800';
}

function formatDateEs(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return ymd;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function T2307RetorqueSheetView({
  unit,
  activeUserName,
  todayYmd,
  onOpenInCalculator,
}: T2307RetorqueSheetViewProps) {
  const [sheet, setSheet] = useState<T2307SheetState>(() =>
    loadT2307SheetState(todayYmd, activeUserName)
  );
  const [isExporting, setIsExporting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [lightboxMediaMode, setLightboxMediaMode] = useState<'primary' | 'secondary' | 'video'>('primary');

  useEffect(() => {
    saveT2307SheetState(sheet);
  }, [sheet]);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  useEffect(() => {
    if (!lightboxId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxId]);

  const activeLubricant =
    LUBRICANT_MAP[sheet.header.lubricantId] ?? LUBRICANT_MAP['nickel_antiseize'];

  const groupedAssemblies = useMemo(
    () =>
      CATEGORY_ORDER.map((cat) => ({
        category: cat,
        label: CATEGORY_LABELS[cat],
        items: ALL_ASSEMBLIES.filter((a) => a.category === cat),
      })).filter((g) => g.items.length > 0),
    []
  );

  const computedRows = useMemo(
    () =>
      sheet.joints.map((row) => {
        const cfg = createDefaultTorqueInput(row.assemblyId);
        cfg.materialId = row.materialId;
        cfg.gasketId = row.gasketId;
        cfg.lubricantId = activeLubricant.id;
        return { row, calc: computeBoltTorque(cfg) };
      }),
    [sheet.joints, activeLubricant.id]
  );

  const summary = useMemo(() => {
    const active = computedRows.filter((e) => e.row.status !== 'No aplica');
    const naCount = computedRows.length - active.length;
    const conformeCount = active.filter((e) => e.row.status === 'Conforme').length;
    const fixItems = active.filter((e) => e.row.status === 'Corregir antes').map((e) => e.row.itemCode);
    const pendingCount = active.filter((e) => e.row.status === 'Pendiente').length;

    const byDia = new Map<string, { count: number; diaIn: number; afLabel: string; afMm: number }>();
    let totalStuds = 0;
    let optionalStuds = 0;
    let maxFtLb = 0;

    for (const { row, calc } of active) {
      totalStuds += calc.boltCount;
      if (row.optionalFace) optionalStuds += calc.boltCount;
      if (calc.finalTorque.ftLb > maxFtLb) maxFtLb = calc.finalTorque.ftLb;
      const existing = byDia.get(calc.bolt.label);
      if (existing) {
        existing.count += calc.boltCount;
      } else {
        byDia.set(calc.bolt.label, {
          count: calc.boltCount,
          diaIn: calc.bolt.diameterIn,
          afLabel: calc.bolt.heavyHexNutAfLabel,
          afMm: calc.bolt.heavyHexNutAfMm,
        });
      }
    }

    const sortedDias = Array.from(byDia.entries()).sort((a, b) => a[1].diaIn - b[1].diaIn);
    const checkedCount = sheet.checklist.filter((c) => c.checked).length;

    return {
      activeCount: active.length,
      naCount,
      conformeCount,
      fixItems,
      pendingCount,
      totalStuds,
      optionalStuds,
      maxFtLb,
      sortedDias,
      checkedCount,
    };
  }, [computedRows, sheet.checklist]);

  const updateHeader = <K extends keyof T2307SheetState['header']>(
    key: K,
    value: T2307SheetState['header'][K]
  ) => {
    setSheet((prev) => {
      const nextHeader = { ...prev.header, [key]: value };
      if (key === 'dateYmd' && typeof value === 'string') {
        const compact = value.replace(/-/g, '');
        if (compact.length === 8) {
          nextHeader.documentCode = `FOR-SGM-653-TQ-T2307-${compact}`;
        }
      }
      return { ...prev, header: nextHeader };
    });
  };

  const updateJoint = (id: string, patch: Partial<T2307JointRow>) => {
    setSheet((prev) => ({
      ...prev,
      joints: prev.joints.map((j) => (j.id === id ? { ...j, ...patch } : j)),
    }));
  };

  const handleToggleChecklist = (id: string) => {
    setSheet((prev) => ({
      ...prev,
      checklist: prev.checklist.map((c) => (c.id === id ? { ...c, checked: !c.checked } : c)),
    }));
  };

  const handleAddCustomJoint = () => {
    const customIndex = sheet.joints.filter((j) => j.isCustom).length + 1;
    const newRow: T2307JointRow = {
      id: `j_custom_${Date.now()}_${customIndex}`,
      itemCode: `A${customIndex}`,
      equipmentGroup: 'Junta adicional (ej. MH-2 o válvula)',
      faceLabel: 'Confirmar cara / boquilla',
      evidenceId: '',
      evidenceRef: 'Campo',
      assemblyId: 'mh_shell_30',
      assemblyOptions: [],
      sizeVerifyNote: 'Confirmar tamaño en sitio',
      materialId: 'A193-B7',
      gasketId: 'cna_125',
      severity: 'verificar',
      visualFinding: 'Verificar limpieza, proyección y empacadura nueva antes de apretar.',
      chkCleanedLubed: false,
      chkThreadProjection: false,
      chkGasketOk: false,
      chkR1: false,
      chkR2: false,
      chkR3: false,
      chkR4: false,
      chkRetorque24h: false,
      measuredTorque: '',
      status: 'Pendiente',
      fieldNote: '',
      isCustom: true,
    };
    setSheet((prev) => ({ ...prev, joints: [...prev.joints, newRow] }));
    setFeedback({ kind: 'info', text: `Fila adicional ${newRow.itemCode} agregada a la hoja.` });
  };

  const handleRemoveCustomJoint = (id: string) => {
    setSheet((prev) => ({ ...prev, joints: prev.joints.filter((j) => j.id !== id) }));
  };

  const handleResetSheet = () => {
    const fresh = createInitialT2307SheetState(todayYmd, activeUserName);
    setSheet(fresh);
    setConfirmReset(false);
    setFeedback({ kind: 'info', text: 'Hoja T-23-07 restablecida a los valores iniciales.' });
  };

  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      const fileName = await exportT2307RetorquePdf(sheet, unit);
      setFeedback({ kind: 'success', text: `PDF oficial descargado: ${fileName}` });
    } catch {
      setFeedback({ kind: 'error', text: 'No se pudo generar el PDF de la hoja T-23-07.' });
    } finally {
      setIsExporting(false);
    }
  };

  const openEvidence = (id: string, preferredMode: 'primary' | 'secondary' | 'video' = 'primary') => {
    if (!id || !EVIDENCE_MAP[id]) return;
    setLightboxId(id);
    setLightboxMediaMode(preferredMode);
  };

  const activeEvidence = lightboxId ? EVIDENCE_MAP[lightboxId] ?? null : null;

  return (
    <div className="space-y-4">
      {/* Action Bar (hidden when printing) */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2">
            <label
              htmlFor="t2307-lub-select"
              className="text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Lubricante / K:
            </label>
            <select
              id="t2307-lub-select"
              value={sheet.header.lubricantId}
              onChange={(e) => updateHeader('lubricantId', e.target.value)}
              className="h-9 px-2.5 text-xs sm:text-sm font-medium bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              {LUBRICANTS.map((l) => (
                <option key={l.id} value={l.id}>
                  {`${l.shortName} (±${l.scatterPct}%)`}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleAddCustomJoint}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            Agregar junta
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            {isExporting ? 'Generando PDF…' : 'Descargar PDF (3 págs.)'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 shrink-0" />
            Imprimir hoja
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5 border border-red-200 bg-red-50 rounded-md px-2 h-9">
              <span className="text-xs font-semibold text-red-800 whitespace-nowrap">
                ¿Restaurar?
              </span>
              <button
                type="button"
                onClick={handleResetSheet}
                className="px-2 py-1 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded whitespace-nowrap cursor-pointer"
              >
                Sí
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded whitespace-nowrap cursor-pointer"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-50 border border-slate-300 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              Restablecer
            </button>
          )}
        </div>
      </div>

      {/* Transient Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm border rounded-md print:hidden ${
            feedback.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedback.kind === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : feedback.kind === 'error' ? (
              <AlertOctagon className="h-4 w-4 shrink-0 text-red-700" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-sky-700" />
            )}
            <span className="font-medium truncate">{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline shrink-0 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Official Printable Sheet */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print:border-slate-400 print:rounded-none">
        {/* Institutional Header with Company Logo */}
        <div className="bg-[#0F3D56] text-white px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={INSTITUTIONAL_META.officialLogoPath}
              alt={INSTITUTIONAL_META.empresa}
              className="h-12 sm:h-14 w-auto object-contain bg-white px-2 py-1 rounded border border-slate-200 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-200 truncate">
                {INSTITUTIONAL_META.empresa} · {INSTITUTIONAL_META.rif}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-white leading-tight">
                HOJA DE CONTROL DE TORQUEO Y RETORQUEO — TANQUE {T2307_TANK_SPEC.tankId}
              </h2>
              <p className="mt-0.5 text-xs text-sky-100">
                {T2307_TANK_SPEC.product} · {T2307_TANK_SPEC.roofType} · Ø {T2307_TANK_SPEC.diameterM} × H {T2307_TANK_SPEC.heightM} · {T2307_TANK_SPEC.capacity}
              </p>
            </div>
          </div>

          <div className="md:text-right shrink-0 border-t border-white/15 pt-2 md:border-t-0 md:pt-0">
            <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-white">
              {sheet.header.documentCode}
            </div>
            <div className="text-[11px] text-sky-200 font-medium">
              ASME PCC-1-2022 · API 650 / API 653
            </div>
            <div className="text-[11px] text-sky-100">
              Fecha: {formatDateEs(sheet.header.dateYmd)} · Planta Guatire
            </div>
          </div>
        </div>

        {/* Editable Header Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border-b border-slate-200">
          <div className="bg-slate-50/80 px-3 py-2">
            <label htmlFor="t2307-date" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Fecha de ejecución
            </label>
            <input
              id="t2307-date"
              type="date"
              value={sheet.header.dateYmd}
              onChange={(e) => updateHeader('dateYmd', e.target.value)}
              className="mt-0.5 w-full h-7 px-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="bg-slate-50/80 px-3 py-2">
            <label htmlFor="t2307-ot" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Orden de Trabajo (OT)
            </label>
            <input
              id="t2307-ot"
              type="text"
              value={sheet.header.otCode}
              onChange={(e) => updateHeader('otCode', e.target.value)}
              placeholder="Ej. OT-23-07-042"
              className="mt-0.5 w-full h-7 px-2 text-xs font-mono bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="bg-slate-50/80 px-3 py-2">
            <label htmlFor="t2307-pt" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Permiso SIHO / PT
            </label>
            <input
              id="t2307-pt"
              type="text"
              value={sheet.header.permitCode}
              onChange={(e) => updateHeader('permitCode', e.target.value)}
              placeholder="Ej. PT-23-07-2026"
              className="mt-0.5 w-full h-7 px-2 text-xs font-mono bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="bg-slate-50/80 px-3 py-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Lubricante activo / Factor K
            </div>
            <div className="mt-1 text-xs font-semibold text-slate-900 truncate" title={activeLubricant.name}>
              {activeLubricant.name}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-600">
              K = {activeLubricant.kFactor.toFixed(2)} (±{activeLubricant.scatterPct}%)
            </div>
          </div>

          <div className="bg-white px-3 py-2">
            <label htmlFor="t2307-w1" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Torquímetro #1 (modelo / serial)
            </label>
            <input
              id="t2307-w1"
              type="text"
              value={sheet.header.wrench1ModelSerial}
              onChange={(e) => updateHeader('wrench1ModelSerial', e.target.value)}
              placeholder="Ej. Proto 1/2&quot; · S/N 1042"
              className="mt-0.5 w-full h-7 px-2 text-xs bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="bg-white px-3 py-2">
            <label htmlFor="t2307-w1-cal" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Vencimiento cal. #1
            </label>
            <input
              id="t2307-w1-cal"
              type="date"
              value={sheet.header.wrench1CalDue}
              onChange={(e) => updateHeader('wrench1CalDue', e.target.value)}
              className="mt-0.5 w-full h-7 px-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="bg-white px-3 py-2">
            <label htmlFor="t2307-w2" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Torquímetro #2 / Hidráulico
            </label>
            <input
              id="t2307-w2"
              type="text"
              value={sheet.header.wrench2ModelSerial}
              onChange={(e) => updateHeader('wrench2ModelSerial', e.target.value)}
              placeholder="Para MCT 20&quot; (≥ 600 ft·lb)"
              className="mt-0.5 w-full h-7 px-2 text-xs bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="bg-white px-3 py-2">
            <label htmlFor="t2307-w2-cal" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Vencimiento cal. #2
            </label>
            <input
              id="t2307-w2-cal"
              type="date"
              value={sheet.header.wrench2CalDue}
              onChange={(e) => updateHeader('wrench2CalDue', e.target.value)}
              className="mt-0.5 w-full h-7 px-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>
        </div>

        {/* Personnel Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-200 border-b border-slate-200">
          <div className="bg-slate-50/50 px-3 py-2">
            <label htmlFor="t2307-tech" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Técnico mecánico ejecutor
            </label>
            <input
              id="t2307-tech"
              type="text"
              value={sheet.header.technician}
              onChange={(e) => updateHeader('technician', e.target.value)}
              placeholder="Nombre y apellido"
              className="mt-0.5 w-full h-7 px-2 text-xs bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="bg-slate-50/50 px-3 py-2">
            <label htmlFor="t2307-insp" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Inspector QA / API 653
            </label>
            <input
              id="t2307-insp"
              type="text"
              value={sheet.header.inspector}
              onChange={(e) => updateHeader('inspector', e.target.value)}
              placeholder="Nombre y apellido"
              className="mt-0.5 w-full h-7 px-2 text-xs bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div className="bg-slate-50/50 px-3 py-2">
            <label htmlFor="t2307-pdvsa" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Supervisión PDVSA
            </label>
            <input
              id="t2307-pdvsa"
              type="text"
              value={sheet.header.pdvsaSupervisor}
              onChange={(e) => updateHeader('pdvsaSupervisor', e.target.value)}
              placeholder="Nombre y apellido"
              className="mt-0.5 w-full h-7 px-2 text-xs bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>
        </div>

        {/* Live Totals & Tooling Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-white">
          <div className="px-4 py-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Juntas conformes
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-extrabold font-mono tabular-nums text-[#0F3D56]">
                {summary.conformeCount} / {summary.activeCount}
              </span>
              <span className="text-xs text-slate-600">
                {summary.pendingCount} pendientes
                {summary.naCount > 0 ? ` · ${summary.naCount} N/A` : ''}
              </span>
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Por corregir antes de torquear
            </div>
            <div className="mt-1 flex items-center gap-2">
              {summary.fixItems.length > 0 ? (
                <AlertOctagon className="h-4 w-4 shrink-0 text-red-700" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              )}
              <span
                className={`text-xl font-extrabold font-mono tabular-nums ${
                  summary.fixItems.length > 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {summary.fixItems.length}
              </span>
              <span className="text-xs text-slate-600 truncate">
                {summary.fixItems.length > 0
                  ? `Ítems ${summary.fixItems.join(', ')}`
                  : 'Sin hallazgos abiertos'}
              </span>
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Espárragos del lote activo
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-extrabold font-mono tabular-nums text-slate-900">
                {summary.totalStuds}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                ({summary.totalStuds * 2} tuercas 2H)
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-600">
              {summary.sortedDias.map(([lbl, info]) => `${info.count}×${lbl}`).join(' · ')}
              {summary.optionalStuds > 0 && (
                <span className="text-slate-500">
                  {' '}
                  ({summary.totalStuds - summary.optionalStuds} sin 4B)
                </span>
              )}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <Wrench className="h-3 w-3 shrink-0" />
              Copas AF requeridas
            </div>
            <div className="mt-1 text-xs font-bold font-mono tabular-nums text-slate-900 leading-snug">
              {summary.sortedDias.map(([, info]) => info.afLabel).join(' · ') || '—'}
            </div>
            {summary.maxFtLb >= 500 ? (
              <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                <span>
                  Máx. {formatTorqueNum(summary.maxFtLb)} ft·lb: llave ≥ 600 ft·lb o hidráulica
                </span>
              </div>
            ) : (
              <div className="mt-1 text-[11px] text-slate-500">
                Torquímetro calibrado (sin llave de impacto)
              </div>
            )}
          </div>
        </div>

        {/* Visual Findings Summary Banner */}
        <div className="bg-amber-50/70 border-b border-amber-200 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              <span>Verificación visual de las fotos y videos — 4 puntos clave antes de apretar</span>
            </div>
            <span className="text-[11px] text-amber-900">
              Haz clic en cualquier tarjeta para abrir la foto o video
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {QUICK_FINDINGS.map((qf) => (
              <button
                key={qf.code}
                type="button"
                onClick={() => openEvidence(qf.evidenceId)}
                className="text-left bg-white hover:bg-amber-50/40 border border-amber-200 rounded-md px-2.5 py-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-slate-900 truncate">
                    Ítem {qf.code} · {qf.title}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold border rounded shrink-0 ${severityBadgeClass(
                      qf.tone
                    )}`}
                  >
                    {qf.tag}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-700 leading-snug">{qf.detail}</p>
              </button>
            ))}
          </div>
        </div>

        {/* 1. Interactive Annotation Matrix */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#0F3D56]">
            1. Matriz de torqueo y anotaciones de campo ({sheet.joints.length} juntas)
          </div>
          <div className="text-[11px] text-slate-600">
            Pre-ajuste: <strong>L</strong> limpio/lubricado · <strong>P</strong> proyección 2–3 hilos · <strong>E</strong> empacadura OK · R1–R3 en estrella, R4 circular
          </div>
        </div>

        <div className="overflow-x-auto border-b border-slate-200">
          <table className="w-full min-w-[1180px] border-collapse text-xs">
            <thead>
              <tr className="bg-[#0F3D56] text-white text-[10px] font-bold uppercase tracking-wider">
                <th className="px-2 py-2.5 text-center border-r border-white/15 w-20">Ítem</th>
                <th className="px-2.5 py-2.5 text-left border-r border-white/15 min-w-[190px]">
                  Equipo / Cara / Hallazgo
                </th>
                <th className="px-2 py-2.5 text-left border-r border-white/15 w-48">
                  Especificación (editable)
                </th>
                <th className="px-2 py-2.5 text-left border-r border-white/15 w-32">
                  Pernería / AF
                </th>
                <th className="px-1.5 py-2.5 text-center border-r border-white/15 w-16">
                  Pre
                </th>
                <th className="px-2 py-2.5 text-center border-r border-white/15 w-20">
                  R1 · 30%
                </th>
                <th className="px-2 py-2.5 text-center border-r border-white/15 w-20">
                  R2 · 60%
                </th>
                <th className="px-2 py-2.5 text-center border-r border-white/15 w-22 bg-sky-900">
                  R3 · 100%
                </th>
                <th className="px-2 py-2.5 text-center border-r border-white/15 w-20">
                  R4 · Circ.
                </th>
                <th className="px-1.5 py-2.5 text-center border-r border-white/15 w-14">
                  Ret. 24h
                </th>
                <th className="px-2 py-2.5 text-left border-r border-white/15 w-32">
                  Estado
                </th>
                <th className="px-2 py-2.5 text-left border-r border-white/15 min-w-[155px]">
                  Torq. real / Obs.
                </th>
                <th className="px-2 py-2.5 text-center w-16 print:hidden">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {computedRows.map(({ row, calc }) => {
                const isNa = row.status === 'No aplica';
                const rowBg = isNa
                  ? 'bg-slate-50/70 opacity-65'
                  : row.status === 'Conforme'
                    ? 'bg-emerald-50/25'
                    : row.severity === 'critico'
                      ? 'bg-red-50/25'
                      : 'bg-white';

                return (
                  <tr key={row.id} className={`${rowBg} align-top`}>
                    {/* Item & Evidence */}
                    <td className="px-2 py-2.5 border-r border-slate-200 text-center">
                      <div className="inline-flex items-center justify-center gap-1 px-1.5 py-0.5 rounded border text-xs font-extrabold font-mono tabular-nums text-slate-900 bg-slate-50 border-slate-200">
                        {severityIcon(row.severity)}
                        <span>{row.itemCode}</span>
                      </div>
                      {row.evidenceId ? (
                        <button
                          type="button"
                          onClick={() => openEvidence(row.evidenceId)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700 hover:text-sky-900 underline cursor-pointer"
                        >
                          <Camera className="h-3 w-3 shrink-0" />
                          <span>{row.evidenceRef}</span>
                        </button>
                      ) : (
                        <div className="mt-1 text-[10px] text-slate-500">{row.evidenceRef}</div>
                      )}
                    </td>

                    {/* Equipment / Face / Finding */}
                    <td className="px-2.5 py-2.5 border-r border-slate-200">
                      {row.isCustom ? (
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={row.equipmentGroup}
                            onChange={(e) => updateJoint(row.id, { equipmentGroup: e.target.value })}
                            aria-label="Equipo de junta adicional"
                            className="w-full h-7 px-1.5 text-xs font-bold bg-white border border-slate-300 rounded text-slate-900"
                          />
                          <input
                            type="text"
                            value={row.faceLabel}
                            onChange={(e) => updateJoint(row.id, { faceLabel: e.target.value })}
                            aria-label="Cara de junta adicional"
                            className="w-full h-6 px-1.5 text-[11px] bg-white border border-slate-200 rounded text-slate-700"
                          />
                        </div>
                      ) : (
                        <>
                          <div className="font-bold text-slate-900 leading-snug">
                            {row.equipmentGroup}
                          </div>
                          <div className="text-[11px] font-semibold text-[#0F3D56] mt-0.5">
                            {row.faceLabel}
                          </div>
                        </>
                      )}
                      <p className="mt-1 text-[11px] text-slate-600 leading-snug">
                        {row.visualFinding}
                      </p>
                      <div className="mt-0.5 text-[10px] text-slate-500">{row.sizeVerifyNote}</div>
                    </td>

                    {/* Inline Editable Assembly / Material / Gasket */}
                    <td className="px-2 py-2.5 border-r border-slate-200 space-y-1">
                      <select
                        value={row.assemblyId}
                        onChange={(e) => updateJoint(row.id, { assemblyId: e.target.value })}
                        aria-label={`Tamaño y clase ítem ${row.itemCode}`}
                        className="w-full h-7 px-1.5 text-[11px] font-semibold bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
                      >
                        {row.assemblyOptions.length > 0 ? (
                          row.assemblyOptions.map((opt) => (
                            <option key={opt.assemblyId} value={opt.assemblyId}>
                              {opt.label}
                            </option>
                          ))
                        ) : (
                          groupedAssemblies.map((grp) => (
                            <optgroup key={grp.category} label={grp.label}>
                              {grp.items.map((asm) => (
                                <option key={asm.id} value={asm.id}>
                                  {`${asm.nominalSize} ${asm.ratingClass} — ${asm.subType}`}
                                </option>
                              ))}
                            </optgroup>
                          ))
                        )}
                      </select>

                      <select
                        value={row.materialId}
                        onChange={(e) => updateJoint(row.id, { materialId: e.target.value })}
                        aria-label={`Material ítem ${row.itemCode}`}
                        className="w-full h-6 px-1.5 text-[10.5px] bg-white border border-slate-200 rounded text-slate-700 focus:outline-none focus:ring-1 focus:ring-sky-500"
                      >
                        {BOLT_MATERIALS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.shortName}
                          </option>
                        ))}
                      </select>

                      <select
                        value={row.gasketId}
                        onChange={(e) => updateJoint(row.id, { gasketId: e.target.value })}
                        aria-label={`Empacadura ítem ${row.itemCode}`}
                        className="w-full h-6 px-1.5 text-[10.5px] bg-white border border-slate-200 rounded text-slate-700 focus:outline-none focus:ring-1 focus:ring-sky-500"
                      >
                        {GASKET_TYPES.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.shortName}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* Fastener / Socket / Length */}
                    <td className="px-2 py-2.5 border-r border-slate-200 font-mono tabular-nums">
                      <div className="font-bold text-slate-900">
                        {calc.boltCount} × {calc.bolt.label}
                      </div>
                      <div className="text-[11px] text-slate-700 mt-0.5">
                        AF {calc.bolt.heavyHexNutAfLabel}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        ({calc.bolt.heavyHexNutAfMm} mm)
                      </div>
                      <div className="text-[10px] text-slate-600 mt-0.5">
                        L: {calc.studLength.recommendedLabel}
                      </div>
                    </td>

                    {/* Pre-Torque Checkboxes */}
                    <td className="px-1.5 py-2.5 border-r border-slate-200">
                      <div className="flex flex-col items-center gap-1 text-[10px] font-mono font-bold text-slate-700">
                        <label
                          title="Roscas limpias y lubricadas"
                          className="inline-flex items-center gap-1 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={row.chkCleanedLubed}
                            onChange={(e) => updateJoint(row.id, { chkCleanedLubed: e.target.checked })}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F3D56] focus:ring-sky-500"
                          />
                          L
                        </label>
                        <label
                          title="Proyección 2–3 hilos (100% tuerca)"
                          className="inline-flex items-center gap-1 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={row.chkThreadProjection}
                            onChange={(e) =>
                              updateJoint(row.id, { chkThreadProjection: e.target.checked })
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F3D56] focus:ring-sky-500"
                          />
                          P
                        </label>
                        <label
                          title="Empacadura nueva / apta para gasolina"
                          className="inline-flex items-center gap-1 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={row.chkGasketOk}
                            onChange={(e) => updateJoint(row.id, { chkGasketOk: e.target.checked })}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F3D56] focus:ring-sky-500"
                          />
                          E
                        </label>
                      </div>
                    </td>

                    {/* R1 30% */}
                    <td className="px-2 py-2.5 border-r border-slate-200 text-center">
                      <div className="font-mono tabular-nums text-[11px] font-bold text-slate-800 whitespace-nowrap">
                        {formatTorqueByUnit(calc.rounds[1].torque, unit)}
                      </div>
                      <label className="mt-2 inline-flex items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.chkR1}
                          onChange={(e) => updateJoint(row.id, { chkR1: e.target.checked })}
                          aria-label={`Ronda 1 30% ítem ${row.itemCode}`}
                          className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                      </label>
                    </td>

                    {/* R2 60% */}
                    <td className="px-2 py-2.5 border-r border-slate-200 text-center">
                      <div className="font-mono tabular-nums text-[11px] font-bold text-slate-800 whitespace-nowrap">
                        {formatTorqueByUnit(calc.rounds[2].torque, unit)}
                      </div>
                      <label className="mt-2 inline-flex items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.chkR2}
                          onChange={(e) => updateJoint(row.id, { chkR2: e.target.checked })}
                          aria-label={`Ronda 2 60% ítem ${row.itemCode}`}
                          className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                      </label>
                    </td>

                    {/* R3 100% */}
                    <td className="px-2 py-2.5 border-r border-slate-200 text-center bg-sky-50/60">
                      <div className="font-mono tabular-nums text-xs font-extrabold text-[#0F3D56] whitespace-nowrap">
                        {formatTorqueByUnit(calc.finalTorque, unit)}
                      </div>
                      <div className="text-[9.5px] font-mono tabular-nums text-slate-500">
                        {calc.selectedYieldPct.toFixed(0)}% Sy
                      </div>
                      <label className="mt-1 inline-flex items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.chkR3}
                          onChange={(e) => updateJoint(row.id, { chkR3: e.target.checked })}
                          aria-label={`Ronda 3 100% ítem ${row.itemCode}`}
                          className="h-4 w-4 rounded border-slate-400 text-[#0F3D56] focus:ring-sky-500"
                        />
                      </label>
                    </td>

                    {/* R4 Circular */}
                    <td className="px-2 py-2.5 border-r border-slate-200 text-center">
                      <div className="font-mono tabular-nums text-[11px] font-bold text-slate-800 whitespace-nowrap">
                        {formatTorqueByUnit(calc.finalTorque, unit)}
                      </div>
                      <label className="mt-2 inline-flex items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.chkR4}
                          onChange={(e) => updateJoint(row.id, { chkR4: e.target.checked })}
                          aria-label={`Ronda 4 circular ítem ${row.itemCode}`}
                          className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                      </label>
                    </td>

                    {/* Retorque 24h */}
                    <td className="px-1.5 py-2.5 border-r border-slate-200 text-center">
                      <div className="text-[10px] font-semibold text-slate-500">24 h</div>
                      <label className="mt-2 inline-flex items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.chkRetorque24h}
                          onChange={(e) => updateJoint(row.id, { chkRetorque24h: e.target.checked })}
                          aria-label={`Retorqueo 24h ítem ${row.itemCode}`}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                      </label>
                    </td>

                    {/* Status */}
                    <td className="px-2 py-2.5 border-r border-slate-200">
                      <select
                        value={row.status}
                        onChange={(e) =>
                          updateJoint(row.id, { status: e.target.value as JointExecutionStatus })
                        }
                        aria-label={`Estado ítem ${row.itemCode}`}
                        className={`w-full h-7 px-1.5 text-[11px] border rounded focus:outline-none focus:ring-1 focus:ring-sky-500 ${statusSelectClass(
                          row.status
                        )}`}
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      {row.optionalFace && (
                        <div className="mt-1 text-[10px] text-slate-500">
                          Opcional (cara abierta)
                        </div>
                      )}
                    </td>

                    {/* Measured Torque & Notes */}
                    <td className="px-2 py-2.5 border-r border-slate-200 space-y-1">
                      <input
                        type="text"
                        value={row.measuredTorque}
                        onChange={(e) => updateJoint(row.id, { measuredTorque: e.target.value })}
                        placeholder="Torque real medido"
                        aria-label={`Torque real medido ítem ${row.itemCode}`}
                        className="w-full h-7 px-2 text-[11px] font-mono bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
                      />
                      <input
                        type="text"
                        value={row.fieldNote}
                        onChange={(e) => updateJoint(row.id, { fieldNote: e.target.value })}
                        placeholder="Anotación de campo..."
                        aria-label={`Observación ítem ${row.itemCode}`}
                        className="w-full h-7 px-2 text-[11px] bg-white border border-slate-200 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-sky-500"
                      />
                    </td>

                    {/* Actions */}
                    <td className="px-2 py-2.5 text-center print:hidden">
                      <div className="flex flex-col items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenInCalculator({
                              assemblyId: row.assemblyId,
                              materialId: row.materialId,
                              gasketId: row.gasketId,
                              lubricantId: activeLubricant.id,
                              tag: `T-23-07 · ${row.itemCode} · ${row.equipmentGroup}`,
                              note: `${row.faceLabel}. ${row.visualFinding}`,
                            })
                          }
                          title="Abrir en Calculadora y diagrama interactivo"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold text-[#0F3D56] bg-slate-100 hover:bg-sky-100 border border-slate-200 rounded whitespace-nowrap cursor-pointer"
                        >
                          <Calculator className="h-3 w-3 shrink-0" />
                          Calc.
                        </button>
                        {row.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomJoint(row.id)}
                            title="Eliminar fila adicional"
                            className="inline-flex items-center justify-center p-1 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 2. Photo Evidence & Visual Inspection Gallery */}
        <div className="p-4 sm:p-5 border-b border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F3D56]">
              2. Evidencia fotográfica y verificación visual ({T2307_TANK_SPEC.inspectionDate})
            </h3>
            <span className="text-xs text-slate-500">
              6 equipos registrados · clic para ampliar imagen o reproducir video
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {T2307_PHOTO_EVIDENCE.map((ev) => (
              <div
                key={ev.id}
                className="border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => openEvidence(ev.id)}
                  className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden group cursor-pointer block text-left"
                >
                  <img
                    src={withBaseUrl(ev.imageUrl)}
                    alt={`${ev.itemRange} — ${ev.title}`}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    loading="lazy"
                  />
                  <div className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-[#0F3D56]/90 text-white rounded">
                    {ev.itemRange}
                  </div>
                  {ev.sourceType === 'video' && (
                    <div className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-slate-900/85 text-white rounded">
                      <Play className="h-3 w-3 fill-white" />
                      Video
                    </div>
                  )}
                  <div className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-white/95 text-slate-800 border border-slate-200 rounded">
                    <Camera className="h-3 w-3" />
                    Ver detalle
                  </div>
                </button>

                <div className="p-3 flex-1 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                        {ev.title}
                      </h4>
                      <div className="text-[11px] text-slate-500">{ev.subtitle}</div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold border rounded shrink-0 ${severityBadgeClass(
                        ev.severity
                      )}`}
                    >
                      {severityIcon(ev.severity)}
                      <span>{ev.severityLabel}</span>
                    </span>
                  </div>

                  <div className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded px-2 py-1">
                    {ev.castingRead}
                  </div>

                  <ul className="space-y-1 text-[11px] text-slate-700 leading-snug list-disc pl-4">
                    {ev.findings.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-2 border-t border-slate-100 text-[11px] text-slate-800 leading-snug">
                    <span className="font-bold text-[#0F3D56]">Acción requerida: </span>
                    {ev.actionRequired}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F3D56]">
                Planos de especificación técnica de espárragos (B7/2H)
              </h4>
              <span className="text-xs text-slate-500">
                2 planos anexos al PDF · clic para ampliar
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {T2307_SPEC_DRAWINGS.map((dr) => (
                <div
                  key={dr.id}
                  className="border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => openEvidence(dr.id)}
                    className="relative aspect-[4/3] w-full bg-white border-b border-slate-200 p-2 overflow-hidden group cursor-pointer block text-left"
                  >
                    <img
                      src={withBaseUrl(dr.imageUrl)}
                      alt={`${dr.itemRange} — ${dr.title}`}
                      className="w-full h-full object-contain group-hover:scale-[1.01] transition-transform duration-200"
                      loading="lazy"
                    />
                    <div className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-[#0F3D56]/90 text-white rounded">
                      {dr.itemRange}
                    </div>
                    <div className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-white/95 text-slate-800 border border-slate-200 rounded">
                      <Camera className="h-3 w-3" />
                      Ver plano
                    </div>
                  </button>
                  <div className="p-3 bg-slate-50/70 space-y-1">
                    <h5 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                      {dr.title}
                    </h5>
                    <p className="text-[11px] text-slate-500">{dr.subtitle}</p>
                    <p className="text-[11px] font-mono text-slate-700 leading-snug">
                      {dr.castingRead}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 3. Pre-Closure Checklist */}
        <div className="p-4 sm:p-5 border-b border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#0F3D56]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F3D56]">
                3. Lista de verificación previa al cierre (API 653 / ASME PCC-1)
              </h3>
            </div>
            <span className="text-xs font-bold font-mono tabular-nums text-slate-700">
              {summary.checkedCount} / {sheet.checklist.length} verificados
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {sheet.checklist.map((item) => (
              <label
                key={item.id}
                className={`flex items-start gap-2.5 p-2.5 border rounded-md cursor-pointer transition-colors ${
                  item.checked
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-white hover:bg-slate-50 border-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => handleToggleChecklist(item.id)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F3D56] focus:ring-sky-500 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-[#0F3D56]">
                      {item.code}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      · {item.reference}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-800 leading-snug">{item.text}</p>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* 4. General Notes & Signature Block */}
        <div className="p-4 sm:p-5 space-y-5">
          <div>
            <label
              htmlFor="t2307-general-notes"
              className="block text-xs font-bold uppercase tracking-wider text-[#0F3D56] mb-1.5"
            >
              4. Observaciones generales y seguimiento de cierre
            </label>
            <textarea
              id="t2307-general-notes"
              rows={3}
              value={sheet.header.generalNotes}
              onChange={(e) => updateHeader('generalNotes', e.target.value)}
              placeholder="Anotar novedades, reemplazos de pernería, empacaduras o seguimiento de retorqueo..."
              className="w-full p-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            {[
              {
                role: 'Ejecutado por · Técnico mecánico',
                org: INSTITUTIONAL_META.empresa,
                name: sheet.header.technician,
              },
              {
                role: 'Verificado por · Inspector QA / API 653',
                org: INSTITUTIONAL_META.empresa,
                name: sheet.header.inspector,
              },
              {
                role: 'Aprobado por · Supervisión PDVSA',
                org: 'Planta de Distribución Guatire',
                name: sheet.header.pdvsaSupervisor,
              },
            ].map((sig) => (
              <div
                key={sig.role}
                className="border border-slate-200 rounded-md bg-slate-50/40 p-3 flex flex-col justify-between min-h-[112px]"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#0F3D56] text-center">
                  {sig.role}
                </div>
                <div className="pt-10">
                  <div className="border-t border-slate-400 pt-1.5 text-xs font-semibold text-slate-900">
                    Nombre: {sig.name.trim() || '___________________________'}
                  </div>
                  <div className="text-[10.5px] text-slate-500 mt-0.5">
                    {sig.org} · C.I. / Fecha: ____________
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Inline Lightbox Modal for Photos & Videos */}
      {activeEvidence && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeEvidence.itemRange} — ${activeEvidence.title}`}
          className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4 print:hidden"
          onClick={() => setLightboxId(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold font-mono text-[#0F3D56]">
                    {activeEvidence.itemRange}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold border rounded ${severityBadgeClass(
                      activeEvidence.severity
                    )}`}
                  >
                    {severityIcon(activeEvidence.severity)}
                    {activeEvidence.severityLabel}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {activeEvidence.timestampLabel}
                  </span>
                </div>
                <h3 className="mt-0.5 text-sm sm:text-base font-bold text-slate-900">
                  {activeEvidence.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLightboxId(null)}
                aria-label="Cerrar vista de evidencia"
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {(activeEvidence.secondaryImageUrl || activeEvidence.videoUrl) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLightboxMediaMode('primary')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                      lightboxMediaMode === 'primary'
                        ? 'bg-[#0F3D56] text-white border-[#0F3D56]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {activeEvidence.sourceType === 'video' ? 'Captura principal' : 'Foto principal'}
                  </button>
                  {activeEvidence.secondaryImageUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxMediaMode('secondary')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                        lightboxMediaMode === 'secondary'
                          ? 'bg-[#0F3D56] text-white border-[#0F3D56]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Foto medición
                    </button>
                  )}
                  {activeEvidence.videoUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxMediaMode('video')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                        lightboxMediaMode === 'video'
                          ? 'bg-[#0F3D56] text-white border-[#0F3D56]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <Play className="h-3 w-3" />
                      Reproducir video
                    </button>
                  )}
                </div>
              )}

              <div
                className={`rounded-md overflow-hidden flex items-center justify-center ${
                  activeEvidence.id.startsWith('spec_')
                    ? 'bg-white border border-slate-200 p-2'
                    : 'bg-slate-950'
                }`}
              >
                {lightboxMediaMode === 'video' && activeEvidence.videoUrl ? (
                  <video
                    controls
                    src={withBaseUrl(activeEvidence.videoUrl)}
                    className="w-full max-h-[58vh] object-contain"
                  />
                ) : (
                  <img
                    src={withBaseUrl(
                      lightboxMediaMode === 'secondary' && activeEvidence.secondaryImageUrl
                        ? activeEvidence.secondaryImageUrl
                        : activeEvidence.imageUrl
                    )}
                    alt={activeEvidence.title}
                    className="w-full max-h-[58vh] object-contain"
                  />
                )}
              </div>

              <div className="text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded px-3 py-2">
                {activeEvidence.castingRead}
              </div>

              <ul className="space-y-1 text-xs text-slate-800 list-disc pl-5">
                {activeEvidence.findings.map((f, idx) => (
                  <li key={idx}>{f}</li>
                ))}
              </ul>

              <div className="bg-sky-50 border border-sky-200 rounded-md px-3 py-2 text-xs text-slate-900">
                <strong className="text-[#0F3D56]">Acción requerida: </strong>
                {activeEvidence.actionRequired}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
