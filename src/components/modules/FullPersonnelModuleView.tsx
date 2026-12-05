import { FormEvent, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  HeartPulse,
  IdCard,
  Loader2,
  Mail,
  Network,
  Phone,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { INSTITUTIONAL_META, TankId, WorkOrder } from '../../data/activitiesData';
import {
  AccessPrivilegeLevel,
  OPERATIONAL_PROFILE_META,
  ORG_CHART_NODES,
  ORG_CHART_NODE_BY_ID,
  OperationalProfileKey,
  OrgChartRoleId,
  PersonnelAccessPermissions,
  formatAccessPermissionsSummary,
  getDefaultAccessPermissionsForRole,
  inferOrgRoleIdFromMember,
  resolveMemberAccessPermissions,
} from '../../data/orgChartData';
import {
  BloodType,
  MedicalAptitude,
  PERSONNEL_LEVELS,
  PersonnelLevel,
  PersonnelMember,
  SPECIALTY_NAMES,
} from '../../types/personnel';
import { generatePersonnelQrBadgesPdf } from '../../utils/personnelQrPdf';
import {
  AttendanceScanMethod,
  PersonnelAttendanceRecord,
  getLocalYmdNow,
} from '../../utils/qrAttendance';
import { DesignerCredit } from '../DesignerCredit';
import { OrgChartModuleView } from './OrgChartModuleView';
import { PersonnelModuleView } from './ProcurementBudgetPersonalViews';
import { MemberQrBadgeModal, QrCameraScannerModal } from './QrAttendanceModals';

interface FullPersonnelModuleViewProps {
  roster: PersonnelMember[];
  workOrders?: WorkOrder[];
  attendanceRecords?: PersonnelAttendanceRecord[];
  todayYmd?: string;
  isAdmin?: boolean;
  activeOperatorName?: string;
  activeOperatorRole?: string;
  onAddMember: (member: PersonnelMember) => void;
  onUpdateMember: (member: PersonnelMember) => void;
  onDeleteMember: (id: string) => void;
  onRegisterQrAttendance?: (
    member: PersonnelMember,
    options: { tank: TankId; otCode?: string; method: AttendanceScanMethod }
  ) => { action: 'check_in' | 'check_out'; record: PersonnelAttendanceRecord };
  onManualCheckoutAttendance?: (recordId: string) => void;
  onDeleteAttendanceRecord?: (recordId: string) => void;
}

const BLOOD_TYPES: BloodType[] = [
  'O+',
  'O-',
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'Por Confirmar',
];

const APTITUDE_OPTIONS: MedicalAptitude[] = [
  'Apto SIAHO Vigente',
  'En Inducción / Trámite',
  'Reposo / No Disponible',
];

export function PersonnelHubModuleView(props: FullPersonnelModuleViewProps) {
  const [subTab, setSubTab] = useState<'organigrama' | 'nomina' | 'jornadas_qr' | 'estructura'>(
    'organigrama'
  );
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [pdfFeedback, setPdfFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const attendanceRecords = props.attendanceRecords ?? [];
  const todayYmd = props.todayYmd ?? getLocalYmdNow();
  const activeShiftCount = useMemo(
    () =>
      attendanceRecords.filter(
        (r) => r.dateYmd === todayYmd && r.status === 'En Jornada'
      ).length,
    [attendanceRecords, todayYmd]
  );

  const handleGenerateAllQrPdf = async () => {
    if (isGeneratingPdf || props.roster.length === 0) return;
    setIsGeneratingPdf(true);
    setPdfFeedback(null);
    try {
      const result = await generatePersonnelQrBadgesPdf(props.roster);
      setPdfFeedback({
        kind: 'success',
        message: `PDF descargado (${result.fileName}): ${result.count} carnets QR listos en ${result.pages} página(s) para escaneo rápido de asistencia.`,
      });
    } catch (err) {
      setPdfFeedback({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo generar el PDF de carnets QR del personal.',
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="sgm-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            Personal, Control Biométrico QR (HH) y Estructura Jerárquica
          </h3>
          <p className="text-xs text-slate-600 tabular-nums">
            {props.roster.length} trabajadores en nómina · {activeShiftCount} en jornada activa hoy · 9 especialidades
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isGeneratingPdf || props.roster.length === 0}
            onClick={() => void handleGenerateAllQrPdf()}
            title="Generar PDF imprimible con todos los códigos QR del personal registrado"
            className="sgm-btn-secondary border-sky-300 bg-sky-50 text-sky-900 hover:border-sky-600 hover:bg-sky-100"
          >
            {isGeneratingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-700" />
            ) : (
              <Printer className="h-3.5 w-3.5 text-sky-700" />
            )}
            <span>
              {isGeneratingPdf
                ? 'Generando PDF...'
                : `Imprimir Carnets QR PDF (${props.roster.length})`}
            </span>
          </button>

          {props.onRegisterQrAttendance && (
            <button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
            >
              <Camera className="h-3.5 w-3.5" />
              Escanear QR Jornada
            </button>
          )}

          <div className="flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('organigrama')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'organigrama'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Network className="h-3.5 w-3.5" />
              Organigrama ({ORG_CHART_NODES.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('nomina')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'nomina'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <IdCard className="h-3.5 w-3.5" />
              Nómina ({props.roster.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('jornadas_qr')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'jornadas_qr'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              Jornadas HH ({attendanceRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('estructura')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'estructura'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Estructura y HH
            </button>
          </div>
        </div>
      </div>

      {pdfFeedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            pdfFeedback.kind === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-rose-300 bg-rose-50 text-rose-950'
          }`}
        >
          <span className="font-semibold">{pdfFeedback.message}</span>
          <button
            type="button"
            onClick={() => setPdfFeedback(null)}
            aria-label="Cerrar notificación PDF"
            className="rounded p-1 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {subTab === 'organigrama' ? (
        <OrgChartModuleView
          roster={props.roster}
          isAdmin={props.isAdmin ?? true}
          activeOperatorName={props.activeOperatorName}
          activeOperatorRole={props.activeOperatorRole}
          onAddMember={props.onAddMember}
          onUpdateMember={props.onUpdateMember}
          onDeleteMember={props.onDeleteMember}
        />
      ) : subTab === 'nomina' ? (
        <FullPersonnelModuleView
          {...props}
          onOpenQrScanner={props.onRegisterQrAttendance ? () => setIsScannerOpen(true) : undefined}
        />
      ) : subTab === 'jornadas_qr' ? (
        <AttendanceHhRecordsView
          roster={props.roster}
          records={attendanceRecords}
          todayYmd={todayYmd}
          onOpenScanner={props.onRegisterQrAttendance ? () => setIsScannerOpen(true) : undefined}
          onManualCheckout={props.onManualCheckoutAttendance}
          onDeleteRecord={props.onDeleteAttendanceRecord}
        />
      ) : (
        <PersonnelModuleView roster={props.roster} />
      )}

      {isScannerOpen && props.onRegisterQrAttendance && (
        <QrCameraScannerModal
          roster={props.roster}
          workOrders={props.workOrders}
          onScanDetected={props.onRegisterQrAttendance}
          onClose={() => setIsScannerOpen(false)}
        />
      )}
    </div>
  );
}

export function FullPersonnelModuleView({
  roster,
  attendanceRecords = [],
  todayYmd = getLocalYmdNow(),
  onAddMember,
  onUpdateMember,
  onDeleteMember,
  onOpenQrScanner,
}: FullPersonnelModuleViewProps & { onOpenQrScanner?: () => void }) {
  const [query, setQuery] = useState<string>('');
  const [specialtyFilter, setSpecialtyFilter] = useState<string>('Todas');
  const [tankFilter, setTankFilter] = useState<string>('Todos');

  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingMember, setEditingMember] = useState<PersonnelMember | null>(null);
  const [viewingMember, setViewingMember] = useState<PersonnelMember | null>(null);
  const [qrBadgeMember, setQrBadgeMember] = useState<PersonnelMember | null>(null);

  const todayShiftByMemberId = useMemo(() => {
    const map = new Map<string, PersonnelAttendanceRecord>();
    attendanceRecords.forEach((rec) => {
      if (rec.dateYmd !== todayYmd) return;
      const existing = map.get(rec.memberId);
      if (!existing || rec.status === 'En Jornada') {
        map.set(rec.memberId, rec);
      }
    });
    return map;
  }, [attendanceRecords, todayYmd]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return roster.filter((m) => {
      if (specialtyFilter !== 'Todas' && m.especialidad !== specialtyFilter) return false;
      if (tankFilter !== 'Todos' && m.assignedTank !== tankFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.nationalId.toLowerCase().includes(q) ||
        m.cargoEspecifico.toLowerCase().includes(q) ||
        m.especialidad.toLowerCase().includes(q) ||
        m.certificationCode.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q)
      );
    });
  }, [roster, query, specialtyFilter, tankFilter]);

  const stats = useMemo(() => {
    const aptos = roster.filter((m) => m.aptitude === 'Apto SIAHO Vigente').length;
    const coveredSpecialties = new Set(roster.map((m) => m.especialidad)).size;
    return {
      total: roster.length,
      aptos,
      coveredSpecialties,
    };
  }, [roster]);

  const handleOpenAdd = () => {
    setEditingMember(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (member: PersonnelMember) => {
    setEditingMember(member);
    setIsFormOpen(true);
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Nombre Completo',
      'Cedula / Documento',
      'Especialidad',
      'Nivel',
      'Cargo Organigrama',
      'Cargo Especifico',
      'Certificacion / Estampa',
      'Tanque Asignado',
      'Turno',
      'Telefono',
      'Correo',
      'Tipo Sangre',
      'Contacto Emergencia',
      'Tel Emergencia',
      'Direccion',
      'Fecha Ingreso',
      'Aptitud SIAHO',
      'Permisos Acceso',
      'Observaciones',
    ];

    const escapeCsv = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;

    const rows = filtered.map((m) => {
      const roleId = m.orgRoleId ?? inferOrgRoleIdFromMember(m);
      const orgTitle = ORG_CHART_NODE_BY_ID[roleId]?.title ?? '';
      const perms = resolveMemberAccessPermissions(roleId, m.accessPermissions);
      return [
        m.id,
        m.fullName,
        m.nationalId,
        m.especialidad,
        m.level,
        orgTitle,
        m.cargoEspecifico,
        m.certificationCode,
        m.assignedTank,
        m.turno,
        m.phone,
        m.email,
        m.bloodType,
        m.emergencyContactName,
        m.emergencyContactPhone,
        m.address,
        m.hireDate,
        m.aptitude,
        `${formatAccessPermissionsSummary(perms)}${perms.nivelAcceso ? ` (${perms.nivelAcceso})` : ''}`,
        m.notes,
      ]
        .map(escapeCsv)
        .join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Nomina_Personal_SGM_API653_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Personal Registrado en Nómina</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.total} {stats.total === 1 ? 'Trabajador' : 'Trabajadores'}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            Directorio activo guardado localmente
          </div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Habilitación Médica y SIAHO</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {stats.aptos} / {stats.total}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            Con aptitud médica e inducción SIAHO vigente
          </div>
        </div>

        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Cobertura de Especialidades EDT</div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
            {stats.coveredSpecialties} / {SPECIALTY_NAMES.length}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            Especialidades con personal nominal asignado
          </div>
        </div>
      </div>

      {/* Filter Toolbar & Primary Add Action */}
      <section className="sgm-card sgm-card-body">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <IdCard className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Directorio Completo de Personal, Datos Personales y Certificaciones
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Registre nombres, cédulas, teléfonos, contacto de emergencia, tipo de sangre,
              certificaciones y asignación por tanque o especialidad.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenQrScanner && (
              <button
                type="button"
                onClick={onOpenQrScanner}
                className="sgm-btn-secondary border-emerald-700 bg-emerald-50 font-bold text-emerald-900 hover:border-emerald-700 hover:bg-emerald-100 hover:text-emerald-950"
              >
                <Camera className="h-3.5 w-3.5 text-emerald-700" />
                Escanear QR Cámara
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="sgm-btn-secondary"
            >
              <Download className="h-3.5 w-3.5 text-sky-700" />
              Exportar Nómina CSV
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="sgm-btn-primary"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Agregar Personal
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar nombre, cédula, certificación..."
              className="sgm-input pl-8"
            />
          </div>

          <select
            value={specialtyFilter}
            onChange={(e) => setSpecialtyFilter(e.target.value)}
            aria-label="Filtrar personal por especialidad"
            className="w-full max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto sm:max-w-xs"
          >
            <option value="Todas">Todas las Especialidades (9)</option>
            {SPECIALTY_NAMES.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>

          <select
            value={tankFilter}
            onChange={(e) => setTankFilter(e.target.value)}
            aria-label="Filtrar personal por frente o tanque"
            className="w-full max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:w-auto"
          >
            <option value="Todos">Todos los Frentes</option>
            <option value="Multitanque (8 Activos)">Multitanque (8 Activos)</option>
            {INSTITUTIONAL_META.tanques.map((t) => (
              <option key={t} value={t}>
                Tanque {t}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Personnel Table */}
      <section className="sgm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left text-xs">
            <thead>
              <tr className="sgm-table-head">
                <th className="px-4 py-2.5">Nombre y Cédula</th>
                <th className="px-4 py-2.5">Especialidad / Nivel</th>
                <th className="px-4 py-2.5">Cargo / Certificación</th>
                <th className="px-4 py-2.5">Frente / Turno</th>
                <th className="px-4 py-2.5">Contacto / Emergencia</th>
                <th className="px-4 py-2.5">Estado SIAHO</th>
                <th className="px-4 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center">
                    <div className="mx-auto flex max-w-md flex-col items-center gap-2 text-slate-600">
                      <Users className="h-6 w-6 text-slate-400" />
                      <div className="text-xs font-semibold text-slate-800">
                        No hay trabajadores que coincidan con la búsqueda.
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenAdd}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Agregar Nuevo Trabajador
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id} className="transition-colors hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{m.fullName}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-600 tabular-nums">
                        CI: {m.nationalId} · Sangre: {m.bloodType}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{m.especialidad}</div>
                      <div className="mt-0.5 text-[11px] text-sky-700">{m.level}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{m.cargoEspecifico}</div>
                      <div className="mt-0.5 text-[10.5px] font-semibold text-sky-800">
                        {ORG_CHART_NODE_BY_ID[m.orgRoleId ?? inferOrgRoleIdFromMember(m)]?.title}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {OPERATIONAL_PROFILE_META.filter((p) => {
                          const roleId = m.orgRoleId ?? inferOrgRoleIdFromMember(m);
                          return resolveMemberAccessPermissions(roleId, m.accessPermissions)[p.key];
                        }).map((p) => (
                          <span
                            key={p.key}
                            className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-900"
                          >
                            {p.shortLabel}
                          </span>
                        ))}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {m.certificationCode || 'Sin registro'}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      <div className="font-mono font-semibold text-slate-900">{m.assignedTank}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{m.turno}</div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <div className="font-mono text-slate-800">{m.phone || '—'}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        Emerg: {m.emergencyContactName || '—'}{' '}
                        {m.emergencyContactPhone ? `(${m.emergencyContactPhone})` : ''}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`font-semibold ${
                          m.aptitude === 'Apto SIAHO Vigente'
                            ? 'text-emerald-700'
                            : m.aptitude === 'En Inducción / Trámite'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {m.aptitude}
                      </span>
                      {(() => {
                        const shift = todayShiftByMemberId.get(m.id);
                        if (!shift) return null;
                        return (
                          <div
                            className={`mt-0.5 font-mono text-[10.5px] font-bold tabular-nums ${
                              shift.status === 'En Jornada' ? 'text-sky-700' : 'text-emerald-700'
                            }`}
                          >
                            {shift.status === 'En Jornada'
                              ? `En jornada (${shift.checkInTime})`
                              : `Hoy: ${shift.workedHh.toFixed(2)} HH`}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQrBadgeMember(m)}
                          title="Generar Código QR único de jornada"
                          aria-label={`Generar Código QR de ${m.fullName}`}
                          className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-800 transition-colors hover:border-sky-600 hover:bg-sky-100"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          QR
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewingMember(m)}
                          title="Ver ficha completa"
                          aria-label={`Ver ficha completa de ${m.fullName}`}
                          className="rounded border border-slate-200 p-1.5 text-slate-600 transition-colors hover:border-sky-600 hover:text-sky-700"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(m)}
                          title="Editar datos"
                          aria-label={`Editar datos de ${m.fullName}`}
                          className="rounded border border-slate-200 p-1.5 text-slate-600 transition-colors hover:border-sky-600 hover:text-sky-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        {m.id !== 'PER-001' && (
                          <button
                            type="button"
                            onClick={() => onDeleteMember(m.id)}
                            title="Eliminar trabajador"
                            aria-label={`Eliminar trabajador ${m.fullName}`}
                            className="rounded border border-slate-200 p-1.5 text-slate-500 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Specialty Roster Coverage Breakdown */}
      <section className="sgm-card sgm-card-body">
        <h4 className="sgm-kpi-label text-slate-700">
          Distribución Nominal por Especialidad (9 Especialidades Oficiales EDT)
        </h4>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {SPECIALTY_NAMES.map((sp) => {
            const members = roster.filter((m) => m.especialidad === sp);
            return (
              <div
                key={sp}
                className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
              >
                <span className="min-w-0 truncate font-semibold text-slate-800" title={sp}>
                  {sp}
                </span>
                <span
                  className={`shrink-0 font-mono font-bold tabular-nums ${
                    members.length > 0 ? 'text-sky-700' : 'text-slate-400'
                  }`}
                >
                  {members.length}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Add / Edit Person Modal */}
      {isFormOpen && (
        <PersonFormModal
          key={editingMember ? `edit-${editingMember.id}` : 'new-person'}
          initialMember={editingMember}
          onSave={(record) => {
            if (editingMember) {
              onUpdateMember(record);
            } else {
              onAddMember(record);
            }
            setIsFormOpen(false);
            setEditingMember(null);
          }}
          onClose={() => {
            setIsFormOpen(false);
            setEditingMember(null);
          }}
        />
      )}

      {/* View Full Personal Record Modal */}
      {viewingMember && (
        <div
          className="sgm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Ficha de personal ${viewingMember.fullName}`}
          onClick={() => setViewingMember(null)}
        >
          <div
            className="sgm-modal-panel max-w-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sgm-modal-header items-start">
              <div>
                <div className="font-mono text-xs font-semibold text-sky-400">
                  {viewingMember.id} ·{' '}
                  {ORG_CHART_NODE_BY_ID[
                    viewingMember.orgRoleId ?? inferOrgRoleIdFromMember(viewingMember)
                  ]?.title}{' '}
                  · {viewingMember.level}
                </div>
                <h3 className="mt-0.5 text-base font-bold">{viewingMember.fullName}</h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  {viewingMember.cargoEspecifico} — {viewingMember.especialidad}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingMember(null)}
                aria-label="Cerrar ficha personal"
                className="sgm-close-btn-dark"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <div className="sgm-modal-body text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    Identificación y Contacto
                  </div>
                  <div className="mt-2 space-y-1.5 text-slate-800">
                    <div>
                      <span className="font-semibold">Cédula / ID:</span>{' '}
                      <span className="font-mono">{viewingMember.nationalId}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-sky-700" />
                      <span className="font-mono">{viewingMember.phone || 'Por registrar'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-sky-700" />
                      <span>{viewingMember.email || 'Por registrar'}</span>
                    </div>
                    <div>
                      <span className="font-semibold">Dirección:</span>{' '}
                      {viewingMember.address || 'Por registrar'}
                    </div>
                    {viewingMember.birthDate && (
                      <div>
                        <span className="font-semibold">Fecha Nacimiento:</span>{' '}
                        <span className="font-mono">{viewingMember.birthDate}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    Datos Médicos y Emergencia SIAHO
                  </div>
                  <div className="mt-2 space-y-1.5 text-slate-800">
                    <div className="flex items-center gap-1.5">
                      <HeartPulse className="h-3.5 w-3.5 text-red-600" />
                      <span>
                        Grupo Sanguíneo:{' '}
                        <strong className="font-mono">{viewingMember.bloodType}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                      <span>
                        Aptitud: <strong>{viewingMember.aptitude}</strong>
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold">Contacto Emergencia:</span>{' '}
                      {viewingMember.emergencyContactName || 'Por registrar'}
                    </div>
                    <div>
                      <span className="font-semibold">Tel. Emergencia:</span>{' '}
                      <span className="font-mono">
                        {viewingMember.emergencyContactPhone || 'Por registrar'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-white p-3.5">
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  Asignación Técnica y Certificaciones
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-slate-600">Certificación / Estampa:</span>{' '}
                    <span className="font-mono font-bold text-slate-900">
                      {viewingMember.certificationCode || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-600">Frente Asignado:</span>{' '}
                    <span className="font-mono font-bold text-sky-700">
                      {viewingMember.assignedTank}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-600">Turno:</span>{' '}
                    {viewingMember.turno}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-600">Fecha Ingreso:</span>{' '}
                    <span className="font-mono">{viewingMember.hireDate || 'N/A'}</span>
                  </div>
                </div>
                <div className="mt-2 border-t border-slate-100 pt-2">
                  <span className="font-semibold text-slate-600">Permisos de Acceso Habilitados:</span>{' '}
                  <span className="font-semibold text-sky-800">
                    {formatAccessPermissionsSummary(
                      resolveMemberAccessPermissions(
                        viewingMember.orgRoleId ?? inferOrgRoleIdFromMember(viewingMember),
                        viewingMember.accessPermissions
                      )
                    )}
                  </span>
                </div>
                {viewingMember.notes && (
                  <div className="mt-2 border-t border-slate-100 pt-2 text-slate-700">
                    <span className="font-semibold">Observaciones:</span> {viewingMember.notes}
                  </div>
                )}
              </div>
            </div>

            <div className="sgm-modal-footer">
              <button
                type="button"
                onClick={() => {
                  const target = viewingMember;
                  setViewingMember(null);
                  setQrBadgeMember(target);
                }}
                className="sgm-btn-secondary border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100"
              >
                <QrCode className="h-3.5 w-3.5" />
                Ver Código QR Único
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = viewingMember;
                  setViewingMember(null);
                  handleOpenEdit(target);
                }}
                className="sgm-btn-secondary"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Editar Datos
              </button>
            </div>
            <DesignerCredit />
          </div>
        </div>
      )}

      {/* Unique Worker QR Code Modal */}
      {qrBadgeMember && (
        <MemberQrBadgeModal
          member={qrBadgeMember}
          activeRecord={todayShiftByMemberId.get(qrBadgeMember.id)}
          onClose={() => setQrBadgeMember(null)}
        />
      )}
    </div>
  );
}

/* ============================================================================
 * ATTENDANCE & HH SHIFT LOGBOOK SUB-VIEW (JORNADAS QR -> BASE DE DATOS HH)
 * ============================================================================ */
function AttendanceHhRecordsView({
  roster,
  records,
  todayYmd,
  onOpenScanner,
  onManualCheckout,
  onDeleteRecord,
}: {
  roster: PersonnelMember[];
  records: PersonnelAttendanceRecord[];
  todayYmd: string;
  onOpenScanner?: () => void;
  onManualCheckout?: (recordId: string) => void;
  onDeleteRecord?: (recordId: string) => void;
}) {
  const [dateFilter, setDateFilter] = useState<string>('');
  const [tankFilter, setTankFilter] = useState<'Todos' | TankId>('Todos');

  const filteredRecords = useMemo(
    () =>
      records.filter((r) => {
        if (dateFilter && r.dateYmd !== dateFilter) return false;
        if (tankFilter !== 'Todos' && r.tank !== tankFilter) return false;
        return true;
      }),
    [records, dateFilter, tankFilter]
  );

  const summary = useMemo(() => {
    const activeToday = records.filter(
      (r) => r.dateYmd === todayYmd && r.status === 'En Jornada'
    ).length;
    const completedToday = records.filter(
      (r) => r.dateYmd === todayYmd && r.status === 'Completada'
    ).length;
    const hhToday =
      Math.round(
        records
          .filter((r) => r.dateYmd === todayYmd && r.status === 'Completada')
          .reduce((s, r) => s + r.workedHh, 0) * 100
      ) / 100;
    const hhTotal =
      Math.round(
        records
          .filter((r) => r.status === 'Completada')
          .reduce((s, r) => s + r.workedHh, 0) * 100
      ) / 100;
    return { activeToday, completedToday, hhToday, hhTotal };
  }, [records, todayYmd]);

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">En Jornada Activa Hoy</div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
            {summary.activeToday}
          </div>
          <div className="text-[11px] text-slate-500">De {roster.length} en nómina</div>
        </div>
        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">Jornadas Cerradas Hoy</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {summary.completedToday}
          </div>
          <div className="text-[11px] text-slate-500">Fecha {todayYmd}</div>
        </div>
        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">HH Registradas Hoy</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {summary.hhToday.toFixed(2)} HH
          </div>
          <div className="text-[11px] text-slate-500">Sincronizadas con KPI HH</div>
        </div>
        <div className="sgm-kpi-card">
          <div className="sgm-kpi-label">HH Acumuladas QR</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {summary.hhTotal.toFixed(2)} HH
          </div>
          <div className="text-[11px] text-slate-500">Total base de datos jornadas</div>
        </div>
      </div>

      <section className="sgm-card overflow-hidden">
        <div className="sgm-section-header">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              Bitácora de Jornadas Laborales Escaneadas por QR (Base de Datos HH)
            </h4>
            <p className="text-xs text-slate-600">
              Cada cierre de jornada calcula automáticamente las horas trabajadas y las integra en los tableros de HH reales y diarios.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filtrar jornadas por fecha"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Todas fechas
              </button>
            )}
            <select
              value={tankFilter}
              onChange={(e) => setTankFilter(e.target.value as 'Todos' | TankId)}
              aria-label="Filtrar jornadas por tanque"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-800"
            >
              <option value="Todos">Todos Tanques</option>
              {INSTITUTIONAL_META.tanques.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {onOpenScanner && (
              <button
                type="button"
                onClick={onOpenScanner}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
              >
                <Camera className="h-3.5 w-3.5" />
                Escanear QR
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left text-xs">
            <thead>
              <tr className="sgm-table-head">
                <th className="px-4 py-2.5">Trabajador / Cédula</th>
                <th className="px-3 py-2.5">Especialidad</th>
                <th className="px-3 py-2.5">Tanque / OT</th>
                <th className="px-3 py-2.5 text-center">Fecha</th>
                <th className="px-3 py-2.5 text-center">Inicio</th>
                <th className="px-3 py-2.5 text-center">Fin</th>
                <th className="px-3 py-2.5 text-right">HH Trabajadas</th>
                <th className="px-3 py-2.5 text-center">Estado</th>
                <th className="px-4 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    No hay jornadas registradas todavía. Genere el QR de un trabajador en Nómina y
                    escanéelo con &ldquo;Escanear QR Jornada&rdquo; para iniciar el conteo de HH.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-slate-900">{rec.memberName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {rec.memberId} · CI: {rec.nationalId}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{rec.especialidad}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                      <span className="font-bold text-sky-800">{rec.tank}</span>
                      {rec.otCode && (
                        <div className="text-[10.5px] text-slate-500">{rec.otCode}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-center font-mono text-slate-700 tabular-nums">
                      {rec.dateYmd}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-center font-mono font-semibold text-slate-900 tabular-nums">
                      {rec.checkInTime}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-center font-mono font-semibold text-slate-900 tabular-nums">
                      {rec.checkOutTime ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {rec.status === 'Completada' ? `${rec.workedHh.toFixed(2)} HH` : 'En curso'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-center">
                      {rec.status === 'En Jornada' ? (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-[10.5px] font-bold text-sky-900">
                          <Clock className="h-3 w-3" />
                          En Jornada
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-900">
                          <CheckCircle2 className="h-3 w-3" />
                          Completada
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {rec.status === 'En Jornada' && onManualCheckout && (
                          <button
                            type="button"
                            onClick={() => onManualCheckout(rec.id)}
                            className="rounded border border-emerald-600 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                          >
                            Cerrar Salida
                          </button>
                        )}
                        {onDeleteRecord && (
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec.id)}
                            title="Eliminar registro de jornada"
                            className="rounded border border-slate-200 p-1 text-slate-400 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * INTERNAL FORM MODAL TO ADD / EDIT PERSONNEL DATA
 * ============================================================================ */
interface PersonFormModalProps {
  initialMember: PersonnelMember | null;
  onSave: (member: PersonnelMember) => void;
  onClose: () => void;
}

function PersonFormModal({ initialMember, onSave, onClose }: PersonFormModalProps) {
  const [fullName, setFullName] = useState<string>(initialMember?.fullName ?? '');
  const [nationalId, setNationalId] = useState<string>(initialMember?.nationalId ?? '');
  const [phone, setPhone] = useState<string>(initialMember?.phone ?? '');
  const [email, setEmail] = useState<string>(initialMember?.email ?? '');
  const [address, setAddress] = useState<string>(initialMember?.address ?? '');
  const [birthDate, setBirthDate] = useState<string>(initialMember?.birthDate ?? '');
  const [bloodType, setBloodType] = useState<BloodType>(
    initialMember?.bloodType ?? 'O+'
  );
  const [emergencyContactName, setEmergencyContactName] = useState<string>(
    initialMember?.emergencyContactName ?? ''
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState<string>(
    initialMember?.emergencyContactPhone ?? ''
  );
  const [orgRoleId, setOrgRoleId] = useState<OrgChartRoleId>(
    initialMember
      ? (initialMember.orgRoleId ?? inferOrgRoleIdFromMember(initialMember))
      : 'ORG-PERSONAL-TEC'
  );
  const [especialidad, setEspecialidad] = useState<string>(
    initialMember?.especialidad ?? SPECIALTY_NAMES[4]
  );
  const [level, setLevel] = useState<PersonnelLevel>(
    initialMember?.level ?? 'Nivel IV · Supervisión y Especialistas'
  );
  const [cargoEspecifico, setCargoEspecifico] = useState<string>(
    initialMember?.cargoEspecifico ?? ''
  );
  const [certificationCode, setCertificationCode] = useState<string>(
    initialMember?.certificationCode ?? ''
  );
  const [assignedTank, setAssignedTank] = useState<'Multitanque (8 Activos)' | TankId>(
    initialMember?.assignedTank ?? INSTITUTIONAL_META.tanques[0]
  );
  const [turno, setTurno] = useState<
    'Diurno (07:00-15:00)' | 'Mixto / Rotativo' | 'Permanencia Obra'
  >(initialMember?.turno ?? 'Diurno (07:00-15:00)');
  const [hireDate, setHireDate] = useState<string>(
    initialMember?.hireDate ?? new Date().toISOString().slice(0, 10)
  );
  const [aptitude, setAptitude] = useState<MedicalAptitude>(
    initialMember?.aptitude ?? 'Apto SIAHO Vigente'
  );
  const [accessPermissions, setAccessPermissions] = useState<PersonnelAccessPermissions>(() => {
    const initRole = initialMember
      ? (initialMember.orgRoleId ?? inferOrgRoleIdFromMember(initialMember))
      : 'ORG-PERSONAL-TEC';
    return resolveMemberAccessPermissions(initRole, initialMember?.accessPermissions);
  });
  const [notes, setNotes] = useState<string>(initialMember?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleOrgRoleChange = (nextRoleId: OrgChartRoleId) => {
    setOrgRoleId(nextRoleId);
    const node = ORG_CHART_NODE_BY_ID[nextRoleId];
    if (node) {
      setEspecialidad(node.defaultSpecialty);
      setLevel(node.defaultLevel);
      if (!cargoEspecifico.trim() || !initialMember) {
        setCargoEspecifico(node.defaultCargo);
      }
      if (!initialMember) {
        setAccessPermissions(getDefaultAccessPermissionsForRole(nextRoleId));
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Ingrese el nombre y apellido completo del trabajador.');
      return;
    }
    if (!nationalId.trim()) {
      setError('Ingrese el número de cédula o documento de identidad.');
      return;
    }

    const record: PersonnelMember = {
      id: initialMember?.id ?? `PER-${String(Date.now()).slice(-5)}`,
      fullName: fullName.trim(),
      nationalId: nationalId.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      birthDate,
      bloodType,
      emergencyContactName: emergencyContactName.trim(),
      emergencyContactPhone: emergencyContactPhone.trim(),
      especialidad,
      level,
      orgRoleId,
      cargoEspecifico:
        cargoEspecifico.trim() ||
        ORG_CHART_NODE_BY_ID[orgRoleId]?.defaultCargo ||
        especialidad,
      certificationCode: certificationCode.trim(),
      assignedTank,
      turno,
      hireDate,
      aptitude,
      accessPermissions,
      notes: notes.trim(),
      createdAt: initialMember?.createdAt ?? new Date().toISOString(),
    };

    onSave(record);
  };

  return (
    <div
      className="sgm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={initialMember ? 'Editar datos del trabajador' : 'Registrar nuevo personal'}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="sgm-modal-panel max-w-3xl"
      >
        <div className="sgm-modal-header">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-4 w-4 text-sky-400" />
            <div>
              <h3 className="text-sm font-bold">
                {initialMember
                  ? `Editar Ficha Personal — ${initialMember.fullName}`
                  : 'Registrar Personal Completo (Datos Personales y Certificaciones)'}
              </h3>
              <p className="text-[11px] text-slate-300">
                Información guardada de forma persistente en la nómina del proyecto API 653
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario"
            className="sgm-close-btn-dark"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="sgm-modal-body text-xs">
          {error && (
            <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 font-semibold text-red-800">
              {error}
            </div>
          )}

          {/* Section 1: Personal Info */}
          <div>
            <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-sky-700">
              1. Datos Personales y Contacto
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700">Nombre y Apellido *</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej: Carlos Eduardo Pérez Mendoza"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Cédula / ID *</label>
                <input
                  type="text"
                  value={nationalId}
                  onChange={(e) => setNationalId(e.target.value)}
                  placeholder="Ej: V-19.450.123"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Teléfono Móvil</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ej: +58 412-555-0190"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Correo Electrónico</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@empresa.com"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Fecha de Nacimiento</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700">Dirección de Habitación</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Sector, ciudad, estado"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Tipo de Sangre</label>
                <select
                  value={bloodType}
                  onChange={(e) => setBloodType(e.target.value as BloodType)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {BLOOD_TYPES.map((bt) => (
                    <option key={bt} value={bt}>
                      {bt}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Emergency Contact */}
          <div className="border-t border-slate-200 pt-3">
            <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-sky-700">
              2. Contacto de Emergencia SIAHO
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-slate-700">
                  Nombre Contacto de Emergencia
                </label>
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="Ej: María Mendoza (Esposa)"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Teléfono de Emergencia
                </label>
                <input
                  type="text"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="Ej: +58 414-555-0144"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Technical Assignment */}
          <div className="border-t border-slate-200 pt-3">
            <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-sky-700">
              3. Asignación Técnica, Especialidad EDT y Certificaciones
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700">
                  Posición en Organigrama Oficial *
                </label>
                <select
                  value={orgRoleId}
                  onChange={(e) => handleOrgRoleChange(e.target.value as OrgChartRoleId)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {ORG_CHART_NODES.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.code} · {n.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Especialidad EDT *</label>
                <select
                  value={especialidad}
                  onChange={(e) => setEspecialidad(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {SPECIALTY_NAMES.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Nivel Operativo</label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as PersonnelLevel)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {PERSONNEL_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Cargo Específico en Obra</label>
                <input
                  type="text"
                  value={cargoEspecifico}
                  onChange={(e) => setCargoEspecifico(e.target.value)}
                  placeholder="Ej: Soldador Calificado 6G SMAW/FCAW"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Certificación / Estampa / Licencia
                </label>
                <input
                  type="text"
                  value={certificationCode}
                  onChange={(e) => setCertificationCode(e.target.value)}
                  placeholder="Ej: ASME IX Estampa S-04 / API 653 #..."
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Tanque / Frente Asignado</label>
                <select
                  value={assignedTank}
                  onChange={(e) =>
                    setAssignedTank(e.target.value as 'Multitanque (8 Activos)' | TankId)
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="Multitanque (8 Activos)">Multitanque (8 Activos)</option>
                  {INSTITUTIONAL_META.tanques.map((t) => (
                    <option key={t} value={t}>
                      Tanque {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Turno de Trabajo</label>
                <select
                  value={turno}
                  onChange={(e) =>
                    setTurno(
                      e.target.value as
                        | 'Diurno (07:00-15:00)'
                        | 'Mixto / Rotativo'
                        | 'Permanencia Obra'
                    )
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="Diurno (07:00-15:00)">Diurno (07:00-15:00)</option>
                  <option value="Mixto / Rotativo">Mixto / Rotativo</option>
                  <option value="Permanencia Obra">Permanencia Obra</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Fecha de Ingreso</label>
                <input
                  type="date"
                  value={hireDate}
                  onChange={(e) => setHireDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Aptitud Médica / SIAHO
                </label>
                <select
                  value={aptitude}
                  onChange={(e) => setAptitude(e.target.value as MedicalAptitude)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {APTITUDE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700">
                  Observaciones / Tallas EPP / Cursos Adicionales
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Braga talla L, bota 42, curso trabajo en altura y espacios confinados vigente."
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Module Access Permissions */}
          <div className="border-t border-slate-200 pt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                4. Permisos de Acceso (Planificación, Procura, SIAHO y Reportes)
              </h4>
              <button
                type="button"
                onClick={() => setAccessPermissions(getDefaultAccessPermissionsForRole(orgRoleId))}
                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-sky-600"
              >
                Restaurar según Cargo
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {OPERATIONAL_PROFILE_META.map((profile) => {
                const enabled = Boolean(accessPermissions[profile.key]);
                return (
                  <label
                    key={profile.key}
                    className={`flex cursor-pointer items-start gap-2 rounded-md border p-2 transition-colors ${
                      enabled ? 'border-sky-600 bg-sky-50/70' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAccessPermissions((prev) => ({
                          ...prev,
                          [profile.key as OperationalProfileKey]: checked,
                        }));
                      }}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">{profile.label}</div>
                      <div className="text-[10.5px] leading-snug text-slate-600">
                        {profile.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-700">Nivel de Privilegio:</span>
              <select
                value={accessPermissions.nivelAcceso ?? 'Edición Operativa'}
                onChange={(e) =>
                  setAccessPermissions((prev) => ({
                    ...prev,
                    nivelAcceso: e.target.value as AccessPrivilegeLevel,
                  }))
                }
                aria-label="Nivel de privilegio"
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
              >
                <option value="Lectura y Emisión">Lectura y Emisión</option>
                <option value="Edición Operativa">Edición Operativa</option>
                <option value="Control Total">Control Total</option>
              </select>
            </div>
          </div>
        </div>

        <div className="sgm-modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="sgm-btn-secondary"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="sgm-btn-primary"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {initialMember ? 'Guardar Cambios' : 'Guardar Trabajador'}
          </button>
        </div>
        <DesignerCredit />
      </form>
    </div>
  );
}
