import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../../data/activitiesData';
import {
  API_MIN_STATIONS_EXTERNAL,
  API_MIN_STATIONS_INTERNAL,
  CalibrationAccessoryRow,
  CalibrationRoofType,
  CalibrationSourcePhoto,
  CalibrationVolumeUnit,
  TankCalibrationRecord,
  TankCalibrationStore,
  computeAccessoryVolumeLiters,
  computeCapacityTable,
  computeOpticalRingSummaries,
  computeRingTotalHeight,
  computeStationHeightTotals,
  createDefaultCalibrationForTank,
  loadCalibrationStore,
  saveCalibrationStore,
} from '../../data/calibracionTanquesData';
import {
  exportCalibracionTanqueDocx,
  exportCalibracionTanqueExcel,
  exportCalibracionTanquePdf,
} from '../../utils/calibracionTanquesExports';
import { formatControlledDateSlash } from '../../utils/controlledDocPdfHeader';
import {
  ControlledDocHeader,
  ControlledSignatureItem,
  ControlledSignatureStrip,
} from '../ControlledDocHeader';
import { SignatureModalTarget, SignaturePadModal } from '../SignaturePadModal';
import {
  RemoteSignShareModal,
  RemoteSignShareTarget,
  RemoteSignaturesBar,
} from '../RemoteSignShareModal';
import {
  RemoteSignatureDocRecord,
  clearRemoteSignSlotFromUrl,
  readRemoteSignDeepLink,
  remoteDocToDigitalSignature,
  sanitizeRemoteKey,
  useRemoteDocumentSignatures,
} from '../../utils/remoteSignatureSync';

type CalibrationTabId =
  | 'caratula'
  | 'anillos'
  | 'accesorios'
  | 'opticas'
  | 'aforo'
  | 'hojas';

interface CalibracionTanquesModuleViewProps {
  onPopupOpenChange?: (isOpen: boolean) => void;
}

const ROOF_OPTIONS: CalibrationRoofType[] = [
  'Cónico',
  'Domo',
  'Plano',
  'Otros',
  'Flotante interno',
  'Flotante externo',
];

const VOL_UNITS: CalibrationVolumeUnit[] = [
  'Litros',
  'Metros Cúbicos',
  'Barriles',
  'Galones US',
];

const CAPACITY_STEPS = [
  { label: '1,00 m', value: 1 },
  { label: '0,50 m', value: 0.5 },
  { label: '0,10 m', value: 0.1 },
  { label: '0,05 m', value: 0.05 },
];

function fmt(n: number | null | undefined, digits = 3): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('es-VE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function parseNullableNum(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : null;
}

export function CalibracionTanquesModuleView({
  onPopupOpenChange,
}: CalibracionTanquesModuleViewProps = {}) {
  const [store, setStore] = useState<TankCalibrationStore>(() => loadCalibrationStore());
  const [selectedTankId, setSelectedTankId] = useState<TankId>(() => {
    const link = readRemoteSignDeepLink();
    if (link?.docKey?.startsWith('calibracion_')) {
      const code = link.docKey.replace('calibracion_', '').toUpperCase();
      const match = INSTITUTIONAL_META.tanques.find(
        (id) => sanitizeRemoteKey(id).toUpperCase() === code
      );
      if (match) return match;
    }
    return 'T-23-07';
  });
  const [activeTab, setActiveTab] = useState<CalibrationTabId>('caratula');
  const [activeStationIdx, setActiveStationIdx] = useState<number>(0);
  const [capacityStepM, setCapacityStepM] = useState<number>(0.5);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [busyExport, setBusyExport] = useState<'pdf' | 'docx' | 'xlsx' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [zoomPhoto, setZoomPhoto] = useState<CalibrationSourcePhoto | null>(null);

  // Signature modals
  const [sigTarget, setSigTarget] = useState<SignatureModalTarget | null>(null);
  const [shareTarget, setShareTarget] = useState<RemoteSignShareTarget | null>(null);

  const record: TankCalibrationRecord = store[selectedTankId];
  const remoteDocKey = useMemo(
    () => `calibracion_${sanitizeRemoteKey(selectedTankId)}`,
    [selectedTankId]
  );

  const showToast = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const updateRecord = useCallback(
    (updater: (prev: TankCalibrationRecord) => TankCalibrationRecord) => {
      setStore((prev) => {
        const next: TankCalibrationStore = {
          ...prev,
          [selectedTankId]: updater(prev[selectedTankId]),
        };
        saveCalibrationStore(next);
        return next;
      });
    },
    [selectedTankId]
  );

  // Real-time worldwide signatures via Firestore
  const {
    remoteBySlot,
    cloudActive,
    canWriteCloud,
    isLoading: remoteLoading,
    isSyncing: remoteSyncing,
    lastError: remoteLastError,
    saveSignatureToCloud,
    removeSignatureFromCloud,
    syncBatchToCloud,
  } = useRemoteDocumentSignatures(
    remoteDocKey,
    useCallback(
      (bySlot: Record<string, RemoteSignatureDocRecord>) => {
        if (Object.keys(bySlot).length === 0) return;
        updateRecord((prev) => ({
          ...prev,
          signatures: prev.signatures.map((s) => {
            const remote = bySlot[s.id];
            if (!remote) return s;
            return { ...s, signature: remoteDocToDigitalSignature(remote) };
          }),
        }));
      },
      [updateRecord]
    )
  );

  // Auto-open signature pad if deep-linked via ?signDoc=calibracion_t_23_07&signSlot=...
  useEffect(() => {
    const link = readRemoteSignDeepLink();
    if (!link || link.docKey !== remoteDocKey || !link.slotKey) return;
    const slot = record.signatures.find((s) => s.id === link.slotKey);
    if (!slot) return;
    setSigTarget({
      kind: 'approval',
      id: slot.id,
      label: slot.label,
      contextTitle: `Calibración ${record.tankId} — ${slot.label}`,
      name: slot.name,
      role: slot.role,
      organization: slot.organization,
      existing: slot.signature,
      matchingCount: 0,
    });
    clearRemoteSignSlotFromUrl();
  }, [remoteDocKey, record.signatures, record.tankId]);

  useEffect(() => {
    onPopupOpenChange?.(Boolean(sigTarget || shareTarget || zoomPhoto));
  }, [sigTarget, shareTarget, zoomPhoto, onPopupOpenChange]);

  // Derived engineering values
  const ringSumHeightM = useMemo(() => computeRingTotalHeight(record), [record]);
  const opticalSummaries = useMemo(() => computeOpticalRingSummaries(record), [record]);
  const stationHeightTotals = useMemo(() => computeStationHeightTotals(record), [record]);
  const capacityRows = useMemo(
    () => computeCapacityTable(record, capacityStepM),
    [record, capacityStepM]
  );
  const maxCapacityRow = capacityRows[capacityRows.length - 1];
  const totalIntAccLiters = useMemo(
    () =>
      record.internalAccessories
        .filter((a) => a.includeInDeduction)
        .reduce((sum, a) => sum + computeAccessoryVolumeLiters(a), 0),
    [record.internalAccessories]
  );

  const remoteSyncedIds = useMemo(() => {
    const out: Record<string, boolean> = {};
    Object.keys(remoteBySlot).forEach((k) => {
      out[k] = true;
    });
    return out;
  }, [remoteBySlot]);

  const localPendingCount = useMemo(
    () =>
      record.signatures.filter((s) => Boolean(s.signature?.dataUrl) && !remoteBySlot[s.id]).length,
    [record.signatures, remoteBySlot]
  );

  const controlledSigItems: ControlledSignatureItem[] = useMemo(
    () =>
      record.signatures.map((s) => ({
        id: s.id,
        label: s.label,
        name: s.name,
        role: s.role,
        organization: s.organization,
        signature: s.signature,
      })),
    [record.signatures]
  );

  const handleExportPdf = () => {
    setBusyExport('pdf');
    try {
      exportCalibracionTanquePdf(record, capacityStepM);
      showToast(`PDF de calibración ${record.tankId} descargado.`);
    } finally {
      setBusyExport(null);
    }
  };

  const handleExportDocx = async () => {
    setBusyExport('docx');
    try {
      await exportCalibracionTanqueDocx(record, capacityStepM);
      showToast(`Word (.docx) de calibración ${record.tankId} descargado.`);
    } finally {
      setBusyExport(null);
    }
  };

  const handleExportExcel = async () => {
    setBusyExport('xlsx');
    try {
      await exportCalibracionTanqueExcel(record, Math.min(capacityStepM, 0.1));
      showToast(`Excel (.xlsx) con tabla de aforo ${record.tankId} descargado.`);
    } finally {
      setBusyExport(null);
    }
  };

  const handleResetTank = () => {
    updateRecord(() => createDefaultCalibrationForTank(selectedTankId));
    setConfirmReset(false);
    showToast(`Datos base de ${selectedTankId} restablecidos.`);
  };

  const addAccessoryRow = (kind: 'internal' | 'external') => {
    const newRow: CalibrationAccessoryRow = {
      id: `${kind}-${Date.now()}`,
      qty: 1,
      description: '',
      diameterCm: null,
      lengthCm: null,
      heightFromBottom: '',
      openClosed: kind === 'internal' ? 'Cerrado' : 'Abierto',
      thicknessOrNote: '',
      includeInDeduction: kind === 'internal',
    };
    updateRecord((prev) => ({
      ...prev,
      internalAccessories:
        kind === 'internal' ? [...prev.internalAccessories, newRow] : prev.internalAccessories,
      externalAccessories:
        kind === 'external' ? [...prev.externalAccessories, newRow] : prev.externalAccessories,
    }));
  };

  const updateAccessory = (
    kind: 'internal' | 'external',
    id: string,
    patch: Partial<CalibrationAccessoryRow>
  ) => {
    const key = kind === 'internal' ? 'internalAccessories' : 'externalAccessories';
    updateRecord((prev) => ({
      ...prev,
      [key]: prev[key].map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const removeAccessory = (kind: 'internal' | 'external', id: string) => {
    const key = kind === 'internal' ? 'internalAccessories' : 'externalAccessories';
    updateRecord((prev) => ({
      ...prev,
      [key]: prev[key].filter((a) => a.id !== id),
    }));
  };

  const updateOpticalValue = (
    stationIdx: number,
    ringIdx: number,
    level: 'at20' | 'at80',
    field: 'alphaDeg' | 'alphaHalfDeg' | 'radiusM' | 'diameterM' | 'perimeterM',
    value: string
  ) => {
    updateRecord((prev) => ({
      ...prev,
      opticalStations: prev.opticalStations.map((st, sI) => {
        if (sI !== stationIdx) return st;
        return {
          ...st,
          readings: st.readings.map((rd, rI) => {
            if (rI !== ringIdx) return rd;
            const current = rd[level];
            if (field === 'alphaDeg' || field === 'alphaHalfDeg') {
              return { ...rd, [level]: { ...current, [field]: value } };
            }
            const num = parseNullableNum(value);
            if (field === 'radiusM') {
              return {
                ...rd,
                [level]: {
                  ...current,
                  radiusM: num,
                  diameterM: num !== null ? Number((num * 2).toFixed(4)) : null,
                  perimeterM: num !== null ? Number((2 * Math.PI * num).toFixed(4)) : null,
                },
              };
            }
            return { ...rd, [level]: { ...current, [field]: num } };
          }),
        };
      }),
    }));
  };

  const updateStationHeight = (ringIdx: number, stIdx: number, raw: string) => {
    const num = parseNullableNum(raw);
    updateRecord((prev) => ({
      ...prev,
      stationHeights: prev.stationHeights.map((sh, rI) => {
        if (rI !== ringIdx) return sh;
        const nextArr = [...sh.stationHeightsM];
        nextArr[stIdx] = num;
        return { ...sh, stationHeightsM: nextArr };
      }),
    }));
  };

  // Capacity chart SVG curve points
  const chartPoints = useMemo(() => {
    if (capacityRows.length < 2) return '';
    const maxH = maxCapacityRow?.heightM || 1;
    const maxB = maxCapacityRow?.netBbl || 1;
    const w = 520;
    const h = 160;
    return capacityRows
      .map((row) => {
        const x = 44 + (row.netBbl / maxB) * (w - 60);
        const y = h - 22 - (row.heightM / maxH) * (h - 36);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [capacityRows, maxCapacityRow]);

  const outerClass = isFullscreen
    ? 'fixed inset-0 z-40 overflow-y-auto bg-slate-100 p-3 sm:p-5 print:static print:bg-white print:p-0'
    : 'min-w-0 space-y-4';

  const activeStation = record.opticalStations[activeStationIdx] ?? record.opticalStations[0];

  return (
    <div className={outerClass}>
      <div className="mx-auto max-w-[1400px] space-y-4">
        {/* Controlled Toolbar */}
        <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 print:hidden">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="cal-tank-sel" className="text-xs font-bold text-slate-700">
                Tanque:
              </label>
              <select
                id="cal-tank-sel"
                value={selectedTankId}
                onChange={(e) => setSelectedTankId(e.target.value as TankId)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                {INSTITUTIONAL_META.tanques.map((id) => (
                  <option key={id} value={id}>
                    {id} — {TANK_INFO[id].fuelType} ({TANK_INFO[id].diameterM}m × {TANK_INFO[id].heightM}m)
                    {id === 'T-23-07' ? ' [Datos reales FO-CT-03]' : ''}
                  </option>
                ))}
              </select>
              {notice && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {notice}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={busyExport !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {busyExport === 'pdf' ? 'Generando...' : 'PDF'}
              </button>
              <button
                type="button"
                onClick={handleExportDocx}
                disabled={busyExport !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
              >
                <FileText className="h-3.5 w-3.5" />
                {busyExport === 'docx' ? 'Generando...' : 'Word (.docx)'}
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={busyExport !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                {busyExport === 'xlsx' ? 'Generando...' : 'Excel (.xlsx)'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-700"
                title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
              >
                {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                {isFullscreen ? 'Salir' : 'Completa'}
              </button>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-rose-400 hover:text-rose-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              ) : (
                <div className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px]">
                  <span className="font-semibold text-rose-800">¿Restablecer?</span>
                  <button
                    type="button"
                    onClick={handleResetTank}
                    className="rounded bg-rose-700 px-2 py-0.5 font-semibold text-white"
                  >
                    Sí
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded px-1.5 py-0.5 font-semibold text-slate-700"
                  >
                    No
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="mt-3 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['caratula', '1. Carátula y Tanque'],
                ['anillos', `2. Anillos y Alturas (${record.rings.length})`],
                ['accesorios', `3. Accesorios (${record.internalAccessories.length + record.externalAccessories.length})`],
                ['opticas', '4. Lecturas Ópticas (Est. 1–4)'],
                ['aforo', '5. Alturas y Tabla de Aforo'],
                ['hojas', `6. Hojas Originales (${record.sourcePhotos.length})`],
              ] as [CalibrationTabId, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* Document Sheet */}
        <article className="space-y-5 rounded-xl border border-slate-300 bg-white p-4 shadow-xs sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <ControlledDocHeader
            title={`CALIBRACIÓN DE TANQUES CILÍNDRICOS VERTICALES — ${record.tankId}`}
            subtitle={
              <span>
                Formato de campo: <strong>{record.sourceFormCode}</strong> Ed. {record.sourceEdition} Rev.{' '}
                {record.sourceRevision} ({record.sourceIssueDate}) · {record.calibratedBy} (RIF{' '}
                {record.calibratorRif}) · Normas: <strong>ISO 7507-1/2/3 · API 2A/2B/2C</strong>
              </span>
            }
            documentCode={record.docCode}
            onCodeChange={(v) => updateRecord((p) => ({ ...p, docCode: v }))}
            revision={record.revision}
            onRevisionChange={(v) => updateRecord((p) => ({ ...p, revision: v }))}
            issueDateLabel={formatControlledDateSlash(record.calibrationDate)}
            pageLabel="7 secciones / automática en PDF"
          />

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Ø Medido / Nominal</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {fmt(record.measuredExtDiameterM, 3)} / {fmt(record.nominalExtDiameterM, 3)} m
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Altura Total (Σ Anillos)</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-sky-900 tabular-nums">
                {fmt(ringSumHeightM, 3)} m (GH {fmt(record.referenceHeightGHM, 3)} m)
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Capacidad Neta Est.</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums">
                {maxCapacityRow ? `${fmt(maxCapacityRow.netBbl, 2)} Bbl` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Volumen Neto (m³ / L)</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {maxCapacityRow ? `${fmt(maxCapacityRow.netM3, 3)} m³` : '—'}
              </div>
            </div>
          </div>

          {/* ========================================================== */}
          {/* TAB 1: CARÁTULA Y TANQUE (PÁGS. 1 Y 2)                     */}
          {/* ========================================================== */}
          {activeTab === 'caratula' && (
            <div className="space-y-5">
              <section className="space-y-3">
                <h3 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Página 1 de 7 — Datos del Cliente, Terminal y Parámetros de la Tabla
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  {(
                    [
                      ['Cliente', 'clientName'],
                      ['Contacto', 'contactName'],
                      ['Teléfono', 'contactPhone'],
                      ['Terminal', 'terminalName'],
                      ['Ubicación del Tanque', 'tankLocation'],
                      ['Calibrado por', 'calibratedBy'],
                      ['RIF Calibrador', 'calibratorRif'],
                      ['Archivo No.', 'archiveNo'],
                      ['Oficina Emisor', 'issuingOffice'],
                      ['Incremento Tabla', 'tableIncrementLabel'],
                      ['Idioma Tabla', 'tableLanguage'],
                      ['N° de Copias', 'copiesCount'],
                    ] as [string, keyof TankCalibrationRecord][]
                  ).map(([lbl, key]) => (
                    <label key={key} className="block">
                      <span className="mb-1 block font-semibold text-slate-700">{lbl}</span>
                      <input
                        type="text"
                        value={String(record[key] ?? '')}
                        onChange={(e) => updateRecord((p) => ({ ...p, [key]: e.target.value }))}
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </label>
                  ))}

                  <label className="block sm:col-span-2">
                    <span className="mb-1 block font-semibold text-slate-700">Dirección Cliente</span>
                    <input
                      type="text"
                      value={record.clientAddress}
                      onChange={(e) => updateRecord((p) => ({ ...p, clientAddress: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Volumen en la Tabla</span>
                    <select
                      value={record.tableVolumeUnit}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          tableVolumeUnit: e.target.value as CalibrationVolumeUnit,
                        }))
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                    >
                      {VOL_UNITS.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-700">
                  <strong>Notas FO-CT-03(S):</strong> 1) Valores promedio en 1/16", 1 mm o 1/100" si aplica.
                  2) Lámina asumida de acero salvo indicación contraria. 3) Formato volumen: Barriles (2 decimales) /
                  Metros Cúbicos (3 decimales). 4) Basado en <strong>ISO 7507-1 / ISO 7507-2 / ISO 7507-3 / API 2A-2B / API 2C</strong>.
                  <br />
                  <span className="text-slate-500">
                    Sede calibrador: {record.calibratorAddress} · Tlf: {record.calibratorPhones}
                  </span>
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Página 2 de 7 — 1. Información Técnica del Tanque
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Fecha Calibración</span>
                    <input
                      type="date"
                      value={record.calibrationDate}
                      onChange={(e) => updateRecord((p) => ({ ...p, calibrationDate: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Año Construcción</span>
                    <input
                      type="text"
                      value={record.yearBuilt}
                      onChange={(e) => updateRecord((p) => ({ ...p, yearBuilt: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Tipo de Techo</span>
                    <select
                      value={record.roofType}
                      onChange={(e) =>
                        updateRecord((p) => ({ ...p, roofType: e.target.value as CalibrationRoofType }))
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                    >
                      {ROOF_OPTIONS.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Peso Techo Flotante (kg)</span>
                    <input
                      type="number"
                      value={record.floatingRoofWeightKg ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          floatingRoofWeightKg: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Ø Medido Externo (m)</span>
                    <input
                      type="number"
                      step="0.001"
                      value={record.measuredExtDiameterM ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          measuredExtDiameterM: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Ø Nominal Externo (m)</span>
                    <input
                      type="number"
                      step="0.001"
                      value={record.nominalExtDiameterM ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          nominalExtDiameterM: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Altura Medida (m)</span>
                    <input
                      type="number"
                      step="0.001"
                      value={record.measuredHeightM ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          measuredHeightM: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Altura Nominal (m)</span>
                    <input
                      type="number"
                      step="0.001"
                      value={record.nominalHeightM ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          nominalHeightM: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Altura Segura (m)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={record.safeFillHeightM ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          safeFillHeightM: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Alt. Cubierta (A) (m)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={record.roofDeckHeightAM ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          roofDeckHeightAM: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Temp. Aire Calib. (°C)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={record.airTempCalibrationC ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          airTempCalibrationC: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Alt. Líq. Residual (cm)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={record.liquidHeightCm ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          liquidHeightCm: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </label>

                  <label className="block sm:col-span-2 lg:col-span-3">
                    <span className="mb-1 block font-semibold text-slate-700">Productos a Almacenar</span>
                    <input
                      type="text"
                      value={record.storedProducts}
                      onChange={(e) => updateRecord((p) => ({ ...p, storedProducts: e.target.value }))}
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Producto en Calibración</span>
                    <input
                      type="text"
                      value={record.productInCalibration}
                      onChange={(e) =>
                        updateRecord((p) => ({ ...p, productInCalibration: e.target.value }))
                      }
                      className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900"
                    />
                  </label>
                </div>
              </section>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 2: ANILLOS Y ALTURAS (PÁG. 3)                          */}
          {/* ========================================================== */}
          {activeTab === 'anillos' && (
            <div className="space-y-4">
              <h3 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900">
                Página 3 de 7 — 2. Medidas del Tanque (Circunferencias, Espesores, Alturas y Soldaduras)
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[780px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0F375F] text-[11px] text-white">
                      <th className="px-2 py-2 text-center">Anillo</th>
                      <th className="px-2 py-2 text-right">Circ. Ext. 20% (m)</th>
                      <th className="px-2 py-2 text-right">Circ. Ext. 80% (m)</th>
                      <th className="px-2 py-2 text-right">Espesor (mm)</th>
                      <th className="px-2 py-2 text-right">Altura (m)</th>
                      <th className="px-2 py-2 text-center">N° Sold.</th>
                      <th className="px-2 py-2 text-right">Ancho Sold. (cm)</th>
                      <th className="px-2 py-2 text-right">Ø Int. Est. (m)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {record.rings.map((rg, idx) => {
                      const avgCirc =
                        rg.circ20M && rg.circ80M
                          ? (rg.circ20M + rg.circ80M) / 2
                          : rg.circ20M ?? rg.circ80M ?? 0;
                      const intD =
                        avgCirc > 0 ? avgCirc / Math.PI - (2 * (rg.thicknessMm ?? 0)) / 1000 : null;
                      return (
                        <tr key={rg.ring} className="hover:bg-slate-50">
                          <td className="px-2 py-1.5 text-center font-mono font-bold text-sky-900">
                            {rg.ring}
                          </td>
                          {(
                            [
                              ['circ20M', '0.0001'],
                              ['circ80M', '0.0001'],
                              ['thicknessMm', '0.0001'],
                              ['heightM', '0.001'],
                              ['weldCount', '1'],
                              ['weldWidthCm', '0.1'],
                            ] as ['circ20M' | 'circ80M' | 'thicknessMm' | 'heightM' | 'weldCount' | 'weldWidthCm', string][]
                          ).map(([field, step]) => (
                            <td key={field} className="px-1.5 py-1">
                              <input
                                type="number"
                                step={step}
                                value={rg[field] ?? ''}
                                onChange={(e) => {
                                  const num = parseNullableNum(e.target.value);
                                  updateRecord((p) => ({
                                    ...p,
                                    rings: p.rings.map((r, i) =>
                                      i === idx ? { ...r, [field]: num } : r
                                    ),
                                  }));
                                }}
                                className="w-full rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs tabular-nums focus:border-sky-600 focus:outline-none"
                              />
                            </td>
                          ))}
                          <td className="px-2 py-1.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {fmt(intD, 4)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold text-slate-900">
                      <td colSpan={4} className="px-3 py-2 text-right">
                        Σ ALTURA TOTAL DE ANILLOS:
                      </td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums">
                        {fmt(ringSumHeightM, 3)} m
                      </td>
                      <td colSpan={3} className="px-3 py-2 font-mono text-[11px] text-slate-600">
                        Construcción: {record.shellConstruction}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Alturas de Referencia + Esquema SVG */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2 lg:col-span-7">
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Altura total tanque (A) [m]</span>
                    <input
                      type="number"
                      step="0.001"
                      value={record.totalHeightAM ?? ''}
                      onChange={(e) => {
                        const a = parseNullableNum(e.target.value);
                        updateRecord((p) => ({
                          ...p,
                          totalHeightAM: a,
                          referenceHeightGHM:
                            a !== null && p.gaugePointHeightBM !== null
                              ? Number((a + p.gaugePointHeightBM).toFixed(3))
                              : p.referenceHeightGHM,
                        }));
                      }}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Altura vertical al pto. aforo (B) [m]</span>
                    <input
                      type="number"
                      step="0.001"
                      value={record.gaugePointHeightBM ?? ''}
                      onChange={(e) => {
                        const b = parseNullableNum(e.target.value);
                        updateRecord((p) => ({
                          ...p,
                          gaugePointHeightBM: b,
                          referenceHeightGHM:
                            b !== null && p.totalHeightAM !== null
                              ? Number((p.totalHeightAM + b).toFixed(3))
                              : p.referenceHeightGHM,
                        }));
                      }}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Altura referencia (GH = A + B) [m]</span>
                    <input
                      type="number"
                      step="0.001"
                      value={record.referenceHeightGHM ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          referenceHeightGHM: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono font-bold text-sky-900"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold text-slate-700">Dist. horiz. pto. aforo a pared (C) [m]</span>
                    <input
                      type="number"
                      step="0.001"
                      value={record.gaugeHorizDistCM ?? ''}
                      onChange={(e) =>
                        updateRecord((p) => ({
                          ...p,
                          gaugeHorizDistCM: parseNullableNum(e.target.value),
                        }))
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                </div>

                {/* Reference Tank Diagram SVG */}
                <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white p-3 lg:col-span-5">
                  <svg viewBox="0 0 280 165" className="h-40 w-full max-w-[300px]" role="img" aria-label="Esquema de alturas A, B, GH y C">
                    <rect x="75" y="45" width="130" height="95" fill="#F1F5F9" stroke="#0F375F" strokeWidth="2" />
                    <line x1="75" y1="62" x2="205" y2="62" stroke="#94A3B8" strokeDasharray="3 2" />
                    <line x1="75" y1="78" x2="205" y2="78" stroke="#94A3B8" strokeDasharray="3 2" />
                    <line x1="75" y1="94" x2="205" y2="94" stroke="#94A3B8" strokeDasharray="3 2" />
                    <line x1="75" y1="110" x2="205" y2="110" stroke="#94A3B8" strokeDasharray="3 2" />
                    <line x1="75" y1="126" x2="205" y2="126" stroke="#94A3B8" strokeDasharray="3 2" />
                    {/* Gauge hatch */}
                    <rect x="112" y="24" width="12" height="21" fill="#0F375F" />
                    <line x1="118" y1="24" x2="118" y2="140" stroke="#DC2626" strokeWidth="1.2" strokeDasharray="4 2" />
                    {/* Dimension A */}
                    <line x1="56" y1="45" x2="56" y2="140" stroke="#334155" strokeWidth="1.2" />
                    <text x="20" y="96" fontSize="9" fontWeight="700" fill="#0F172A">A={fmt(record.totalHeightAM, 2)}m</text>
                    {/* Dimension B */}
                    <line x1="94" y1="24" x2="94" y2="45" stroke="#0369A1" strokeWidth="1.2" />
                    <text x="16" y="36" fontSize="8.5" fontWeight="700" fill="#0369A1">B={fmt(record.gaugePointHeightBM, 2)}m</text>
                    {/* Dimension GH */}
                    <line x1="224" y1="24" x2="224" y2="140" stroke="#047857" strokeWidth="1.4" />
                    <text x="229" y="85" fontSize="9" fontWeight="700" fill="#047857">GH</text>
                    <text x="229" y="96" fontSize="8" fill="#047857">{fmt(record.referenceHeightGHM, 2)}m</text>
                    {/* Dimension C */}
                    <line x1="75" y1="14" x2="118" y2="14" stroke="#B45309" strokeWidth="1.2" />
                    <text x="80" y="11" fontSize="8" fontWeight="700" fill="#B45309">C={fmt(record.gaugeHorizDistCM, 3)}m</text>
                    <line x1="55" y1="140" x2="235" y2="140" stroke="#0F172A" strokeWidth="1.6" />
                  </svg>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 3: ACCESORIOS INTERNOS Y EXTERNOS (PÁG. 4)             */}
          {/* ========================================================== */}
          {activeTab === 'accesorios' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Página 4 de 7 — 3. Accesorios Internos y Externos (Medidas en cm)
                </h3>
                <span className="font-mono text-xs font-bold text-emerald-700">
                  Desplazamiento Interno Est.: {fmt(totalIntAccLiters, 1)} L ({fmt(totalIntAccLiters / 158.9873, 2)} Bbl)
                </span>
              </div>

              {(['internal', 'external'] as const).map((kind) => {
                const list =
                  kind === 'internal' ? record.internalAccessories : record.externalAccessories;
                return (
                  <div key={kind} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-800">
                        {kind === 'internal' ? 'Accesorios Internos' : 'Accesorios Externos'} ({list.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => addAccessoryRow(kind)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-sky-600 hover:text-sky-700"
                      >
                        <Plus className="h-3 w-3" />
                        Agregar fila
                      </button>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full min-w-[760px] border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-800 text-[11px] text-white">
                            <th className="w-14 px-2 py-2 text-center">Cant.</th>
                            <th className="min-w-[160px] px-2 py-2 text-left">Descripción</th>
                            <th className="w-24 px-2 py-2 text-right">Ø (cm)</th>
                            <th className="w-24 px-2 py-2 text-right">Long. L (cm)</th>
                            <th className="w-24 px-2 py-2 text-center">Alt. Fondo</th>
                            <th className="w-24 px-2 py-2 text-center">A/C</th>
                            <th className="w-36 px-2 py-2 text-left">Espesor / Nota</th>
                            <th className="w-24 px-2 py-2 text-right">Vol. Est. (L)</th>
                            <th className="w-10 px-1 py-2" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {list.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="px-3 py-4 text-center text-slate-500">
                                Sin accesorios registrados.
                              </td>
                            </tr>
                          ) : (
                            list.map((acc) => (
                              <tr key={acc.id}>
                                <td className="px-1 py-1">
                                  <input
                                    type="number"
                                    value={acc.qty}
                                    onChange={(e) =>
                                      updateAccessory(kind, acc.id, {
                                        qty: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 px-1.5 py-1 text-center font-mono text-xs"
                                  />
                                </td>
                                <td className="px-1 py-1">
                                  <input
                                    type="text"
                                    value={acc.description}
                                    onChange={(e) =>
                                      updateAccessory(kind, acc.id, { description: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                  />
                                </td>
                                <td className="px-1 py-1">
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={acc.diameterCm ?? ''}
                                    onChange={(e) =>
                                      updateAccessory(kind, acc.id, {
                                        diameterCm: parseNullableNum(e.target.value),
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs"
                                  />
                                </td>
                                <td className="px-1 py-1">
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={acc.lengthCm ?? ''}
                                    onChange={(e) =>
                                      updateAccessory(kind, acc.id, {
                                        lengthCm: parseNullableNum(e.target.value),
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs"
                                  />
                                </td>
                                <td className="px-1 py-1">
                                  <input
                                    type="text"
                                    value={acc.heightFromBottom}
                                    onChange={(e) =>
                                      updateAccessory(kind, acc.id, {
                                        heightFromBottom: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 px-2 py-1 text-center text-xs"
                                  />
                                </td>
                                <td className="px-1 py-1">
                                  <select
                                    value={acc.openClosed}
                                    onChange={(e) =>
                                      updateAccessory(kind, acc.id, { openClosed: e.target.value })
                                    }
                                    className="w-full rounded border border-slate-300 bg-white px-1 py-1 text-[11px]"
                                  >
                                    <option value="Abierto">Abierto</option>
                                    <option value="Cerrado">Cerrado</option>
                                  </select>
                                </td>
                                <td className="px-1 py-1">
                                  <input
                                    type="text"
                                    value={acc.thicknessOrNote}
                                    onChange={(e) =>
                                      updateAccessory(kind, acc.id, {
                                        thicknessOrNote: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                  />
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono font-semibold text-slate-800 tabular-nums">
                                  {fmt(computeAccessoryVolumeLiters(acc), 1)}
                                </td>
                                <td className="px-1 py-1 text-center">
                                  <button
                                    type="button"
                                    onClick={() => removeAccessory(kind, acc.id)}
                                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                    aria-label="Eliminar fila"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 4: LECTURAS ÓPTICAS (PÁG. 5)                           */}
          {/* ========================================================== */}
          {activeTab === 'opticas' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Página 5 de 7 — 4. Lecturas Ópticas (Triangulación ISO 7507-3 / API 2C)
                </h3>
                <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                  {record.opticalStations.map((st, idx) => (
                    <button
                      key={st.stationNumber}
                      type="button"
                      onClick={() => setActiveStationIdx(idx)}
                      className={`rounded-md px-3 py-1 text-xs font-semibold ${
                        activeStationIdx === idx
                          ? 'bg-[#0F375F] text-white'
                          : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      Estación {st.stationNumber}
                    </button>
                  ))}
                </div>
              </div>

              {activeStation && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-bold text-slate-800">
                      Estación {activeStation.stationNumber}
                    </span>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-slate-600">Temp. aire:</span>
                      <input
                        type="text"
                        value={activeStation.tempLabel}
                        onChange={(e) =>
                          updateRecord((p) => ({
                            ...p,
                            opticalStations: p.opticalStations.map((s, i) =>
                              i === activeStationIdx ? { ...s, tempLabel: e.target.value } : s
                            ),
                          }))
                        }
                        className="w-40 rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Al editar el Radio (R), el Diámetro (2·R) y Perímetro (2·π·R) se recalculan automáticamente.
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[920px] border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#0F375F] text-[11px] text-white">
                          <th rowSpan={2} className="w-16 border-r border-sky-800 px-2 py-1.5">Anillo</th>
                          <th colSpan={5} className="border-r border-sky-800 px-2 py-1">Lectura al 20% Altura</th>
                          <th colSpan={5} className="px-2 py-1">Lectura al 80% Altura</th>
                        </tr>
                        <tr className="bg-slate-800 text-[10px] text-white">
                          <th className="px-1.5 py-1">α (HA)</th>
                          <th className="px-1.5 py-1">αm (α/2)</th>
                          <th className="px-1.5 py-1">R (m)</th>
                          <th className="px-1.5 py-1">D (m)</th>
                          <th className="border-r border-slate-600 px-1.5 py-1">P (m)</th>
                          <th className="px-1.5 py-1">α (HA)</th>
                          <th className="px-1.5 py-1">αm (α/2)</th>
                          <th className="px-1.5 py-1">R (m)</th>
                          <th className="px-1.5 py-1">D (m)</th>
                          <th className="px-1.5 py-1">P (m)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {activeStation.readings.map((rd, rIdx) => (
                          <tr key={rd.ring} className="hover:bg-slate-50">
                            <td className="border-r border-slate-200 px-2 py-1 text-center font-mono font-bold text-sky-900">
                              A-{rd.ring}
                            </td>
                            {(['at20', 'at80'] as const).map((lvl) => (
                              <Fragment key={lvl}>
                                <td className="px-1 py-1">
                                  <input
                                    type="text"
                                    value={rd[lvl].alphaDeg}
                                    onChange={(e) =>
                                      updateOpticalValue(activeStationIdx, rIdx, lvl, 'alphaDeg', e.target.value)
                                    }
                                    className="w-20 rounded border border-slate-200 px-1 py-0.5 text-center font-mono text-[11px]"
                                  />
                                </td>
                                <td className="px-1 py-1">
                                  <input
                                    type="text"
                                    value={rd[lvl].alphaHalfDeg}
                                    onChange={(e) =>
                                      updateOpticalValue(activeStationIdx, rIdx, lvl, 'alphaHalfDeg', e.target.value)
                                    }
                                    className="w-20 rounded border border-slate-200 px-1 py-0.5 text-center font-mono text-[11px]"
                                  />
                                </td>
                                <td className="px-1 py-1">
                                  <input
                                    type="number"
                                    step="0.0001"
                                    value={rd[lvl].radiusM ?? ''}
                                    onChange={(e) =>
                                      updateOpticalValue(activeStationIdx, rIdx, lvl, 'radiusM', e.target.value)
                                    }
                                    className="w-20 rounded border border-sky-300 bg-sky-50/40 px-1 py-0.5 text-right font-mono text-[11px] font-semibold"
                                  />
                                </td>
                                <td className="px-1 py-1 text-right font-mono text-[11px] text-slate-800">
                                  {fmt(rd[lvl].diameterM, 4)}
                                </td>
                                <td
                                  className={`px-1.5 py-1 text-right font-mono text-[11px] font-semibold text-slate-900 ${
                                    lvl === 'at20' ? 'border-r border-slate-200' : ''
                                  }`}
                                >
                                  {fmt(rd[lvl].perimeterM, 4)}
                                </td>
                              </Fragment>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Optical Averages & API Min Stations */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="overflow-x-auto rounded-lg border border-slate-200 lg:col-span-7">
                  <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800">
                    Resumen Promedio Consolidado (Estaciones 1–4)
                  </div>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-[11px] text-slate-700">
                        <th className="px-2 py-1.5">Anillo</th>
                        <th className="px-2 py-1.5 text-right">R Prom. (m)</th>
                        <th className="px-2 py-1.5 text-right">D Prom. (m)</th>
                        <th className="px-2 py-1.5 text-right">P Prom. (m)</th>
                        <th className="px-2 py-1.5 text-right">Ovalización (mm)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {opticalSummaries.map((s) => (
                        <tr key={s.ring}>
                          <td className="px-2 py-1.5 text-center font-mono font-bold text-sky-900">A-{s.ring}</td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums">{fmt(s.avgRadiusM, 4)}</td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums">{fmt(s.avgDiameterM, 4)}</td>
                          <td className="px-2 py-1.5 text-right font-mono font-semibold tabular-nums">{fmt(s.avgPerimeterM, 4)}</td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums">{fmt(s.ovalityMm, 1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-2 gap-3 lg:col-span-5">
                  <div className="overflow-hidden rounded-lg border border-slate-200">
                    <div className="bg-slate-800 px-2 py-1.5 text-center text-[10px] font-bold text-white">
                      Mín. Estaciones Internas (ISO 7507-3)
                    </div>
                    <table className="w-full text-[11px]">
                      <tbody className="divide-y divide-slate-200">
                        {API_MIN_STATIONS_INTERNAL.map((r) => (
                          <tr key={r.circumference}>
                            <td className="px-2 py-1">{r.circumference}</td>
                            <td className="px-2 py-1 text-right font-mono font-bold">{r.stations}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="overflow-hidden rounded-lg border border-slate-200">
                    <div className="bg-[#0F375F] px-2 py-1.5 text-center text-[10px] font-bold text-white">
                      Mín. Estaciones Externas (API 2A/2B)
                    </div>
                    <table className="w-full text-[11px]">
                      <tbody className="divide-y divide-slate-200">
                        {API_MIN_STATIONS_EXTERNAL.map((r) => (
                          <tr key={r.circumference}>
                            <td className="px-2 py-1">{r.circumference}</td>
                            <td className="px-2 py-1 text-right font-mono font-bold">{r.stations}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 5: ALTURAS Y TABLA DE AFORO ISO 7507-1                 */}
          {/* ========================================================== */}
          {activeTab === 'aforo' && (
            <div className="space-y-5">
              <section className="space-y-2">
                <h3 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Página 6 de 7 — Alturas de Anillos por Estación y Promedio Total
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[600px] border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#0F375F] text-[11px] text-white">
                        <th className="px-2 py-2 text-center">Anillo</th>
                        <th className="px-2 py-2 text-right">Estación 1 (m)</th>
                        <th className="px-2 py-2 text-right">Estación 2 (m)</th>
                        <th className="px-2 py-2 text-right">Estación 3 (m)</th>
                        <th className="px-2 py-2 text-right">Estación 4 (m)</th>
                        <th className="px-2 py-2 text-right">Promedio X̄ (m)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {record.stationHeights.map((sh, rIdx) => (
                        <tr key={sh.ring}>
                          <td className="px-2 py-1.5 text-center font-mono font-bold text-sky-900">
                            {sh.ring}
                          </td>
                          {[0, 1, 2, 3].map((sIdx) => (
                            <td key={sIdx} className="px-1.5 py-1">
                              <input
                                type="number"
                                step="0.0001"
                                value={sh.stationHeightsM[sIdx] ?? ''}
                                onChange={(e) => updateStationHeight(rIdx, sIdx, e.target.value)}
                                className="w-full rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs tabular-nums"
                              />
                            </td>
                          ))}
                          <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                            {fmt(stationHeightTotals.avgPerRing[rIdx], 3)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 font-bold text-slate-900">
                        <td className="px-2 py-2 text-center">TOTAL</td>
                        {stationHeightTotals.stationTotals.map((t, i) => (
                          <td key={i} className="px-2 py-2 text-right font-mono tabular-nums">
                            {fmt(t, 4)}
                          </td>
                        ))}
                        <td className="px-2 py-2 text-right font-mono text-emerald-800 tabular-nums">
                          {fmt(stationHeightTotals.grandAvgM, 3)} m
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {/* Capacity Table Parameters + SVG Curve */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                    Tabla Preliminar de Aforo y Capacidad (ISO 7507-1)
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-600">Incremento:</span>
                    {CAPACITY_STEPS.map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => setCapacityStepM(st.value)}
                        className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${
                          capacityStepM === st.value
                            ? 'bg-[#0F375F] text-white'
                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs lg:col-span-6">
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={record.deductFloatingRoof}
                        onChange={(e) =>
                          updateRecord((p) => ({ ...p, deductFloatingRoof: e.target.checked }))
                        }
                      />
                      Deducir techo flotante ({record.floatingRoofWeightKg?.toLocaleString('es-VE') ?? 0} kg)
                    </label>
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={record.deductAccessories}
                        onChange={(e) =>
                          updateRecord((p) => ({ ...p, deductAccessories: e.target.checked }))
                        }
                      />
                      Deducir accesorios internos ({fmt(totalIntAccLiters, 0)} L)
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="font-semibold text-slate-700">Densidad (kg/L):</span>
                      <input
                        type="number"
                        step="0.01"
                        value={record.productDensityKgL}
                        onChange={(e) =>
                          updateRecord((p) => ({
                            ...p,
                            productDensityKgL: Math.max(0.5, Number(e.target.value) || 0.84),
                          }))
                        }
                        className="w-20 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>

                  {/* SVG Capacity Curve */}
                  <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 lg:col-span-6">
                    <svg viewBox="0 0 520 160" className="h-36 w-full" role="img" aria-label="Curva Altura vs Capacidad en Barriles">
                      <line x1="44" y1="14" x2="44" y2="138" stroke="#64748B" strokeWidth="1.2" />
                      <line x1="44" y1="138" x2="504" y2="138" stroke="#64748B" strokeWidth="1.2" />
                      <polyline
                        fill="none"
                        stroke="#0F375F"
                        strokeWidth="2.4"
                        points={chartPoints}
                      />
                      <text x="8" y="20" fontSize="9" fill="#334155">H (m)</text>
                      <text x="415" y="153" fontSize="9" fill="#334155">Vol. Neto (Bbl)</text>
                      <text x="50" y="24" fontSize="9" fontWeight="700" fill="#047857">
                        Máx: {maxCapacityRow ? `${fmt(maxCapacityRow.netBbl, 2)} Bbl (${fmt(maxCapacityRow.netM3, 1)} m³)` : '—'}
                      </text>
                    </svg>
                  </div>
                </div>

                <div className="max-h-[420px] overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[740px] border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-900 text-[11px] text-white">
                      <tr>
                        <th className="px-2 py-2 text-center">Altura (m)</th>
                        <th className="px-2 py-2 text-center">Anillo</th>
                        <th className="px-2 py-2 text-right">Ø Int. (m)</th>
                        <th className="px-2 py-2 text-right">Vol. Bruto (L)</th>
                        <th className="px-2 py-2 text-right">Vol. Bruto (Bbl)</th>
                        <th className="px-2 py-2 text-right">Deducciones (L)</th>
                        <th className="px-2 py-2 text-right">Vol. Neto (L)</th>
                        <th className="px-2 py-2 text-right">Vol. Neto (m³)</th>
                        <th className="px-2 py-2 text-right">Vol. Neto (Bbl)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {capacityRows.map((c) => (
                        <tr key={c.heightM} className="hover:bg-sky-50/40">
                          <td className="px-2 py-1.5 text-center font-mono font-bold text-slate-900 tabular-nums">
                            {fmt(c.heightM, 2)}
                          </td>
                          <td className="px-2 py-1.5 text-center font-mono text-slate-600">
                            A-{c.ring}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                            {fmt(c.internalDiameterM, 4)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                            {fmt(c.grossLiters, 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                            {fmt(c.grossBbl, 2)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono text-amber-800 tabular-nums">
                            {fmt(c.deductionLiters, 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {fmt(c.netLiters, 0)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono font-semibold text-sky-900 tabular-nums">
                            {fmt(c.netM3, 3)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                            {fmt(c.netBbl, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* ========================================================== */}
          {/* TAB 6: HOJAS ORIGINALES ESCANEADAS (9 FOTOS)               */}
          {/* ========================================================== */}
          {activeTab === 'hojas' && (
            <div className="space-y-4">
              <h3 className="border-b border-slate-300 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-900">
                Respaldo Documental Original — Hojas FO-CT-03(S) ({record.sourcePhotos.length})
              </h3>
              {record.sourcePhotos.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 py-14 text-center text-xs text-slate-600">
                  <ImageIcon className="mb-2 h-8 w-8 text-slate-400" />
                  Aún no hay hojas de campo adjuntas para el tanque {record.tankId}.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {record.sourcePhotos.map((ph) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setZoomPhoto(ph)}
                      className="group overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-left transition-all hover:border-sky-600 hover:shadow-md"
                    >
                      <div className="aspect-[3/4] overflow-hidden bg-slate-200">
                        <img
                          src={ph.src}
                          alt={ph.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
                        />
                      </div>
                      <div className="p-2.5">
                        <div className="font-mono text-[10px] font-bold text-sky-800">
                          {ph.pageLabel}
                        </div>
                        <div className="text-xs font-semibold text-slate-900">{ph.title}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Observaciones & Worldwide Digital Signatures */}
          <section className="space-y-3 border-t border-slate-300 pt-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
              Observaciones Técnicas y Firmas Digitales de Conformidad
            </h3>
            <textarea
              rows={3}
              value={record.observations}
              onChange={(e) => updateRecord((p) => ({ ...p, observations: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none print:border-0 print:p-0"
            />
            <RemoteSignaturesBar
              cloudActive={cloudActive}
              canWriteCloud={canWriteCloud}
              isLoading={remoteLoading}
              isSyncing={remoteSyncing}
              lastError={remoteLastError}
              remoteCount={Object.keys(remoteBySlot).length}
              localPendingCount={localPendingCount}
              onShareDocument={() => {
                setShareTarget({
                  docKey: remoteDocKey,
                  docTitle: `Calibración de Tanque ${record.tankId} (${record.docCode})`,
                  tank: record.tankId,
                });
              }}
              onUploadLocalPending={() => {
                const items = record.signatures
                  .filter((s) => Boolean(s.signature?.dataUrl) && !remoteBySlot[s.id])
                  .map((s) => ({
                    docTitle: `Calibración de Tanque ${record.tankId} (${record.docCode})`,
                    slotKey: s.id,
                    slotKind: 'approval' as const,
                    slotLabel: s.label,
                    signerName: s.name,
                    signerRole: s.role,
                    signerOrg: s.organization,
                    record: s.signature!,
                  }));
                void syncBatchToCloud(items).then((count) => {
                  if (count > 0) {
                    showToast(`${count} firma${count === 1 ? '' : 's'} subida${count === 1 ? '' : 's'} a la nube.`);
                  }
                });
              }}
            />
            <ControlledSignatureStrip
              signatures={controlledSigItems}
              remoteSyncedIds={remoteSyncedIds}
              onSignClick={(slot) => {
                const match = record.signatures.find((s) => s.id === slot.id);
                if (!match) return;
                setSigTarget({
                  kind: 'approval',
                  id: match.id,
                  label: match.label,
                  contextTitle: `Calibración ${record.tankId} — ${match.label}`,
                  name: match.name,
                  role: match.role,
                  organization: match.organization,
                  existing: match.signature,
                  matchingCount: 0,
                });
              }}
              onShareClick={(slot) => {
                const match = record.signatures.find((s) => s.id === slot.id);
                if (!match) return;
                setShareTarget({
                  docKey: remoteDocKey,
                  docTitle: `Calibración de Tanque ${record.tankId} (${record.docCode})`,
                  slotKey: match.id,
                  slotLabel: match.label,
                  signerName: match.name,
                  tank: record.tankId,
                });
              }}
              onClearClick={(slot) => {
                if (!slot.id) return;
                const clearId = slot.id;
                updateRecord((prev) => ({
                  ...prev,
                  signatures: prev.signatures.map((s) =>
                    s.id === clearId ? { ...s, signature: undefined } : s
                  ),
                }));
                void removeSignatureFromCloud(clearId);
              }}
            />
          </section>
        </article>
      </div>

      {/* Fullscreen Photo Zoom Lightbox */}
      {zoomPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 p-3 sm:p-6"
          onClick={() => setZoomPhoto(null)}
        >
          <div className="mb-2 flex items-center justify-between text-white">
            <div>
              <span className="font-mono text-xs text-sky-300">{zoomPhoto.pageLabel}</span>{' '}
              <span className="text-sm font-bold">{zoomPhoto.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              className="rounded-lg bg-white/10 p-2 hover:bg-white/20"
              aria-label="Cerrar imagen"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div
            className="flex flex-1 items-center justify-center overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={zoomPhoto.src}
              alt={zoomPhoto.title}
              className="max-h-full max-w-full rounded object-contain shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* Signature Pad Modal */}
      <SignaturePadModal
        target={sigTarget}
        onClose={() => setSigTarget(null)}
        onSave={(sig) => {
          if (!sigTarget) return;
          const slotKey = sigTarget.id;
          const slot = record.signatures.find((s) => s.id === slotKey);
          updateRecord((prev) => ({
            ...prev,
            signatures: prev.signatures.map((s) =>
              s.id === slotKey ? { ...s, signature: sig } : s
            ),
          }));
          if (slot) {
            void saveSignatureToCloud({
              docTitle: `Calibración de Tanque ${record.tankId} (${record.docCode})`,
              slotKey: slot.id,
              slotKind: 'approval',
              slotLabel: slot.label,
              signerName: slot.name,
              signerRole: slot.role,
              signerOrg: slot.organization,
              record: sig,
            });
          }
          setSigTarget(null);
          showToast('Firma digital guardada y sincronizada.');
        }}
        onClear={() => {
          if (!sigTarget) return;
          const slotKey = sigTarget.id;
          updateRecord((prev) => ({
            ...prev,
            signatures: prev.signatures.map((s) =>
              s.id === slotKey ? { ...s, signature: undefined } : s
            ),
          }));
          void removeSignatureFromCloud(slotKey);
          setSigTarget(null);
        }}
      />

      {/* Remote Share Modal (QR + Link + WhatsApp) */}
      <RemoteSignShareModal
        target={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </div>
  );
}
