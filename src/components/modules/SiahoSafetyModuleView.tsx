import { FormEvent, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HardHat,
  PieChart as PieChartIcon,
  Plus,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import { FieldStateMap } from '../../types/fieldState';
import {
  EppInspectionRecord,
  IncidentSeverity,
  PredictiveTankRiskRecommendation,
  RiskLevel,
  SafetyRiskCategory,
  SiahoIncidentRecord,
  UnsafeActRecord,
  UnsafeActType,
  buildSiahoDashboardStats,
  buildSiahoPredictiveRiskAnalysis,
} from '../../types/siaho';
import { SiahoView } from '../SiahoView';

interface SiahoSafetyModuleViewProps {
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  todayYmd: string;
  incidents: SiahoIncidentRecord[];
  unsafeActs: UnsafeActRecord[];
  eppInspections: EppInspectionRecord[];
  onAddIncident: (rec: Omit<SiahoIncidentRecord, 'id' | 'code' | 'createdAt'>) => void;
  onToggleIncidentStatus: (id: string) => void;
  onDeleteIncident: (id: string) => void;
  onAddUnsafeAct: (rec: Omit<UnsafeActRecord, 'id' | 'code' | 'createdAt'>) => void;
  onToggleUnsafeActStatus: (id: string) => void;
  onDeleteUnsafeAct: (id: string) => void;
  onAddEppInspection: (rec: Omit<EppInspectionRecord, 'id' | 'createdAt'>) => void;
  onSelectArchetype: (arch: ActivityArchetype, tank?: TankId) => void;
  onOpenDailyTalks?: () => void;
}

type SiahoTab = 'resumen_epp' | 'incidentes_actos' | 'protocolos_matriz';

export function SiahoSafetyModuleView({
  workOrders,
  fieldStateMap,
  todayYmd,
  incidents,
  unsafeActs,
  eppInspections,
  onAddIncident,
  onToggleIncidentStatus,
  onDeleteIncident,
  onAddUnsafeAct,
  onToggleUnsafeActStatus,
  onDeleteUnsafeAct,
  onAddEppInspection,
  onSelectArchetype,
  onOpenDailyTalks,
}: SiahoSafetyModuleViewProps) {
  const [activeTab, setActiveTab] = useState<SiahoTab>('resumen_epp');
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');
  const [statusFilter, setStatusFilter] = useState<'Todos' | 'Abiertos' | 'Cerrados'>('Todos');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showEppForm, setShowEppForm] = useState<boolean>(false);
  const [showIncidentForm, setShowIncidentForm] = useState<boolean>(false);
  const [showUnsafeActForm, setShowUnsafeActForm] = useState<boolean>(false);

  // EPP Form State
  const [eppTank, setEppTank] = useState<TankId>(INSTITUTIONAL_META.tanques[0]);
  const [eppShift, setEppShift] =
    useState<EppInspectionRecord['shift']>('Diurno (07:00-15:00)');
  const [eppCategory, setEppCategory] = useState<EppInspectionRecord['eppCategory']>(
    'EPP Básico (Casco, FRC, Lentes, Botas)'
  );
  const [eppInspected, setEppInspected] = useState<string>('15');
  const [eppCompliant, setEppCompliant] = useState<string>('14');
  const [eppInspector, setEppInspector] = useState<string>('Supervisor SIAHO');
  const [eppObs, setEppObs] = useState<string>('');

  // Incident Form State
  const [incTank, setIncTank] = useState<TankId>(INSTITUTIONAL_META.tanques[0]);
  const [incOt, setIncOt] = useState<string>(workOrders[0]?.otCode ?? 'OT-23-01-P01');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('Cuasi-Incidente');
  const [incCategory, setIncCategory] = useState<SafetyRiskCategory>('Atmósfera / LEL');
  const [incTitle, setIncTitle] = useState<string>('');
  const [incDesc, setIncDesc] = useState<string>('');
  const [incAction, setIncAction] = useState<string>('');

  // Unsafe Act Form State
  const [actTank, setActTank] = useState<TankId>(INSTITUTIONAL_META.tanques[2]);
  const [actOt, setActOt] = useState<string>(
    workOrders.find((w) => w.tank === INSTITUTIONAL_META.tanques[2])?.otCode ??
      workOrders[0]?.otCode ??
      'OT-23-03-P11'
  );
  const [actType, setActType] = useState<UnsafeActType>('Acto Inseguro');
  const [actRisk, setActRisk] = useState<RiskLevel>('Alto');
  const [actCategory, setActCategory] = useState<SafetyRiskCategory>('Altura');
  const [actArea, setActArea] = useState<string>('Envolvente / Andamios');
  const [actDesc, setActDesc] = useState<string>('');
  const [actAction, setActAction] = useState<string>('');

  const stats = useMemo(
    () =>
      buildSiahoDashboardStats({
        incidents,
        unsafeActs,
        eppInspections,
        workOrders,
        fieldStateMap,
      }),
    [incidents, unsafeActs, eppInspections, workOrders, fieldStateMap]
  );

  const predictiveRisk = useMemo(
    () =>
      buildSiahoPredictiveRiskAnalysis({
        unsafeActs,
        incidents,
        workOrders,
        fieldStateMap,
        todayYmd,
      }),
    [unsafeActs, incidents, workOrders, fieldStateMap, todayYmd]
  );

  const [showAllPredictiveTanks, setShowAllPredictiveTanks] = useState<boolean>(false);

  const handleSchedulePreventiveInspection = (rec: PredictiveTankRiskRecommendation) => {
    setActiveTab('resumen_epp');
    setEppTank(rec.tank);
    setEppCategory(rec.suggestedEppCategory);
    setEppObs(
      `Inspección Preventiva Adicional (${rec.dominantCategory} · 4 sem): ${rec.recommendedInspectionTitle}`
    );
    setShowEppForm(true);
  };

  const handleQuickOpenUnsafeActForTank = (rec: PredictiveTankRiskRecommendation) => {
    setActiveTab('incidentes_actos');
    setActTank(rec.tank);
    setActCategory(rec.dominantCategory);
    const matchingOt = workOrders.find((w) => w.tank === rec.tank)?.otCode;
    if (matchingOt) setActOt(matchingOt);
    setShowUnsafeActForm(true);
    setShowIncidentForm(false);
  };

  const filteredIncidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return incidents.filter((inc) => {
      if (tankFilter !== 'Todos' && inc.tank !== tankFilter) return false;
      if (statusFilter === 'Abiertos' && inc.status === 'Cerrado') return false;
      if (statusFilter === 'Cerrados' && inc.status !== 'Cerrado') return false;
      if (!q) return true;
      return (
        inc.code.toLowerCase().includes(q) ||
        inc.otCode.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.category.toLowerCase().includes(q) ||
        inc.severity.toLowerCase().includes(q)
      );
    });
  }, [incidents, tankFilter, statusFilter, searchQuery]);

  const filteredUnsafeActs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unsafeActs.filter((act) => {
      if (tankFilter !== 'Todos' && act.tank !== tankFilter) return false;
      if (statusFilter === 'Abiertos' && act.status === 'Corregido') return false;
      if (statusFilter === 'Cerrados' && act.status !== 'Corregido') return false;
      if (!q) return true;
      return (
        act.code.toLowerCase().includes(q) ||
        act.otCode.toLowerCase().includes(q) ||
        act.description.toLowerCase().includes(q) ||
        act.area.toLowerCase().includes(q) ||
        act.type.toLowerCase().includes(q)
      );
    });
  }, [unsafeActs, tankFilter, statusFilter, searchQuery]);

  const handleSubmitEpp = (e: FormEvent) => {
    e.preventDefault();
    const inspected = Math.max(1, Number(eppInspected) || 1);
    const compliant = Math.min(inspected, Math.max(0, Number(eppCompliant) || 0));
    onAddEppInspection({
      dateYmd: todayYmd,
      tank: eppTank,
      shift: eppShift,
      eppCategory,
      workersInspected: inspected,
      workersCompliant: compliant,
      observations: eppObs.trim() || 'Inspección de campo registrada en turno.',
      inspector: eppInspector.trim() || 'Supervisor SIAHO',
    });
    setEppObs('');
    setShowEppForm(false);
  };

  const handleSubmitIncident = (e: FormEvent) => {
    e.preventDefault();
    if (!incTitle.trim()) return;
    onAddIncident({
      dateYmd: todayYmd,
      tank: incTank,
      otCode: incOt,
      severity: incSeverity,
      category: incCategory,
      title: incTitle.trim(),
      description: incDesc.trim() || incTitle.trim(),
      correctiveAction:
        incAction.trim() || 'Investigación y medidas correctivas inmediatas en sitio.',
      reportedBy: 'Supervisor SIAHO / Campo',
      status: 'Abierto',
    });
    setIncTitle('');
    setIncDesc('');
    setIncAction('');
    setShowIncidentForm(false);
  };

  const handleSubmitUnsafeAct = (e: FormEvent) => {
    e.preventDefault();
    if (!actDesc.trim()) return;
    onAddUnsafeAct({
      dateYmd: todayYmd,
      tank: actTank,
      otCode: actOt,
      type: actType,
      riskLevel: actRisk,
      category: actCategory,
      area: actArea.trim() || 'Área Operativa Tanque',
      description: actDesc.trim(),
      immediateAction:
        actAction.trim() || 'Intervención preventiva y corrección en sitio.',
      inspector: 'Supervisor SIAHO',
      status: 'Pendiente',
    });
    setActDesc('');
    setActAction('');
    setShowUnsafeActForm(false);
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Top Module Navigation & Action Bar */}
      <section className="sgm-card flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Seguridad Industrial, Ambiente e Higiene Ocupacional (SIAHO)
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Consolidado de incidentes, actos inseguros, cumplimiento de EPP por tanque y matriz API 2015 / OSHA 1910.147
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('resumen_epp')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'resumen_epp'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <PieChartIcon className="h-3.5 w-3.5" />
              Cumplimiento EPP por Tanque
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('incidentes_actos')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                activeTab === 'incidentes_actos'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Incidentes y Actos ({stats.openIncidentsCount + stats.pendingUnsafeActsCount} Activos)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('protocolos_matriz')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'protocolos_matriz'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Matriz y Protocolos API 2015
            </button>
          </div>
          {onOpenDailyTalks && (
            <button
              type="button"
              onClick={onOpenDailyTalks}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-700 bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800"
            >
              <Clock className="h-3.5 w-3.5" />
              Charla Diaria 5 Min (PDVSA / API 653)
            </button>
          )}
        </div>
      </section>

      {/* Executive Safety Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Cumplimiento Global EPP</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {stats.globalEppCompliancePct}%
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {stats.totalCompliant} / {stats.totalInspected} trabajadores conformes
          </div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Incidentes y Cuasi-Incidentes</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {incidents.length}{' '}
            <span className="text-sm font-semibold text-amber-700">
              ({stats.openIncidentsCount} abiertos)
            </span>
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {stats.closedIncidentsCount} cerrados · 0 accidentes incapacitantes
          </div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Actos / Condiciones Inseguras</div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
            {stats.unsafeActsCorrectionPct}% corregidos
          </div>
          <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {stats.correctedUnsafeActsCount} / {unsafeActs.length} cerrados · {stats.pendingUnsafeActsCount} pendientes
          </div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Liberaciones SIAHO en OT</div>
          <div className="mt-1 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
            {stats.totalOtSiahoSigned} / {stats.totalOts} OT
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            Permisos Nivel II firmados en campo
          </div>
        </div>
      </div>

      {/* PREDICTIVO DE RIESGOS (ÚLTIMAS 4 SEMANAS) */}
      <section
        aria-label="Panel Predictivo de Riesgos SIAHO últimas 4 semanas"
        className="sgm-card sgm-card-body border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Radar className="h-4 w-4 shrink-0 text-amber-700" />
              <h4 className="text-sm font-bold text-slate-900">
                Predictivo de Riesgos (Histórico de Actos Inseguros · Últimas 4 Semanas)
              </h4>
              <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                Ventana: {predictiveRisk.windowStartYmd} → {predictiveRisk.windowEndYmd}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {predictiveRisk.hasHistoricalUnsafeActs4w
                ? `Se detectaron ${predictiveRisk.totalUnsafeActs4w} acto(s)/condición(es) insegura(s) en ${predictiveRisk.tanksWithIncidence4w} tanque(s) durante las últimas 4 semanas. Se sugieren inspecciones preventivas adicionales según recurrencia y criticidad.`
                : 'Sin actos inseguros registrados en los últimos 28 días. El modelo prioriza inspecciones preventivas adicionales según exposición crítica de permisos activos (Espacio Confinado, Caliente y Altura) y actualiza automáticamente al registrar actos inseguros.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAllPredictiveTanks((prev) => !prev)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700"
            >
              <Activity className="h-3.5 w-3.5 text-sky-700" />
              {showAllPredictiveTanks ? 'Ver Top 4 Riesgos' : 'Ver los 8 Tanques'}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {(showAllPredictiveTanks
            ? predictiveRisk.recommendations
            : predictiveRisk.recommendations.slice(0, 4)
          ).map((rec, index) => {
            const scoreBadgeClass =
              rec.priorityLevel === 'Crítica'
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : rec.priorityLevel === 'Alta'
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : rec.priorityLevel === 'Moderada'
                    ? 'border-sky-300 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700';

            return (
              <div
                key={rec.tank}
                className="flex min-w-0 flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">
                        #{index + 1}
                      </span>
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {rec.tank}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        · {rec.dominantCategory}
                      </span>
                    </div>
                    <div
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${scoreBadgeClass}`}
                    >
                      Riesgo {rec.riskScore}/100 · {rec.priorityLevel}
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-[11px] tabular-nums">
                    <div>
                      <div className="text-slate-500">Actos (4 sem.)</div>
                      <div className="font-mono font-bold text-slate-900">
                        {rec.unsafeActs4w}{' '}
                        <span className="font-normal text-amber-700">
                          ({rec.pendingActs4w} pend.)
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Crít. / Altos</div>
                      <div className="font-mono font-bold text-rose-700">
                        {rec.criticalOrHighActs4w}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">OT Perm. Crít.</div>
                      <div className="font-mono font-bold text-sky-800">
                        {rec.activeCriticalPermitOts} activas
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 rounded-md border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wide text-amber-800">
                        Inspección Preventiva Sugerida
                      </span>
                      <span className="font-mono font-semibold text-slate-600">
                        {rec.suggestedFrequency}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-bold text-slate-900">
                      {rec.recommendedInspectionTitle}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                      {rec.recommendedInspectionProtocol}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-2.5">
                  <button
                    type="button"
                    onClick={() => handleQuickOpenUnsafeActForTank(rec)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-amber-600 hover:text-amber-800"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                    Reportar Acto Inseguro
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSchedulePreventiveInspection(rec)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-emerald-800"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    Programar Inspección Preventiva
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* TAB 1: PIE CHARTS PER TANK + EPP INSPECTIONS */}
      {activeTab === 'resumen_epp' && (
        <div className="space-y-4">
          {/* 3 Pie Charts — EPP Compliance Percentage per Tank */}
          <section className="sgm-card sgm-card-body">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <HardHat className="h-4 w-4 shrink-0 text-emerald-700" />
                  <h4 className="text-sm font-bold text-slate-900">
                    Porcentaje de Cumplimiento de EPP por Tanque (Gráficos de Pastel)
                  </h4>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Distribución en tiempo real de inspecciones de Equipo de Protección Personal en Planta Guatire (T-23-01 a T-23-08)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEppForm((p) => !p)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Registrar Inspección EPP
              </button>
            </div>

            {/* Inline Quick EPP Inspection Form */}
            {showEppForm && (
              <form
                onSubmit={handleSubmitEpp}
                className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <label className="block text-xs font-semibold text-slate-800">
                  Tanque
                  <select
                    value={eppTank}
                    onChange={(e) => setEppTank(e.target.value as TankId)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    {INSTITUTIONAL_META.tanques.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Categoría de EPP
                  <select
                    value={eppCategory}
                    onChange={(e) =>
                      setEppCategory(e.target.value as EppInspectionRecord['eppCategory'])
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    <option value="EPP Básico (Casco, FRC, Lentes, Botas)">
                      EPP Básico (Casco, FRC, Lentes, Botas)
                    </option>
                    <option value="Altura (Arnés 4 Argollas y Eslinga)">
                      Altura (Arnés 4 Argollas y Eslinga)
                    </option>
                    <option value="Respiratorio / SCBA / Escafandra">
                      Respiratorio / SCBA / Escafandra
                    </option>
                    <option value="Soldadura (Careta, Peto y Guantes)">
                      Soldadura (Careta, Peto y Guantes)
                    </option>
                    <option value="Detección Multigas y Bloqueo LOTO">
                      Detección Multigas y Bloqueo LOTO
                    </option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Turno
                  <select
                    value={eppShift}
                    onChange={(e) =>
                      setEppShift(e.target.value as EppInspectionRecord['shift'])
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    <option value="Diurno (07:00-15:00)">Diurno (07:00-15:00)</option>
                    <option value="Extendido (07:00-19:00)">Extendido (07:00-19:00)</option>
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-xs font-semibold text-slate-800">
                    Inspeccionados
                    <input
                      type="number"
                      min={1}
                      value={eppInspected}
                      onChange={(e) => setEppInspected(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-800">
                    Conformes
                    <input
                      type="number"
                      min={0}
                      value={eppCompliant}
                      onChange={(e) => setEppCompliant(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                    />
                  </label>
                </div>

                <label className="block text-xs font-semibold text-slate-800 sm:col-span-2">
                  Observaciones de Inspección
                  <input
                    type="text"
                    value={eppObs}
                    onChange={(e) => setEppObs(e.target.value)}
                    placeholder="Ej. Verificación de barbuquejos, guantes dieléctricos o arnés..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Inspector SIAHO
                  <input
                    type="text"
                    value={eppInspector}
                    onChange={(e) => setEppInspector(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <div className="flex items-end justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEppForm(false)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    Guardar Inspección
                  </button>
                </div>
              </form>
            )}

            {/* 3 Tank Pie Charts Grid */}
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {stats.perTank.map((tankStat) => (
                <div
                  key={tankStat.tank}
                  className="flex min-w-0 flex-col rounded-lg border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      Tanque {tankStat.tank}
                    </span>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        tankStat.workersInspected === 0
                          ? 'text-slate-500'
                          : tankStat.compliancePct >= 92
                            ? 'text-emerald-700'
                            : tankStat.compliancePct >= 85
                              ? 'text-amber-700'
                              : 'text-rose-700'
                      }`}
                    >
                      {tankStat.compliancePct}% EPP
                    </span>
                  </div>

                  <div className="relative mt-2 h-[210px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={tankStat.pieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={78}
                          paddingAngle={2}
                          stroke="#FFFFFF"
                          strokeWidth={2}
                        >
                          {tankStat.pieData.map((entry, idx) => (
                            <Cell key={`${tankStat.tank}-${idx}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val, name) =>
                            String(name ?? '') === 'Sin Inspecciones'
                              ? ['0 inspecciones', 'Sin registros']
                              : [`${val ?? 0} trab.`, String(name ?? '')]
                          }
                        />
                        <Legend
                          verticalAlign="bottom"
                          height={28}
                          wrapperStyle={{ fontSize: '11px', fontWeight: 600 }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex -translate-y-3 flex-col items-center justify-center">
                      <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {tankStat.compliancePct}%
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Cumple
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-200 pt-2.5 text-[11px] text-slate-700 tabular-nums">
                    <div>
                      <span className="text-slate-500">Conformes:</span>{' '}
                      <strong className="font-mono text-emerald-700">
                        {tankStat.workersCompliant}/{tankStat.workersInspected}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500">No Conf.:</span>{' '}
                      <strong className="font-mono text-rose-700">
                        {tankStat.workersNonCompliant}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Incidentes:</span>{' '}
                      <strong className="font-mono text-slate-900">
                        {tankStat.incidentsTotal} ({tankStat.incidentsOpen} ab.)
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500">Actos Inseg.:</span>{' '}
                      <strong className="font-mono text-slate-900">
                        {tankStat.unsafeActsTotal} ({tankStat.unsafeActsPending} pend.)
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Risk Category Distribution Chart + Recent PPE Inspections Table */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
              <h4 className="text-sm font-bold text-slate-900">
                Consolidado de Incidentes y Actos por Categoría de Riesgo
              </h4>
              <p className="mt-0.5 text-xs text-slate-600">
                Frecuencia acumulada por tipo de exposición operacional en campo
              </p>

              <div className="mt-3 h-[260px] w-full">
                {stats.categoryBreakdown.length === 0 ? (
                  <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-500">
                    0 incidentes y 0 actos inseguros registrados desde el inicio de la programación.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.categoryBreakdown}
                      layout="vertical"
                      margin={{ top: 8, right: 16, left: 10, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={135}
                        tick={{ fontSize: 11, fontWeight: 600, fill: '#334155' }}
                      />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 600 }} />
                      <Bar dataKey="incidents" name="Incidentes" stackId="a" fill="#DC2626" barSize={18} />
                      <Bar dataKey="unsafeActs" name="Actos Inseguros" stackId="a" fill="#D97706" barSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3.5 sm:px-5">
                <h4 className="text-sm font-bold text-slate-900">
                  Bitácora Reciente de Inspecciones de EPP
                </h4>
                <p className="mt-0.5 text-xs text-slate-600">
                  Últimos chequeos de dotación por frente y turno
                </p>
              </div>
              <div className="max-h-[295px] overflow-y-auto divide-y divide-slate-200">
                {eppInspections.map((rec) => {
                  const pct =
                    rec.workersInspected > 0
                      ? Math.round((rec.workersCompliant / rec.workersInspected) * 100)
                      : 100;
                  return (
                    <div key={rec.id} className="px-4 py-3 text-xs sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-slate-900">
                          <span className="font-mono text-sky-700">{rec.tank}</span> · {rec.eppCategory}
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            pct >= 92 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {rec.workersCompliant}/{rec.workersInspected} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1 text-slate-600">{rec.observations}</div>
                      <div className="mt-1 font-mono text-[11px] text-slate-500">
                        {rec.dateYmd} · {rec.shift} · {rec.inspector}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: INCIDENTS & UNSAFE ACTS REGISTER */}
      {activeTab === 'incidentes_actos' && (
        <div className="space-y-5">
          {/* Toolbar & Action Buttons */}
          <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar código, OT, área..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <select
                value={tankFilter}
                onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
                aria-label="Filtrar registros SIAHO por tanque"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="Todos">Todos los Tanques</option>
                {INSTITUTIONAL_META.tanques.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'Todos' | 'Abiertos' | 'Cerrados')
                }
                aria-label="Filtrar registros SIAHO por estado"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="Todos">Todos los Estados</option>
                <option value="Abiertos">Abiertos / Pendientes</option>
                <option value="Cerrados">Cerrados / Corregidos</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowIncidentForm((p) => !p);
                  setShowUnsafeActForm(false);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Reportar Incidente
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnsafeActForm((p) => !p);
                  setShowIncidentForm(false);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Reportar Acto Inseguro
              </button>
            </div>
          </section>

          {/* Form: New Incident */}
          {showIncidentForm && (
            <form
              onSubmit={handleSubmitIncident}
              className="grid grid-cols-1 gap-3 rounded-lg border border-rose-200 bg-rose-50/50 p-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="sm:col-span-2 lg:col-span-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-rose-900">
                  Nuevo Reporte de Incidente / Cuasi-Incidente / Desviación Atmosférica
                </h4>
              </div>

              <label className="block text-xs font-semibold text-slate-800">
                Tanque
                <select
                  value={incTank}
                  onChange={(e) => setIncTank(e.target.value as TankId)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {INSTITUTIONAL_META.tanques.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-800">
                OT Vinculada
                <select
                  value={incOt}
                  onChange={(e) => setIncOt(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                >
                  {workOrders
                    .filter((w) => w.tank === incTank)
                    .map((w) => (
                      <option key={w.otCode} value={w.otCode}>
                        {w.otCode}
                      </option>
                    ))}
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-800">
                Severidad
                <select
                  value={incSeverity}
                  onChange={(e) => setIncSeverity(e.target.value as IncidentSeverity)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="Cuasi-Incidente">Cuasi-Incidente</option>
                  <option value="Desviación Atmosférica">Desviación Atmosférica</option>
                  <option value="Primeros Auxilios">Primeros Auxilios</option>
                  <option value="Atención Médica">Atención Médica</option>
                  <option value="Incidente Ambiental">Incidente Ambiental</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-800">
                Categoría de Riesgo
                <select
                  value={incCategory}
                  onChange={(e) => setIncCategory(e.target.value as SafetyRiskCategory)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="Atmósfera / LEL">Atmósfera / LEL</option>
                  <option value="Altura">Altura</option>
                  <option value="Caliente / Soldadura">Caliente / Soldadura</option>
                  <option value="Mecánico / Izaje">Mecánico / Izaje</option>
                  <option value="Químico / Derrame">Químico / Derrame</option>
                  <option value="Eléctrico / LOTO">Eléctrico / LOTO</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-800 sm:col-span-2">
                Título del Evento *
                <input
                  type="text"
                  required
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  placeholder="Ej. Alarma de H2S > 1 ppm durante apertura de manhole..."
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-800 sm:col-span-2">
                Acción Correctiva Inmediata
                <input
                  type="text"
                  value={incAction}
                  onChange={(e) => setIncAction(e.target.value)}
                  placeholder="Ej. Suspensión de actividad, ventilación forzada..."
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </label>

              <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4">
                <button
                  type="button"
                  onClick={() => setShowIncidentForm(false)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-rose-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
                >
                  Guardar Incidente
                </button>
              </div>
            </form>
          )}

          {/* Form: New Unsafe Act */}
          {showUnsafeActForm && (
            <form
              onSubmit={handleSubmitUnsafeAct}
              className="grid grid-cols-1 gap-3 rounded-lg border border-amber-200 bg-amber-50/50 p-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="sm:col-span-2 lg:col-span-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-amber-900">
                  Nuevo Reporte de Acto o Condición Insegura en Campo
                </h4>
              </div>

              <label className="block text-xs font-semibold text-slate-800">
                Tanque
                <select
                  value={actTank}
                  onChange={(e) => setActTank(e.target.value as TankId)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {INSTITUTIONAL_META.tanques.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-800">
                Tipo
                <select
                  value={actType}
                  onChange={(e) => setActType(e.target.value as UnsafeActType)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="Acto Inseguro">Acto Inseguro</option>
                  <option value="Condición Insegura">Condición Insegura</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-800">
                Nivel de Riesgo
                <select
                  value={actRisk}
                  onChange={(e) => setActRisk(e.target.value as RiskLevel)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="Crítico">Crítico</option>
                  <option value="Alto">Alto</option>
                  <option value="Medio">Medio</option>
                  <option value="Bajo">Bajo</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-800">
                Categoría
                <select
                  value={actCategory}
                  onChange={(e) => setActCategory(e.target.value as SafetyRiskCategory)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="Altura">Altura</option>
                  <option value="Atmósfera / LEL">Atmósfera / LEL</option>
                  <option value="Caliente / Soldadura">Caliente / Soldadura</option>
                  <option value="Mecánico / Izaje">Mecánico / Izaje</option>
                  <option value="Químico / Derrame">Químico / Derrame</option>
                  <option value="Eléctrico / LOTO">Eléctrico / LOTO</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-800">
                Área / Frente
                <input
                  type="text"
                  value={actArea}
                  onChange={(e) => setActArea(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-800 sm:col-span-2">
                Descripción del Acto o Condición *
                <input
                  type="text"
                  required
                  value={actDesc}
                  onChange={(e) => setActDesc(e.target.value)}
                  placeholder="Ej. Operador sin barbuquejo asegurado sobre plataforma..."
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-800">
                Acción Inmediata
                <input
                  type="text"
                  value={actAction}
                  onChange={(e) => setActAction(e.target.value)}
                  placeholder="Ej. Corrección en sitio y reinducción..."
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </label>

              <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4">
                <button
                  type="button"
                  onClick={() => setShowUnsafeActForm(false)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-800"
                >
                  Guardar Acto Inseguro
                </button>
              </div>
            </form>
          )}

          {/* Incidents Table */}
          <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
              <h4 className="text-sm font-bold text-slate-900">
                Registro de Incidentes y Cuasi-Incidentes ({filteredIncidents.length})
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-2.5">Código / Fecha</th>
                    <th className="px-3 py-2.5">Tanque / OT</th>
                    <th className="px-3 py-2.5">Severidad / Cat.</th>
                    <th className="px-3 py-2.5">Descripción y Acción Correctiva</th>
                    <th className="px-3 py-2.5">Estado</th>
                    <th className="px-4 py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredIncidents.map((inc) => (
                    <tr key={inc.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono">
                        <div className="font-bold text-slate-900">{inc.code}</div>
                        <div className="text-[11px] text-slate-500">{inc.dateYmd}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                        <div className="font-bold text-sky-700">{inc.tank}</div>
                        <div className="text-[11px] text-slate-500">{inc.otCode}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-rose-800">{inc.severity}</div>
                        <div className="text-[11px] text-slate-500">{inc.category}</div>
                      </td>
                      <td className="max-w-md px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{inc.title}</div>
                        <div className="mt-0.5 text-slate-600">
                          Acción: {inc.correctiveAction}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            inc.status === 'Cerrado'
                              ? 'text-emerald-700'
                              : inc.status === 'En Investigación'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {inc.status === 'Cerrado' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          )}
                          {inc.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleIncidentStatus(inc.id)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-700"
                          >
                            {inc.status === 'Cerrado' ? 'Reabrir' : 'Cerrar'}
                          </button>
                          {!inc.id.startsWith('inc-seed-') && (
                            <button
                              type="button"
                              onClick={() => onDeleteIncident(inc.id)}
                              aria-label={`Eliminar ${inc.code}`}
                              className="rounded border border-slate-200 p-1 text-slate-400 hover:border-rose-300 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredIncidents.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                        No hay incidentes registrados para el filtro seleccionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Unsafe Acts Table */}
          <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
              <h4 className="text-sm font-bold text-slate-900">
                Reporte de Actos y Condiciones Inseguras ({filteredUnsafeActs.length})
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-2.5">Código / Fecha</th>
                    <th className="px-3 py-2.5">Tanque / Área</th>
                    <th className="px-3 py-2.5">Tipo / Riesgo</th>
                    <th className="px-3 py-2.5">Hallazgo y Control Inmediato</th>
                    <th className="px-3 py-2.5">Estado</th>
                    <th className="px-4 py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredUnsafeActs.map((act) => (
                    <tr key={act.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono">
                        <div className="font-bold text-slate-900">{act.code}</div>
                        <div className="text-[11px] text-slate-500">{act.dateYmd}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono font-bold text-sky-700">{act.tank}</div>
                        <div className="text-[11px] text-slate-600">{act.area}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{act.type}</div>
                        <div
                          className={`text-[11px] font-bold ${
                            act.riskLevel === 'Crítico'
                              ? 'text-rose-700'
                              : act.riskLevel === 'Alto'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }`}
                        >
                          Riesgo {act.riskLevel} · {act.category}
                        </div>
                      </td>
                      <td className="max-w-md px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{act.description}</div>
                        <div className="mt-0.5 text-slate-600">
                          Control: {act.immediateAction}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            act.status === 'Corregido' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {act.status === 'Corregido' ? (
                            <ClipboardCheck className="h-3.5 w-3.5" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          )}
                          {act.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleUnsafeActStatus(act.id)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-700"
                          >
                            {act.status === 'Corregido' ? 'Reabrir' : 'Marcar Corregido'}
                          </button>
                          {!act.id.startsWith('act-seed-') && (
                            <button
                              type="button"
                              onClick={() => onDeleteUnsafeAct(act.id)}
                              aria-label={`Eliminar ${act.code}`}
                              className="rounded border border-slate-200 p-1 text-slate-400 hover:border-rose-300 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredUnsafeActs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                        No hay actos o condiciones inseguras para el filtro seleccionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: EXISTING SIAHO NORMATIVE MATRIX & PROTOCOLS */}
      {activeTab === 'protocolos_matriz' && (
        <SiahoView onSelectArchetype={onSelectArchetype} />
      )}
    </div>
  );
}
