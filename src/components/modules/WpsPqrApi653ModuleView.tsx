import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Flame,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META } from '../../data/activitiesData';
import {
  DEFAULT_WPS_PQR_RECORDS,
  TankWeldZone,
  WelderQualificationEntry,
  WeldingProcess,
  WpsComplianceChecklist,
  WpsPqrRecord,
  WpsStatus,
  computeComplianceScore,
  loadWpsPqrRecords,
  saveWpsPqrRecords,
} from '../../data/wpsPqrApi653Data';
import { exportWpsPqrExcel, exportWpsPqrPdf } from '../../utils/wpsPqrApi653Exports';
import { OfficialLogo } from '../OfficialLogo';

interface WpsPqrApi653ModuleViewProps {
  onPopupOpenChange?: (open: boolean) => void;
}

const PROCESSES: WeldingProcess[] = ['SMAW', 'GTAW', 'GMAW', 'FCAW', 'SAW', 'GTAW + SMAW'];
const ZONES: TankWeldZone[] = [
  'Virola / Cuerpo',
  'Fondo / Anular',
  'Techo',
  'Boquillas / Manway',
  'Drenaje / Tubería SCI',
];
const STATUSES: WpsStatus[] = [
  'Aprobado',
  'En Calificación',
  'Pendiente Firma',
  'Revisión / Vencido',
];

function statusTone(status: WpsStatus): string {
  switch (status) {
    case 'Aprobado':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
    case 'En Calificación':
      return 'bg-sky-50 text-sky-800 border border-sky-200';
    case 'Pendiente Firma':
      return 'bg-amber-50 text-amber-800 border border-amber-200';
    case 'Revisión / Vencido':
      return 'bg-rose-50 text-rose-800 border border-rose-200';
  }
}

function createEmptyRecord(): WpsPqrRecord {
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
  return {
    id: `wps-${Date.now()}`,
    wpsNumber: '',
    revision: '00',
    pqrNumber: '',
    status: 'En Calificación',
    title: '',
    process: 'SMAW',
    processType: 'Manual',
    zone: 'Virola / Cuerpo',
    applicableTanks: [...INSTITUTIONAL_META.tanques],
    api653SectionRef: 'API 653 Sec. 7.3 · API 650 Sec. 7.2',
    asmeSectionRef: 'ASME BPVC Sec. IX QW-253',
    baseMetalSpec1: 'ASTM A516 Gr. 70 / A36',
    pNumber1: 'P-1 Gr. 1/2',
    baseMetalSpec2: 'ASTM A516 Gr. 70 / A36',
    pNumber2: 'P-1 Gr. 1/2',
    thicknessMinMm: 5,
    thicknessMaxMm: 25,
    diameterRange: 'Plancha / Ilimitado',
    jointType: 'Tope (Single-V / Double-V)',
    grooveAngleDeg: '60° ± 5°',
    backing: 'Sin respaldo',
    positions: '1G, 2G, 3G',
    fillerSpecAws: 'AWS A5.1 E7018-1 H4R',
    fNumber: 'F-4',
    aNumber: 'A-1',
    electrodeDiametersMm: '2.4 mm / 3.2 mm',
    shieldingGas: 'N/A',
    currentPolarity: 'DCEP (CC+)',
    amperageRange: '85 – 155 A',
    voltageRange: '22 – 25 V',
    travelSpeedMmMin: '110 – 180 mm/min',
    maxHeatInputKjMm: 2.0,
    preheatMinC: 10,
    interpassMaxC: 250,
    pwhtRequired: false,
    pwhtNotes: 'Evaluar según espesor > 25 mm o P-No.',
    mdmtC: -18,
    pqrLabName: 'Laboratorio Metalúrgico ISO/IEC 17025',
    pqrTestDate: today,
    pqrTensileMpa: 0,
    pqrBendResult: 'En Ensayo',
    pqrCharpyJ: 'Pendiente / Evaluar',
    pqrMacroEtch: 'En Ensayo',
    ndtRequired: '100% VT + UT / RT según zona',
    approvedBy: 'Pendiente Firma',
    issueDate: today,
    reviewDueDate: nextYear,
    notes: '',
    compliance: {
      lowHydrogenVerified: false,
      preheatInterpassDefined: true,
      impactTestEvaluated: false,
      pqrSupportsEssentialVars: false,
      ndtAcceptanceDefined: true,
      pwhtEvaluated: true,
    },
    welders: [],
    updatedAt: new Date().toISOString(),
  };
}

const COMPLIANCE_LABELS: Array<{ key: keyof WpsComplianceChecklist; label: string; ref: string }> = [
  {
    key: 'lowHydrogenVerified',
    label: 'Electrodos bajo hidrógeno verificados (H4R/H8) para espesor > 12.7 mm',
    ref: 'API 653 Sec. 7.3.1',
  },
  {
    key: 'preheatInterpassDefined',
    label: 'Temperaturas mín. precalentamiento y máx. interpase establecidas',
    ref: 'API 650 Sec. 7.2.1',
  },
  {
    key: 'impactTestEvaluated',
    label: 'Tenacidad / Ensayo Charpy V-Notch (MDMT) evaluado o exención justificada',
    ref: 'API 653 Sec. 7.3.1 / 4.2.9',
  },
  {
    key: 'pqrSupportsEssentialVars',
    label: 'PQR de respaldo cubre variables esenciales y ensayos mecánicos aprobados',
    ref: 'ASME BPVC Sec. IX QW-200',
  },
  {
    key: 'ndtAcceptanceDefined',
    label: 'Alcance END / NDT y criterios de aceptación (RT, UT, MT, PT, VBT) definidos',
    ref: 'API 653 Sec. 12 / 7.3',
  },
  {
    key: 'pwhtEvaluated',
    label: 'Requerimiento de alivio térmico (PWHT) evaluado según espesor / material',
    ref: 'API 650 Sec. 5.7.4',
  },
];

export function WpsPqrApi653ModuleView({ onPopupOpenChange }: WpsPqrApi653ModuleViewProps) {
  const [records, setRecords] = useState<WpsPqrRecord[]>(() => loadWpsPqrRecords());
  const [activeTab, setActiveTab] = useState<'registro' | 'wpq' | 'guia'>('registro');
  const [search, setSearch] = useState('');
  const [processFilter, setProcessFilter] = useState<string>('Todos');
  const [zoneFilter, setZoneFilter] = useState<string>('Todas');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<WpsPqrRecord | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [newWelder, setNewWelder] = useState<Omit<WelderQualificationEntry, 'id'>>({
    stampId: '',
    fullName: '',
    certNumber: '',
    process: 'SMAW',
    positionsQualified: '3G / 4G',
    thicknessRangeMm: '3.0 – 25.0 mm',
    expirationDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
    continuityStatus: 'Vigente',
  });

  useEffect(() => {
    saveWpsPqrRecords(records);
  }, [records]);

  useEffect(() => {
    onPopupOpenChange?.(Boolean(selectedId || editingDraft));
  }, [selectedId, editingDraft, onPopupOpenChange]);

  useEffect(() => {
    return () => onPopupOpenChange?.(false);
  }, [onPopupOpenChange]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (processFilter !== 'Todos' && r.process !== processFilter) return false;
      if (zoneFilter !== 'Todas' && r.zone !== zoneFilter) return false;
      if (statusFilter !== 'Todos' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.wpsNumber.toLowerCase().includes(q) ||
        r.pqrNumber.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.baseMetalSpec1.toLowerCase().includes(q) ||
        r.fillerSpecAws.toLowerCase().includes(q) ||
        r.applicableTanks.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [records, search, processFilter, zoneFilter, statusFilter]);

  const kpis = useMemo(() => {
    const approved = records.filter((r) => r.status === 'Aprobado').length;
    const inQual = records.filter(
      (r) => r.status === 'En Calificación' || r.status === 'Pendiente Firma'
    ).length;
    const weldersTotal = records.reduce((s, r) => s + r.welders.length, 0);
    const weldersAlert = records.reduce(
      (s, r) =>
        s + r.welders.filter((w) => w.continuityStatus !== 'Vigente').length,
      0
    );
    const avgCompliance =
      records.length > 0
        ? Math.round(
            records.reduce((s, r) => s + computeComplianceScore(r.compliance).pct, 0) /
              records.length
          )
        : 0;
    return { approved, inQual, weldersTotal, weldersAlert, avgCompliance };
  }, [records]);

  const allWelders = useMemo(
    () =>
      records.flatMap((r) =>
        r.welders.map((w) => ({ ...w, wpsId: r.id, wpsNumber: r.wpsNumber, zone: r.zone }))
      ),
    [records]
  );

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedId) ?? null,
    [records, selectedId]
  );

  const handleSaveDraft = () => {
    if (!editingDraft) return;
    if (!editingDraft.wpsNumber.trim() || !editingDraft.title.trim()) return;
    const stamped: WpsPqrRecord = {
      ...editingDraft,
      wpsNumber: editingDraft.wpsNumber.trim().toUpperCase(),
      pqrNumber: editingDraft.pqrNumber.trim().toUpperCase() || 'PQR-PEND',
      updatedAt: new Date().toISOString(),
    };
    setRecords((prev) => {
      if (isNewRecord) return [stamped, ...prev];
      return prev.map((r) => (r.id === stamped.id ? stamped : r));
    });
    setEditingDraft(null);
    setSelectedId(stamped.id);
  };

  const handleDuplicate = (rec: WpsPqrRecord) => {
    const copy: WpsPqrRecord = {
      ...rec,
      id: `wps-${Date.now()}`,
      wpsNumber: `${rec.wpsNumber}-COPIA`,
      revision: '00',
      status: 'En Calificación',
      updatedAt: new Date().toISOString(),
    };
    setRecords((prev) => [copy, ...prev]);
    setSelectedId(copy.id);
  };

  const handleDelete = (id: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleToggleCompliance = (id: string, key: keyof WpsComplianceChecklist) => {
    setRecords((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              compliance: { ...r.compliance, [key]: !r.compliance[key] },
              updatedAt: new Date().toISOString(),
            }
          : r
      )
    );
  };

  const handleAddWelder = (wpsId: string) => {
    if (!newWelder.stampId.trim() || !newWelder.fullName.trim()) return;
    const entry: WelderQualificationEntry = {
      ...newWelder,
      id: `wpq-${Date.now()}`,
      stampId: newWelder.stampId.trim().toUpperCase(),
    };
    setRecords((prev) =>
      prev.map((r) =>
        r.id === wpsId
          ? { ...r, welders: [...r.welders, entry], updatedAt: new Date().toISOString() }
          : r
      )
    );
    setNewWelder((prev) => ({ ...prev, stampId: '', fullName: '', certNumber: '' }));
  };

  const handleRemoveWelder = (wpsId: string, wpqId: string) => {
    setRecords((prev) =>
      prev.map((r) =>
        r.id === wpsId
          ? {
              ...r,
              welders: r.welders.filter((w) => w.id !== wpqId),
              updatedAt: new Date().toISOString(),
            }
          : r
      )
    );
  };

  const handleExportExcel = async () => {
    setIsExportingExcel(true);
    try {
      await exportWpsPqrExcel(filteredRecords);
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Header Control Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <OfficialLogo className="hidden h-9 w-auto sm:block" frameClassName="px-1.5 py-0.5" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                Ingeniería · API Standard 653 Sección 7 · ASME BPVC Sección IX · FMT-SGM-ING-653-WPS Rev. 00
              </div>
              <h2 className="mt-0.5 flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
                <Flame className="h-5 w-5 shrink-0 text-amber-600" />
                Control de Procedimientos de Soldadura (WPS / PQR)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Registro trazable de especificaciones WPS, respaldos PQR, checklist normativo API 653 Sec. 7 y calificación de soldadores (WPQ) para tanques de almacenamiento.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportWpsPqrPdf(filteredRecords)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>PDF Maestro</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              disabled={isExportingExcel}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-60"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{isExportingExcel ? 'Generando...' : 'Excel (.xlsx)'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsNewRecord(true);
                setEditingDraft(createEmptyRecord());
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo WPS / PQR</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/60 text-xs sm:grid-cols-4 sm:divide-y-0 tabular-nums">
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Total WPS / PQR</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">
              {records.length}{' '}
              <span className="font-sans text-[11px] font-medium text-slate-600">
                ({kpis.approved} aprob.)
              </span>
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">En Trámite / Firma</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-sky-800">{kpis.inQual}</div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Soldadores WPQ</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">
              {kpis.weldersTotal}{' '}
              {kpis.weldersAlert > 0 && (
                <span className="font-sans text-[11px] font-semibold text-amber-700">
                  ({kpis.weldersAlert} alerta)
                </span>
              )}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Cumplimiento Sec. 7</div>
            <div
              className={`mt-0.5 font-mono text-lg font-bold ${
                kpis.avgCompliance >= 90 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {kpis.avgCompliance}%
            </div>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-3">
          {(
            [
              { id: 'registro', label: `Registro WPS / PQR (${records.length})`, icon: FileText },
              { id: 'wpq', label: `Soldadores WPQ (${allWelders.length})`, icon: UserCheck },
              { id: 'guia', label: 'Guía API 653 Sec. 7', icon: BookOpen },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}

          {records.length === 0 && (
            <button
              type="button"
              onClick={() => setRecords(DEFAULT_WPS_PQR_RECORDS)}
              className="ml-auto text-xs font-semibold text-sky-700 hover:underline"
            >
              Restaurar plantillas base API 653
            </button>
          )}
        </div>
      </section>

      {/* TAB 1: REGISTRO WPS / PQR */}
      {activeTab === 'registro' && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <label className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar WPS, PQR, metal base, electrodo AWS o tanque..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-sky-600"
              />
            </label>
            <select
              value={processFilter}
              onChange={(e) => setProcessFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="Todos">Todos Procesos</option>
              {PROCESSES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="Todas">Todas Zonas</option>
              {ZONES.map((z) => (
                <option key={z} value={z}>{z}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="Todos">Todos Estados</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
                  <th className="px-3.5 py-2.5">WPS / Rev.</th>
                  <th className="px-3.5 py-2.5">PQR Respaldo</th>
                  <th className="px-3.5 py-2.5">Aplicación / Zona</th>
                  <th className="px-3.5 py-2.5">Proceso</th>
                  <th className="px-3.5 py-2.5">Metal Base · Aporte</th>
                  <th className="px-3.5 py-2.5 text-center">Espesor (mm)</th>
                  <th className="px-3.5 py-2.5 text-center">Sec. 7</th>
                  <th className="px-3.5 py-2.5 text-center">WPQ</th>
                  <th className="px-3.5 py-2.5">Estado</th>
                  <th className="px-3.5 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRecords.map((r) => {
                  const comp = computeComplianceScore(r.compliance);
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className="cursor-pointer transition-colors hover:bg-sky-50/50"
                    >
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-mono font-bold text-slate-900">
                        {r.wpsNumber}
                        <span className="ml-1 text-[10px] font-medium text-slate-500">
                          Rev.{r.revision}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-sky-800">
                        {r.pqrNumber}
                      </td>
                      <td className="max-w-[260px] px-3.5 py-2.5">
                        <div className="truncate font-semibold text-slate-900" title={r.title}>
                          {r.title}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          {r.zone} · {r.applicableTanks.length} tanques
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-mono font-semibold text-slate-800">
                        {r.process}
                      </td>
                      <td className="max-w-[220px] px-3.5 py-2.5">
                        <div className="truncate text-slate-800">{r.baseMetalSpec1}</div>
                        <div className="truncate text-[10.5px] text-slate-500">
                          {r.fillerSpecAws} ({r.fNumber})
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-center font-mono text-slate-800">
                        {r.thicknessMinMm}–{r.thicknessMaxMm}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-center font-mono font-bold">
                        <span className={comp.pct === 100 ? 'text-emerald-700' : 'text-amber-700'}>
                          {comp.pct}%
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-center font-mono font-semibold text-slate-800">
                        {r.welders.length}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5">
                        <span className={`inline-block rounded px-2 py-0.5 text-[10.5px] font-semibold ${statusTone(r.status)}`}>
                          {r.status}
                        </span>
                      </td>
                      <td
                        className="whitespace-nowrap px-3.5 py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedId(r.id)}
                            title="Inspeccionar ficha WPS/PQR"
                            className="rounded p-1 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsNewRecord(false);
                              setEditingDraft({ ...r });
                            }}
                            title="Editar"
                            className="rounded p-1 text-slate-600 hover:bg-sky-100 hover:text-sky-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportWpsPqrPdf(records, r)}
                            title="Exportar hoja oficial PDF"
                            className="rounded p-1 text-slate-600 hover:bg-emerald-100 hover:text-emerald-800"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredRecords.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-xs text-slate-500">
                      No se encontraron procedimientos WPS/PQR con los filtros aplicados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: MATRIX SOLDADORES WPQ */}
      {activeTab === 'wpq' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Registro Consolidado de Soldadores Calificados (WPQ)
            </h3>
            <p className="text-[11px] text-slate-600">
              Control de continuidad y vigencia de estampas de soldadura vinculadas a cada WPS bajo ASME IX QW-322 / API 653 Sec. 7.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-[10.5px] font-bold uppercase text-slate-700">
                  <th className="px-3.5 py-2.5">Estampa</th>
                  <th className="px-3.5 py-2.5">Soldador / Frente</th>
                  <th className="px-3.5 py-2.5">Cert. WPQ</th>
                  <th className="px-3.5 py-2.5">WPS Asociado</th>
                  <th className="px-3.5 py-2.5">Proceso</th>
                  <th className="px-3.5 py-2.5">Posiciones</th>
                  <th className="px-3.5 py-2.5">Espesor (mm)</th>
                  <th className="px-3.5 py-2.5">Vencimiento</th>
                  <th className="px-3.5 py-2.5">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {allWelders.map((w) => (
                  <tr
                    key={`${w.wpsId}-${w.id}`}
                    onClick={() => setSelectedId(w.wpsId)}
                    className="cursor-pointer hover:bg-sky-50/50"
                  >
                    <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">{w.stampId}</td>
                    <td className="px-3.5 py-2.5 font-medium text-slate-900">{w.fullName}</td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-700">{w.certNumber}</td>
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-sky-800">{w.wpsNumber}</td>
                    <td className="px-3.5 py-2.5 font-mono">{w.process}</td>
                    <td className="px-3.5 py-2.5">{w.positionsQualified}</td>
                    <td className="px-3.5 py-2.5 font-mono">{w.thicknessRangeMm}</td>
                    <td className="px-3.5 py-2.5 font-mono">{w.expirationDate}</td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                          w.continuityStatus === 'Vigente'
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                            : w.continuityStatus === 'Por Vencer'
                              ? 'border border-amber-200 bg-amber-50 text-amber-800'
                              : 'border border-rose-200 bg-rose-50 text-rose-800'
                        }`}
                      >
                        {w.continuityStatus}
                      </span>
                    </td>
                  </tr>
                ))}
                {allWelders.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-xs text-slate-500">
                      No hay soldadores WPQ registrados. Abra cualquier WPS para vincular certificaciones.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: GUÍA NORMATIVA API 653 SEC. 7 */}
      {activeTab === 'guia' && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            {
              title: '7.1 – 7.2 Materiales de Base y Reemplazo',
              body: 'Identificar la especificación original (ASTM A36, A283 Gr. C, A516 Gr. 70, etc.) y validar equivalencia P-Number antes de ejecutar reparaciones o alteraciones. Cuando el material original sea desconocido, aplicar reglas conservadoras de API 653 Sec. 7.3.1.',
            },
            {
              title: '7.3.1 Electrodos de Bajo Hidrógeno y Tenacidad',
              body: 'En espesores de virola > 12.7 mm (1/2") o aceros de mayor resistencia (Grupos IV, V y VI), exigir electrodos de bajo hidrógeno (E7018 H4R/H8) con control de secado en horno y evaluar MDMT / Charpy V-Notch conforme a API 650 Sec. 4.2.9.',
            },
            {
              title: 'Calificación WPS / PQR (ASME BPVC Sec. IX)',
              body: 'Todo procedimiento de soldadura debe estar respaldado por un PQR con ensayos de tracción, doblez guiado y, cuando aplique, impacto Charpy. Cualquier cambio en variables esenciales requiere recalificar un nuevo PQR y emitir nueva revisión del WPS.',
            },
            {
              title: 'Continuidad de Soldadores (WPQ) y END (Sec. 12)',
              body: 'Los soldadores mantienen vigencia con al menos una soldadura registrada cada 6 meses en el proceso calificado (QW-322). La aceptación final de juntas de virola exige RT/UT; en fondo y parches, caja de vacío (VBT) y tintas penetrantes (PT).',
            },
          ].map((card) => (
            <article key={card.title} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                <ShieldCheck className="h-4 w-4 text-amber-600" />
                {card.title}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">{card.body}</p>
            </article>
          ))}
        </section>
      )}

      {/* DETAIL INSPECTOR MODAL */}
      {selectedRecord && !editingDraft && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-5"
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl">
            <header className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-amber-300">
                    {selectedRecord.wpsNumber} Rev.{selectedRecord.revision}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="font-mono text-xs text-sky-300">{selectedRecord.pqrNumber}</span>
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${statusTone(selectedRecord.status)}`}>
                    {selectedRecord.status}
                  </span>
                </div>
                <div className="truncate text-xs text-slate-300">{selectedRecord.title}</div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => exportWpsPqrPdf(records, selectedRecord)}
                  className="inline-flex items-center gap-1 rounded bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-600"
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF Ficha
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewRecord(false);
                    setEditingDraft({ ...selectedRecord });
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-100 hover:bg-slate-700"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(selectedRecord)}
                  className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-100 hover:bg-slate-700"
                  title="Duplicar procedimiento"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(selectedRecord.id)}
                  className="inline-flex items-center gap-1 rounded border border-rose-500/60 bg-rose-900/40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-700 hover:text-white"
                  title="Eliminar procedimiento"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 text-xs">
              {/* Technical specs grid */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Materiales y Junta</div>
                  <div><strong>Metal Base 1:</strong> {selectedRecord.baseMetalSpec1} ({selectedRecord.pNumber1})</div>
                  <div><strong>Metal Base 2:</strong> {selectedRecord.baseMetalSpec2} ({selectedRecord.pNumber2})</div>
                  <div><strong>Espesor:</strong> {selectedRecord.thicknessMinMm} – {selectedRecord.thicknessMaxMm} mm · <strong>Ø:</strong> {selectedRecord.diameterRange}</div>
                  <div><strong>Junta:</strong> {selectedRecord.jointType} · {selectedRecord.grooveAngleDeg}</div>
                  <div><strong>Posiciones:</strong> {selectedRecord.positions}</div>
                  <div><strong>Tanques:</strong> {selectedRecord.applicableTanks.join(', ')}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Variables Eléctricas y Térmicas</div>
                  <div><strong>Proceso:</strong> {selectedRecord.process} ({selectedRecord.processType})</div>
                  <div><strong>Aporte AWS:</strong> {selectedRecord.fillerSpecAws} ({selectedRecord.fNumber}/{selectedRecord.aNumber})</div>
                  <div><strong>Corriente / Gas:</strong> {selectedRecord.currentPolarity} · {selectedRecord.shieldingGas}</div>
                  <div><strong>Amperaje / Voltaje:</strong> {selectedRecord.amperageRange} | {selectedRecord.voltageRange}</div>
                  <div><strong>Aporte térmico máx.:</strong> {selectedRecord.maxHeatInputKjMm} kJ/mm</div>
                  <div><strong>Precal. / Interpase:</strong> ≥ {selectedRecord.preheatMinC} °C / ≤ {selectedRecord.interpassMaxC} °C · MDMT {selectedRecord.mdmtC} °C</div>
                </div>
              </div>

              {/* PQR results */}
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="mb-1.5 text-[10px] font-bold uppercase text-slate-500">
                  Ensayos de Respaldo PQR ({selectedRecord.pqrNumber}) · {selectedRecord.pqrTestDate}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[11px]">
                  <div><span className="font-sans text-slate-500 block text-[10px]">Tracción</span>{selectedRecord.pqrTensileMpa > 0 ? `${selectedRecord.pqrTensileMpa} MPa` : 'Pendiente'}</div>
                  <div><span className="font-sans text-slate-500 block text-[10px]">Doblez Guiado</span>{selectedRecord.pqrBendResult}</div>
                  <div><span className="font-sans text-slate-500 block text-[10px]">Charpy V-Notch</span>{selectedRecord.pqrCharpyJ}</div>
                  <div><span className="font-sans text-slate-500 block text-[10px]">Macroataque</span>{selectedRecord.pqrMacroEtch}</div>
                </div>
                <div className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-700">
                  <strong>END / NDT en Obra:</strong> {selectedRecord.ndtRequired}
                </div>
              </div>

              {/* Interactive API 653 Sec. 7 compliance checklist */}
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-800">
                    <ClipboardCheck className="h-4 w-4 text-emerald-700" />
                    Checklist de Cumplimiento API 653 Sección 7
                  </span>
                  {(() => {
                    const comp = computeComplianceScore(selectedRecord.compliance);
                    return (
                      <span
                        className={`inline-flex items-center gap-1 font-mono text-xs font-bold ${
                          comp.pct === 100 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {comp.pct === 100 ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {comp.passed}/{comp.total} ({comp.pct}%)
                      </span>
                    );
                  })()}
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {COMPLIANCE_LABELS.map((item) => {
                    const checked = selectedRecord.compliance[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex cursor-pointer items-start gap-2 rounded-md border px-2.5 py-2 transition-colors ${
                          checked
                            ? 'border-emerald-200 bg-emerald-50/70'
                            : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleCompliance(selectedRecord.id, item.key)}
                          className="mt-0.5 accent-emerald-700"
                        />
                        <span>
                          <span className="block text-[11px] font-medium text-slate-900">
                            {item.label}
                          </span>
                          <span className="font-mono text-[9.5px] text-slate-500">{item.ref}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Linked Welders WPQ */}
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="mb-2 text-[11px] font-bold uppercase text-slate-800">
                  Soldadores Calificados (WPQ) Vinculados ({selectedRecord.welders.length})
                </div>
                <div className="space-y-1.5">
                  {selectedRecord.welders.map((w) => (
                    <div
                      key={w.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                    >
                      <div>
                        <span className="font-mono font-bold text-slate-900">{w.stampId}</span> ·{' '}
                        <span className="font-medium text-slate-800">{w.fullName}</span>{' '}
                        <span className="font-mono text-slate-500">({w.certNumber})</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[10.5px]">
                        <span>{w.positionsQualified}</span>
                        <span className="text-slate-400">·</span>
                        <span>Vence {w.expirationDate}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveWelder(selectedRecord.id, w.id)}
                          className="rounded p-0.5 text-rose-600 hover:bg-rose-100"
                          title="Quitar soldador"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-1.5 border-t border-slate-100 pt-2.5 sm:grid-cols-5">
                  <input
                    type="text"
                    placeholder="Estampa (ej. S-06)"
                    value={newWelder.stampId}
                    onChange={(e) => setNewWelder((p) => ({ ...p, stampId: e.target.value }))}
                    className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                  />
                  <input
                    type="text"
                    placeholder="Nombre completo"
                    value={newWelder.fullName}
                    onChange={(e) => setNewWelder((p) => ({ ...p, fullName: e.target.value }))}
                    className="rounded border border-slate-300 px-2 py-1 text-[11px] sm:col-span-2"
                  />
                  <input
                    type="text"
                    placeholder="Cert. WPQ"
                    value={newWelder.certNumber}
                    onChange={(e) => setNewWelder((p) => ({ ...p, certNumber: e.target.value }))}
                    className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddWelder(selectedRecord.id)}
                    className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                  >
                    <Plus className="h-3 w-3" />
                    Agregar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {editingDraft && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl">
            <header className="flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
              <h3 className="text-sm font-bold">
                {isNewRecord ? 'Registrar Nuevo WPS / PQR (API 653 Sec. 7)' : `Editar ${editingDraft.wpsNumber}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                className="rounded p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">N° WPS *</span>
                <input
                  type="text"
                  value={editingDraft.wpsNumber}
                  onChange={(e) => setEditingDraft({ ...editingDraft, wpsNumber: e.target.value })}
                  placeholder="WPS-API653-006"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">N° PQR Respaldo</span>
                <input
                  type="text"
                  value={editingDraft.pqrNumber}
                  onChange={(e) => setEditingDraft({ ...editingDraft, pqrNumber: e.target.value })}
                  placeholder="PQR-2026-006"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-slate-700">Título / Aplicación *</span>
                <input
                  type="text"
                  value={editingDraft.title}
                  onChange={(e) => setEditingDraft({ ...editingDraft, title: e.target.value })}
                  placeholder="Descripción del procedimiento de soldadura"
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Proceso</span>
                <select
                  value={editingDraft.process}
                  onChange={(e) =>
                    setEditingDraft({ ...editingDraft, process: e.target.value as WeldingProcess })
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                >
                  {PROCESSES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Zona del Tanque</span>
                <select
                  value={editingDraft.zone}
                  onChange={(e) =>
                    setEditingDraft({ ...editingDraft, zone: e.target.value as TankWeldZone })
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                >
                  {ZONES.map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Estado</span>
                <select
                  value={editingDraft.status}
                  onChange={(e) =>
                    setEditingDraft({ ...editingDraft, status: e.target.value as WpsStatus })
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Revisión</span>
                <input
                  type="text"
                  value={editingDraft.revision}
                  onChange={(e) => setEditingDraft({ ...editingDraft, revision: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Metal Base Principal</span>
                <input
                  type="text"
                  value={editingDraft.baseMetalSpec1}
                  onChange={(e) => setEditingDraft({ ...editingDraft, baseMetalSpec1: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Metal de Aporte (AWS)</span>
                <input
                  type="text"
                  value={editingDraft.fillerSpecAws}
                  onChange={(e) => setEditingDraft({ ...editingDraft, fillerSpecAws: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Espesor Mín. (mm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={editingDraft.thicknessMinMm}
                  onChange={(e) =>
                    setEditingDraft({ ...editingDraft, thicknessMinMm: Number(e.target.value) })
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Espesor Máx. (mm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={editingDraft.thicknessMaxMm}
                  onChange={(e) =>
                    setEditingDraft({ ...editingDraft, thicknessMaxMm: Number(e.target.value) })
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Posiciones</span>
                <input
                  type="text"
                  value={editingDraft.positions}
                  onChange={(e) => setEditingDraft({ ...editingDraft, positions: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Tracción PQR (MPa)</span>
                <input
                  type="number"
                  value={editingDraft.pqrTensileMpa}
                  onChange={(e) =>
                    setEditingDraft({ ...editingDraft, pqrTensileMpa: Number(e.target.value) })
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-slate-700">END / NDT Requerido</span>
                <input
                  type="text"
                  value={editingDraft.ndtRequired}
                  onChange={(e) => setEditingDraft({ ...editingDraft, ndtRequired: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-slate-700">Observaciones</span>
                <textarea
                  rows={2}
                  value={editingDraft.notes}
                  onChange={(e) => setEditingDraft({ ...editingDraft, notes: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
            </div>

            <footer className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveDraft}
                className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Guardar Procedimiento
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
