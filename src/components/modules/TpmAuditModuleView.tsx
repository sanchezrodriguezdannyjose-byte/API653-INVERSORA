import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookCheck,
  CalendarCheck2,
  CheckCircle2,
  Clapperboard,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  FileSpreadsheet,
  FolderCheck,
  Gauge,
  PackageCheck,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import {
  ProcessVideoToOrderPayload,
  TpmVideoWorkflowRecorder,
} from './TpmVideoWorkflowRecorder';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ActivityArchetype, INSTITUTIONAL_META, WorkOrder } from '../../data/activitiesData';
import { FieldStateMap } from '../../types/fieldState';
import { PersonnelMember } from '../../types/personnel';
import { EvaluatedConsumableStatus } from '../../utils/consumablesInventory';
import { CorrectiveMaintenanceReportRecord } from '../../utils/correctiveReportsHistory';
import {
  generateTpmAuditDossierDocxBlob,
  generateTpmAuditDossierPdfBlob,
} from '../../utils/tpmAuditDossierExport';
import {
  TpmActionMinute,
  TpmAuditState,
  TpmCalibrationRecord,
  TpmCriticalEquipment,
  TpmMonthlyKpiReview,
  TpmPreAuditCheckItem,
  TpmSpareVerification,
  TpmToolResource,
  TpmTrainingRecord,
  addDaysYmdLocal,
  buildSeedTrainingFromRoster,
  diffDaysFromToday,
  evaluateTpmAuditSystem,
  getCurrentYm,
  getOtAuditMetrics,
  getTodayYmd,
  loadTpmAuditState,
  saveTpmAuditState,
} from '../../utils/tpmAuditStorage';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';

interface TpmAuditModuleViewProps {
  workOrders: WorkOrder[];
  archetypes?: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  personnelRoster: PersonnelMember[];
  consumablesItems: EvaluatedConsumableStatus[];
  correctiveReports: CorrectiveMaintenanceReportRecord[];
  activeUserName?: string;
  onSelectWorkOrder?: (wo: WorkOrder) => void;
  onOpenProcurement?: () => void;
  onProcessVideoToOrder?: (payload: ProcessVideoToOrderPayload) => void;
  onVideoArchived?: (otCode: string, addedImageCount: number) => void;
}

function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function TpmAuditModuleView({
  workOrders,
  archetypes = [],
  fieldStateMap,
  personnelRoster,
  consumablesItems,
  correctiveReports,
  activeUserName = INSTITUTIONAL_META.residente,
  onSelectWorkOrder,
  onOpenProcurement,
  onProcessVideoToOrder,
  onVideoArchived,
}: TpmAuditModuleViewProps) {
  const [auditState, setAuditState] = useState<TpmAuditState>(() =>
    loadTpmAuditState(personnelRoster)
  );
  const [mainTab, setMainTab] = useState<'folders' | 'video_flow' | 'preaudit'>('folders');
  const [activeFolder, setActiveFolder] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);
  const [auditorMode, setAuditorMode] = useState(false);
  const [isExporting, setIsExporting] = useState<'pdf' | 'docx' | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const [otFilter, setOtFilter] = useState<'all' | 'signed' | 'missing_sig' | 'pending'>('all');

  // Forms state
  const [newEq, setNewEq] = useState({
    code: '',
    name: '',
    area: 'Planta Guatire',
    criticality: 'Crítico A' as 'Crítico A' | 'Importante B',
    custodian: activeUserName,
  });
  const [newSpare, setNewSpare] = useState({
    code: '',
    name: '',
    category: 'Repuestos Críticos',
    unit: 'pza',
    minStock: 2,
    physicalStock: 4,
    location: 'Almacén Obra',
  });
  const [newTool, setNewTool] = useState({
    code: '',
    name: '',
    quantity: 1,
    assignedArea: 'Frente Tanques',
  });
  const [newCal, setNewCal] = useState({
    instrumentCode: '',
    instrumentName: '',
    serialNumber: '',
    certificateNo: '',
    labName: 'Metrología Certificada',
    lastCalibrationYmd: getTodayYmd(),
    nextDueYmd: addDaysYmdLocal(getTodayYmd(), 365),
    responsible: activeUserName,
  });
  const [kpiObs, setKpiObs] = useState('');
  const [newMinute, setNewMinute] = useState({
    deviation: '',
    correctiveAction: '',
    responsible: activeUserName,
    dueDateYmd: addDaysYmdLocal(getTodayYmd(), 5),
  });

  const skipNextSaveRef = useRef(false);

  useEffect(() => {
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveTpmAuditState(auditState);
  }, [auditState]);

  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('tpm_audit')) {
        skipNextSaveRef.current = true;
        setAuditState(loadTpmAuditState(personnelRoster));
      }
    });
  }, [personnelRoster]);

  const showNotice = (type: 'ok' | 'warn', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4200);
  };

  const archetypeByCode = useMemo(
    () => new Map(archetypes.map((a) => [a.code, a])),
    [archetypes]
  );

  const evaluation = useMemo(
    () =>
      evaluateTpmAuditSystem({
        state: auditState,
        workOrders,
        archetypes,
        fieldStateMap,
        consumablesItems,
        correctiveReports,
      }),
    [auditState, workOrders, archetypes, fieldStateMap, consumablesItems, correctiveReports]
  );

  const activeFolderSummary =
    evaluation.folders.find((f) => f.proofNumber === activeFolder) ?? evaluation.folders[0];

  const prevPredOrders = useMemo(() => {
    const base = workOrders.filter(
      (wo) => wo.modality === 'Preventivo' || wo.modality === 'Predictivo'
    );
    if (otFilter === 'all') return base;
    return base.filter((wo) => {
      const m = getOtAuditMetrics(wo, fieldStateMap[wo.otCode], archetypeByCode.get(wo.archetypeCode));
      if (otFilter === 'signed') return m.isClosedAndSigned;
      if (otFilter === 'missing_sig') return m.isCompletedMissingSignature;
      return m.status !== 'Completada';
    });
  }, [workOrders, fieldStateMap, otFilter, archetypeByCode]);

  const kpiChartData = useMemo(() => {
    const history = auditState.monthlyReviews.slice(-5).map((r) => ({
      mes: r.monthYm,
      cumplimiento: r.planCompliancePct,
      disponibilidad: r.availabilityPct,
    }));
    const currentYm = getCurrentYm();
    if (!history.some((h) => h.mes === currentYm)) {
      history.push({
        mes: `${currentYm} (En vivo)`,
        cumplimiento: evaluation.liveKpis.planCompliancePct,
        disponibilidad: evaluation.liveKpis.availabilityPct,
      });
    }
    return history;
  }, [auditState.monthlyReviews, evaluation.liveKpis]);

  const handleAutoSyncFromSystem = () => {
    const today = getTodayYmd();
    setAuditState((prev) => {
      // 1. Refresh training records from personnelRoster preserving manual overrides by personName
      const existingByPerson = new Map(
        prev.trainingRecords.map((r) => [r.personName.toLowerCase(), r])
      );
      const syncedTraining = buildSeedTrainingFromRoster(personnelRoster, today).map((seedRec) => {
        const match = existingByPerson.get(seedRec.personName.toLowerCase());
        return match ?? seedRec;
      });

      // 2. Auto-generate corrective minutes for any active system gaps if not already logged
      const autoMinutes: TpmActionMinute[] = [...prev.actionMinutes];
      const existingText = autoMinutes.map((m) => m.deviation.toLowerCase()).join(' | ');

      if (
        evaluation.liveKpis.completedMissingSignatureOrders > 0 &&
        !existingText.includes('sin firma')
      ) {
        autoMinutes.unshift({
          id: `min-auto-sig-${Date.now()}`,
          minuteCode: `MIN-TPM-${String(autoMinutes.length + 1).padStart(3, '0')}`,
          dateYmd: today,
          deviation: `${evaluation.liveKpis.completedMissingSignatureOrders} OT preventiva/predictiva completada sin doble firma/fecha.`,
          correctiveAction:
            'Regularizar firmas de Supervisor y Residente con fecha el mismo día en las OTs completadas.',
          responsible: activeUserName,
          dueDateYmd: addDaysYmdLocal(today, 2),
          status: 'Abierta',
          signedBy: activeUserName,
          signedDateYmd: today,
        });
      }

      if (
        evaluation.liveKpis.sparesBelowMinCount > 0 &&
        !existingText.includes('stock mínimo')
      ) {
        autoMinutes.unshift({
          id: `min-auto-stk-${Date.now() + 1}`,
          minuteCode: `MIN-TPM-${String(autoMinutes.length + 1).padStart(3, '0')}`,
          dateYmd: today,
          deviation: `${evaluation.liveKpis.sparesBelowMinCount} refacción(es) por debajo de stock mínimo operativo.`,
          correctiveAction:
            'Emitir requisición/orden de reposición urgente en Gestión de Procura y verificar recepción física.',
          responsible: 'Ing. Samuel Gill',
          dueDateYmd: addDaysYmdLocal(today, 3),
          status: 'En Proceso',
          signedBy: activeUserName,
          signedDateYmd: today,
        });
      }

      if (
        evaluation.liveKpis.calibrationsExpiredCount > 0 &&
        !existingText.includes('calibración vencida')
      ) {
        autoMinutes.unshift({
          id: `min-auto-cal-${Date.now() + 2}`,
          minuteCode: `MIN-TPM-${String(autoMinutes.length + 1).padStart(3, '0')}`,
          dateYmd: today,
          deviation: `${evaluation.liveKpis.calibrationsExpiredCount} instrumento(s) de medición con calibración vencida.`,
          correctiveAction:
            'Retirar de servicio temporalmente y enviar a laboratorio certificado para recalibración inmediata.',
          responsible: 'Inspector QA/QC',
          dueDateYmd: addDaysYmdLocal(today, 4),
          status: 'Abierta',
          signedBy: activeUserName,
          signedDateYmd: today,
        });
      }

      return {
        ...prev,
        lastAutoSyncIso: new Date().toISOString(),
        trainingRecords: syncedTraining,
        actionMinutes: autoMinutes,
      };
    });

    showNotice(
      'ok',
      'Evidencias sincronizadas automáticamente desde OTs, Inventario, Personal y Reportes.'
    );
  };

  const handleExportPdf = () => {
    setIsExporting('pdf');
    try {
      const blob = generateTpmAuditDossierPdfBlob({
        state: auditState,
        evaluation,
        workOrders,
        archetypes,
        fieldStateMap,
      });
      triggerDownloadBlob(blob, `Dossier_Auditoria_TPM_7Pruebas_${getTodayYmd()}.pdf`);
      showNotice('ok', 'Dossier Unificado PDF (7 Carpetas + Pre-Auditoría) descargado.');
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportDocx = async () => {
    setIsExporting('docx');
    try {
      const blob = await generateTpmAuditDossierDocxBlob({
        state: auditState,
        evaluation,
        workOrders,
        archetypes,
        fieldStateMap,
      });
      triggerDownloadBlob(blob, `Expediente_Auditoria_TPM_IATF_${getTodayYmd()}.docx`);
      showNotice('ok', 'Expediente Word (.docx) de las 7 Pruebas descargado.');
    } finally {
      setIsExporting(null);
    }
  };

  const handleAddEquipment = (e: FormEvent) => {
    e.preventDefault();
    if (!newEq.code.trim() || !newEq.name.trim()) return;
    const today = getTodayYmd();
    const created: TpmCriticalEquipment = {
      id: `eq-${Date.now()}`,
      code: newEq.code.trim().toUpperCase(),
      name: newEq.name.trim(),
      area: newEq.area.trim() || 'Planta Guatire',
      criticality: newEq.criticality,
      operationalStatus: 'Operativo',
      custodian: newEq.custodian.trim() || activeUserName,
      verifiedDateYmd: today,
      signedBy: activeUserName,
    };
    setAuditState((prev) => ({
      ...prev,
      criticalEquipment: [created, ...prev.criticalEquipment],
    }));
    setNewEq({
      code: '',
      name: '',
      area: 'Planta Guatire',
      criticality: 'Crítico A',
      custodian: activeUserName,
    });
    showNotice('ok', `Equipo crítico ${created.code} agregado y firmado hoy.`);
  };

  const handleAddSpare = (e: FormEvent) => {
    e.preventDefault();
    if (!newSpare.code.trim() || !newSpare.name.trim()) return;
    const today = getTodayYmd();
    const created: TpmSpareVerification = {
      id: `sp-${Date.now()}`,
      code: newSpare.code.trim().toUpperCase(),
      name: newSpare.name.trim(),
      category: newSpare.category.trim() || 'Repuestos Críticos',
      unit: newSpare.unit.trim() || 'pza',
      minStock: Math.max(0, Number(newSpare.minStock) || 0),
      physicalStock: Math.max(0, Number(newSpare.physicalStock) || 0),
      location: newSpare.location.trim() || 'Almacén Obra',
      lastCountDateYmd: today,
      verifiedBy: activeUserName,
    };
    setAuditState((prev) => ({
      ...prev,
      extraSpares: [created, ...prev.extraSpares],
    }));
    setNewSpare({
      code: '',
      name: '',
      category: 'Repuestos Críticos',
      unit: 'pza',
      minStock: 2,
      physicalStock: 4,
      location: 'Almacén Obra',
    });
    showNotice('ok', `Refacción ${created.code} registrada con stock mínimo y verificación física.`);
  };

  const handleConfirmPhysicalSpareCount = (spare: TpmSpareVerification, stockVal: number) => {
    const today = getTodayYmd();
    setAuditState((prev) => {
      if (spare.linkedFromInventory) {
        return {
          ...prev,
          sparePhysicalCounts: {
            ...prev.sparePhysicalCounts,
            [spare.id]: {
              physicalStock: Math.max(0, stockVal),
              dateYmd: today,
              verifiedBy: activeUserName,
            },
          },
        };
      }
      return {
        ...prev,
        extraSpares: prev.extraSpares.map((s) =>
          s.id === spare.id
            ? {
                ...s,
                physicalStock: Math.max(0, stockVal),
                lastCountDateYmd: today,
                verifiedBy: activeUserName,
              }
            : s
        ),
      };
    });
    showNotice('ok', `Conteo físico de ${spare.code} sellado hoy (${today}).`);
  };

  const handleAddTool = (e: FormEvent) => {
    e.preventDefault();
    if (!newTool.code.trim() || !newTool.name.trim()) return;
    const today = getTodayYmd();
    const created: TpmToolResource = {
      id: `tl-${Date.now()}`,
      code: newTool.code.trim().toUpperCase(),
      name: newTool.name.trim(),
      quantity: Math.max(1, Number(newTool.quantity) || 1),
      condition: 'Operativa',
      assignedArea: newTool.assignedArea.trim() || 'Planta Guatire',
      checkedDateYmd: today,
      signedBy: activeUserName,
    };
    setAuditState((prev) => ({ ...prev, tools: [created, ...prev.tools] }));
    setNewTool({ code: '', name: '', quantity: 1, assignedArea: 'Frente Tanques' });
    showNotice('ok', `Herramienta ${created.code} incorporada a Carpeta 03.`);
  };

  const handleAddCalibration = (e: FormEvent) => {
    e.preventDefault();
    if (!newCal.instrumentCode.trim() || !newCal.instrumentName.trim()) return;
    const created: TpmCalibrationRecord = {
      id: `cal-${Date.now()}`,
      instrumentCode: newCal.instrumentCode.trim().toUpperCase(),
      instrumentName: newCal.instrumentName.trim(),
      serialNumber: newCal.serialNumber.trim() || 'S/N',
      certificateNo: newCal.certificateNo.trim() || `CERT-${getTodayYmd().replace(/-/g, '')}`,
      labName: newCal.labName.trim() || 'Metrología Certificada',
      lastCalibrationYmd: newCal.lastCalibrationYmd,
      nextDueYmd: newCal.nextDueYmd,
      responsible: newCal.responsible.trim() || activeUserName,
      signedSameDay: true,
    };
    setAuditState((prev) => ({ ...prev, calibrations: [created, ...prev.calibrations] }));
    setNewCal({
      instrumentCode: '',
      instrumentName: '',
      serialNumber: '',
      certificateNo: '',
      labName: 'Metrología Certificada',
      lastCalibrationYmd: getTodayYmd(),
      nextDueYmd: addDaysYmdLocal(getTodayYmd(), 365),
      responsible: activeUserName,
    });
    showNotice('ok', `Instrumento ${created.instrumentCode} registrado y firmado el mismo día.`);
  };

  const handleSignMonthlyKpiReview = () => {
    const today = getTodayYmd();
    const monthYm = getCurrentYm();
    const record: TpmMonthlyKpiReview = {
      id: `rev-${monthYm}`,
      monthYm,
      mtbfHours: evaluation.liveKpis.mtbfHours,
      planCompliancePct: evaluation.liveKpis.planCompliancePct,
      mttrHours: evaluation.liveKpis.mttrHours,
      availabilityPct: evaluation.liveKpis.availabilityPct,
      reviewedDateYmd: today,
      reviewedBy: activeUserName,
      observations:
        kpiObs.trim() ||
        'Indicadores revisados conforme a programa mensual TPM/API 653 sin observaciones críticas.',
      signedSameDay: true,
    };
    setAuditState((prev) => ({
      ...prev,
      monthlyReviews: [
        ...prev.monthlyReviews.filter((r) => r.monthYm !== monthYm),
        record,
      ],
    }));
    setKpiObs('');
    showNotice('ok', `Revisión mensual de indicadores (${monthYm}) cerrada y firmada hoy.`);
  };

  const handleAddMinute = (e: FormEvent) => {
    e.preventDefault();
    if (!newMinute.deviation.trim() || !newMinute.correctiveAction.trim()) return;
    const today = getTodayYmd();
    const created: TpmActionMinute = {
      id: `min-${Date.now()}`,
      minuteCode: `MIN-TPM-${String(auditState.actionMinutes.length + 1).padStart(3, '0')}`,
      dateYmd: today,
      deviation: newMinute.deviation.trim(),
      correctiveAction: newMinute.correctiveAction.trim(),
      responsible: newMinute.responsible.trim() || activeUserName,
      dueDateYmd: newMinute.dueDateYmd,
      status: 'Abierta',
      signedBy: activeUserName,
      signedDateYmd: today,
    };
    setAuditState((prev) => ({
      ...prev,
      actionMinutes: [created, ...prev.actionMinutes],
    }));
    setNewMinute({
      deviation: '',
      correctiveAction: '',
      responsible: activeUserName,
      dueDateYmd: addDaysYmdLocal(today, 5),
    });
    showNotice('ok', `Minuta ${created.minuteCode} registrada con responsable y firma del día.`);
  };

  const handleRunAutomaticPreAudit = () => {
    const today = getTodayYmd();
    const nextChecklist: TpmPreAuditCheckItem[] = auditState.preAuditChecklist.map((item) => {
      const folder = evaluation.folders.find((f) => f.proofNumber === item.proofNumber);
      const approved = folder && folder.scorePct >= 90 && folder.gaps.length === 0;
      return {
        ...item,
        selfCheckResult: approved ? 'Aprobado' : 'Con Hallazgo',
        findingNote:
          folder && folder.gaps.length > 0
            ? folder.gaps.join(' ')
            : 'Evidencia verificada conforme al estándar IATF 16949 / TPM.',
        checkedDateYmd: today,
        auditorInternal: activeUserName,
      };
    });
    setAuditState((prev) => ({
      ...prev,
      preAuditChecklist: nextChecklist,
      preAuditLastSignedAt: new Date().toISOString(),
      preAuditSignedBy: activeUserName,
    }));
    showNotice(
      'ok',
      'Pre-Auditoría interna ejecutada automáticamente sobre las 7 carpetas.'
    );
  };

  const statusPillClass = (status: 'Cumple' | 'Atención' | 'No Cumple') => {
    if (status === 'Cumple')
      return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    if (status === 'Atención')
      return 'border-amber-300 bg-amber-50 text-amber-900';
    return 'border-rose-300 bg-rose-50 text-rose-900';
  };

  const goldenPassedCount = evaluation.goldenRules.filter((g) => g.passed).length;

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-900 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                <Award className="h-3 w-3 text-amber-300" />
                IATF 16949 · ISO 9001:2015 · TPM
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                7 Carpetas Obligatorias · Cero Hojas Sueltas
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">
              Auditoría Automática de Mantenimiento TPM (Las 7 Pruebas del Auditor)
            </h2>
            <p className="text-xs text-slate-600">
              “El auditor no pregunta si lo haces: te pide que se lo enseñes. Lo que no está registrado y firmado el mismo día, no existe.”
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoSyncFromSystem}
              className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Autogenerar Evidencias</span>
            </button>

            <button
              type="button"
              onClick={() => setAuditorMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-bold transition-colors ${
                auditorMode
                  ? 'border-emerald-600 bg-emerald-700 text-white'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{auditorMode ? 'Modo Auditor Activo' : 'Modo Auditor'}</span>
            </button>

            <button
              type="button"
              disabled={isExporting !== null}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              <FileDown className="h-3.5 w-3.5 text-amber-300" />
              <span>{isExporting === 'pdf' ? 'Generando...' : 'Dossier PDF'}</span>
            </button>

            <button
              type="button"
              disabled={isExporting !== null}
              onClick={() => void handleExportDocx()}
              className="inline-flex items-center gap-1.5 rounded-md border border-blue-700 bg-blue-800 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-900 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isExporting === 'docx' ? 'Generando...' : 'Word (.docx)'}</span>
            </button>
          </div>
        </div>

        {toast && (
          <div
            role="status"
            className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              toast.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toast.text}</span>
          </div>
        )}

        {/* Executive Readiness Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 md:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span>Preparación Auditoría</span>
              <Gauge className="h-4 w-4 text-slate-700" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                {evaluation.overallReadinessPct}%
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {evaluation.folders.filter((f) => f.status === 'Cumple').length}/7 listas
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all ${
                  evaluation.overallReadinessPct >= 85
                    ? 'bg-emerald-600'
                    : evaluation.overallReadinessPct >= 60
                      ? 'bg-amber-500'
                      : 'bg-rose-600'
                }`}
                style={{ width: `${evaluation.overallReadinessPct}%` }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span>MTBF / Disponibilidad</span>
              <BarChart3 className="h-4 w-4 text-blue-700" />
            </div>
            <div className="mt-1 font-mono text-xl font-extrabold text-slate-900 tabular-nums">
              {evaluation.liveKpis.mtbfHours} h
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Disponibilidad {evaluation.liveKpis.availabilityPct}% · MTTR {evaluation.liveKpis.mttrHours}h
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span>OTs Cerradas y Firmadas</span>
              <ClipboardCheck className="h-4 w-4 text-emerald-700" />
            </div>
            <div className="mt-1 font-mono text-xl font-extrabold text-slate-900 tabular-nums">
              {evaluation.liveKpis.closedAndSignedOrders}
              <span className="text-xs font-semibold text-slate-500">
                /{evaluation.liveKpis.totalPrevPredOrders}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600">
              {evaluation.liveKpis.completedMissingSignatureOrders > 0 ? (
                <span className="font-semibold text-rose-700">
                  {evaluation.liveKpis.completedMissingSignatureOrders} completada(s) sin firma
                </span>
              ) : (
                'Cierres trazables con fecha y firma'
              )}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span>5 Reglas de Oro</span>
              <ShieldCheck className="h-4 w-4 text-indigo-700" />
            </div>
            <div className="mt-1 font-mono text-xl font-extrabold text-slate-900 tabular-nums">
              {goldenPassedCount}/5
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600">
              {evaluation.liveKpis.currentMonthReviewed
                ? `Mes ${getCurrentYm()} revisado ✓`
                : `Falta revisión mensual ${getCurrentYm()}`}
            </p>
          </div>
        </div>
      </div>

      {/* Main View Switch */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setMainTab('folders')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
            mainTab === 'folders'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <FolderCheck className="h-4 w-4" />
          <span>Las 7 Carpetas (Pruebas del Auditor)</span>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('video_flow')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
            mainTab === 'video_flow'
              ? 'border-blue-900 bg-blue-900 text-white'
              : 'border-blue-200 bg-blue-50 text-blue-950 hover:bg-blue-100'
          }`}
        >
          <Clapperboard className="h-4 w-4" />
          <span>Flujo Video → OT ({auditState.recordedFlows.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('preaudit')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
            mainTab === 'preaudit'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <BookCheck className="h-4 w-4" />
          <span>5 Reglas de Oro y Pre-Auditoría Interna</span>
        </button>
      </div>

      {mainTab === 'video_flow' ? (
        <TpmVideoWorkflowRecorder
          workOrders={workOrders}
          archetypes={archetypes}
          fieldStateMap={fieldStateMap}
          recordedFlows={auditState.recordedFlows}
          activeUserName={activeUserName}
          onSaveRecordedFlow={(record) => {
            setAuditState((prev) => ({
              ...prev,
              recordedFlows: [record, ...prev.recordedFlows],
            }));
            showNotice(
              'ok',
              `Flujo ${record.flowCode} archivado y sincronizado con ${record.otCode}.`
            );
          }}
          onDeleteRecordedFlow={(id) => {
            setAuditState((prev) => ({
              ...prev,
              recordedFlows: prev.recordedFlows.filter((f) => f.id !== id),
            }));
            showNotice('warn', 'Registro de flujo en video eliminado del expediente TPM.');
          }}
          onProcessVideoToOrder={onProcessVideoToOrder}
          onVideoArchived={onVideoArchived}
          onSelectWorkOrder={onSelectWorkOrder}
        />
      ) : mainTab === 'preaudit' ? (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* 5 Golden Rules Panel */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-5">
            <h3 className="text-sm font-bold text-slate-900">
              Las 5 Reglas de Oro ("Para que no te agarren en curva")
            </h3>
            <div className="space-y-2.5">
              {evaluation.goldenRules.map((rule) => (
                <div
                  key={rule.ruleNumber}
                  className={`rounded-lg border p-3 ${
                    rule.passed
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : 'border-amber-200 bg-amber-50/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">{rule.title}</p>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        rule.passed
                          ? 'bg-emerald-700 text-white'
                          : 'bg-amber-600 text-white'
                      }`}
                    >
                      {rule.passed ? 'Cumple' : 'Pendiente'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
                    {rule.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Pre-Audit Checklist */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Pre-Auditoría Interna (Antes de que llegue el Auditor)
                </h3>
                <p className="text-xs text-slate-600">
                  {auditState.preAuditLastSignedAt
                    ? `Última firma: ${auditState.preAuditLastSignedAt.slice(0, 10)} por ${auditState.preAuditSignedBy}`
                    : 'Aún no has ejecutado tu auto-revisión interna.'}
                </p>
              </div>
              {!auditorMode && (
                <button
                  type="button"
                  onClick={handleRunAutomaticPreAudit}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Ejecutar y Firmar Pre-Auditoría Hoy</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {auditState.preAuditChecklist.map((item) => (
                <div key={item.proofNumber} className="space-y-2 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="mr-1.5 font-mono text-xs font-bold text-blue-900">
                        #{item.proofNumber}
                      </span>
                      <span className="text-xs font-bold text-slate-900">
                        {item.auditorQuestion}
                      </span>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        Prueba exigida: {item.requiredEvidence}
                      </p>
                    </div>
                    {!auditorMode ? (
                      <select
                        value={item.selfCheckResult}
                        onChange={(e) => {
                          const val = e.target.value as TpmPreAuditCheckItem['selfCheckResult'];
                          setAuditState((prev) => ({
                            ...prev,
                            preAuditChecklist: prev.preAuditChecklist.map((c) =>
                              c.proofNumber === item.proofNumber
                                ? { ...c, selfCheckResult: val, checkedDateYmd: getTodayYmd(), auditorInternal: activeUserName }
                                : c
                            ),
                          }));
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                      >
                        <option value="Pendiente">Pendiente</option>
                        <option value="Aprobado">Aprobado</option>
                        <option value="Con Hallazgo">Con Hallazgo</option>
                      </select>
                    ) : (
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-800">
                        {item.selfCheckResult}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      readOnly={auditorMode}
                      value={item.findingNote}
                      onChange={(e) => {
                        const txt = e.target.value;
                        setAuditState((prev) => ({
                          ...prev,
                          preAuditChecklist: prev.preAuditChecklist.map((c) =>
                            c.proofNumber === item.proofNumber ? { ...c, findingNote: txt } : c
                          ),
                        }));
                      }}
                      placeholder="Anotar hallazgo o evidencia verificada..."
                      className="w-full rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800 focus:border-blue-700 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFolder(item.proofNumber);
                        setMainTab('folders');
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span>Ver Carpeta 0{item.proofNumber}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left: 7 Folders Navigation */}
          <div className="space-y-2 lg:col-span-4">
            {evaluation.folders.map((folder) => {
              const isSelected = activeFolder === folder.proofNumber;
              return (
                <button
                  key={folder.proofNumber}
                  type="button"
                  onClick={() => setActiveFolder(folder.proofNumber)}
                  className={`w-full rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-xs font-extrabold ${
                          isSelected
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        0{folder.proofNumber}
                      </span>
                      <span className="text-xs font-bold leading-snug">{folder.title}</span>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        isSelected
                          ? 'border-white/25 bg-white/15 text-white'
                          : statusPillClass(folder.status)
                      }`}
                    >
                      {folder.scorePct}% · {folder.status}
                    </span>
                  </div>
                  <p
                    className={`mt-1.5 text-[11px] ${
                      isSelected ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {folder.headlineMetric}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right: Active Folder Content */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-8">
            <div className="border-b border-slate-100 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-blue-900">
                    CARPETA 0{activeFolderSummary.proofNumber}
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    {activeFolderSummary.title}
                  </h3>
                  <p className="text-xs text-slate-600">
                    <strong>Prueba exigida por el auditor:</strong> {activeFolderSummary.requiredProof}
                  </p>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-1 text-xs font-bold ${statusPillClass(
                    activeFolderSummary.status
                  )}`}
                >
                  {activeFolderSummary.status} ({activeFolderSummary.scorePct}%)
                </span>
              </div>

              {activeFolderSummary.gaps.length > 0 && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div>
                      <p className="font-bold">Observación automática para cerrar brecha:</p>
                      <ul className="mt-0.5 list-disc pl-4 text-[11px]">
                        {activeFolderSummary.gaps.map((g, i) => (
                          <li key={i}>{g}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* FOLDER 1: CRITICAL EQUIPMENT */}
            {activeFolder === 1 && (
              <div className="space-y-4">
                {!auditorMode && (
                  <form
                    onSubmit={handleAddEquipment}
                    className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      placeholder="Código (ej. EQ-BOMBA-01)"
                      value={newEq.code}
                      onChange={(e) => setNewEq((s) => ({ ...s, code: e.target.value }))}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
                    />
                    <input
                      type="text"
                      placeholder="Nombre del equipo crítico..."
                      value={newEq.name}
                      onChange={(e) => setNewEq((s) => ({ ...s, name: e.target.value }))}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-4"
                    />
                    <select
                      value={newEq.criticality}
                      onChange={(e) =>
                        setNewEq((s) => ({
                          ...s,
                          criticality: e.target.value as 'Crítico A' | 'Importante B',
                        }))
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                    >
                      <option value="Crítico A">Crítico A</option>
                      <option value="Importante B">Importante B</option>
                    </select>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 sm:col-span-3"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Agregar Equipo</span>
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="bg-slate-900 text-[11px] uppercase text-white">
                      <tr>
                        <th className="px-3 py-2">Código</th>
                        <th className="px-3 py-2">Equipo Crítico</th>
                        <th className="px-3 py-2">Criticidad</th>
                        <th className="px-3 py-2">Estado</th>
                        <th className="px-3 py-2">Custodio</th>
                        <th className="px-3 py-2">Fecha y Firma</th>
                        {!auditorMode && <th className="px-3 py-2 text-right">Acción</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditState.criticalEquipment.map((eq) => (
                        <tr key={eq.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono font-bold text-slate-900">{eq.code}</td>
                          <td className="px-3 py-2">
                            <div className="font-semibold text-slate-900">{eq.name}</div>
                            <div className="text-[11px] text-slate-500">{eq.area}</div>
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                eq.criticality === 'Crítico A'
                                  ? 'bg-rose-100 text-rose-900'
                                  : 'bg-sky-100 text-sky-900'
                              }`}
                            >
                              {eq.criticality}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            {auditorMode ? (
                              <span>{eq.operationalStatus}</span>
                            ) : (
                              <select
                                value={eq.operationalStatus}
                                onChange={(e) => {
                                  const val = e.target.value as TpmCriticalEquipment['operationalStatus'];
                                  setAuditState((prev) => ({
                                    ...prev,
                                    criticalEquipment: prev.criticalEquipment.map((item) =>
                                      item.id === eq.id
                                        ? { ...item, operationalStatus: val, verifiedDateYmd: getTodayYmd(), signedBy: activeUserName }
                                        : item
                                    ),
                                  }));
                                }}
                                className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                              >
                                <option value="Operativo">Operativo</option>
                                <option value="En Mantenimiento">En Mantenimiento</option>
                                <option value="En Espera">En Espera</option>
                              </select>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-700">{eq.custodian}</td>
                          <td className="px-3 py-2 text-[11px]">
                            <div className="font-mono font-semibold text-emerald-800">{eq.verifiedDateYmd}</div>
                            <div className="text-slate-600">{eq.signedBy}</div>
                          </td>
                          {!auditorMode && (
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setAuditState((prev) => ({
                                    ...prev,
                                    criticalEquipment: prev.criticalEquipment.filter((x) => x.id !== eq.id),
                                  }))
                                }
                                aria-label="Eliminar equipo"
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* FOLDER 2: SPARE PARTS WITH MINIMUM & PHYSICAL VERIFICATION */}
            {activeFolder === 2 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-600">
                    Integrado en vivo con consumibles críticos de Procura + repuestos mecánicos de válvulas y bridas.
                  </p>
                  {onOpenProcurement && (
                    <button
                      type="button"
                      onClick={onOpenProcurement}
                      className="inline-flex items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      <span>Ir a Gestión de Procura</span>
                    </button>
                  )}
                </div>

                {!auditorMode && (
                  <form
                    onSubmit={handleAddSpare}
                    className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      placeholder="Código (REF-01)"
                      value={newSpare.code}
                      onChange={(e) => setNewSpare((s) => ({ ...s, code: e.target.value }))}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                    />
                    <input
                      type="text"
                      placeholder="Descripción refacción crítica..."
                      value={newSpare.name}
                      onChange={(e) => setNewSpare((s) => ({ ...s, name: e.target.value }))}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-4"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Mín."
                      value={newSpare.minStock}
                      onChange={(e) => setNewSpare((s) => ({ ...s, minStock: Number(e.target.value) }))}
                      className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Físico"
                      value={newSpare.physicalStock}
                      onChange={(e) =>
                        setNewSpare((s) => ({ ...s, physicalStock: Number(e.target.value) }))
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 sm:col-span-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Agregar</span>
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[660px] text-left text-xs">
                    <thead className="bg-slate-900 text-[11px] uppercase text-white">
                      <tr>
                        <th className="px-3 py-2">Código</th>
                        <th className="px-3 py-2">Refacción / Repuesto</th>
                        <th className="px-3 py-2 text-right">Mínimo</th>
                        <th className="px-3 py-2 text-right">Stock Físico</th>
                        <th className="px-3 py-2">Estado</th>
                        <th className="px-3 py-2">Conteo Físico / Firma</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {evaluation.mergedSpares.map((sp) => {
                        const ok = sp.physicalStock >= sp.minStock;
                        return (
                          <tr key={sp.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-mono font-bold text-slate-900">
                              {sp.code}
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-slate-900">{sp.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {sp.category} · {sp.location}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                              {sp.minStock} {sp.unit}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">
                              {auditorMode ? (
                                <span>
                                  {sp.physicalStock} {sp.unit}
                                </span>
                              ) : (
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  value={sp.physicalStock}
                                  onChange={(e) =>
                                    handleConfirmPhysicalSpareCount(sp, Number(e.target.value))
                                  }
                                  className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs font-bold"
                                />
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                  ok
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : 'bg-rose-100 text-rose-900'
                                }`}
                              >
                                {ok ? 'En Mínimo ✓' : 'Bajo Mínimo ⚠'}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-mono font-semibold text-slate-800">
                                    {sp.lastCountDateYmd}
                                  </div>
                                  <div className="text-slate-500">{sp.verifiedBy}</div>
                                </div>
                                {!auditorMode && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleConfirmPhysicalSpareCount(sp, sp.physicalStock)
                                    }
                                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800 hover:bg-slate-100"
                                  >
                                    Sellar Hoy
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
              </div>
            )}

            {/* FOLDER 3: TRAINED PERSONNEL & TOOLS */}
            {activeFolder === 3 && (
              <div className="space-y-5">
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <Users className="h-4 w-4 text-blue-800" />
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      A. Personal Capacitado y Certificaciones Vigentes ({auditState.trainingRecords.length})
                    </h4>
                  </div>
                  <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[600px] text-left text-xs">
                      <thead className="sticky top-0 bg-slate-900 text-[11px] uppercase text-white">
                        <tr>
                          <th className="px-3 py-2">Personal</th>
                          <th className="px-3 py-2">Certificaciones / Competencia</th>
                          <th className="px-3 py-2">Vigencia</th>
                          <th className="px-3 py-2">Estado</th>
                          <th className="px-3 py-2">Firma</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {auditState.trainingRecords.map((tr) => (
                          <tr key={tr.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2">
                              <div className="font-semibold text-slate-900">{tr.personName}</div>
                              <div className="text-[11px] text-slate-500">{tr.role}</div>
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-700">{tr.certifications}</td>
                            <td className="px-3 py-2 font-mono text-[11px]">{tr.validUntilYmd}</td>
                            <td className="px-3 py-2">
                              {auditorMode ? (
                                <span className="font-semibold">{tr.status}</span>
                              ) : (
                                <select
                                  value={tr.status}
                                  onChange={(e) => {
                                    const val = e.target.value as TpmTrainingRecord['status'];
                                    setAuditState((prev) => ({
                                      ...prev,
                                      trainingRecords: prev.trainingRecords.map((r) =>
                                        r.id === tr.id
                                          ? { ...r, status: val, signedBy: activeUserName }
                                          : r
                                      ),
                                    }));
                                  }}
                                  className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                                >
                                  <option value="Vigente">Vigente</option>
                                  <option value="Por Renovar">Por Renovar</option>
                                  <option value="Vencido">Vencido</option>
                                </select>
                              )}
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-700">{tr.signedBy}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-teal-800" />
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      B. Herramientas y Recursos Operativos ({auditState.tools.length})
                    </h4>
                  </div>

                  {!auditorMode && (
                    <form
                      onSubmit={handleAddTool}
                      className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12"
                    >
                      <input
                        type="text"
                        placeholder="Código (HER-05)"
                        value={newTool.code}
                        onChange={(e) => setNewTool((s) => ({ ...s, code: e.target.value }))}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
                      />
                      <input
                        type="text"
                        placeholder="Descripción herramienta / equipo..."
                        value={newTool.name}
                        onChange={(e) => setNewTool((s) => ({ ...s, name: e.target.value }))}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-5"
                      />
                      <input
                        type="number"
                        min={1}
                        value={newTool.quantity}
                        onChange={(e) =>
                          setNewTool((s) => ({ ...s, quantity: Number(e.target.value) }))
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 sm:col-span-2"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Agregar</span>
                      </button>
                    </form>
                  )}

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[580px] text-left text-xs">
                      <thead className="bg-teal-900 text-[11px] uppercase text-white">
                        <tr>
                          <th className="px-3 py-2">Código</th>
                          <th className="px-3 py-2">Herramienta</th>
                          <th className="px-3 py-2 text-center">Cant.</th>
                          <th className="px-3 py-2">Condición</th>
                          <th className="px-3 py-2">Verificado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {auditState.tools.map((tl) => (
                          <tr key={tl.id}>
                            <td className="px-3 py-2 font-mono font-bold">{tl.code}</td>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-slate-900">{tl.name}</div>
                              <div className="text-[11px] text-slate-500">{tl.assignedArea}</div>
                            </td>
                            <td className="px-3 py-2 text-center font-mono font-bold">
                              {tl.quantity}
                            </td>
                            <td className="px-3 py-2">
                              {auditorMode ? (
                                <span>{tl.condition}</span>
                              ) : (
                                <select
                                  value={tl.condition}
                                  onChange={(e) => {
                                    const val = e.target.value as TpmToolResource['condition'];
                                    setAuditState((prev) => ({
                                      ...prev,
                                      tools: prev.tools.map((x) =>
                                        x.id === tl.id
                                          ? { ...x, condition: val, checkedDateYmd: getTodayYmd(), signedBy: activeUserName }
                                          : x
                                      ),
                                    }));
                                  }}
                                  className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                                >
                                  <option value="Operativa">Operativa</option>
                                  <option value="En Calibración">En Calibración</option>
                                  <option value="Mantenimiento">Mantenimiento</option>
                                </select>
                              )}
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              <div className="font-mono">{tl.checkedDateYmd}</div>
                              <div className="text-slate-500">{tl.signedBy}</div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* FOLDER 4: CALIBRATIONS */}
            {activeFolder === 4 && (
              <div className="space-y-4">
                {!auditorMode && (
                  <form
                    onSubmit={handleAddCalibration}
                    className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      placeholder="Código (INS-05)"
                      value={newCal.instrumentCode}
                      onChange={(e) =>
                        setNewCal((s) => ({ ...s, instrumentCode: e.target.value }))
                      }
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                    />
                    <input
                      type="text"
                      placeholder="Instrumento de medición o inspección..."
                      value={newCal.instrumentName}
                      onChange={(e) =>
                        setNewCal((s) => ({ ...s, instrumentName: e.target.value }))
                      }
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-4"
                    />
                    <input
                      type="text"
                      placeholder="N° Certificado"
                      value={newCal.certificateNo}
                      onChange={(e) =>
                        setNewCal((s) => ({ ...s, certificateNo: e.target.value }))
                      }
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                    />
                    <input
                      type="date"
                      value={newCal.nextDueYmd}
                      onChange={(e) => setNewCal((s) => ({ ...s, nextDueYmd: e.target.value }))}
                      className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 sm:col-span-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Registrar</span>
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[660px] text-left text-xs">
                    <thead className="bg-slate-900 text-[11px] uppercase text-white">
                      <tr>
                        <th className="px-3 py-2">Código</th>
                        <th className="px-3 py-2">Instrumento / Serie</th>
                        <th className="px-3 py-2">Certificado y Lab.</th>
                        <th className="px-3 py-2">Vigencia</th>
                        <th className="px-3 py-2">Estado</th>
                        <th className="px-3 py-2">Firma Día</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditState.calibrations.map((cal) => {
                        const rem = diffDaysFromToday(cal.nextDueYmd);
                        const badgeClass =
                          rem < 0
                            ? 'bg-rose-100 text-rose-900'
                            : rem <= 30
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-900';
                        return (
                          <tr key={cal.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-mono font-bold text-slate-900">
                              {cal.instrumentCode}
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-slate-900">{cal.instrumentName}</div>
                              <div className="font-mono text-[11px] text-slate-500">
                                {cal.serialNumber}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              <div className="font-mono font-semibold text-slate-800">
                                {cal.certificateNo}
                              </div>
                              <div className="text-slate-500">{cal.labName}</div>
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px]">
                              <div>Últ: {cal.lastCalibrationYmd}</div>
                              <div>Vence: {cal.nextDueYmd}</div>
                            </td>
                            <td className="px-3 py-2">
                              <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
                                {rem < 0 ? 'Vencido' : rem <= 30 ? `Vence en ${rem}d` : `Vigente (${rem}d)`}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              <div className="flex items-center gap-2">
                                <span>{cal.signedSameDay ? 'Firmado ✓' : 'Pendiente'}</span>
                                {!auditorMode && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const today = getTodayYmd();
                                      setAuditState((prev) => ({
                                        ...prev,
                                        calibrations: prev.calibrations.map((x) =>
                                          x.id === cal.id
                                            ? {
                                                ...x,
                                                lastCalibrationYmd: today,
                                                nextDueYmd: addDaysYmdLocal(today, 365),
                                                signedSameDay: true,
                                                responsible: activeUserName,
                                              }
                                            : x
                                        ),
                                      }));
                                      showNotice('ok', `Calibración de ${cal.instrumentCode} renovada y firmada hoy.`);
                                    }}
                                    className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-800 hover:bg-slate-100"
                                  >
                                    Renovar Hoy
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
              </div>
            )}

            {/* FOLDER 5: KPIS & MONTHLY REVIEW */}
            {activeFolder === 5 && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] font-semibold text-slate-500">MTBF Calculado</div>
                    <div className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                      {evaluation.liveKpis.mtbfHours} h
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] font-semibold text-slate-500">Cumplimiento Plan</div>
                    <div className="mt-1 font-mono text-xl font-extrabold text-blue-900">
                      {evaluation.liveKpis.planCompliancePct}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] font-semibold text-slate-500">Disponibilidad</div>
                    <div className="mt-1 font-mono text-xl font-extrabold text-emerald-800">
                      {evaluation.liveKpis.availabilityPct}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] font-semibold text-slate-500">MTTR Promedio</div>
                    <div className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                      {evaluation.liveKpis.mttrHours} h
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 p-3">
                  <h4 className="mb-2 text-xs font-bold text-slate-800">
                    Tendencia Mensual de Cumplimiento y Disponibilidad (%)
                  </h4>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={kpiChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="cumplimiento" name="Cumplimiento (%)" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="disponibilidad" name="Disponibilidad (%)" fill="#0F766E" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {!auditorMode && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-sky-950">
                        <CalendarCheck2 className="h-4 w-4 text-sky-800" />
                        <span>Regla 4: Cierre de Revisión Mensual de Indicadores ({getCurrentYm()})</span>
                      </div>
                      <span className="text-[11px] font-semibold text-sky-900">
                        {evaluation.liveKpis.currentMonthReviewed ? 'Revisado este mes ✓' : 'Pendiente firma mensual'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={kpiObs}
                        onChange={(e) => setKpiObs(e.target.value)}
                        placeholder="Observaciones de revisión mensual de MTBF y cumplimiento..."
                        className="w-full rounded border border-sky-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleSignMonthlyKpiReview}
                        className="shrink-0 rounded bg-sky-800 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-900"
                      >
                        Firmar Revisión Mensual Hoy
                      </button>
                    </div>
                  </div>
                )}

                {auditState.monthlyReviews.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900 text-[11px] uppercase text-white">
                        <tr>
                          <th className="px-3 py-2">Mes</th>
                          <th className="px-3 py-2">MTBF</th>
                          <th className="px-3 py-2">Cumplimiento</th>
                          <th className="px-3 py-2">Observaciones</th>
                          <th className="px-3 py-2">Firma y Fecha</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {auditState.monthlyReviews.map((rev) => (
                          <tr key={rev.id}>
                            <td className="px-3 py-2 font-mono font-bold">{rev.monthYm}</td>
                            <td className="px-3 py-2 font-mono">{rev.mtbfHours} h</td>
                            <td className="px-3 py-2 font-mono">{rev.planCompliancePct}%</td>
                            <td className="px-3 py-2 text-[11px] text-slate-700">{rev.observations}</td>
                            <td className="px-3 py-2 text-[11px]">
                              <span className="font-mono font-semibold text-emerald-800">{rev.reviewedDateYmd}</span> · {rev.reviewedBy}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* FOLDER 6: ACTION MINUTES */}
            {activeFolder === 6 && (
              <div className="space-y-4">
                {!auditorMode && (
                  <form
                    onSubmit={handleAddMinute}
                    className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Desviación detectada en el plan..."
                        value={newMinute.deviation}
                        onChange={(e) => setNewMinute((s) => ({ ...s, deviation: e.target.value }))}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Acción correctiva inmediata..."
                        value={newMinute.correctiveAction}
                        onChange={(e) =>
                          setNewMinute((s) => ({ ...s, correctiveAction: e.target.value }))
                        }
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="grid gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        placeholder="Responsable"
                        value={newMinute.responsible}
                        onChange={(e) =>
                          setNewMinute((s) => ({ ...s, responsible: e.target.value }))
                        }
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-5"
                      />
                      <input
                        type="date"
                        value={newMinute.dueDateYmd}
                        onChange={(e) => setNewMinute((s) => ({ ...s, dueDateYmd: e.target.value }))}
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-4"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 sm:col-span-3"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Registrar Minuta</span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[650px] text-left text-xs">
                    <thead className="bg-slate-900 text-[11px] uppercase text-white">
                      <tr>
                        <th className="px-3 py-2">Minuta</th>
                        <th className="px-3 py-2">Desviación y Acción Correctiva</th>
                        <th className="px-3 py-2">Responsable</th>
                        <th className="px-3 py-2">Compromiso</th>
                        <th className="px-3 py-2">Estado</th>
                        <th className="px-3 py-2">Firma Día</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditState.actionMinutes.map((min) => (
                        <tr key={min.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono font-bold text-slate-900">
                            <div>{min.minuteCode}</div>
                            <div className="text-[10px] font-normal text-slate-500">{min.dateYmd}</div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-semibold text-slate-900">{min.deviation}</div>
                            <div className="mt-0.5 text-[11px] text-slate-600">
                              Acción: {min.correctiveAction}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-[11px] font-medium text-slate-800">
                            {min.responsible}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px]">{min.dueDateYmd}</td>
                          <td className="px-3 py-2">
                            {auditorMode ? (
                              <span className="font-semibold">{min.status}</span>
                            ) : (
                              <select
                                value={min.status}
                                onChange={(e) => {
                                  const val = e.target.value as TpmActionMinute['status'];
                                  setAuditState((prev) => ({
                                    ...prev,
                                    actionMinutes: prev.actionMinutes.map((x) =>
                                      x.id === min.id
                                        ? {
                                            ...x,
                                            status: val,
                                            signedBy: activeUserName,
                                            signedDateYmd: x.dateYmd,
                                          }
                                        : x
                                    ),
                                  }));
                                }}
                                className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                              >
                                <option value="Abierta">Abierta</option>
                                <option value="En Proceso">En Proceso</option>
                                <option value="Cerrada">Cerrada</option>
                              </select>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[11px]">
                            <div className="font-mono font-semibold text-emerald-800">
                              {min.signedDateYmd}
                            </div>
                            <div className="text-slate-600">{min.signedBy}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* FOLDER 7: PREVENTIVE & PREDICTIVE CLOSED & SIGNED ORDERS */}
            {activeFolder === 7 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'Todas Prev/Pred' },
                        { id: 'signed', label: `Cerradas y Firmadas (${evaluation.liveKpis.closedAndSignedOrders})` },
                        { id: 'missing_sig', label: `Sin Firma (${evaluation.liveKpis.completedMissingSignatureOrders})` },
                        { id: 'pending', label: 'Pendientes / En Ejecución' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setOtFilter(f.id)}
                        className={`rounded border px-2.5 py-1 text-[11px] font-bold ${
                          otFilter === f.id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setMainTab('video_flow')}
                    className="inline-flex items-center gap-1.5 rounded border border-blue-300 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-900 hover:bg-blue-100"
                  >
                    <Clapperboard className="h-3.5 w-3.5" />
                    <span>Grabar Flujo Video → OT ({auditState.recordedFlows.length})</span>
                  </button>
                </div>

                <div className="max-h-[420px] overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[660px] text-left text-xs">
                    <thead className="sticky top-0 bg-slate-900 text-[11px] uppercase text-white">
                      <tr>
                        <th className="px-3 py-2">OT</th>
                        <th className="px-3 py-2">Tanque / Mod.</th>
                        <th className="px-3 py-2">Actividad Programada</th>
                        <th className="px-3 py-2 text-center">Avance</th>
                        <th className="px-3 py-2">Evidencia de Cierre y Firmas</th>
                        {onSelectWorkOrder && <th className="px-3 py-2 text-right">OT</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {prevPredOrders.slice(0, 60).map((wo) => {
                        const st = fieldStateMap[wo.otCode];
                        const m = getOtAuditMetrics(
                          wo,
                          st,
                          archetypeByCode.get(wo.archetypeCode)
                        );
                        const resSig = Boolean(st?.signatures?.residente);
                        const frenteOrQaSig = Boolean(
                          st?.signatures?.frente || st?.signatures?.qaqc || st?.signatures?.siaho
                        );
                        return (
                          <tr key={wo.otCode} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-mono font-bold text-slate-900">
                              {wo.otCode}
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              <div className="font-bold text-slate-800">{wo.tank}</div>
                              <div className="text-slate-500">{wo.modality}</div>
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-800">
                              <div className="font-semibold">{wo.name}</div>
                              <div className="font-mono text-[10px] text-slate-500">
                                Prog: {wo.startDate} → {wo.endDate}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-center font-mono font-bold">
                              {m.progressPct}%
                            </td>
                            <td className="px-3 py-2 text-[11px]">
                              {m.isClosedAndSigned ? (
                                <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Cerrada + Firmas ({m.closureDateYmd})
                                </span>
                              ) : m.isCompletedMissingSignature ? (
                                <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-900">
                                  ⚠ Falta firma ({frenteOrQaSig ? 'Frente/QA ✓' : 'Frente/QA ✗'} / {resSig ? 'Res ✓' : 'Res ✗'})
                                </span>
                              ) : (
                                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                  {m.status}
                                </span>
                              )}
                            </td>
                            {onSelectWorkOrder && (
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => onSelectWorkOrder(wo)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800 hover:bg-slate-100"
                                >
                                  <span>Abrir</span>
                                  <ExternalLink className="h-3 w-3" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
